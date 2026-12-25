//! Shared room directory, read-only spectators and scheduled intermissions.
//! All membership checks and mutations run under the same hub lock as moves.
use super::{
    Arrival, BTreeMap, Hub, Member, REVOKED, SLOW, Value, control, invites::Game, json, tables,
};
use anyhow::{Result, ensure};
use serde::Deserialize;

pub const MIDNIGHT: i64 = 1_798_732_800_000;
const VOTE_MS: i64 = 10_000;

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
pub enum Order {
    List {
        game: Game,
        request: u32,
    },
    Enter {
        game: Game,
        key: Option<u32>,
        code: u32,
        watch: bool,
    },
    Stop {
        game: Game,
        key: u32,
    },
    Fill {
        game: Game,
        key: u32,
        epoch: u32,
        enabled: bool,
    },
    Resume {
        start: i64,
        yes: bool,
    },
}

#[derive(Clone, Copy, Debug, Deserialize, serde::Serialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
struct Window {
    start: i64,
    resume: i64,
}
#[derive(Default)]
pub(super) struct Arcade {
    plan: Vec<Window>,
    active: Option<Window>,
    // Resource holds can overlap the calendar window. Only the union moves
    // game deadlines. The vote clock has a separate origin.
    held_since: Option<i64>,
    frozen_since: Option<i64>,
    emergency: bool,
    choosing: bool,
    answers: BTreeMap<u16, bool>,
}
impl Arcade {
    pub(super) fn new() -> Result<Self> {
        Self::plan(std::env::var("FMM_GAME_PAUSES").ok().as_deref())
    }
    fn plan(custom: Option<&str>) -> Result<Self> {
        let mut plan: Vec<Window> = match custom {
            Some(s) => serde_json::from_str(s)?,
            None => vec![Window {
                start: MIDNIGHT - 180_000,
                resume: MIDNIGHT + 120_000,
            }],
        };
        ensure!(plan.len() <= 128, "too many FMM_GAME_PAUSES windows");
        plan.sort_by_key(|p| p.start);
        let mut prev = 0;
        for p in &plan {
            ensure!(
                p.start >= prev && p.resume > p.start && p.resume < 8_640_000_000_000_000,
                "invalid or overlapping FMM_GAME_PAUSES"
            );
            prev = p.resume + VOTE_MS;
        }
        plan.reverse();
        Ok(Self {
            plan,
            ..Self::default()
        })
    }
    pub(super) fn parallel(&self, at: i64) -> bool {
        !self.paused() && self.plan.last().is_none_or(|w| w.start > at)
    }
    pub(super) fn paused(&self) -> bool {
        self.active.is_some() || self.held()
    }
    pub(super) fn held(&self) -> bool {
        self.held_since.is_some()
    }
    pub(super) fn festival(&self) -> bool {
        self.active.is_some()
    }
    pub(super) fn clock(&self, at: i64) -> i64 {
        self.frozen_since.unwrap_or(at)
    }
    fn hold(&mut self, at: i64) {
        self.held_since.get_or_insert(at);
        self.frozen_since.get_or_insert(at);
    }
    fn arm(&mut self, w: Window) {
        self.frozen_since = Some(self.frozen_since.map_or(w.start, |a| a.min(w.start)));
        self.active = Some(w);
        self.choosing = false;
        self.answers.clear();
    }
    fn unhold(&mut self, at: i64) -> Option<i64> {
        let since = self.held_since.take()?;
        if let Some(w) = &mut self.active {
            // Give every outstanding human a full vote if a safety hold
            // interrupted the prompt. A vote already recorded stays recorded.
            if at >= w.resume && since < w.resume + VOTE_MS {
                w.resume = at;
                self.choosing = false;
            }
            None
        } else {
            Some(at.saturating_sub(self.frozen_since.take().unwrap_or(since)))
        }
    }
    fn next(&mut self, at: i64) -> Option<Window> {
        while let Some(&w) = self.plan.last() {
            if w.start > at {
                return None;
            }
            self.plan.pop();
            if w.resume + VOTE_MS > at || self.held_since.is_some_and(|s| s < w.resume + VOTE_MS) {
                return Some(w);
            }
        }
        None
    }
}

impl Member {
    fn competing(&self) -> bool {
        !self.in_world() && self.watch.is_none()
    }
    pub(super) fn watching(&self, game: Game, key: u32) -> bool {
        self.watch == Some(game)
            && if game == Game::Snow {
                self.snow.key == Some(key)
            } else {
                self.table.key == Some(key)
            }
    }
}
impl Game {
    pub(super) fn for_table(kind: tables::Kind) -> Self {
        match kind {
            tables::Kind::Mahjong => Self::Mahjong,
            tables::Kind::Doudizhu => Self::Doudizhu,
            tables::Kind::Property => Self::Property,
        }
    }
}
impl Hub {
    pub(super) fn arcade_send(&mut self, id: u16, mut msg: Value) {
        msg["type"] = json!("arcade");
        if self
            .members
            .get(&id)
            .is_some_and(|m| !m.send(&control(&msg)))
        {
            self.remove(id, SLOW)
        }
    }
    pub(super) fn arcade_note(&mut self, id: u16, message: &str) {
        self.arcade_send(id, json!({"op":"notice","message":message}))
    }
    pub(super) fn audience(&self, game: Game, key: u32) -> Vec<u16> {
        self.hall.audience(game, key).collect()
    }
    pub(super) fn dismiss_viewers(&mut self, game: Game, key: u32, at: i64) {
        for id in self.audience(game, key) {
            self.stop_watching(id, game, key, at, "房间已关闭，观战结束")
        }
        self.hall.retire(game, key);
        self.recovery.retire(game, key);
        crate::archive::forget(game.slot(key));
        self.actors.retire(game, key);
    }
    pub(super) fn stop_watching(&mut self, id: u16, game: Game, key: u32, at: i64, why: &str) {
        let Some(m) = self.members.get_mut(&id).filter(|m| m.watching(game, key)) else {
            return;
        };
        self.hall.leave(game, key, id);
        m.watch = None;
        m.table.key = None;
        m.table.pieces = false;
        m.snow.key = None;
        m.pictures.clear();
        m.avatar.sent = None;
        self.directory = None;
        self.arcade_send(id, json!({"op":"left","message":why}));
        let arrival = game.kind().map_or(Arrival::Snow, Arrival::Table);
        if self.arrive(id, at, arrival).is_err() {
            self.remove(id, SLOW)
        }
    }
    pub(super) fn begin_watch(&mut self, id: u16, game: Game, key: u32, code: u32) {
        let Some(m) = self.members.get_mut(&id) else {
            return;
        };
        self.hall.watch(game, key, id);
        m.watch = Some(game);
        if game == Game::Snow {
            m.snow.key = Some(key)
        } else {
            m.table.key = Some(key);
            m.table.pieces = game == Game::Property
        }
        m.near.clear();
        m.pictures.clear();
        m.avatar.sent = None;
        let meadow = m.avatar.meadow;
        self.directory = None;
        self.cancel_room_invites(id);
        self.cancel_snow(id, "对方正在观战");
        self.withdraw(id, meadow);
        self.arcade_send(
            id,
            json!({"op":"watching","game":game,"key":key,"code":code}),
        );
    }
    pub(super) fn arcade_order(&mut self, id: u16, cmd: Order, at: i64) -> Result<(), u16> {
        let m = self.members.get_mut(&id).ok_or(REVOKED)?;
        if !m.arcade.allow(at, 1000, 8) {
            return Err(SLOW);
        }
        match cmd {
            Order::Resume { start, yes } => {
                if self
                    .arcade
                    .active
                    .is_some_and(|w| w.start == start && at >= w.resume && at < w.resume + VOTE_MS)
                    && !self.arcade.held()
                    && self.arcade.choosing
                    && m.competing()
                    && !self.arcade.answers.contains_key(&id)
                {
                    self.arcade.answers.insert(id, yes);
                    self.save_calendar();
                    if !yes {
                        self.arcade_forfeit(id, at)
                    }
                    self.arcade_pulse(at);
                    if self.arcade.paused() {
                        self.notify_break(id)
                    }
                }
            }
            Order::Stop { game, key } => self.stop_watching(id, game, key, at, ""),
            Order::List { game, request } if m.in_world() => {
                if !m.browse.allow(at, 1000, 4) {
                    return Ok(());
                }
                let level = crate::reliability::level();
                let delay = crate::reliability::settings().hall_ms[level] as i64;
                if delay == 0 {
                    self.busy(id);
                    return Ok(());
                }
                if let Some((previous, last)) = m.last_browse
                    && previous == game
                    && at < last + delay
                    && (level > 0
                        || self
                            .hall
                            .revision(game)
                            .is_some_and(|v| m.last_listing.is_some_and(|(seen, _)| v == seen)))
                {
                    self.arcade_send(id,json!({"op":"cooldown","game":game,"request":request,"retryMs":last+delay-at}));
                    return Ok(());
                }
                m.last_browse = Some((game, at));
                let _span = crate::metrics::Time::Directory.span();
                let body = if let Some(kind) = game.kind() {
                    self.table_directory(kind)
                } else {
                    self.snow_directory(self.arcade.clock(at))
                };
                let revision = self.hall.revision(game);
                let Some(m) = self.members.get_mut(&id) else {
                    return Ok(());
                };
                // Never skip validation or use this hint for admission. The
                // snapshot was obtained above from the current room set.
                let response = match (revision, m.last_listing) {
                    (Some(current), Some((version, previous))) if current == version => {
                        crate::metrics::Count::DirectoryReuse.hit();
                        crate::wire::list_unchanged(game, previous, request)
                    }
                    _ => crate::wire::listed(&body, request),
                };
                if m.send(&response) {
                    m.last_listing = revision.map(|v| (v, request));
                } else {
                    self.remove(id, SLOW)
                }
            }
            _ if self.arcade.paused() => self.arcade_note(id, "小游戏暂停中，请等恢复后再试"),
            Order::Enter {
                game,
                key,
                code,
                watch,
            } => {
                self.flush_shots(at);
                let Some(m) = self.members.get(&id) else {
                    return Ok(());
                };
                if !m.in_world()
                    || m.avatar.seat.is_some()
                    || self.tables.reserved(id)
                    || self.snow.pending(id)
                {
                    self.arcade_note(id, "请先离开当前活动或起身");
                } else if let Some(kind) = game.kind() {
                    self.table_enter_from_list(id, kind, key, code, watch, at)
                } else {
                    self.snow_enter_from_list(id, key, code, watch, at)
                }
            }
            Order::Fill {
                game,
                key,
                epoch,
                enabled,
            } if m.competing() => {
                if let Some(kind) = game.kind() {
                    self.table_fill(id, kind, key, epoch, enabled, at)
                } else if enabled {
                    self.snow_fill(id, key, epoch, at)
                }
            }
            _ => {}
        }
        Ok(())
    }
    fn arcade_forfeit(&mut self, id: u16, at: i64) {
        let Some(m) = self.members.get(&id).filter(|m| m.competing()) else {
            return;
        };
        if let Some(k) = m.snow.key {
            self.drop_snow(id, k, at, true)
        } else if let Some(k) = m.table.key {
            self.drop_table(id, k, at)
        }
    }
    fn save_calendar(&self) {
        if let Some(active) = self.arcade.active {
            if crate::archive::put(crate::archive::CALENDAR, &(active, &self.arcade.answers))
                .is_err()
            {
                crate::reliability::task_dead("archive.calendar")
            }
        } else {
            crate::archive::forget(crate::archive::CALENDAR)
        }
    }
    pub(super) fn restore_calendar(
        &mut self,
        bytes: &[u8],
        at: i64,
        valid: &std::collections::BTreeSet<u16>,
    ) -> anyhow::Result<()> {
        let (mut w, mut answers): (Window, BTreeMap<u16, bool>) = rmp_serde::from_slice(bytes)?;
        if let Some(i) = self.arcade.plan.iter().position(|v| v.start == w.start) {
            let original = self.arcade.plan.remove(i);
            if w.resume < original.resume || at < w.start {
                self.arcade.plan.insert(i, original);
                crate::archive::delete(crate::archive::CALENDAR)?;
                return Ok(());
            }
            if at >= w.resume {
                w.resume = at
            }
            self.arcade.arm(w);
            self.arcade.hold(at);
            answers.retain(|id, _| valid.contains(id));
            self.arcade.answers = answers;
            self.save_calendar();
        } else {
            crate::archive::delete(crate::archive::CALENDAR)?;
        }
        Ok(())
    }
    pub(super) fn notify_break(&mut self, id: u16) {
        let Some(w) = self.arcade.active else { return };
        let Some(m) = self.members.get(&id) else {
            return;
        };
        self.arcade_send(id,json!({"op":"pause","start":w.start,"resume":w.resume,"until":w.resume+VOTE_MS,
            "choose":self.arcade.choosing&&!self.arcade.held(),"hold":self.arcade.held(),"player":m.competing(),"watch":m.watch.is_some(),"answer":self.arcade.answers.get(&id)}))
    }
    fn broadcast_break(&mut self) {
        let ids: Vec<_> = self.members.keys().copied().collect();
        for id in ids {
            self.notify_break(id)
        }
    }
    pub(super) fn hold_authorization(&mut self, at: i64) {
        if !self.arcade.held() {
            crate::metrics::Count::AuthHold.hit();
        }
        self.arcade.hold(at);
    }
    pub(super) fn arcade_pulse(&mut self, at: i64) {
        if self.store.uncertain() {
            self.hold_authorization(at);
            return;
        }
        let severe = crate::reliability::level() >= 5;
        // Protect the vote even if pressure began late in the fireworks show.
        self.arcade.emergency =
            severe && (self.arcade.emergency || crate::reliability::crisis_ms() >= 30_000);
        let holiday = self.arcade.active.is_some()
            || self
                .arcade
                .plan
                .last()
                .is_some_and(|w| at >= w.start && at < w.resume + VOTE_MS);
        let pressure = self.arcade.emergency
            || crate::archive::blocked()
            || holiday && (self.recovery.pending() || severe);
        if pressure && !self.arcade.held() {
            self.arcade.hold(at);
            if self.arcade.choosing {
                self.broadcast_break()
            }
        }
        if self.arcade.active.is_none()
            && let Some(w) = self.arcade.next(at)
        {
            self.arcade.arm(w);
            self.save_calendar();
            crate::diagnostics::event(
                "info",
                "arcade.pause",
                json!({"start":w.start,"resume":w.resume}),
            );
            let ids: Vec<_> = self.members.keys().copied().collect();
            for id in ids {
                self.cancel_room_invites(id);
                self.cancel_snow(id, "小游戏已暂停");
            }
            self.broadcast_break();
        }
        if pressure {
            return;
        }
        let was_held = self.arcade.held();
        if let Some(delta) = self.arcade.unhold(at) {
            self.resume_tables(delta, at, false);
            self.resume_rinks(delta, at, false);
            crate::diagnostics::event("info", "safety.thawed", json!({"paused_ms":delta}));
        }
        let Some(w) = self.arcade.active else { return };
        if at < w.resume {
            if was_held {
                self.broadcast_break()
            }
            return;
        }
        if !self.arcade.choosing {
            self.arcade.choosing = true;
            self.save_calendar();
            self.broadcast_break();
        }
        let outstanding: Vec<_> = self
            .members
            .iter()
            .filter_map(|(&id, m)| {
                (m.competing() && !self.arcade.answers.contains_key(&id)).then_some(id)
            })
            .collect();
        if at < w.resume + VOTE_MS && !outstanding.is_empty() {
            return;
        }
        for id in outstanding {
            self.arcade_forfeit(id, at)
        }
        self.arcade.active = None;
        self.save_calendar();
        self.arcade.choosing = false;
        self.arcade.answers.clear();
        let delta = at.saturating_sub(self.arcade.frozen_since.take().unwrap_or(w.start));
        // Move every deadline in one critical section. No simulation tick
        // or second room command can interleave with this server-wide barrier.
        self.resume_tables(delta, at, true);
        self.resume_rinks(delta, at, true);
        let packet = control(&json!({"type":"arcade","op":"live","start":w.start,"at":at}));
        let slow: Vec<_> = self
            .members
            .iter()
            .filter_map(|(&id, m)| (!m.send(&packet)).then_some(id))
            .collect();
        for id in slow {
            self.remove(id, SLOW)
        }
        crate::diagnostics::event("info", "arcade.resume", json!({"at":at,"paused_ms":delta}));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn holds_do_not_double_charge_deadlines() {
        let mut a = Arcade::default();
        a.hold(50);
        a.arm(Window {
            start: 100,
            resume: 300,
        });
        assert!(a.unhold(350).is_none());
        assert_eq!(a.clock(380), 50);
        assert_eq!(a.active.unwrap().resume, 350);
        a.choosing = true;
        a.answers.insert(1, true);
        a.hold(500);
        assert!(a.unhold(17000).is_none());
        assert_eq!(a.active.unwrap().resume, 17000);
        assert_eq!(a.answers.get(&1), Some(&true));
        assert!(!a.choosing);
        let mut b = Arcade::default();
        b.hold(140);
        assert_eq!(b.unhold(360), Some(220));
        assert_eq!(b.unhold(400), None)
    }
    #[test]
    fn global_break_boundaries() {
        let mut a = Arcade::plan(None).unwrap();
        assert_eq!(a.next(MIDNIGHT - 180001), None);
        let w = a.next(MIDNIGHT - 180000).unwrap();
        assert_eq!(w.resume, MIDNIGHT + 120000);
        assert_eq!(w.resume + VOTE_MS, MIDNIGHT + 130000);
        assert_eq!(a.next(MIDNIGHT), None);
        assert!(
            Arcade::plan(Some(
                r#"[{"start":0,"resume":100},{"start":500,"resume":3000}]"#
            ))
            .is_err()
        );
        assert!(Arcade::plan(Some("[]")).unwrap().next(MIDNIGHT).is_none());
    }
}
