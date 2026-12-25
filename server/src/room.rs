pub(crate) mod arcade;
mod doudizhu;
pub(crate) mod invites;
mod mahjong;
mod property;
pub(crate) mod tables;
use tables::Kind::{Doudizhu, Mahjong, Property};
#[derive(serde::Serialize, serde::Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Difficulty {
    Easy,
    #[default]
    Normal,
    Hard,
}
mod actors;
mod cache;
mod meadow;
mod pictures;
mod progress;
mod protection;
mod recovery;
mod saves;
pub(crate) mod snow;
use crate::art::Art;
use crate::metrics::{Count, Time};
use std::{sync::Arc, time::Instant};
use tokio::sync::{OwnedSemaphorePermit, Semaphore};
pub(crate) const FIRE_RANGE2: f64 = 150.0 * 150.0;
use crate::{
    auth,
    db::{Character, Database},
    game::{Applied, Avatar, Command, Decision, World},
    session::{Access, Budget, Fault},
    store::{Discovery, Operation, Reply, Writer},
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
enum Arrival {
    Map,
    Snow,
    Table(tables::Kind),
}
pub struct Queued {
    pub data: Bytes,
    pub since: Instant,
    pub checkpoint: u64,
    _bytes: OwnedSemaphorePermit,
}
pub struct Connection {
    pub permit: crate::session::Permit,
    pub id: u16,
    pub generation: u64,
    pub frames: mpsc::Receiver<Queued>,
    pub end: oneshot::Receiver<u16>,
}
struct Member {
    watch: Option<invites::Game>,
    arcade: Budget,
    browse: Budget,
    last_browse: Option<(invites::Game, i64)>,
    last_listing: Option<(u64, u32)>,
    offers: invites::Preferences,
    table: tables::Seat,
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
    fn in_world(&self) -> bool {
        self.table.key.is_none() && self.snow.key.is_none()
    }
    fn send(&self, data: &Bytes) -> bool {
        let Ok(bytes) = self
            .outbound
            .clone()
            .try_acquire_many_owned(data.len() as u32)
        else {
            Count::SendOverflow.hit();
            return false;
        };
        Count::SendQueuePeak.peak(self.tx.max_capacity() - self.tx.capacity() + 1);
        Count::SendBytesPeak
            .peak((512 * 1024usize).saturating_sub(self.outbound.available_permits()));
        let ok = self
            .tx
            .try_send(Queued {
                data: data.clone(),
                since: Instant::now(),
                checkpoint: if self.in_world() {
                    0
                } else {
                    crate::archive::barrier(self.table.key, self.snow.key)
                },
                _bytes: bytes,
            })
            .is_ok();
        if ok {
            Count::Frames.hit()
        } else {
            Count::SendOverflow.hit()
        }
        ok
    }
}

struct Shot {
    id: u16,
    generation: u64,
    seq: u32,
    command: Command,
}
pub enum Pending {
    Done,
    Clock(Bytes),
    Volley,
    TownSnow,
    Write(Operation),
}
struct Joining {
    serial: u64,
    overlay: Vec<Discovery>,
}
pub struct Hub {
    arcade: arcade::Arcade,
    protection: protection::Status,
    recovery: recovery::Book,
    actors: actors::Registry,
    offers: invites::Book,
    tables: tables::Tables,
    snow: snow::Arena,
    shots: Vec<Shot>,
    pub setup: Arc<auth::Setup>,
    pub store: Writer,
    pub stopping: bool,
    boot: u64,
    started: i64,
    joining: BTreeMap<u16, Joining>,
    progress: progress::Book,
    pub auth: Access,
    capacity: usize,
    members: BTreeMap<u16, Member>,
    cooldowns: BTreeMap<u16, [i64; 3]>,
    last_place: BTreeMap<u16, (i64, bool, Pose, i64)>,
    serial: u64,
    revision: u32,
    hall: cache::Hall,
    delivery: pictures::Delivery,
    world: World,
    field: World,
    seed: u32,
    population: usize,
    directory: Option<(i64, Bytes)>,
    last_full: i64,
    full: bool,
    last_sweep: i64,
    next_retry: i64,
}
impl Hub {
    pub fn new(db: Database, capacity: usize) -> Result<Self> {
        let setup = db.setup.clone();
        let (store, users, fence) = Writer::start(db)?;
        let auth = Access::new(users, fence);
        Ok(Self {
            setup,
            store,
            stopping: false,
            boot: rand::random(),
            started: crate::now(),
            joining: BTreeMap::new(),
            progress: Default::default(),
            shots: Vec::new(),
            arcade: arcade::Arcade::new()?,
            protection: Default::default(),
            recovery: Default::default(),
            actors: actors::Registry::new()?,
            snow: snow::Arena::new(),
            offers: invites::Book::default(),
            tables: tables::Tables::new(),
            auth,
            capacity,
            members: BTreeMap::new(),
            cooldowns: BTreeMap::new(),
            last_place: BTreeMap::new(),
            serial: 0,
            revision: 0,
            hall: Default::default(),
            delivery: Default::default(),
            world: World::default(),
            field: World::default(),
            seed: std::env::var("FMM_MEADOW_SEED").map_or(Ok(2027), |n| n.parse())?,
            population: 0,
            directory: None,
            last_full: 0,
            full: true,
            last_sweep: 0,
            next_retry: 0,
        })
    }
    pub fn gauges(&self) -> Value {
        let watchers = self.members.values().filter(|m| m.watch.is_some()).count();
        let world = self.members.values().filter(|m| m.in_world()).count();
        let queued: usize = self
            .members
            .values()
            .map(|m| m.tx.max_capacity() - m.tx.capacity())
            .sum();
        let slow_bytes: usize = self
            .members
            .values()
            .map(|m| (512 * 1024usize).saturating_sub(m.outbound.available_permits()))
            .sum();
        let lagging = self
            .members
            .values()
            .filter(|m| {
                m.tx.capacity() * 2 < m.tx.max_capacity()
                    || m.outbound.available_permits() < 256 * 1024
            })
            .count();
        json!({"online":self.members.len(),"world":world,"viewers":watchers,"slow":lagging,"rooms":self.room_stats(),"newYearMs":arcade::MIDNIGHT-crate::now(),"arcadePaused":self.arcade.paused(),
            "bots":self.snow.robots()+self.tables.robots(),"snow":self.snow.rooms(),
            "mahjong":self.tables.rooms(Mahjong),"doudizhu":self.tables.rooms(Doudizhu),
            "property":self.tables.rooms(Property),"pending":self.store.depth(),"dirty":self.progress.len(),"oldestMs":self.progress.age(crate::now()),"cooldowns":self.cooldowns.len(),
            "artBytes":self.delivery.bytes(),"hallBytes":self.hall.bytes(),"actors":self.actors.len(),"actorDepth":self.actors.depth(),"outQueue":queued,"outBytes":slow_bytes})
    }
    pub fn health(&self, delay: u32) {
        let ping = self.members.values().filter_map(|m| m.latency).max();
        crate::diagnostics::event(
            "info",
            "service.health",
            json!({"online":self.members.len(),"capacity":self.capacity,
            "pvp_rooms":self.snow.rooms(),"mahjong_rooms":self.tables.rooms(Mahjong),"doudizhu_rooms":self.tables.rooms(Doudizhu),"property_rooms":self.tables.rooms(Property),"pending_writes":self.store.depth(),"dirty":self.progress.len(),"max_rtt_ms":ping,"peak_loop_delay_ms":delay}),
        )
    }
    pub fn refresh(&mut self, at: i64) {
        if let Some(users) = self.store.refresh() {
            self.auth.users = users;
            self.revoke(at);
        }
    }
    pub fn revoke(&mut self, at: i64) {
        self.auth.sweep(at);
        let stale: Vec<_> = self
            .members
            .iter()
            .filter_map(|(&id, m)| (self.auth.retained(&m.token, at) != Some(id)).then_some(id))
            .collect();
        for id in stale {
            self.remove(id, REVOKED);
        }
    }
    pub fn available(&self, token: &str, at: i64) -> Result<u16, Fault> {
        if self.store.uncertain() || self.store.pressure() >= 4 {
            return Err(Fault::Temporary);
        }
        if self.stopping {
            return Err(Fault::Temporary);
        }
        let id = self.auth.active(token, at).ok_or(Fault::Unauthorized)?;
        if !self.members.contains_key(&id)
            && !self.recovery.occupies(id, at)
            && !self.auth.returning(token, at)
            && crate::reliability::login_level() >= 5
            && !self.tables.reserved(id)
            && !self.snow.returns.contains_key(&id)
        {
            return Err(Fault::Temporary);
        }
        if !self.members.contains_key(&id)
            && self.members.len() + self.reserved_for_snow(id, at) + self.recovery.reserved(id, at)
                >= self.capacity
        {
            return Err(Fault::Busy);
        }
        Ok(id)
    }
    // FIFO loading makes all earlier accepted saves visible. A new admission
    // supersedes a previous one without letting the old receipt evict it.
    pub fn begin_join(
        &mut self,
        token: &str,
        at: i64,
    ) -> Result<(u16, u64, Reply<Character>), u16> {
        self.refresh(at);
        let id = self.available(token, at).map_err(|f| {
            if matches!(f, Fault::Temporary) {
                1013
            } else if matches!(f, Fault::Busy) {
                FULL
            } else {
                REVOKED
            }
        })?;
        self.serial = self.serial.checked_add(1).ok_or(SLOW)?;
        let serial = self.serial;
        let reply = self
            .store
            .load(self.auth.users.by_id[&id].id)
            .map_err(|_| 1013u16)?;
        self.joining.insert(
            id,
            Joining {
                serial,
                overlay: self.progress.for_user(id),
            },
        );
        Ok((id, serial, reply))
    }
    pub fn finish_join(
        &mut self,
        token: String,
        id: u16,
        generation: u64,
        loaded: Result<Character>,
        at: i64,
    ) -> Result<Connection, u16> {
        if self.joining.get(&id).is_none_or(|r| r.serial != generation) {
            return Err(REPLACED);
        }
        let reservation = self.joining.remove(&id).ok_or(REPLACED)?;
        self.refresh(at);
        self.available(&token, at).map_err(|f| {
            if matches!(f, Fault::Temporary) {
                1013
            } else if matches!(f, Fault::Busy) {
                FULL
            } else {
                REVOKED
            }
        })?;
        let mut data = loaded.map_err(|e| {
            crate::diagnostics::storage("character", Some(id), &e);
            1011u16
        })?;
        let pending = self.progress.restore(id, &mut data, reservation.overlay);
        if let Some(a) = self.auth.users.by_id.get_mut(&id) {
            a.name = data.name.clone();
        }
        if self.store.uncertain() {
            return Err(1013);
        }
        self.arcade_pulse(at);
        self.remove(id, REPLACED);
        self.claim_recovery(id, data.epoch, at);
        let key = self.resume_snow(id, self.arcade.clock(at));
        let table = self.tables.resume(id).filter(|_| key.is_none());
        let mut avatar = Avatar::new(id, data);
        avatar.restore_cooldowns(self.started, self.cooldowns.remove(&id).unwrap_or_default());
        // Restoring a coordinate never resurrects an abandoned match.
        // Let the ordinary map-transition validation handle outdoor movement.
        let mut return_to = self
            .last_place
            .remove(&id)
            .filter(|(until, field, _, epoch)| {
                avatar.data.epoch == *epoch && at < *until && (!field || avatar.has_bell())
            })
            .map(|(_, field, pose, _)| json!({"pose":pose,"meadow":field}));
        if let Some((_, _, Some((field, pose)))) = table
            && (!field || avatar.has_bell())
        {
            avatar.pose = Some(pose);
            avatar.meadow = field;
            return_to = Some(json!({"pose":pose,"meadow":field}));
        }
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
            .filter(|m| key.is_none() && table.is_none() && m.in_world() && !m.avatar.meadow)
            .map(|m| m.avatar.public())
            .collect();
        let welcome = wire::welcome(
            &json!({"type":"welcome","id":id,"at":at,"name":avatar.data.name,
            "epoch":avatar.data.epoch,"pending":pending,"profile":avatar.data.profile(),"first":avatar.data.first,"peers":others,
            "scenes":self.world.scenes.snapshot(),"hanging":self.world.hanging(None),
            "online":self.members.len()+1,"meadowSeed":self.seed,"snow":self.snow.enabled,"inSnow":key.is_some(),"returnTo":return_to,
            "service":self.client_limits(),"roomInvites":true,"property":self.tables.enabled(Property),"inProperty":matches!(table,Some((_,Property,_))),
            "mahjong":self.tables.enabled(Mahjong),"inMahjong":matches!(table,Some((_,Mahjong,_))),
            "doudizhu":self.tables.enabled(Doudizhu),"inDoudizhu":matches!(table,Some((_,Doudizhu,_))),
            "starlight":avatar.data.starlight,"fireReady":avatar.fire_ready(),"dressReady":avatar.dress_ready()}),
            &avatar.data.dress.art,
        );
        let join = control(&json!({"type":"join","peer":avatar.public(),"at":at}));
        let member = Member {
            watch: None,
            arcade: Budget::default(),
            browse: Budget::default(),
            last_browse: None,
            last_listing: None,
            offers: invites::Preferences::default(),
            table: tables::Seat::default(),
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
        self.save_position(id, true);
        if let Some(k) = key {
            self.snow_start(k, Some(id));
        } else if let Some((k, _, _)) = table {
            self.table_restore(id, k, at);
        } else {
            self.broadcast(Some(id), join);
        }
        self.full = true;
        self.recovered(id, at);
        self.notify_break(id);
        Ok(Connection {
            permit: self
                .auth
                .permit(&self.members.get(&id).ok_or(REVOKED)?.token)
                .ok_or(REVOKED)?,
            id,
            generation,
            frames,
            end,
        })
    }
    fn broadcast(&mut self, except: Option<u16>, frame: Bytes) {
        let _time = Time::Broadcast.span();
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
            if m.in_world() && sees && Some(id) != except && !m.send(&frame) {
                slow.push(id)
            }
        }
        for id in slow {
            self.remove(id, SLOW)
        }
    }
    fn remove(&mut self, id: u16, code: u16) {
        if let Some(m) = self.members.remove(&id) {
            if !matches!(code, REVOKED | INVALID | REPLACED) {
                self.auth.disconnected(&m.token, crate::now());
            }
            crate::archive::forget((crate::archive::WORLD, id.into()));
            self.delivery.forget(id);
            if !m.in_world()
                && let Some(p) = m.avatar.pose
            {
                self.last_place.insert(
                    id,
                    (
                        crate::now() + 120_000,
                        m.avatar.meadow,
                        p,
                        m.avatar.data.epoch,
                    ),
                );
            }
            self.directory = None;
            let ready = m.avatar.base_deadlines();
            if ready.into_iter().max().unwrap_or(0).saturating_add(120_000) > crate::now() {
                self.cooldowns.insert(id, ready);
            }
            if self.progress.len() > 0 {
                self.progress.force()
            }
            let _ = m.close.send(code);
            self.cancel_room_invites(id);
            if let Some(game) = m.watch {
                if let Some(key) = m.snow.key.or(m.table.key) {
                    self.hall.leave(game, key, id);
                }
                self.directory = None;
                return;
            }
            self.snow_leave(id, m.snow.key, code);
            if let Some(k) = m.table.key {
                if code == REPLACED {
                    self.table_replace(id, k)
                } else {
                    self.table_disconnect(id, k, code == INVALID || code == REVOKED, crate::now());
                }
            } else if m.snow.key.is_none() {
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
        if self.stopping {
            return Err(1001);
        }
        let m = self
            .members
            .get_mut(&id)
            .filter(|m| m.generation == generation)
            .ok_or(REPLACED)?;
        if self.store.uncertain() {
            return Err(1013);
        }
        if self.auth.active(&m.token, at) != Some(id) {
            return Err(REVOKED);
        }
        if !m.all.allow(at, 1000, 72) {
            return Err(SLOW);
        }
        m.last_seen = at;
        Ok(())
    }
    pub fn resume_transport(&mut self, id: u16, generation: u64, ignored: bool) -> bool {
        let at = crate::now();
        self.refresh(at);
        let Some(m) = self.members.get(&id) else {
            return false;
        };
        if self.stopping || m.generation != generation || self.auth.active(&m.token, at) != Some(id)
        {
            return false;
        }
        if ignored {
            Count::WsFrozen.hit();
            self.full = true;
            if !m.send(&control(
                &json!({"type":"service","reset":true,"processed":m.last_seq,"at":at,
           "limits":self.client_limits(),"retryMs":500}),
            )) {
                return false;
            }
        }
        true
    }
    pub fn latency(&mut self, id: u16, ms: u16) {
        if let Some(m) = self.members.get_mut(&id) {
            m.latency = Some(ms)
        }
    }
    // The opt-in list never exports account names, auth data, codes or poses.
    // All readers within one burst share a single encoded frame.
    fn player_list(&mut self, id: u16, at: i64) -> Result<Pending, u16> {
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
                        .or_else(|| m.table.key.and_then(|k| self.tables.location(k)))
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
                    (
                        peer,
                        &m.avatar.data.name,
                        place,
                        if m.watch.is_some() {
                            "观战中"
                        } else if self.arcade.paused() && !m.in_world() {
                            "暂停中"
                        } else {
                            status
                        },
                        m.latency,
                    )
                })
                .collect::<Vec<_>>();
            self.directory = Some((at, control(&json!({"type":"players","people":people}))));
        }
        self.members
            .get(&id)
            .ok_or(REVOKED)?
            .send(&self.directory.as_ref().unwrap().1)
            .then_some(Pending::Done)
            .ok_or(SLOW)
    }
    // Caller has just checked this socket's generation, session, account status
    // and revision under the same lock, including for pose and ping frames.
    pub fn binary(
        &mut self,
        id: u16,
        data: &[u8],
        at: i64,
        welcomed: bool,
    ) -> Result<Pending, u16> {
        self.arcade_pulse(at);
        let input = wire::payload(data).ok_or(INVALID)?;
        let m = self.members.get_mut(&id).ok_or(REVOKED)?;
        if input[0] == 0x71 {
            if !self.arcade.paused() && m.watch.is_none() {
                self.snow_input(id, input, at)?;
            }
            return Ok(Pending::Done);
        }
        if input[0] & 0xf8 == 0x40 {
            let pose = Pose::read(input).ok_or(INVALID)?;
            self.place(id, pose, input[0] & 4 != 0, at)?;
            return Ok(Pending::Done);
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
                return Ok(Pending::Done);
            }
            self.request_art(id, wants, at)?;
            return Ok(Pending::Done);
        }
        if !m.controls.allow(at, 1000, 32) {
            return Err(SLOW);
        }
        let audience = m.watch.is_some();
        match request {
            Request::Arcade { .. }
            | Request::Mahjong { .. }
            | Request::Property { .. }
            | Request::Doudizhu { .. }
            | Request::Snow { .. }
            | Request::RoomInvite { .. }
                if pose.is_some() || art.is_some() =>
            {
                return Err(INVALID);
            }
            Request::Arcade { cmd } => {
                return self.arcade_order(id, cmd, at).map(|()| Pending::Done);
            }
            Request::Mahjong { .. }
            | Request::Doudizhu { .. }
            | Request::Property { .. }
            | Request::Snow { .. }
            | Request::RoomInvite { .. }
                if audience =>
            {
                return Ok(Pending::Done);
            }
            Request::Snow {
                cmd: snow::Order::Ready { key },
            } if self.arcade.paused() => {
                return self
                    .snow_order(id, snow::Order::Ready { key }, self.arcade.clock(at))
                    .map(|()| Pending::Done);
            }
            Request::Snow {
                cmd: snow::Order::Options { .. },
            }
            | Request::RoomInvite {
                cmd: invites::Order::Presence { .. },
            } if self.arcade.paused() => return Ok(Pending::Done),
            Request::Mahjong { .. }
            | Request::Doudizhu { .. }
            | Request::Property { .. }
            | Request::Snow { .. }
            | Request::RoomInvite { .. }
                if self.arcade.paused() =>
            {
                self.notify_break(id);
                return Ok(Pending::Done);
            }
            Request::Mahjong { cmd } => {
                return self
                    .table_order(id, Mahjong, cmd, at)
                    .map(|()| Pending::Done);
            }
            Request::Property { cmd } => {
                return self
                    .table_order(id, Property, cmd, at)
                    .map(|()| Pending::Done);
            }
            Request::Doudizhu { cmd } => {
                return self
                    .table_order(id, Doudizhu, cmd, at)
                    .map(|()| Pending::Done);
            }
            Request::Snow { cmd } => return self.snow_order(id, cmd, at).map(|()| Pending::Done),
            Request::RoomInvite { cmd } => {
                return self.invite_order(id, cmd, at).map(|()| Pending::Done);
            }
            _ => {}
        }
        let dressing = matches!(&request,Request::Go{command,..} if command["type"]=="dress");
        if art.is_some() != dressing || (pose.is_some() && !matches!(&request, Request::Go { .. }))
        {
            return Err(INVALID);
        }
        let generation = m.generation;
        let seq = match &request {
            Request::Art { .. }
            | Request::Arcade { .. }
            | Request::RoomInvite { .. }
            | Request::Snow { .. }
            | Request::Mahjong { .. }
            | Request::Property { .. }
            | Request::Doudizhu { .. } => unreachable!(),
            Request::Players {} => {
                if !m.directory.allow(at, 1000, 3) {
                    return Ok(Pending::Done);
                }
                return self.player_list(id, at);
            }
            Request::Ping { ts } => {
                let pong = wire::pong(*ts, at);
                if welcomed {
                    return Ok(Pending::Clock(pong));
                }
                // A client that sent early must still receive Welcome first.
                return m.send(&pong).then_some(Pending::Done).ok_or(SLOW);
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
        if m.table.key.is_some() {
            m.last_seq = seq;
            return self
                .reply(id, result, Err("请先离开牌桌"))
                .map(|()| Pending::Done);
        }
        if m.snow.key.is_some() {
            m.last_seq = seq;
            return self
                .reply(id, result, Err("请先离开雪场"))
                .map(|()| Pending::Done);
        }
        let mut parsed = if let Request::Go { command, .. } = &mut request {
            let Ok(mut cmd) = serde_json::from_value::<Command>(command.take()) else {
                m.last_seq = seq;
                return self
                    .reply(id, result, Err("无效的游戏操作"))
                    .map(|()| Pending::Done);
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
        if dressing || matches!(request, Request::Rename { .. } | Request::Find { .. }) {
            if self.joining.contains_key(&id) {
                return self
                    .reply(id, result, Err("正在恢复角色，请稍后重试"))
                    .map(|()| Pending::Done);
            }
            return self.request_save(id, request, parsed, at, result);
        }
        // Town snowballs share a fanout when multiple senders are runnable.
        // Meadow snowballs stay on the 60/75 m peer path, distinct from the
        // longer 150 m fireworks radius. Arena inputs never enter this code.
        if let Some(Command::Launch { flight }) = &parsed
            && (flight.item != "snowball" || !self.members[&id].avatar.meadow)
        {
            let pending = if flight.item == "snowball" {
                Pending::TownSnow
            } else {
                Pending::Volley
            };
            if self.shots.len() >= self.capacity {
                return Err(SLOW);
            }
            self.shots.push(Shot {
                id,
                generation,
                seq,
                command: parsed.take().ok_or(INVALID)?,
            });
            return Ok(pending);
        }
        let response = self.decide(id, request, parsed, at, &mut result);
        self.reply(id, result, response).map(|()| Pending::Done)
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
    // Group simultaneous launches into one fanout without blocking on SQLite.
    // Each member has at most one queued shot and is checked again here.
    pub fn flush_shots(&mut self, at: i64) {
        if self.shots.is_empty() {
            return;
        }
        let mut fired = Vec::new();
        let mut distant = Vec::new();
        let mut slow = Vec::new();
        for mut shot in self.shots.drain(..) {
            let id = shot.id;
            let Some(m) = self.members.get_mut(&id).filter(|m| {
                m.generation == shot.generation && self.auth.active(&m.token, at) == Some(id)
            }) else {
                continue;
            };
            let mut result = json!({"type":"result","seq":shot.seq,"at":at});
            let dest = if m.avatar.meadow {
                &mut self.field
            } else {
                &mut self.world
            };
            let outcome = if m.in_world() {
                m.avatar.act(dest, &mut shot.command, at)
            } else {
                Err("请先回到小镇")
            };
            match outcome {
                Ok(applied) => {
                    result["event"] = applied.event;
                    let Command::Launch { flight } = shot.command else {
                        unreachable!()
                    };
                    if flight.item == "snowball" {
                        Count::TownSnowballs.hit()
                    } else {
                        Count::Launches.hit()
                    }
                    if m.avatar.meadow {
                        distant.push((id, flight))
                    } else {
                        fired.push((id, flight))
                    }
                }
                Err(error) => {
                    crate::diagnostics::limited(
                        "fire.rejected",
                        || json!({"player":id,"conn":m.generation,"reason":error}),
                    );
                    result["error"] = json!(error)
                }
            }
            if !m.send(&control(&result)) {
                slow.push(id)
            }
        }
        if let Some((id, _)) = fired.first() {
            self.broadcast((fired.len() == 1).then_some(*id), wire::volley(at, &fired));
        }
        self.fire_to_viewers(at, &distant);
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
            | Request::Arcade { .. }
            | Request::RoomInvite { .. }
            | Request::Snow { .. }
            | Request::Mahjong { .. }
            | Request::Property { .. }
            | Request::Doudizhu { .. } => unreachable!(),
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
                let applied = member.avatar.act(destination, &mut cmd, at)?;
                if let Command::Launch { flight } = cmd {
                    debug_assert_eq!(flight.item, "snowball");
                    result["event"] = applied.event;
                    return Ok(Some(wire::volley(at, &[(id, flight)])));
                }
                Ok(Some(Self::effect(id, at, applied, result)))
            }
            Request::Rename { .. } | Request::Find { .. } => unreachable!(),
        }
    }
    pub fn tick(&mut self, at: i64) {
        self.refresh(at);
        self.write_back(at);
        if self.store.uncertain() {
            self.hold_authorization(at);
            if at >= self.next_retry {
                self.next_retry = at + 250;
                self.store.audit();
            }
            return;
        }
        if self.stopping {
            return;
        }
        self.recovery_tick(at);
        self.protection_tick(at);
        self.arcade_pulse(at);
        if !self.arcade.paused() {
            if !self.actors_enabled() {
                self.table_tick(at);
            }
            self.invite_tick(at);
        }
        if at - self.last_sweep >= 2000 {
            self.last_sweep = at;
            self.last_place.retain(|_, v| v.0 > at);
            self.cooldowns
                .retain(|_, ready| ready.iter().any(|&v| v.saturating_add(120_000) > at));
            self.store.audit();
            self.revoke(at);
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
        let mut present = 0u64;
        for (&id, m) in &mut self.members {
            if m.in_world()
                && !m.avatar.meadow
                && let Some(p) = m.avatar.pose
            {
                present += 1;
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
            Count::SnapshotBytes.add(bytes.len() as u64);
            Count::SnapshotPeers.add(present.saturating_sub(1) * present);
            self.broadcast(None, bytes)
        }
    }
}
