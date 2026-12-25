//! A room has one FIFO consumer. During an ordinary game step the task
//! takes exclusive ownership of the live match, computes without the hub
//! lock, then parks it in the coordinator for the next admission barrier.
//! No world or room clone, no per-room OS thread and no lock across I/O.
//!
//! Membership, auth replacement, teardown and holiday transitions use the
//! exclusive side of the async gate. Jobs hold its shared side from enqueue
//! through publication, even if a websocket disappears before reading its
//! receipt. Hence a late completion cannot join a new incarnation of a room.
use super::{Hub, INVALID, REVOKED, SLOW, invites::Game, snow, tables};
use crate::{
    http::App,
    metrics::{Count, Loop, Time},
    now,
    wire::{self, Request},
};
use std::{
    collections::{BTreeMap, BTreeSet},
    sync::Arc,
    time::Instant,
};
use tokio::sync::{OwnedRwLockReadGuard, OwnedRwLockWriteGuard, mpsc, oneshot};

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub(super) enum Room {
    Table(u32),
    Rink(u32),
}
enum Action {
    Advance,
    Table(u16, tables::Kind, tables::Order),
    Motion(u16, snow::Motion),
}
struct Job {
    app: App,
    instance: u64,
    step: u64,
    at: i64,
    queued: Instant,
    actor: Option<(u16, u64)>,
    action: Action,
    _permit: Arc<OwnedRwLockReadGuard<()>>,
    ack: oneshot::Sender<Result<(), u16>>,
}
struct Inbox {
    instance: u64,
    seq: u64,
    tx: mpsc::Sender<Job>,
}
const BOUND: usize = 32; // at most ten participants + one scheduled clock per room
type Completion = oneshot::Receiver<Result<(), u16>>;
pub(super) struct Registry {
    pub enabled: bool,
    next: u64,
    inboxes: BTreeMap<Room, Inbox>,
    pub slow: BTreeSet<u16>,
    pub effects: snow::Effects,
}
impl Registry {
    pub(super) fn new() -> anyhow::Result<Self> {
        let value = std::env::var("FMM_ROOM_ACTORS").unwrap_or_else(|_| "0".into());
        anyhow::ensure!(
            matches!(value.as_str(), "0" | "1"),
            "FMM_ROOM_ACTORS 只能取 0 或 1"
        );
        Ok(Self {
            // A detached actor cannot outlive a multi-room recovery barrier.
            // Retain the historical experiment for reproducibility only.
            enabled: value == "1" && !crate::reliability::settings().checkpoint,
            next: 0,
            inboxes: BTreeMap::new(),
            slow: BTreeSet::new(),
            effects: Default::default(),
        })
    }
    pub(super) fn len(&self) -> usize {
        self.inboxes.len()
    }
    pub(super) fn depth(&self) -> usize {
        self.inboxes
            .values()
            .map(|slot| BOUND - slot.tx.capacity())
            .sum()
    }
    pub(super) fn retire(&mut self, game: Game, key: u32) {
        let room = if game == Game::Snow {
            Room::Rink(key)
        } else {
            Room::Table(key)
        };
        if let Some(inbox) = self.inboxes.remove(&room) {
            debug_assert_eq!(inbox.tx.capacity(), BOUND);
        }
    }
    fn enqueue(
        &mut self,
        room: Room,
        action: Action,
        at: i64,
        app: &App,
        actor: Option<(u16, u64)>,
        permit: Arc<OwnedRwLockReadGuard<()>>,
    ) -> Result<Completion, u16> {
        let inbox = self.inboxes.entry(room).or_insert_with(|| {
            self.next += 1;
            let (tx, rx) = mpsc::channel(BOUND);
            tokio::spawn(consume(room, self.next, rx));
            Inbox {
                instance: self.next,
                seq: 0,
                tx,
            }
        });
        let (ack, reply) = oneshot::channel();
        let step = inbox.seq + 1;
        Count::ActorQueuePeak.peak(BOUND - inbox.tx.capacity() + 1);
        inbox
            .tx
            .try_send(Job {
                app: app.clone(),
                instance: inbox.instance,
                step,
                at,
                queued: Instant::now(),
                actor,
                action,
                _permit: permit,
                ack,
            })
            .map_err(|_| {
                Count::ActorRejected.hit();
                SLOW
            })?;
        inbox.seq = step;
        Count::ActorJobs.hit();
        Ok(reply)
    }
}
async fn consume(room: Room, instance: u64, mut inbox: mpsc::Receiver<Job>) {
    let mut last = 0;
    while let Some(job) = inbox.recv().await {
        Time::ActorQueue.record(job.queued.elapsed());
        let _time = Time::ActorRun.span();
        let valid = job.instance == instance && job.step == last + 1;
        if !valid {
            Count::ActorStale.hit();
            let _ = job.ack.send(Err(REVOKED));
            continue;
        }
        last = job.step;
        // No await between acquiring the live state and returning it.
        let outcome = match (room, job.action) {
            (Room::Table(k), Action::Table(id, kind, cmd)) => {
                tables::execute(&job.app, k, job.at, job.actor, Some((id, kind, cmd)))
            }
            (Room::Table(k), Action::Advance) => tables::execute(&job.app, k, job.at, None, None),
            (Room::Rink(k), Action::Motion(id, input)) => {
                snow::execute(&job.app, k, job.at, job.actor, Some((id, input)))
            }
            (Room::Rink(k), Action::Advance) => snow::execute(&job.app, k, job.at, None, None),
            _ => Err(INVALID),
        };
        let _ = job.ack.send(outcome);
    }
}

impl Hub {
    pub fn actors_enabled(&self) -> bool {
        self.actors.enabled
    }
    // No table/rink is in flight while holding the exclusive gate.
    pub fn finish_rooms(&mut self) {
        let effects = std::mem::take(&mut self.actors.effects);
        self.finish_rinks(effects);
        for id in std::mem::take(&mut self.actors.slow) {
            self.remove(id, SLOW)
        }
    }
    pub(super) fn actor_valid(&self, actor: Option<(u16, u64)>) -> Result<(), u16> {
        if let Some((id, generation)) = actor {
            let m = self.members.get(&id).ok_or(REVOKED)?;
            if m.generation != generation
                || m.watch.is_some()
                || self.auth.active(&m.token, now()) != Some(id)
            {
                return Err(REVOKED);
            }
        }
        Ok(())
    }
    fn direct(
        &mut self,
        app: &App,
        id: u16,
        generation: u64,
        data: &[u8],
        permit: OwnedRwLockReadGuard<()>,
    ) -> Result<Option<Completion>, u16> {
        let at = now();
        let actor = Some((id, generation));
        let Some(m) = self.members.get(&id) else {
            return Err(REVOKED);
        };
        if m.watch.is_some() || self.stopping || !self.arcade.parallel(at) {
            return Ok(None);
        }
        self.actor_valid(actor)?;
        // Other control types, including lobby/seat changes, run exclusively.
        let (room, action) = match data.first() {
            Some(0x71) if m.snow.key.is_some() => {
                let key = m.snow.key.unwrap();
                let motion = snow::Motion::decode(wire::payload(data).ok_or(INVALID)?, key)?;
                (Room::Rink(key), Action::Motion(id, motion))
            }
            Some(0x60 | 0x76) if m.table.key.is_some() => {
                let key = m.table.key.unwrap();
                let (kind, cmd) =
                    match wire::parse(wire::payload(data).ok_or(INVALID)?).ok_or(INVALID)? {
                        Request::Mahjong { cmd } => (tables::Kind::Mahjong, cmd),
                        Request::Doudizhu { cmd } => (tables::Kind::Doudizhu, cmd),
                        Request::Property { cmd } => (tables::Kind::Property, cmd),
                        _ => return Ok(None),
                    };
                if !cmd.game_action() {
                    return Ok(None);
                }
                (Room::Table(key), Action::Table(id, kind, cmd))
            }
            _ => return Ok(None),
        };
        self.check(id, generation, at)?;
        let m = self.members.get_mut(&id).ok_or(REVOKED)?;
        match room {
            Room::Rink(_) => {
                if !m.snow.inputs.allow(at, 1000, 40) {
                    return Err(SLOW);
                }
            }
            Room::Table(_) => {
                if (data.len() > 1024 && !m.bytes.allow(at, 1000, 4))
                    || !m.controls.allow(at, 1000, 32)
                    || !m.table.orders.allow(at, 1000, 12)
                {
                    return Err(SLOW);
                }
            }
        }
        self.actors
            .enqueue(room, action, at, app, actor, Arc::new(permit))
            .map(Some)
    }
}
impl App {
    pub async fn direct(&self, id: u16, generation: u64, data: &[u8]) -> Result<bool, u16> {
        if !matches!(data.first(), Some(0x71 | 0x60 | 0x76)) {
            return Ok(false);
        }
        let Some(permit) = self.shared_permit().await else {
            return Ok(false);
        };
        let request = self.concurrent(|hub| hub.direct(self, id, generation, data, permit))?;
        if let Some(ack) = request {
            ack.await.map_err(|_| 1011u16)??;
            Ok(true)
        } else {
            Ok(false)
        }
    }

    pub async fn drive(&self, lane: Loop, planned: tokio::time::Instant) {
        let (wait, held) = match lane {
            Loop::Snow => (Time::SnowWait, Time::SnowHeld),
            Loop::World => (Time::WorldWait, Time::WorldHeld),
            Loop::Art => unreachable!(),
        };
        let _run;
        let jobs = {
            let mut hub = self.lock(wait, held).await;
            _run = lane.start(planned);
            let at = now();
            if hub.store.uncertain() {
                if matches!(lane, Loop::World) {
                    hub.tick(at)
                }
                return;
            }
            match lane {
                Loop::Snow => hub.snow_tick(at),
                Loop::World => hub.tick(at),
                Loop::Art => unreachable!(),
            }
            if !hub.actors_enabled() || hub.arcade.paused() || hub.stopping {
                return;
            }
            let rooms: Vec<_> = match lane {
                Loop::Snow => hub.snow.keys().map(Room::Rink).collect(),
                Loop::World => hub.tables.keys().map(Room::Table).collect(),
                Loop::Art => unreachable!(),
            };
            if rooms.is_empty() {
                return;
            }
            let gate = Arc::new(OwnedRwLockWriteGuard::downgrade(hub.take_permit()));
            rooms
                .into_iter()
                .map(|room| {
                    hub.actors
                        .enqueue(room, Action::Advance, at, self, None, gate.clone())
                })
                .collect::<Vec<_>>()
        };
        for result in jobs {
            if let Ok(ack) = result
                && !matches!(ack.await, Ok(Ok(())))
            {
                Count::ActorStale.hit();
                crate::diagnostics::event("error", "actor.reply", serde_json::json!({}));
            }
        }
        // Flush teardown and evictions even when no new clients arrive.
        drop(self.lock(wait, held).await);
    }
}
