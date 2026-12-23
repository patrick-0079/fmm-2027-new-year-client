mod meadow;
mod pictures;
pub(crate) mod snow;
use crate::art::Art;
use std::{sync::Arc, time::Instant};
use tokio::sync::{OwnedSemaphorePermit, Semaphore};
pub(crate) const FIRE_RANGE2: f64 = 150.0 * 150.0;
use crate::{
    admin,
    db::{Accounts, Database},
    game::{Applied, Avatar, Command, Decision, World},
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
pub struct Queued {
    pub data: Bytes,
    pub since: Instant,
    _bytes: OwnedSemaphorePermit,
}
pub struct Connection {
    pub id: u16,
    pub generation: u64,
    pub frames: mpsc::Receiver<Queued>,
    pub end: oneshot::Receiver<u16>,
}
struct Member {
    snow: snow::Seat,
    avatar: Avatar,
    near: BTreeMap<u16, wire::State>,
    crossings: Budget,
    generation: u64,
    token: String,
    last_seq: u32,
    last_seen: i64,
    tx: mpsc::Sender<Queued>,
    outbound: Arc<Semaphore>,
    pictures: pictures::Requests,
    requests: Budget,
    close: oneshot::Sender<u16>,
    all: Budget,
    controls: Budget,
    bytes: Budget,
    rename: Budget,
    directory: Budget,
    latency: Option<u16>,
}
impl Member {
    fn send(&self, data: &Bytes) -> bool {
        let Ok(bytes) = self
            .outbound
            .clone()
            .try_acquire_many_owned(data.len() as u32)
        else {
            return false;
        };
        self.tx
            .try_send(Queued {
                data: data.clone(),
                since: Instant::now(),
                _bytes: bytes,
            })
            .is_ok()
    }
}

struct Save {
    id: u16,
    generation: u64,
    seq: u32,
    command: Command,
}
type Staged = Decision<(Avatar, Applied)>;
pub struct Hub {
    snow: snow::Arena,
    saves: Vec<Save>,
    pub db: Database,
    pub auth: Access,
    capacity: usize,
    members: BTreeMap<u16, Member>,
    last_snow: BTreeMap<u16, i64>,
    serial: u64,
    revision: u32,
    delivery: pictures::Delivery,
    world: World,
    field: World,
    seed: u32,
    population: usize,
    directory: Option<(i64, Bytes)>,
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
            saves: Vec::new(),
            snow: snow::Arena::new(),
            auth,
            capacity,
            members: BTreeMap::new(),
            last_snow: BTreeMap::new(),
            serial: 0,
            revision: 0,
            delivery: Default::default(),
            world: World::default(),
            field: World::default(),
            seed: std::env::var("FMM_MEADOW_SEED").map_or(Ok(2027), |n| n.parse())?,
            population: 0,
            directory: None,
            last_full: 0,
            full: true,
            last_sweep: 0,
            db_version,
        })
    }
    pub fn health(&self, delay: u32) {
        let ping = self.members.values().filter_map(|m| m.latency).max();
        crate::diagnostics::event(
            "info",
            "service.health",
            json!({"online":self.members.len(),"capacity":self.capacity,
            "pvp_rooms":self.snow.rooms(),"pending_writes":self.saves.len(),"max_rtt_ms":ping,"peak_loop_delay_ms":delay}),
        )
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
                crate::diagnostics::storage("refresh", None, &e);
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
        if !self.members.contains_key(&id)
            && self.members.len() + self.reserved_for_snow(id, at) >= self.capacity
        {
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
            crate::diagnostics::storage("character", Some(id), &e);
            1011u16
        })?;
        self.remove(id, REPLACED);
        let key = self.resume_snow(id, at);
        self.serial += 1;
        let generation = self.serial;
        let mut avatar = Avatar::new(id, data);
        avatar.snow = self.last_snow.get(&id).copied().unwrap_or_default();
        let mut return_to = None;
        if let Some((k, field, pose)) = self.snow.returns.get(&id).copied()
            && key == Some(k)
            && (!field || avatar.has_bell())
        {
            avatar.pose = Some(pose);
            avatar.meadow = field;
            return_to = Some(json!({"pose":pose,"meadow":field}));
        }
        self.revision = self.revision.checked_add(1).ok_or(SLOW)?;
        avatar.versions = avatar
            .data
            .dress
            .art
            .versions(&Art::default(), [0; 5], self.revision);
        // A full room may repaint, switch items and throw together, even on
        // fast connections. Keep the independent byte and age limits in force.
        let (tx, frames) = mpsc::channel(64.max(3 * self.capacity + 16));
        let (close, end) = oneshot::channel();
        let others: Vec<_> = self
            .members
            .values()
            .filter(|m| key.is_none() && m.snow.key.is_none() && !m.avatar.meadow)
            .map(|m| m.avatar.public())
            .collect();
        let welcome = wire::welcome(
            &json!({"type":"welcome","id":id,"at":at,"name":avatar.data.name,
            "profile":avatar.data.profile(),"first":avatar.data.first,"peers":others,
            "scenes":self.world.scenes.snapshot(),"hanging":self.world.hanging(None),
            "online":self.members.len()+1,"meadowSeed":self.seed,"snow":self.snow.enabled,"inSnow":key.is_some(),"returnTo":return_to,
            "starlight":avatar.data.starlight,"fireReady":avatar.fire_ready(),"dressReady":avatar.dress_ready()}),
            &avatar.data.dress.art,
        );
        let join = control(&json!({"type":"join","peer":avatar.public(),"at":at}));
        let member = Member {
            snow: snow::Seat {
                key,
                ..Default::default()
            },
            avatar,
            near: BTreeMap::new(),
            crossings: Budget::default(),
            generation,
            token,
            last_seq: 0,
            tx,
            outbound: Arc::new(Semaphore::new(512 * 1024)),
            pictures: Default::default(),
            requests: Default::default(),
            close,
            last_seen: at,
            all: Budget::default(),
            controls: Budget::default(),
            bytes: Budget::default(),
            rename: Budget::default(),
            directory: Budget::default(),
            latency: None,
        };
        if !member.send(&welcome) {
            return Err(SLOW);
        }
        self.members.insert(id, member);
        if let Some(k) = key {
            self.snow_start(k, Some(id));
        } else {
            self.broadcast(Some(id), join);
        }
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
            if m.snow.key.is_none() && sees && Some(id) != except && !m.send(&frame) {
                slow.push(id)
            }
        }
        for id in slow {
            self.remove(id, SLOW)
        }
    }
    fn remove(&mut self, id: u16, code: u16) {
        if let Some(m) = self.members.remove(&id) {
            self.last_snow.insert(id, m.avatar.snow);
            let _ = m.close.send(code);
            self.snow_leave(id, m.snow.key, code);
            if m.snow.key.is_none() {
                self.withdraw(id, m.avatar.meadow);
            }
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
    pub fn latency(&mut self, id: u16, ms: u16) {
        if let Some(m) = self.members.get_mut(&id) {
            m.latency = Some(ms)
        }
    }
    // The opt-in list never exports account names, auth data, codes or poses.
    // All readers within one burst share a single encoded frame.
    fn player_list(&mut self, id: u16, at: i64) -> Result<bool, u16> {
        if self
            .directory
            .as_ref()
            .is_none_or(|(time, _)| at - *time >= 250)
        {
            let people = self
                .members
                .iter()
                .map(|(peer, m)| {
                    let (place, status) = m
                        .snow
                        .key
                        .and_then(|k| self.snow.location(k, at))
                        .unwrap_or_else(|| {
                            let state = match m.avatar.pose {
                                _ if m.avatar.seat.is_some() => "休息中",
                                None => "入场中",
                                Some(p) if !p.grounded => "跳跃中",
                                Some(p) if p.crouching => "潜行中",
                                _ if m.snow.busy => "互动中",
                                _ => "游玩中",
                            };
                            (if m.avatar.meadow { "花海" } else { "花园" }, state)
                        });
                    (peer, &m.avatar.data.name, place, status, m.latency)
                })
                .collect::<Vec<_>>();
            self.directory = Some((at, control(&json!({"type":"players","people":people}))));
        }
        self.members
            .get(&id)
            .ok_or(REVOKED)?
            .send(&self.directory.as_ref().unwrap().1)
            .then_some(false)
            .ok_or(SLOW)
    }
    // Caller has just checked this socket's generation, session, account status
    // and revision under the same lock, including for pose and ping frames.
    pub fn binary(&mut self, id: u16, data: &[u8], at: i64) -> Result<bool, u16> {
        let input = wire::payload(data).ok_or(INVALID)?;
        let m = self.members.get_mut(&id).ok_or(REVOKED)?;
        if input[0] == 0x71 {
            self.snow_input(id, input, at)?;
            return Ok(false);
        }
        if input[0] & 0xf8 == 0x40 {
            let pose = Pose::read(input).ok_or(INVALID)?;
            self.place(id, pose, input[0] & 4 != 0, at)?;
            return Ok(false);
        }
        if data.len() > 1024 && !m.bytes.allow(at, 1000, 4) {
            return Err(SLOW);
        }
        let (pose, input) = wire::unbundle(input).ok_or(INVALID)?;
        let (art, input) = if let Some(rest) = input.strip_prefix(&[0x62]) {
            let (art, body) = Art::read(rest, Some(&m.avatar.data.dress.art)).ok_or(INVALID)?;
            (Some(art), body)
        } else {
            (None, input)
        };
        let mut request = wire::parse(input).ok_or(INVALID)?;
        if let Request::Art { wants } = request {
            if pose.is_some() || art.is_some() {
                return Err(INVALID);
            }
            if !m.requests.allow(at, 1000, 16) {
                return Ok(false);
            }
            self.request_art(id, wants, at)?;
            return Ok(false);
        }
        if !m.controls.allow(at, 1000, 32) {
            return Err(SLOW);
        }
        if let Request::Snow { cmd } = request {
            if pose.is_some() || art.is_some() {
                return Err(INVALID);
            }
            self.snow_order(id, cmd, at)?;
            return Ok(false);
        }
        let dressing = matches!(&request,Request::Go{command,..} if command["type"]=="dress");
        if art.is_some() != dressing || (pose.is_some() && !matches!(&request, Request::Go { .. }))
        {
            return Err(INVALID);
        }
        let generation = m.generation;
        let seq = match &request {
            Request::Art { .. } | Request::Snow { .. } => unreachable!(),
            Request::Players {} => {
                if !m.directory.allow(at, 1000, 3) {
                    return Ok(false);
                }
                return self.player_list(id, at);
            }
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
        // Decode exactly once and reject an invalid compound command before it can move the player.
        let mut result = json!({"type":"result","seq":seq,"at":at});
        if m.snow.key.is_some() {
            m.last_seq = seq;
            return self.reply(id, result, Err("请先离开雪场")).map(|()| false);
        }
        let mut parsed = if let Request::Go { command, .. } = &mut request {
            let Ok(mut cmd) = serde_json::from_value::<Command>(command.take()) else {
                m.last_seq = seq;
                return self
                    .reply(id, result, Err("无效的游戏操作"))
                    .map(|()| false);
            };
            if let Command::Dress { dress } = &mut cmd {
                dress.art = art.ok_or(INVALID)?
            }
            Some(cmd)
        } else {
            None
        };
        m.last_seq = seq;
        if let Some((position, meadow)) = pose {
            self.check(id, generation, at)?;
            self.place(id, position, meadow, at)?;
            if !self.members.contains_key(&id) {
                return Err(SLOW);
            }
        }
        if dressing
            || matches!(&parsed, Some(Command::Launch { flight }) if flight.item != "snowball")
        {
            if self.saves.len() >= self.capacity {
                return Err(SLOW);
            }
            self.saves.push(Save {
                id,
                generation,
                seq,
                command: parsed.take().ok_or(INVALID)?,
            });
            return Ok(true);
        }
        let response = self.decide(id, request, parsed, at, &mut result);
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
            Err(message) => {
                crate::diagnostics::limited(
                    "action.rejected",
                    || json!({"player":id,"conn":self.members.get(&id).map(|m|m.generation),"reason":message}),
                );
                result["error"] = json!(message)
            }
        }
        self.members
            .get(&id)
            .is_some_and(|p| p.send(&control(&result)))
            .then_some(())
            .ok_or(SLOW)
    }
    // Each connection can enqueue at most one action before waiting for a flush.
    // Stage durable actions against private copies. A failed commit must expose
    // no cooldowns, outfits, props or effects from failed writes.
    fn stage_saves(&self, saves: &mut [Save], at: i64) -> Result<(World, World, Vec<Staged>)> {
        let mut world = self.world.clone();
        let mut field = self.field.clone();
        let mut staged = Vec::with_capacity(saves.len());
        let mut revision = self.revision;
        let tx = self.db.sql.unchecked_transaction()?;
        for save in saves {
            let mut avatar = self.members[&save.id].avatar.clone();
            let destination = if avatar.meadow {
                &mut field
            } else {
                &mut world
            };
            let action = avatar.act(destination, &self.db, &mut save.command, at);
            // An I/O error may have rolled back the entire transaction. Never
            // let subsequent writes fall through to autocommit.
            anyhow::ensure!(!tx.is_autocommit(), "save transaction aborted");
            if action.is_ok() && matches!(save.command, Command::Dress { .. }) {
                revision = revision
                    .checked_add(1)
                    .ok_or_else(|| anyhow::anyhow!("texture versions exhausted"))?;
                let old = &self.members[&save.id].avatar;
                avatar.versions =
                    avatar
                        .data
                        .dress
                        .art
                        .versions(&old.data.dress.art, old.versions, revision);
            }
            staged.push(action.map(|applied| (avatar, applied)));
        }
        tx.commit()?;
        Ok((world, field, staged))
    }
    pub fn flush_saves(&mut self, at: i64) {
        if self.saves.is_empty() {
            return;
        }
        let mut saves = std::mem::take(&mut self.saves);
        saves.retain(|q| {
            self.members.get(&q.id).is_some_and(|m| {
                m.generation == q.generation && self.auth.active(&m.token, at) == Some(q.id)
            })
        });
        if saves.is_empty() {
            return;
        }
        let results = match self.stage_saves(&mut saves, at) {
            Ok((world, field, staged)) => {
                self.field = field;
                self.world = world;
                staged
            }
            Err(e) => {
                crate::diagnostics::storage("rollback", None, &e);
                saves.iter().map(|_| Err("存档失败，请稍后重试")).collect()
            }
        };
        // Install every committed avatar before public broadcasts, which can
        // evict slow readers. Receipts go only to the owner.
        let mut fired = Vec::new();
        let mut distant = Vec::new();
        let mut outfits = Vec::new();
        let mut slow = Vec::new();
        for (save, outcome) in saves.into_iter().zip(results) {
            let id = save.id;
            let m = self.members.get_mut(&id).unwrap();
            let mut result = json!({"type":"result","seq":save.seq,"at":at});
            let dressing = matches!(save.command, Command::Dress { .. });
            match outcome {
                Ok((avatar, applied)) => {
                    let old = &m.avatar.data.dress;
                    let new = &avatar.data.dress;
                    let paint_only = dressing
                        && old.badge == new.badge
                        && old.form == new.form
                        && old.look == new.look;
                    m.avatar = avatar;
                    result["event"] = applied.event;
                    match save.command {
                        Command::Dress { .. } => {
                            self.revision += 1;
                            // Viewers already have the same model, dyes and layout. A
                            // revision vector also handles clearing all five paintings.
                            let update = if paint_only {
                                json!({"type":"pattern","id":id,"at":at,"art":m.avatar.versions})
                            } else {
                                json!({"type":"event","id":id,"at":at,"event":result["event"],"art":m.avatar.versions})
                            };
                            outfits.push((id, control(&update)));
                        }
                        Command::Launch { flight } => {
                            if m.avatar.meadow {
                                distant.push((id, flight))
                            } else {
                                fired.push((id, flight))
                            }
                        }
                        _ => unreachable!(),
                    }
                }
                Err(error) => {
                    crate::diagnostics::limited(
                        if dressing {
                            "dress.rejected"
                        } else {
                            "fire.rejected"
                        },
                        || json!({"player":id,"conn":m.generation,"reason":error}),
                    );
                    result["error"] = json!(error)
                }
            }
            if dressing {
                result["dressReady"] = json!(m.avatar.dress_ready());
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
        for (actor, frame) in outfits {
            if self.members.contains_key(&actor) {
                self.broadcast(Some(actor), frame);
            }
        }
        for id in slow {
            self.remove(id, SLOW)
        }
    }
    fn effect(id: u16, at: i64, applied: Applied, result: &mut Value) -> Bytes {
        let outgoing = control(&json!({"type":"event","id":id,"event":applied.event,"at":at}));
        result["event"] = applied.event;
        outgoing
    }
    fn decide(
        &mut self,
        id: u16,
        request: Request,
        parsed: Option<Command>,
        at: i64,
        result: &mut Value,
    ) -> Decision<Option<Bytes>> {
        match request {
            Request::Players {}
            | Request::Ping { .. }
            | Request::Art { .. }
            | Request::Snow { .. } => unreachable!(),
            Request::Go { .. } => {
                let mut cmd = parsed.ok_or("无效的游戏操作")?;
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
                if let Command::Launch { flight } = cmd {
                    debug_assert_eq!(flight.item, "snowball");
                    result["event"] = applied.event;
                    return Ok(Some(wire::volley(at, &[(id, flight)])));
                }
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
                    .inspect_err(|e| {
                        if e.is::<rusqlite::Error>() {
                            crate::diagnostics::storage("rename", Some(id), e)
                        }
                    })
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
                Err(e) => {
                    crate::diagnostics::storage("db_version", None, &e.into());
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
            if m.snow.key.is_none()
                && !m.avatar.meadow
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
