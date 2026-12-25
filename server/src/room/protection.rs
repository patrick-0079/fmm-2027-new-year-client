//! Synchronous resource accounting. Capacity comes from the authoritative
//! room/seat records, so early returns, revocations and panics cannot leak a
//! separate counter. Every admission is immediately followed by its mutation
//! under the same hub lock (the optional actor barrier must be held too).
use super::{invites::Game, *};
use crate::reliability::{self as guard, settings};
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
pub(super) const BUSY: &str = "服务器暂忙，稍后再试";
#[derive(Default)]
pub(super) struct Status {
    signal: Option<(usize, usize, u8, u8, bool, bool)>,
    next_evict: i64,
    last_check: i64,
    logins: Budget,
}
#[derive(Clone, Copy)]
pub(super) struct Cost {
    pub game: Game,
    pub key: u32,
    pub live: bool,
    pub humans: usize,
    pub bots: usize,
    pub reserved: usize,
    pub progress: u64,
    pub private: bool,
}
impl Game {
    pub(super) fn label(self) -> &'static str {
        self.kind().map_or("snow", |k| k.tag())
    }
    fn weight(self) -> (usize, usize, usize) {
        // base simulation, each player, each NPC. Snow runs at 20 Hz.
        match self {
            Self::Snow => (8, 2, 3),
            Self::Mahjong => (5, 1, 2),
            Self::Property => (4, 1, 1),
            Self::Doudizhu => (3, 1, 1),
        }
    }
}
impl Cost {
    fn units(self) -> usize {
        let (base, human, bot) = self.game.weight();
        base + self.humans * human + (self.bots + self.reserved) * bot
    }
}
#[derive(Clone, Copy)]
pub(super) enum Admission {
    New { humans: usize, bots: usize },
    Seat,
    View,
    Fill(usize),
    Again(usize),
}
struct Meter {
    actions: AtomicU64,
    compute_us: AtomicU64,
    frames: AtomicU64,
    broadcast_us: AtomicU64,
    settled: AtomicU64,
    advance: AtomicU64,
}
static WORK: [Meter; 4] = [const {
    Meter {
        actions: AtomicU64::new(0),
        compute_us: AtomicU64::new(0),
        frames: AtomicU64::new(0),
        broadcast_us: AtomicU64::new(0),
        settled: AtomicU64::new(0),
        advance: AtomicU64::new(0),
    }
}; 4];
pub(super) struct Timer(Game, u8, Instant);
impl Drop for Timer {
    fn drop(&mut self) {
        let meter = &WORK[self.0 as usize];
        let elapsed = self.2.elapsed();
        let time = elapsed.as_nanos().div_ceil(1000) as u64;
        if self.1 == 2 {
            match self.0 {
                Game::Mahjong => Time::MahjongOrder,
                Game::Doudizhu => Time::DoudizhuOrder,
                Game::Property => Time::PropertyOrder,
                Game::Snow => Time::SnowOrder,
            }
            .record(elapsed);
        }
        let (n, us) = match self.1 {
            0 => (&meter.advance, &meter.compute_us),
            1 => (&meter.frames, &meter.broadcast_us),
            _ => (&meter.actions, &meter.compute_us),
        };
        n.fetch_add(1, Relaxed);
        us.fetch_add(time, Relaxed);
    }
}
impl Game {
    pub(super) fn calc(self) -> Timer {
        Timer(self, 0, Instant::now())
    }
    pub(super) fn send_time(self) -> Timer {
        Timer(self, 1, Instant::now())
    }
    pub(super) fn action(self) -> Timer {
        Timer(self, 2, Instant::now())
    }
    pub(super) fn settled(self) {
        WORK[self as usize].settled.fetch_add(1, Relaxed);
    }
}
fn allow(
    g: Game,
    task: Admission,
    gate: usize,
    capacity: usize,
    load: usize,
    bots: usize,
    viewers: usize,
) -> bool {
    use Admission::*;
    if gate == 0 {
        return true;
    }
    let (base, human, robot) = g.weight();
    let budget = capacity * 36 * settings().budget[gate] as usize / 100;
    let (weight, added) = match task {
        New { humans, bots } => (base + humans * human + bots * robot, bots),
        View => {
            return gate < 4
                && viewers
                    < match gate {
                        0 | 1 => capacity,
                        2 => capacity * 3 / 4,
                        _ => capacity / 3,
                    }
                && load < budget;
        }
        Seat => return gate < 4 && load + human <= budget,
        Fill(n) => (n * robot, n),
        Again(n) => (0, n),
    };
    if gate >= 4 || load + weight > budget {
        return false;
    }
    added == 0
        || bots + added
            <= match gate {
                0 | 1 => capacity * 10,
                2 => capacity * 2,
                _ => capacity / 2,
            }
}
impl Hub {
    pub(super) fn costs(&self) -> impl Iterator<Item = Cost> + '_ {
        self.tables.costs().chain(self.snow.costs())
    }
    pub(super) fn accepts(&self, g: Game, task: Admission) -> bool {
        let gate = guard::gate();
        if gate == 0 {
            return true;
        }
        let views = self.members.values().filter(|m| m.watch.is_some()).count();
        let (cost, bots) = self.costs().fold((views, 0), |(c, b), r| {
            (c + r.units(), b + r.bots + r.reserved)
        });
        let admitted = allow(g, task, gate, self.capacity, cost, bots, views);
        if !admitted {
            Count::RejectedAdmission.hit()
        }
        admitted
    }
    pub(super) fn client_limits(&self) -> Value {
        let mut v = guard::limits();
        v["savingBusy"] = json!(self.store.pressure() >= 2 || guard::disk() >= 3);
        v["paused"] = json!(self.arcade.held());
        v["retryMs"] = json!(guard::retry_ms());
        v
    }
    pub(super) fn busy(&mut self, id: u16) {
        let retry = guard::retry_ms();
        self.arcade_send(id,json!({"op":"notice","message":format!("服务器暂忙，{} 秒后再试",retry.div_ceil(1000)),"retryMs":retry}))
    }
    pub(super) fn room_stats(&self) -> Value {
        let mut stats = json!({});
        let mut load = 0;
        for g in [Game::Mahjong, Game::Doudizhu, Game::Property, Game::Snow] {
            let rooms: Vec<_> = self.costs().filter(|r| r.game == g).collect();
            let viewers = self.members.values().filter(|m| m.watch == Some(g)).count();
            let mut human = 0;
            let mut bots = 0;
            let mut vacant = 0;
            let mut units = viewers;
            let mut running = 0;
            let mut total = 0;
            let mut private = 0;
            for r in &rooms {
                human += r.humans;
                bots += r.bots;
                vacant += usize::from(r.humans == 0);
                running += usize::from(r.live);
                total += r.progress;
                units += r.units();
                private += usize::from(r.private)
            }
            load += units;
            let m = &WORK[g as usize];
            stats[g.label()] = json!({"rooms":rooms.len(),"players":human,"bots":bots,"spectators":viewers,
       "active":running,"private":private,"vacant":vacant,"units":units,"revision":total,"advances":m.advance.load(Relaxed),
       "actions":m.actions.load(Relaxed),"settled":m.settled.load(Relaxed),"computeUs":m.compute_us.load(Relaxed),
       "broadcasts":m.frames.load(Relaxed),"broadcastUs":m.broadcast_us.load(Relaxed)});
        }
        stats["units"] = json!(load);
        stats["recovery"] = self.recovery.summary();
        stats["budget"] =
            json!(self.capacity * 36 * settings().budget[guard::gate()] as usize / 100);
        stats
    }
    pub fn login_allowed(&mut self, at: i64) -> bool {
        if self.stopping
            || self.store.uncertain()
            || self.store.pressure() >= 4
            || guard::disk() >= 5
        {
            return false;
        }
        match guard::login_level() {
            0 | 1 => true,
            2 => self.protection.logins.allow(at, 1000, 16),
            3 => self.protection.logins.allow(at, 1000, 6),
            4 => self.protection.logins.allow(at, 1000, 2),
            _ => false,
        }
    }
    pub(super) fn protection_tick(&mut self, at: i64) {
        if self.stopping {
            return;
        }
        let crisis = guard::crisis_ms();
        let level = guard::level();
        let signature = (
            level,
            guard::gate(),
            self.store.pressure().min(2),
            guard::disk(),
            guard::safe(),
            self.arcade.held(),
        );
        if self.protection.signal != Some(signature) {
            let changed = self.protection.signal.replace(signature);
            if changed.is_some() {
                Count::ProtectionShift.hit();
                let frame =
                    control(&json!({"type":"service","limits":self.client_limits(),"at":at}));
                let mut slow = vec![];
                for (&id, m) in &self.members {
                    if !m.send(&frame) {
                        slow.push(id)
                    }
                }
                for id in slow {
                    self.remove(id, SLOW)
                }
            }
        }
        if crisis == 0 {
            self.protection.next_evict = 0;
            return;
        }
        if at < self.protection.last_check + 1000 {
            return;
        }
        self.protection.last_check = at;
        // Bounded fan-in to town. Do not evict contestants during a holiday.
        if crisis >= 3000 {
            let users: Vec<_> = self
                .members
                .iter()
                .filter_map(|(&id, m)| Some((id, m.watch?, m.snow.key.or(m.table.key)?)))
                .take(3)
                .collect();
            for (id, game, key) in users {
                self.stop_watching(id, game, key, at, "服务器繁忙，已结束观战")
            }
        }
        if crisis >= 15_000 && at >= self.protection.next_evict && !self.arcade.festival() {
            let room = self
                .costs()
                .filter(|r| !r.live || crisis >= 60_000)
                .max_by_key(|r| (!r.live, r.units()));
            if let Some(r) = room {
                self.abort_room(r.game, r.key, at, "overload");
                self.protection.next_evict = at + 15_000;
            }
        }
    }
    pub(super) fn abort_room(&mut self, game: Game, key: u32, at: i64, cause: &'static str) {
        let ids: Vec<_> = self
            .members
            .iter()
            .filter_map(|(&id, m)| {
                let belongs = if game == Game::Snow {
                    m.snow.key == Some(key)
                } else {
                    m.table.key == Some(key)
                };
                (belongs && m.watch.is_none()).then_some(id)
            })
            .collect();
        if game == Game::Snow {
            self.snow.discard(key);
        } else {
            self.tables.discard(key);
        }
        self.dismiss_viewers(game, key, at);
        let msg = control(
            &json!({"type":"service","invalid":true,"message":"为保护游戏数据，本局已中止，不计胜负。"}),
        );
        for id in ids {
            self.cancel_room_invites(id);
            if let Some(m) = self.members.get_mut(&id) {
                m.table.key = None;
                m.table.pieces = false;
                m.snow.key = None;
                m.pictures.clear();
                m.avatar.sent = None;
                if !m.send(&msg) {
                    self.remove(id, SLOW);
                    continue;
                }
                let origin = game.kind().map_or(Arrival::Snow, Arrival::Table);
                if self.arrive(id, at, origin).is_err() {
                    self.remove(id, SLOW)
                }
            }
        }
        Count::RoomEviction.hit();
        crate::diagnostics::event(
            "warn",
            "fault.room",
            json!({"game":game.label(),"room":key,"cause":cause,"action":"void","result":"closed"}),
        );
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn room_capacity_only_charges_real_admissions() {
        for g in [Game::Mahjong, Game::Doudizhu, Game::Property, Game::Snow] {
            for a in [
                Admission::New { humans: 1, bots: 3 },
                Admission::Seat,
                Admission::View,
                Admission::Fill(3),
                Admission::Again(1),
            ] {
                assert!(allow(g, a, 0, 80, 0, 0, 0));
                assert!(!allow(g, a, 4, 80, 0, 0, 0));
                assert!(!allow(g, a, 3, 80, 1441, 0, 0))
            }
        }
        assert!(!allow(Game::Snow, Admission::View, 3, 80, 180, 0, 27));
        assert!(!allow(Game::Snow, Admission::Fill(3), 3, 80, 180, 40, 0));
        assert!(allow(Game::Snow, Admission::Seat, 3, 80, 180, 40, 0));
    }
}
