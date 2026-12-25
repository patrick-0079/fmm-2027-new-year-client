//! Short-lived, isolated snowball arenas on the authenticated game socket.
//! A member belongs to the ordinary world OR to exactly one round. No global
//! projectile broadcast, persistent rank, rewards, extra endpoint or database.
mod lobby;
use super::protection::{Admission, BUSY, Cost};
mod play;
use self::play::{Input, Match, Mode, Rules};
use super::invites::Game as Club;
use super::{BTreeMap, Budget, Bytes, Hub, INVALID, Member, REVOKED, SLOW, Value, control, json};
use rand::Rng;
use serde::Deserialize;

#[derive(Default)]
pub(super) struct Seat {
    pub(super) key: Option<u32>,
    pub(super) enabled: bool,
    pub(super) allow: bool,
    pub(super) busy: bool,
    pub(super) orders: Budget,
    pub(super) inputs: Budget,
}
#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
pub enum Order {
    Options {
        allow: bool,
        busy: bool,
    },
    Lobby,
    Invite {
        player: u16,
    },
    Answer {
        key: u32,
        yes: bool,
    },
    Create {
        #[serde(default)]
        difficulty: super::Difficulty,
        mode: Mode,
        map: Option<usize>,
        rounds: u8,
        #[serde(rename = "teamSize")]
        team_size: Option<usize>,
        #[serde(default)]
        fill: bool,
        #[serde(default)]
        private: bool,
    },
    Join {
        mode: Mode,
        code: Option<u32>,
    },
    Cancel,
    Ready {
        key: u32,
    },
    Quit {
        key: u32,
    },
    Again {
        key: u32,
    },
}
struct Invitation {
    key: u32,
    from: u16,
    to: u16,
    until: i64,
}
impl Invitation {
    fn involves(&self, id: u16) -> bool {
        self.from == id || self.to == id
    }
}
enum Entry {
    New(Rules),
    Join(u32),
    Rematch(Rules, u32),
}
pub(super) struct Arena {
    pub(super) enabled: bool,
    serial: u32,
    games: BTreeMap<u32, Match>,
    parked: BTreeMap<u32, Match>,
    pub(super) returns: BTreeMap<u16, (u32, bool, super::Pose)>,
    invites: Vec<Invitation>,
    cooldown: BTreeMap<(u16, u16), i64>,
}
impl Arena {
    pub(super) fn discard(&mut self, key: u32) {
        self.returns.retain(|_, v| v.0 != key);
        self.games.remove(&key);
    }
    pub(super) fn costs(&self) -> impl Iterator<Item = Cost> + '_ {
        self.games.values().map(|g| Cost {
            game: Club::Snow,
            key: g.key,
            live: g.running(),
            humans: g
                .players
                .iter()
                .filter(|p| !p.robot && !p.offline && !p.gone)
                .count(),
            bots: g.players.iter().filter(|p| p.robot && !p.gone).count(),
            reserved: 0,
            progress: g.elapsed().max(0) as u64,
            private: g.rules.private,
        })
    }
    pub(super) fn keys(&self) -> impl Iterator<Item = u32> + '_ {
        self.games.keys().copied()
    }
    pub(super) fn room_openings(&self, key: u32, at: i64) -> Option<(u32, usize, &'static str)> {
        let game = self.games.get(&key)?;
        if game.rules.private || !game.open(game.mode, at) {
            return None;
        }
        let mode = match game.mode {
            Mode::Duel => "1v1 单挑",
            Mode::Team => "团队赛",
            Mode::Free => "自由乱斗",
            Mode::Practice => "雪人陪练",
        };
        Some((game.code, game.rules.seats() - game.online(), mode))
    }
    pub(super) fn robots(&self) -> usize {
        self.games
            .values()
            .map(|g| g.players.iter().filter(|p| p.robot && !p.gone).count())
            .sum()
    }
    pub(super) fn rooms(&self) -> usize {
        self.games.len()
    }
    pub(super) fn new() -> Self {
        Self {
            enabled: std::env::var("FMM_SNOW").as_deref() != Ok("0"),
            serial: 0,
            games: BTreeMap::new(),
            parked: BTreeMap::new(),
            returns: BTreeMap::new(),
            invites: vec![],
            cooldown: BTreeMap::new(),
        }
    }
    pub(super) fn location(&self, key: u32, at: i64) -> Option<(&'static str, &'static str)> {
        self.games.get(&key).map(|g| g.location(at))
    }
    fn next(&mut self) -> u32 {
        loop {
            self.serial = self.serial.wrapping_add(1).max(1);
            if !self.games.contains_key(&self.serial) && !self.parked.contains_key(&self.serial) {
                return self.serial;
            }
        }
    }
}
fn bot_name(i: usize, id: u16) -> String {
    if id == 0 {
        "糯米雪人".into()
    } else {
        [
            "小雪团",
            "糖霜",
            "北星",
            "雪松",
            "丸子",
            "星栗",
            "奶盖",
            "雪球",
            "冰梨",
            "月芽",
        ][i % 10]
            .into()
    }
}
impl Hub {
    pub(super) fn snow_directory(&mut self, at: i64) -> Bytes {
        if !self.snow.enabled {
            return crate::wire::listing(Club::Snow, &[]);
        }
        // Whether a free-for-all is joinable also depends on the clock.
        for g in self.snow.games.values() {
            self.hall
                .phase(g.key, (g.listed(), g.running(), g.open(g.mode, at)))
        }
        self.hall.listing(Club::Snow,|hall|self.snow.games.values().filter(|g|g.listed()).map(|g|hall.row(Club::Snow,g.key,|viewers|{
            let players:Vec<_>=g.players.iter().filter(|p|!p.gone).enumerate().map(|(i,p)|{
               let name=if p.robot{bot_name(i,p.id)}else{self.members.get(&p.id).map_or_else(||"重连中".into(),|m|m.avatar.data.name.clone())};
               json!({"name":name,"bot":p.robot,"team":p.team,"away":p.offline})
            }).collect();
            json!({"key":g.key,"code":g.code,"mode":g.mode,"map":g.rules.map,"rounds":g.rules.rounds,"players":players,"max":g.rules.seats(),
                "open":g.open(g.mode,at),"live":g.running(),"viewers":viewers,"fill":g.rules.fill,"difficulty":g.rules.difficulty})
        })).collect())
    }
    pub(super) fn snow_enter_from_list(
        &mut self,
        id: u16,
        key: Option<u32>,
        code: u32,
        watch: bool,
        at: i64,
    ) {
        let Some(g) = self
            .snow
            .games
            .values()
            .find(|g| key.is_none_or(|k| !g.rules.private && g.key == k) && g.code == code)
        else {
            self.arcade_note(id, "没找到这间雪场，房间可能已关闭");
            return;
        };
        let k = g.key;
        if watch {
            if !g.listed() {
                self.arcade_note(id, "仅大厅公开房间允许观战");
                return;
            }
            if !g.running() {
                self.arcade_note(id, "比赛尚未开始或已经结束");
                return;
            }
            if !self.accepts(Club::Snow, Admission::View) {
                self.busy(id);
                return;
            }
            self.begin_watch(id, Club::Snow, k, code);
            self.snow_start(k, Some(id));
        } else if g.open(g.mode, at) {
            self.enter_rink(vec![id], Entry::Join(k), at)
        } else if g.listed() && g.running() {
            self.arcade_note(id, "房间已满或已开赛，可以选择观战")
        } else {
            self.arcade_note(id, "房间已满或已开赛，请等下一局")
        }
    }
    pub(super) fn snow_fill(&mut self, id: u16, key: u32, epoch: u32, at: i64) {
        if let Some(g) = self.snow.games.get(&key)
            && !self.accepts(
                Club::Snow,
                Admission::Fill(g.rules.seats().saturating_sub(g.online())),
            )
        {
            self.busy(id);
            return;
        }
        let Some(g) = self.snow.games.get_mut(&key) else {
            return;
        };
        if g.ids().first() != Some(&id) || g.online() as u32 != epoch || !g.open(g.mode, at) {
            self.arcade_note(id, "人数已变化，或你不是当前房主");
            return;
        }
        g.fill(at);
        self.snow_start(key, Some(0))
    }
    fn close_empty_rink(&mut self, key: u32, at: i64) -> bool {
        if self.snow.games.get(&key).is_none_or(|g| {
            g.ids().iter().any(|id| {
                self.members
                    .get(id)
                    .is_some_and(|m| m.snow.key == Some(key) && m.watch.is_none())
            })
        }) {
            return false;
        }
        crate::diagnostics::event("info", "pvp.close", json!({"room":key,"vacant":true}));
        self.snow.returns.retain(|_, r| r.0 != key);
        self.snow.games.remove(&key);
        self.dismiss_viewers(Club::Snow, key, at);
        true
    }
    pub(super) fn drop_snow(&mut self, id: u16, key: u32, at: i64, force: bool) {
        let time = self.arcade.clock(at);
        if let Some(g) = self.snow.games.get_mut(&key) {
            if force || g.rules.fill {
                g.substitute(id, time)
            } else {
                g.retire(id, time)
            }
        }
        self.leave_rink(id, key, at);
        self.notify_break(id);
        if !self.close_empty_rink(key, at) {
            self.snow_start(key, Some(0))
        }
    }
    pub(super) fn resume_rinks(&mut self, delta: i64, at: i64, forfeit: bool) {
        let keys: Vec<_> = self.snow.games.keys().copied().collect();
        for k in keys {
            if self.close_empty_rink(k, at) {
                continue;
            }
            if let Some(g) = self.snow.games.get_mut(&k) {
                if g.recovering {
                    continue;
                }
                let vacant: Vec<_> = g
                    .players
                    .iter()
                    .filter(|p| forfeit && p.offline && !p.gone && !p.robot)
                    .map(|p| p.id)
                    .collect();
                for id in vacant {
                    g.substitute(id, at - delta);
                    self.snow.returns.remove(&id);
                }
                g.shift(delta, at);
            }
            self.snow_start(k, Some(0));
        }
    }
    fn snow_send(&mut self, id: u16, msg: Value) {
        if self
            .members
            .get(&id)
            .is_some_and(|m| !m.send(&control(&msg)))
        {
            self.remove(id, SLOW)
        }
    }
    fn notice(&mut self, id: u16, message: &str) {
        self.snow_send(id, json!({"type":"snow","op":"notice","message":message}))
    }
    pub(super) fn reserved_for_snow(&self, id: u16, at: i64) -> usize {
        self.snow
            .games
            .values()
            .filter(|g| g.result.is_none() && !g.recovering)
            .flat_map(|g| &g.players)
            .filter(|p| {
                p.offline
                    && p.deadline > at
                    && !p.gone
                    && p.id != id
                    && !self.members.contains_key(&p.id)
            })
            .count()
    }
    pub(super) fn resume_snow(&mut self, id: u16, at: i64) -> Option<u32> {
        let g = self.snow.games.values_mut().find(|g| g.playing(id))?;
        if g.recovering {
            return Some(g.key);
        }
        if g.players
            .iter()
            .any(|p| p.id == id && p.offline && p.deadline > at)
            && g.result.is_none()
        {
            return Some(g.key);
        }
        g.retire(id, at);
        None
    }
    pub(super) fn snow_leave(&mut self, id: u16, key: Option<u32>, code: u16) {
        if let Some(k) = key {
            let at = self.arcade.clock(crate::now());
            if let Some(game) = self.snow.games.get_mut(&k) {
                if code == REVOKED || code == INVALID {
                    if game.rules.fill {
                        game.substitute(id, at)
                    } else {
                        game.retire(id, at)
                    }
                } else {
                    game.missing(id, at)
                }
            }
            if code != super::REPLACED && !self.close_empty_rink(k, at) {
                self.snow_start(k, Some(0))
            }
        } else {
            self.cancel_snow(id, "对方已离开");
        }
    }
    pub(super) fn snow_input(&mut self, id: u16, data: &[u8], at: i64) -> Result<(), u16> {
        let (key, input) = Input::parse(data).ok_or(INVALID)?;
        let player = &mut self.members.get_mut(&id).ok_or(REVOKED)?.snow;
        if !player.inputs.allow(at, 1000, 40) {
            return Err(SLOW);
        }
        if player.key == Some(key)
            && let Some(g) = self.snow.games.get_mut(&key)
        {
            g.update_input(id, input, at)
        }
        Ok(())
    }
    pub(super) fn join_invited_snow(&mut self, id: u16, key: u32, at: i64) {
        // reply_room has flushed shots and validated the recipient, consent,
        // game, distance and membership under the same hub lock.
        self.enter_rink(vec![id], Entry::Join(key), at)
    }
    fn begin_snow(&mut self, ids: Vec<u16>, entry: Entry, at: i64) {
        let rematch = matches!(entry, Entry::Rematch(..));
        // Finish ordinary writes in flight before moving to a separate channel.
        self.flush_shots(at);
        if !ids.iter().all(|id| {
            self.members
                .get(id)
                .is_some_and(|m| rematch || m.available_for_snow())
        }) {
            for id in ids {
                self.notice(id, "有玩家暂时无法入场，请重新匹配")
            }
            return;
        }
        self.enter_rink(ids, entry, at)
    }
    fn enter_rink(&mut self, ids: Vec<u16>, entry: Entry, at: i64) {
        let rematch = matches!(entry, Entry::Rematch(..));
        let admission = match entry {
            Entry::New(r) => Some(Admission::New {
                humans: ids.len(),
                bots: if r.fill {
                    r.seats().saturating_sub(ids.len())
                } else {
                    usize::from(r.mode == Mode::Practice)
                },
            }),
            Entry::Join(_) => Some(Admission::Seat),
            // Rematches reserve atomically before removing the old game.
            Entry::Rematch(..) => None,
        };
        if admission.is_some_and(|a| !self.accepts(Club::Snow, a)) {
            for id in ids {
                self.notice(id, BUSY)
            }
            return;
        }
        let (key, added) = match entry {
            Entry::Join(key) => {
                let Some(game) = self.snow.games.get_mut(&key) else {
                    return;
                };
                if !game.open(game.mode, at) {
                    self.notice(ids[0], "房间已满或本局已结束");
                    return;
                }
                game.add(ids[0], at);
                (key, Some(ids[0]))
            }
            Entry::New(rules) | Entry::Rematch(rules, _) => {
                let code = match entry {
                    Entry::Rematch(_, code) => code,
                    _ => {
                        let mut rng = rand::thread_rng();
                        let mut code = rng.gen_range(100000..1000000);
                        while self
                            .snow
                            .games
                            .values()
                            .chain(self.snow.parked.values())
                            .any(|g| g.code == code)
                        {
                            code = 100000 + (code - 99999) % 900000;
                        }
                        code
                    }
                };
                let key = self.snow.next();
                crate::diagnostics::event(
                    "info",
                    "pvp.create",
                    json!({"room":key,"mode":rules.mode,"map":rules.map,"rounds":rules.rounds,"team_size":rules.team_size}),
                );
                self.snow
                    .games
                    .insert(key, Match::room(key, code, rules, ids.clone(), at));
                (key, None)
            }
        };
        for &id in &ids {
            let m = self.members.get_mut(&id).unwrap();
            if let Some(pose) = m.avatar.pose {
                self.snow.returns.insert(id, (key, m.avatar.meadow, pose));
            }
            crate::diagnostics::event(
                "info",
                "pvp.enter",
                json!({"room":key,"player":id,"conn":m.generation}),
            );
            m.snow.key = Some(key);
            m.near.clear();
            m.pictures.clear();
            m.avatar.sent = None;
            self.cancel_room_invites(id);
        }
        if !rematch {
            for id in ids {
                if let Some(m) = self.members.get(&id) {
                    self.withdraw(id, m.avatar.meadow)
                }
            }
        }
        self.snow_start(key, added);
    }
    pub(super) fn snow_start(&mut self, key: u32, reconnect: Option<u16>) {
        self.hall.changed(Club::Snow, key);
        if let Some(game) = self.snow.games.get_mut(&key) {
            game.reset_streams();
            if game
                .checkpoint(self.arcade.clock(crate::now()), true)
                .is_err()
            {
                self.abort_room(Club::Snow, key, crate::now(), "checkpoint");
                return;
            }
        }
        let Some(game) = self.snow.games.get(&key) else {
            return;
        };
        let players: Vec<_> = game
            .players
            .iter()
            .enumerate().map(|(i,p)| {
                let mut info=json!({"id":p.id,"team":p.team,"bot":p.robot,"away":p.offline,"gone":p.gone,
                    "name":if p.robot{bot_name(i,p.id)}else if p.offline{"重连中".into()}else{"离场玩家".into()}});
                if !p.gone&&!p.robot
                    && let Some(m) = self.members.get(&p.id)
                    && m.snow.key == Some(key) && m.watch.is_none()
                {
                    // A returned player is connected while the client still
                    // loads the arena. Physics waits for Ready separately.
                    info["away"] = json!(false);
                    info["name"] = json!(m.avatar.data.name);
                    info["dress"] = json!(m.avatar.data.dress);
                    info["art"] = json!(m.avatar.versions);
                }
                info
            })
            .collect();
        let start = control(
            &json!({"type":"snow","op":"start","key":key,"mode":game.mode,"code":game.code,"map":game.rules.map,
             "rounds":game.rules.rounds,"teamSize":game.rules.team_size,"players":players,"difficulty":game.rules.difficulty,"fill":game.rules.fill,"private":game.rules.private}),
        );
        let roster = reconnect
            .map(|_| control(&json!({"type":"snow","op":"roster","key":key,"players":players})));
        let mut slow = vec![];
        for id in game.ids().into_iter().chain(self.audience(Club::Snow, key)) {
            let msg = if reconnect == Some(id) {
                &start
            } else {
                roster.as_ref().unwrap_or(&start)
            };
            if self.members.get(&id).is_some_and(|m| !m.send(msg)) {
                slow.push(id)
            }
        }
        for id in slow {
            self.remove(id, SLOW)
        }
    }
    fn leave_rink(&mut self, id: u16, key: u32, at: i64) {
        let Some(m) = self.members.get_mut(&id) else {
            return;
        };
        if m.snow.key != Some(key) {
            return;
        }
        self.snow.returns.remove(&id);
        m.snow.key = None;
        m.pictures.clear();
        m.avatar.sent = None;
        self.cancel_room_invites(id);
        if self.arrive(id, at, super::Arrival::Snow).is_err() {
            self.remove(id, SLOW)
        }
    }
    pub fn snow_tick(&mut self, at: i64) {
        if !self.snow.enabled {
            return;
        }
        self.arcade_pulse(at);
        if self.arcade.paused() {
            return;
        }
        self.lobby_tick(at);
        if self.snow.games.is_empty() || self.actors_enabled() {
            return;
        }
        let mut effects = Effects::default();
        let mut invalid = vec![];
        for game in self.snow.games.values_mut() {
            if game.recovering {
                continue;
            }
            let watching = self.hall.audience(Club::Snow, game.key).next().is_some();
            let step = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                Frame::advance(game, at, watching)
            }));
            match step {
                Ok(step) => effects.publish(game, step, &self.members, &self.hall),
                Err(_) => invalid.push(game.key),
            }
        }
        for k in invalid {
            self.abort_room(Club::Snow, k, at, "tick")
        }
        self.finish_rinks(effects);
    }
    pub(super) fn finish_rinks(&mut self, effects: Effects) {
        let Effects {
            slow,
            closed,
            refresh,
            exits,
            at,
        } = effects;
        for id in slow {
            self.remove(id, SLOW)
        }
        for key in closed {
            self.snow.returns.retain(|_, q| q.0 != key);
            self.snow.games.remove(&key);
            self.dismiss_viewers(Club::Snow, key, at);
        }
        for key in refresh {
            self.snow_start(key, Some(0))
        }
        for (id, key) in exits {
            self.leave_rink(id, key, at)
        }
    }
}

pub(super) struct Motion(Option<Input>);
impl Motion {
    pub(super) fn decode(data: &[u8], key: u32) -> Result<Self, u16> {
        let (k, input) = Input::parse(data).ok_or(INVALID)?;
        Ok(Self((k == key).then_some(input)))
    }
}
struct Frame {
    at: i64,
    refresh: bool,
    end: bool,
    positions: Option<Bytes>,
    viewing: Option<Bytes>,
    result: Option<Bytes>,
}
impl Frame {
    fn advance(g: &mut Match, at: i64, watching: bool) -> Self {
        let _meter = Club::Snow.calc();
        let _time = crate::metrics::Time::SnowRoom.span();
        let before = g.online();
        g.tick(at);
        let phase = g.phase(at).0;
        let end = g.result.is_some() && g.until <= at;
        if !end
            && g.checkpoint(
                at,
                before != g.online()
                    || g.phase_changed(phase)
                    || g.result.is_some() && !g.announced,
            )
            .is_err()
        {
            crate::reliability::task_dead("archive.snow")
        }
        let mut data = Self {
            at,
            refresh: before != g.online(),
            end,
            positions: None,
            viewing: None,
            result: None,
        };
        if !end && g.send_due(at, phase) {
            let rate = crate::reliability::settings().spectator_hz[crate::reliability::level()];
            let (positions, viewing) = g.stream_frames(at, phase, watching, rate);
            data.positions = Some(positions);
            data.viewing = viewing;
            if let Some(outcome) = &g.result
                && !g.announced
            {
                Club::Snow.settled();
                data.result = Some(control(&json!({"type":"snow","op":"result","key":g.key,
                    "winners":outcome.winners,"reason":outcome.reason,"elapsed":g.elapsed(),"rounds":g.rounds_log,"lines":g.lines()})));
            }
            g.sent(at, phase)
        }
        data
    }
    fn send(&self, m: &Member) -> bool {
        (if m.watch.is_some() {
            &self.viewing
        } else {
            &self.positions
        })
        .as_ref()
        .is_none_or(|p| m.send(p))
            && self.result.as_ref().is_none_or(|p| m.send(p))
    }
}
// Cross-room effects are drained while no actors are mutating their games.
// Removing one slow socket can synchronously revoke offers in another room.
#[derive(Default)]
pub(super) struct Effects {
    at: i64,
    closed: Vec<u32>,
    refresh: Vec<u32>,
    exits: Vec<(u16, u32)>,
    slow: Vec<u16>,
}
impl Effects {
    fn publish(
        &mut self,
        game: &Match,
        frame: Frame,
        members: &BTreeMap<u16, Member>,
        hall: &super::cache::Hall,
    ) {
        let _meter = Club::Snow.send_time();
        let key = game.key;
        self.at = frame.at;
        let mut vacant = true;
        for p in &game.players {
            if p.robot {
                continue;
            }
            let Some(m) = members
                .get(&p.id)
                .filter(|m| m.watch.is_none() && m.snow.key == Some(key))
            else {
                continue;
            };
            if p.gone || frame.end {
                self.exits.push((p.id, key));
                continue;
            }
            vacant = false;
            if !frame.send(m) {
                self.slow.push(p.id)
            }
        }
        if frame.end || vacant {
            crate::diagnostics::event(
                "info",
                "pvp.close",
                json!({"room":key,"vacant":vacant&&!frame.end}),
            );
            self.closed.push(key);
        } else {
            if frame.refresh {
                self.refresh.push(key)
            }
            for id in hall.audience(Club::Snow, key) {
                if let Some(m) = members.get(&id).filter(|m| m.watching(Club::Snow, key))
                    && !frame.send(m)
                {
                    self.slow.push(id)
                }
            }
        }
    }
}
pub(super) fn execute(
    app: &crate::http::App,
    key: u32,
    at: i64,
    actor: Option<(u16, u64)>,
    input: Option<(u16, Motion)>,
) -> Result<(), u16> {
    let mut game = app.concurrent(|hub| {
        hub.actor_valid(actor)?;
        hub.snow.games.remove(&key).ok_or(REVOKED)
    })?;
    let frame = if let Some((id, Motion(motion))) = input {
        if let Some(data) = motion {
            game.update_input(id, data, at)
        }
        None
    } else {
        let watching = app.concurrent(|hub| hub.hall.audience(Club::Snow, key).next().is_some());
        Some(Frame::advance(&mut game, at, watching))
    };
    app.concurrent(|hub| {
        if let Some(frame) = frame {
            hub.actors
                .effects
                .publish(&game, frame, &hub.members, &hub.hall);
        }
        let old = hub.snow.games.insert(key, game);
        debug_assert!(old.is_none());
    });
    Ok(())
}

impl Match {
    fn seat_keys(&self) -> Vec<(usize, u16)> {
        self.players
            .iter()
            .enumerate()
            .filter_map(|(i, p)| (!p.gone && !p.robot).then_some((i, p.id)))
            .collect()
    }
    fn checkpoint(&mut self, at: i64, force: bool) -> anyhow::Result<()> {
        if !crate::archive::enabled() || !force && at - self.last_checkpoint < 5000 {
            return Ok(());
        }
        self.last_checkpoint = at;
        let image = super::recovery::Image {
            key: self.key,
            code: self.code,
            kind: Club::Snow,
            clock: self.frozen_at.unwrap_or(at),
            serial: self.serial(),
            seats: self.seat_keys(),
            data: &*self,
        };
        if force {
            crate::archive::put(Club::Snow.slot(self.key), &image)?;
        } else {
            crate::archive::periodic(Club::Snow.slot(self.key), &image)?;
        }
        Ok(())
    }
}
impl Arena {
    pub(super) fn park(
        &mut self,
        key: u32,
        bytes: &[u8],
        valid: &std::collections::BTreeSet<u16>,
        claimed: &std::collections::HashSet<u16>,
        at: i64,
    ) -> anyhow::Result<std::collections::BTreeSet<u16>> {
        use anyhow::ensure;
        let image: super::recovery::Image<Match> = rmp_serde::from_slice(bytes)?;
        let g = &image.data;
        ensure!(
            self.enabled
                && !self.parked.contains_key(&key)
                && !self.parked.values().any(|v| v.code == g.code)
        );
        ensure!(
            g.key == key
                && g.code == image.code
                && g.serial() == image.serial
                && g.rules.mode == g.mode
        );
        ensure!(
            Rules::select(
                g.mode,
                Some(g.rules.map),
                g.rules.rounds,
                (g.mode == Mode::Team).then_some(g.rules.team_size)
            )
            .is_ok()
        );
        ensure!(
            g.players.len() <= g.rules.seats()
                && g.players.iter().filter(|p| !p.gone).all(|p| p.team <= 2)
        );
        let ids =
            super::recovery::verify(&image, Club::Snow, key, g.seat_keys(), valid, claimed, at)?;
        if !ids.is_empty() {
            let mut g = image.data;
            g.prepare_restore(image.clock);
            for id in g.ids() {
                if !ids.contains(&id) {
                    g.substitute(id, image.clock)
                }
            }
            self.serial = self.serial.max(key);
            self.parked.insert(key, g);
        }
        Ok(ids)
    }
    pub(super) fn reject_recovery(&mut self, key: u32, id: u16, at: i64) {
        if let Some(g) = self
            .parked
            .get_mut(&key)
            .or_else(|| self.games.get_mut(&key))
            && g.recovering
        {
            g.substitute(id, g.frozen_at.unwrap_or(at));
        }
    }
    pub(super) fn activate(&mut self, key: u32, _id: u16, until: i64) {
        if let Some(mut g) = self.parked.remove(&key) {
            for p in g.players.iter_mut().filter(|p| p.offline) {
                p.deadline = until;
            }
            self.games.insert(key, g);
        }
    }
}
impl Hub {
    pub(super) fn thaw_rink(&mut self, key: u32, at: i64) {
        if self.snow.parked.remove(&key).is_some() {
            crate::archive::forget(Club::Snow.slot(key));
            return;
        }
        let Some(g) = self.snow.games.get_mut(&key).filter(|v| v.recovering) else {
            return;
        };
        let held = g.frozen_at.take().unwrap_or(at);
        g.shift(at.saturating_sub(held).max(0), at);
        for id in g.ids() {
            if self
                .members
                .get(&id)
                .is_some_and(|m| m.snow.key == Some(key) && m.watch.is_none())
            {
                if let Some(p) = g.players.iter_mut().find(|p| p.id == id) {
                    p.deadline = at + 15_000;
                }
            } else {
                g.substitute(id, at);
                self.snow.returns.remove(&id);
            }
        }
        g.recovering = false;
        // Re-evaluate readiness only after every offline seat has been resolved.
        g.ready(u16::MAX, at);
        if !self.close_empty_rink(key, at) {
            self.snow_start(key, Some(0))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crash_snow_preserves_authority_but_never_replays_an_input() {
        let mut game = Match::room(61, 123456, Rules::duel(), vec![1, 2], 1000);
        game.ready(1, 1000);
        game.ready(2, 1000);
        for at in (1000..10_000).step_by(50) {
            game.tick(at)
        }
        let image = super::super::recovery::Image {
            key: game.key,
            code: game.code,
            kind: Club::Snow,
            clock: 10_000,
            serial: game.serial(),
            seats: game.seat_keys(),
            data: &game,
        };
        let bytes = rmp_serde::to_vec_named(&image).unwrap();
        let mut arena = Arena::new();
        let valid = [1, 2].into();
        let ids = arena
            .park(game.key, &bytes, &valid, &Default::default(), 11_000)
            .unwrap();
        assert_eq!(ids, valid);
        assert!(arena.games.is_empty());
        arena.activate(game.key, 1, 101_000);
        let restored = &arena.games[&game.key];
        assert!(restored.recovering);
        assert_eq!(restored.phase(10_000), game.phase(10_000));
        assert_eq!(restored.serial(), game.serial());
        assert!(
            restored
                .players
                .iter()
                .all(|p| p.offline && !p.ready && p.deadline == 101_000)
        );
        arena.reject_recovery(game.key, 2, 11_000);
        assert_eq!(arena.games[&game.key].ids(), vec![1]);
        assert!(arena.games[&game.key].players.iter().any(|p| p.robot));
        let mut other = Arena::new();
        assert!(
            other
                .park(62, &bytes, &valid, &Default::default(), 11_000)
                .is_err()
        );
    }
    #[test]
    fn room_opening_checks_room_state_not_a_second_holiday_schedule() {
        let mut arena = Arena::new();
        let room = Match::room(1, 123456, Rules::duel(), vec![1], 0);
        arena.games.insert(1, room);
        assert!(arena.room_openings(1, 1).is_some());
        arena.games.get_mut(&1).unwrap().fill(2);
        assert!(arena.room_openings(1, 2).is_none());
    }
}
