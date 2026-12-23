//! Short-lived, isolated snowball arenas on the authenticated game socket.
//! A member belongs to the ordinary world OR to exactly one round. No global
//! projectile broadcast, persistent rank, rewards, extra endpoint or database.
mod lobby;
mod play;
use self::play::{Input, MIDNIGHT, Match, Mode, Rules, intermission};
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
        mode: Mode,
        map: Option<usize>,
        rounds: u8,
        #[serde(rename = "teamSize")]
        team_size: Option<usize>,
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
    pub(super) returns: BTreeMap<u16, (u32, bool, super::Pose)>,
    invites: Vec<Invitation>,
    cooldown: BTreeMap<(u16, u16), i64>,
}
impl Arena {
    pub(super) fn rooms(&self) -> usize {
        self.games.len()
    }
    pub(super) fn new() -> Self {
        Self {
            enabled: std::env::var("FMM_SNOW").as_deref() != Ok("0"),
            serial: 0,
            games: BTreeMap::new(),
            returns: BTreeMap::new(),
            invites: vec![],
            cooldown: BTreeMap::new(),
        }
    }
    pub(super) fn location(&self, key: u32, at: i64) -> Option<(&'static str, &'static str)> {
        self.games.get(&key).map(|g| g.location(at))
    }
    fn next(&mut self) -> u32 {
        self.serial = self.serial.wrapping_add(1).max(1);
        self.serial
    }
}
impl Hub {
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
            .filter(|g| g.result.is_none())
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
        if let Some(game) = key.and_then(|k| self.snow.games.get_mut(&k)) {
            if code == REVOKED || code == INVALID {
                game.retire(id, crate::now())
            } else {
                game.missing(id, crate::now())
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
    fn begin_snow(&mut self, ids: Vec<u16>, entry: Entry, at: i64) {
        let rematch = matches!(entry, Entry::Rematch(..));
        // Finish ordinary writes in flight before moving to a separate channel.
        self.flush_saves(at);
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
                        while self.snow.games.values().any(|g| g.code == code) {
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
        let Some(game) = self.snow.games.get(&key) else {
            return;
        };
        let players: Vec<_> = game
            .players
            .iter()
            .map(|p| {
                let mut info =
                    json!({"id":p.id,"team":p.team,"name":if p.id==0{"糯米雪人"}else{"离场玩家"}});
                if !p.gone
                    && let Some(m) = self.members.get(&p.id)
                {
                    info["name"] = json!(m.avatar.data.name);
                    info["dress"] = json!(m.avatar.data.dress);
                    info["art"] = json!(m.avatar.versions);
                }
                info
            })
            .collect();
        let start = control(
            &json!({"type":"snow","op":"start","key":key,"mode":game.mode,"code":game.code,"map":game.rules.map,
             "rounds":game.rules.rounds,"teamSize":game.rules.team_size,"players":players}),
        );
        let roster = reconnect
            .map(|_| control(&json!({"type":"snow","op":"roster","key":key,"players":players})));
        let mut slow = vec![];
        for id in game.ids() {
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
        if self.arrive(id, at, true).is_err() {
            self.remove(id, SLOW)
        }
    }
    pub fn snow_tick(&mut self, at: i64) {
        if !self.snow.enabled {
            return;
        }
        self.lobby_tick(at);
        if self.snow.games.is_empty() {
            return;
        }
        let mut exits = vec![];
        let mut slow = vec![];
        let mut closed = vec![];
        let show = (MIDNIGHT - 10_000..MIDNIGHT + 65_000).contains(&at);
        for (&key, g) in &mut self.snow.games {
            g.tick(at);
            let phase = g.phase(at).0;
            let end = show || (g.result.is_some() && g.until <= at);
            let vacant = g.players.iter().all(|p| p.id == 0 || p.gone);
            if end || vacant {
                crate::diagnostics::event(
                    "info",
                    "pvp.close",
                    json!({"room":key,"midnight":show,"vacant":vacant}),
                );
                closed.push(key)
            }
            let mut frame: Option<Bytes> = None;
            let mut result: Option<Bytes> = None;
            for p in &g.players {
                let Some(m) = self.members.get(&p.id).filter(|m| m.snow.key == Some(key)) else {
                    continue;
                };
                if p.gone || end {
                    exits.push((p.id, key));
                    continue;
                }
                // No need to send frozen state at 20Hz. Every phase change and
                // every hit is sent immediately. One encoding for all receivers.
                if !g.send_due(at, phase) {
                    continue;
                }
                let packet = frame.get_or_insert_with(|| g.frame(at));
                if !m.send(packet) {
                    slow.push(p.id);
                    continue;
                }
                if let Some(outcome) = &g.result
                    && !g.announced
                {
                    let packet = result.get_or_insert_with(|| {
                        control(&json!({"type":"snow","op":"result","key":key,
                        "winners":outcome.winners,"reason":outcome.reason,"elapsed":g.elapsed()}))
                    });
                    if !m.send(packet) {
                        slow.push(p.id)
                    }
                }
            }
            if frame.is_some() {
                g.sent(at, phase)
            }
        }
        for id in slow {
            self.remove(id, SLOW)
        }
        for key in closed {
            self.snow.returns.retain(|_, q| q.0 != key);
            self.snow.games.remove(&key);
        }
        for (id, key) in exits {
            self.leave_rink(id, key, at)
        }
    }
}
