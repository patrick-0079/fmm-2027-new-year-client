mod meadow;
pub(crate) const FIRE_RANGE2: f64 = 150.0 * 150.0;
use crate::{
    admin,
    db::{Accounts, Database},
    game::{Applied, Avatar, Command, Decision, Flight, World},
    session::{Access, Budget, Fault},
    wire::{self, Pose, Request, Snapshot, control},
};
use anyhow::Result;
use axum::body::Bytes;
use serde_json::{Value, json};
use std::collections::BTreeMap;
use tokio::sync::{mpsc, oneshot};

pub const REVOKED: u16 = 4001;
pub const FULL: u16 = 4003;
pub const REPLACED: u16 = 4004;
pub const SLOW: u16 = 4008;
pub const INVALID: u16 = 4009;
pub struct Connection {
    pub id: u16,
    pub generation: u64,
    pub frames: mpsc::Receiver<Bytes>,
    pub end: oneshot::Receiver<u16>,
}
struct Member {
    avatar: Avatar,
    near: BTreeMap<u16, wire::State>,
    crossings: Budget,
    generation: u64,
    token: String,
    last_seq: u32,
    last_seen: i64,
    tx: mpsc::Sender<Bytes>,
    close: oneshot::Sender<u16>,
    all: Budget,
    controls: Budget,
    bytes: Budget,
    rename: Budget,
}
impl Member {
    fn send(&self, data: &Bytes) -> bool {
        self.tx.try_send(data.clone()).is_ok()
    }
}

struct Launch {
    id: u16,
    generation: u64,
    seq: u32,
    flight: Flight,
}
type Staged = Decision<(Avatar, Applied, Flight)>;
pub struct Hub {
    launches: Vec<Launch>,
    pub db: Database,
    pub auth: Access,
    capacity: usize,
    members: BTreeMap<u16, Member>,
    serial: u64,
    world: World,
    field: World,
    seed: u32,
    population: usize,
    last_full: i64,
    full: bool,
    last_sweep: i64,
    db_version: i64,
}
impl Hub {
    pub fn new(db: Database, capacity: usize) -> Result<Self> {
        let auth = Access::new(db.accounts()?);
        let db_version = db.sql.query_row("PRAGMA data_version", [], |r| r.get(0))?;
        Ok(Self {
            db,
            launches: Vec::new(),
            auth,
            capacity,
            members: BTreeMap::new(),
            serial: 0,
            world: World::default(),
            field: World::default(),
            seed: std::env::var("FMM_MEADOW_SEED").map_or(Ok(2027), |n| n.parse())?,
            population: 0,
            last_full: 0,
            full: true,
            last_sweep: 0,
            db_version,
        })
    }
    pub fn admin(&mut self, op: admin::Operation) -> Result<()> {
        op.apply(&mut self.db)?;
        self.refresh(crate::now())
    }
    fn refresh(&mut self, at: i64) -> Result<()> {
        // If an unexpected database error occurs after a commit, fail closed.
        match self.db.accounts() {
            Ok(users) => self.auth.users = users,
            Err(e) => {
                self.db_version = -1;
                self.auth.users = Accounts::default();
                self.revoke(at);
                return Err(e);
            }
        }
        self.revoke(at);
        Ok(())
    }
    pub fn revoke(&mut self, at: i64) {
        self.auth.sweep(at);
        let stale: Vec<_> = self
            .members
            .iter()
            .filter_map(|(&id, m)| (self.auth.active(&m.token, at) != Some(id)).then_some(id))
            .collect();
        for id in stale {
            self.remove(id, REVOKED);
        }
    }
    pub fn available(&self, token: &str, at: i64) -> Result<u16, Fault> {
        let id = self.auth.active(token, at).ok_or(Fault::Unauthorized)?;
        if self.members.len() >= self.capacity && !self.members.contains_key(&id) {
            return Err(Fault::Busy);
        }
        Ok(id)
    }
    // Validating again here closes the gap between the HTTP upgrade and task scheduling.
    pub fn join(&mut self, token: String, at: i64) -> Result<Connection, u16> {
        let id = self.available(&token, at).map_err(|f| {
            if matches!(f, Fault::Busy) {
                FULL
            } else {
                REVOKED
            }
        })?;
        let data = self.db.enter(id).map_err(|e| {
            eprintln!("character unavailable: {e}");
            1011u16
        })?;
        self.remove(id, REPLACED);
        self.serial += 1;
        let generation = self.serial;
        let avatar = Avatar::new(id, data);
        let (tx, frames) = mpsc::channel(64.max(self.capacity + 16));
        let (close, end) = oneshot::channel();
        let others: Vec<_> = self
            .members
            .values()
            .filter(|m| !m.avatar.meadow)
            .map(|m| m.avatar.public())
            .collect();
        let welcome = control(
            &json!({"type":"welcome","id":id,"at":at,"name":avatar.data.name,
            "profile":avatar.data.profile(),"first":avatar.data.first,"peers":others,
            "scenes":self.world.scenes.snapshot(),"hanging":self.world.hanging(None),
            "online":self.members.len()+1,"meadowSeed":self.seed,
            "fireReady":avatar.data.last_fire+2000}),
        );
        tx.try_send(welcome).map_err(|_| SLOW)?;
        let join = control(&json!({"type":"join","peer":avatar.public(),"at":at}));
        self.members.insert(
            id,
            Member {
                avatar,
                near: BTreeMap::new(),
                crossings: Budget::default(),
                generation,
                token,
                last_seq: 0,
                tx,
                close,
                last_seen: at,
                all: Budget::default(),
                controls: Budget::default(),
                bytes: Budget::default(),
                rename: Budget::default(),
            },
        );
        self.broadcast(Some(id), join);
        self.full = true;
        Ok(Connection {
            id,
            generation,
            frames,
            end,
        })
    }
    fn broadcast(&mut self, except: Option<u16>, frame: Bytes) {
        // Never lose a delta and keep using that client's now-invalid baseline.
        // A bounded slow client leaves and gets a clean snapshot on reconnect.
        let mut slow = vec![];
        let meadow =
            except.is_some_and(|actor| self.members.get(&actor).is_some_and(|m| m.avatar.meadow));
        for (&id, m) in &self.members {
            let sees = if meadow {
                m.avatar.meadow && except.is_some_and(|actor| m.near.contains_key(&actor))
            } else {
                !m.avatar.meadow
            };
            if sees && Some(id) != except && !m.send(&frame) {
                slow.push(id)
            }
        }
        for id in slow {
            self.remove(id, SLOW)
        }
    }
    fn remove(&mut self, id: u16, code: u16) {
        if let Some(m) = self.members.remove(&id) {
            let _ = m.close.send(code);
            self.withdraw(id, m.avatar.meadow);
            if self.members.is_empty() {
                self.world = World::default();
                self.field = World::default();
            }
        }
    }
    pub fn leave(&mut self, id: u16, generation: u64) {
        if self
            .members
            .get(&id)
            .is_some_and(|m| m.generation == generation)
        {
            self.remove(id, 1000)
        }
    }
    pub fn check(&mut self, id: u16, generation: u64, at: i64) -> Result<(), u16> {
        let m = self
            .members
            .get_mut(&id)
            .filter(|m| m.generation == generation)
            .ok_or(REPLACED)?;
        if self.auth.active(&m.token, at) != Some(id) {
            return Err(REVOKED);
        }
        if !m.all.allow(at, 1000, 72) {
            return Err(SLOW);
        }
        m.last_seen = at;
        Ok(())
    }
    // Caller has just checked this socket's generation, session, account status
    // and revision under the same lock, including for pose and ping frames.
    pub fn binary(&mut self, id: u16, data: &[u8], at: i64) -> Result<bool, u16> {
        let input = wire::payload(data).ok_or(INVALID)?;
        let m = self.members.get_mut(&id).ok_or(REVOKED)?;
        if input[0] & 0xf8 == 0x40 {
            let pose = Pose::read(input).ok_or(INVALID)?;
            self.place(id, pose, input[0] & 4 != 0, at)?;
            return Ok(false);
        }
        if !m.controls.allow(at, 1000, 32) || (data.len() > 1024 && !m.bytes.allow(at, 1000, 4)) {
            return Err(SLOW);
        }
        let request = wire::parse(input).ok_or(INVALID)?;
        let seq = match &request {
            Request::Ping { ts } => {
                let pong = control(&json!({"type":"pong","ts":ts,"at":at}));
                return m.send(&pong).then_some(false).ok_or(SLOW);
            }
            Request::Go { seq, .. } | Request::Rename { seq, .. } | Request::Find { seq, .. } => {
                *seq
            }
        };
        if seq <= m.last_seq {
            return Err(INVALID);
        }
        m.last_seq = seq;
        let mut result = json!({"type":"result","seq":seq,"at":at});
        if let Request::Go { ref command, .. } = request
            && command["type"] == "launch"
            && command["flight"]["item"] != "snowball"
        {
            if self.launches.len() >= 100 {
                return Err(SLOW);
            }
            let Request::Go { command, .. } = request else {
                unreachable!()
            };
            let Ok(Command::Launch { flight }) = serde_json::from_value(command) else {
                return self
                    .reply(id, result, Err("无效的游戏操作"))
                    .map(|()| false);
            };
            self.launches.push(Launch {
                id,
                generation: m.generation,
                seq,
                flight,
            });
            return Ok(true);
        }
        let response = self.decide(id, request, at, &mut result);
        self.reply(id, result, response).map(|()| false)
    }
    fn reply(
        &mut self,
        id: u16,
        mut result: Value,
        response: Decision<Option<Bytes>>,
    ) -> Result<(), u16> {
        match response {
            Ok(Some(frame)) => self.broadcast(Some(id), frame),
            Ok(None) => {}
            Err(message) => result["error"] = json!(message),
        }
        self.members
            .get(&id)
            .is_some_and(|p| p.send(&control(&result)))
            .then_some(())
            .ok_or(SLOW)
    }
    // Stage private copies only for the few launches that need a durable write.
    // No effects, timers, new props or inventory changes escape a failed commit.
    fn stage_launches(&self, shots: &[Launch], at: i64) -> Result<(World, World, Vec<Staged>)> {
        let mut world = self.world.clone();
        let mut field = self.field.clone();
        let tx = self.db.sql.unchecked_transaction()?;
        let mut staged = Vec::with_capacity(shots.len());
        for shot in shots {
            let mut avatar = self.members[&shot.id].avatar.clone();
            let mut cmd = Command::Launch {
                flight: shot.flight.clone(),
            };
            let destination = if avatar.meadow {
                &mut field
            } else {
                &mut world
            };
            let action = avatar.act(destination, &self.db, &mut cmd, at);
            // A disk or I/O failure may have rolled back the entire transaction.
            // Never let later writes in this batch fall through to autocommit.
            anyhow::ensure!(!tx.is_autocommit(), "launch transaction aborted");
            let Command::Launch { flight } = cmd else {
                unreachable!()
            };
            staged.push(action.map(|applied| (avatar, applied, flight)));
        }
        tx.commit()?;
        Ok((world, field, staged))
    }
    pub fn flush_launches(&mut self, at: i64) {
        if self.launches.is_empty() {
            return;
        }
        let mut shots = std::mem::take(&mut self.launches);
        shots.retain(|q| {
            self.members.get(&q.id).is_some_and(|m| {
                m.generation == q.generation && self.auth.active(&m.token, at) == Some(q.id)
            })
        });
        if shots.is_empty() {
            return;
        }
        let results = match self.stage_launches(&shots, at) {
            Ok((world, field, staged)) => {
                self.field = field;
                self.world = world;
                staged
            }
            Err(_) => {
                eprintln!("firework saves rolled back");
                shots.iter().map(|_| Err("存档失败，请稍后重试")).collect()
            }
        };
        // One public frame per simultaneous volley. Receipts and inventory
        // updates are strictly unicast. Clients ignore their own public shot.
        let mut fired = Vec::with_capacity(shots.len());
        let mut distant = Vec::new();
        let mut slow = Vec::new();
        for (shot, outcome) in shots.into_iter().zip(results) {
            let id = shot.id;
            let Some(m) = self.members.get_mut(&id) else {
                continue;
            };
            let mut result = json!({"type":"result","seq":shot.seq,"at":at});
            match outcome {
                Ok((avatar, applied, flight)) => {
                    m.avatar = avatar;
                    if m.avatar.meadow {
                        distant.push((id, flight))
                    } else {
                        fired.push((id, flight))
                    }
                    if let Some(spent) = applied.spent {
                        result["spent"] = json!(spent);
                    }
                    result["event"] = applied.event;
                }
                Err(error) => result["error"] = json!(error),
            }
            if !m.send(&control(&result)) {
                slow.push(id)
            }
        }
        if let Some((id, _)) = fired.first() {
            let except = (fired.len() == 1).then_some(*id);
            self.broadcast(except, wire::volley(at, &fired));
        }
        self.fire_to_viewers(at, &distant);
        for id in slow {
            self.remove(id, SLOW)
        }
    }
    fn effect(id: u16, at: i64, applied: Applied, result: &mut Value) -> Bytes {
        if let Some(spent) = applied.spent {
            result["spent"] = json!(spent)
        }
        let outgoing = control(&json!({"type":"event","id":id,"event":applied.event,"at":at}));
        result["event"] = applied.event;
        outgoing
    }
    fn decide(
        &mut self,
        id: u16,
        request: Request,
        at: i64,
        result: &mut Value,
    ) -> Decision<Option<Bytes>> {
        match request {
            Request::Ping { .. } => unreachable!(),
            Request::Go { command, .. } => {
                let mut cmd =
                    serde_json::from_value::<Command>(command).map_err(|_| "无效的游戏操作")?;
                if let Command::Sit { key } = &cmd
                    && self
                        .members
                        .values()
                        .any(|p| p.avatar.seat.as_ref() == Some(key))
                {
                    return Err("这个位置已有人坐了");
                }
                let member = self.members.get_mut(&id).unwrap();
                let destination = if member.avatar.meadow {
                    &mut self.field
                } else {
                    &mut self.world
                };
                let applied = member.avatar.act(destination, &self.db, &mut cmd, at)?;
                Ok(Some(Self::effect(id, at, applied, result)))
            }
            Request::Rename { name, .. } => {
                let member = self.members.get_mut(&id).unwrap();
                if !member.rename.allow(at, 5000, 3) {
                    return Err("改名太频繁，请稍后再试");
                }
                let name = name.trim();
                self.db
                    .rename(id, name)
                    .map_err(|_| "昵称不可用，请换一个")?;
                member.avatar.data.name = name.to_owned();
                if let Some(a) = self.auth.users.by_id.get_mut(&id) {
                    a.name = name.to_owned()
                }
                result["name"] = json!(name);
                Ok(Some(control(
                    &json!({"type":"renamed","id":id,"name":name}),
                )))
            }
            Request::Find {
                category, id: item, ..
            } => {
                self.members
                    .get_mut(&id)
                    .unwrap()
                    .avatar
                    .collect(&self.db, category, item)?;
                Ok(None)
            }
        }
    }
    pub fn tick(&mut self, at: i64) {
        if at - self.last_sweep >= 2000 {
            self.last_sweep = at;
            let version = self
                .db
                .sql
                .query_row("PRAGMA data_version", [], |r| r.get::<_, i64>(0));
            match version {
                Ok(v) if v != self.db_version => {
                    if self.refresh(at).is_ok() {
                        self.db_version = v
                    }
                }
                Ok(_) => self.revoke(at),
                Err(_) => {
                    self.db_version = -1;
                    self.auth.users = Accounts::default();
                    self.revoke(at);
                }
            }
            let idle: Vec<_> = self
                .members
                .iter()
                .filter_map(|(&id, m)| (at - m.last_seen > 45_000).then_some(id))
                .collect();
            for id in idle {
                self.remove(id, 4000);
            }
        }
        if self.members.is_empty() {
            return;
        }
        if self.population != self.members.len() {
            self.population = self.members.len();
            let frame = control(&json!({"type":"count","online":self.population}));
            let slow: Vec<_> = self
                .members
                .iter()
                .filter_map(|(&id, m)| (!m.send(&frame)).then_some(id))
                .collect();
            for id in slow {
                self.remove(id, SLOW)
            }
        }
        let full = self.full || at - self.last_full >= 1000;
        self.meadow_tick(at, full);
        let mut snapshot = Snapshot::new(at, full, self.members.len());
        for (&id, m) in &mut self.members {
            if !m.avatar.meadow
                && let Some(p) = m.avatar.pose
            {
                let state = p.quantize(id);
                snapshot.write(state, m.avatar.sent);
                m.avatar.sent = Some(state);
            }
        }
        if full {
            self.last_full = at;
            self.full = false
        }
        if let Some(bytes) = snapshot.finish() {
            self.broadcast(None, bytes)
        }
    }
}
