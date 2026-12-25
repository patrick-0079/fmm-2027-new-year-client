//! Invitations and ephemeral, numbered rooms. No waiting list outside the room.
use super::{
    Admission, Arena, BUSY, Club, Entry, Hub, Invitation, Member, Mode, Order, REVOKED, Rules,
    SLOW, json,
};
use rand::seq::IteratorRandom;

impl Member {
    pub(super) fn available_for_snow(&self) -> bool {
        self.snow.enabled && self.in_world() && !self.snow.busy && self.avatar.seat.is_none()
    }
}
impl Arena {
    fn openings(&self, mode: Mode, at: i64) -> usize {
        self.games
            .values()
            .filter(|g| !g.rules.private && g.open(mode, at))
            .count()
    }
    pub(in crate::room) fn pending(&self, id: u16) -> bool {
        self.invites.iter().any(|q| q.involves(id))
    }
}
impl Hub {
    fn nearby_pair(&self, a: u16, b: u16) -> bool {
        let (Some(left), Some(right)) = (self.members.get(&a), self.members.get(&b)) else {
            return false;
        };
        if a == b
            || self.offers.incoming(a)
            || self.offers.incoming(b)
            || !left.available_for_snow()
            || !right.available_for_snow()
            || !right.snow.allow
            || left.avatar.meadow != right.avatar.meadow
        {
            return false;
        }
        left.avatar
            .pose
            .zip(right.avatar.pose)
            .is_some_and(|(l, r)| l.pos.distance(r.pos) <= 12.)
    }
    fn status_snow(&mut self, id: u16, at: i64) {
        let nearby:Vec<_>=self.members.iter().filter(|(b,_)|self.nearby_pair(id,**b)&&!self.snow.pending(**b))
            .map(|(&b,m)|json!({"id":b,"name":m.avatar.data.name,"retry":self.snow.cooldown.get(&(id,b)).copied().unwrap_or(0)}))
            .collect();
        self.snow_send(id,json!({"type":"snow","op":"lobby","at":at,
            "nearby":nearby,"closed":self.arcade.paused(),
            "counts":{"duel":self.snow.openings(Mode::Duel,at),"team":self.snow.openings(Mode::Team,at),
                "free":self.snow.openings(Mode::Free,at),"practice":self.snow.openings(Mode::Practice,at)}}));
    }
    pub(in crate::room) fn cancel_snow(&mut self, id: u16, why: &str) {
        if let Some(pos) = self.snow.invites.iter().position(|q| q.involves(id)) {
            let q = self.snow.invites.remove(pos);
            self.notice(if q.from == id { q.to } else { q.from }, why);
        }
    }
    fn invite_snow(&mut self, from: u16, to: u16, at: i64) {
        if !self.nearby_pair(from, to) {
            self.notice(from, "对方暂时无法约战，请确认相距不超过 12 米");
            return;
        }
        if let Some(pos) = self
            .snow
            .invites
            .iter()
            .position(|q| q.from == to && q.to == from && q.until > at)
        {
            self.snow.invites.remove(pos);
            self.begin_snow(vec![to, from], Entry::New(Rules::duel()), at);
            return;
        }
        if self.snow.pending(from) || self.snow.pending(to) {
            self.notice(from, "已有待处理的邀请");
            return;
        }
        if self.snow.cooldown.get(&(from, to)).is_some_and(|&t| at < t) {
            self.notice(from, "刚刚邀请过这位玩家，稍后再试");
            return;
        }
        let key = self.snow.next();
        let until = at + 10_000;
        self.snow.cooldown.insert((from, to), at + 60_000);
        self.snow.invites.push(Invitation {
            from,
            to,
            key,
            until,
        });
        let name = self.members[&from].avatar.data.name.clone();
        self.snow_send(from,json!({"type":"snow","op":"sent","key":key,"until":until,"name":self.members[&to].avatar.data.name}));
        if self.snow.pending(from) {
            self.snow_send(
                to,
                json!({"type":"snow","op":"invite","key":key,"until":until,"name":name}),
            );
        }
    }
    fn answer_snow(&mut self, to: u16, key: u32, yes: bool, at: i64) {
        let Some(i) = self
            .snow
            .invites
            .iter()
            .position(|q| q.to == to && q.key == key)
        else {
            self.notice(to, "邀请已经失效");
            return;
        };
        let q = self.snow.invites.remove(i);
        if !yes || at >= q.until || !self.nearby_pair(q.from, to) {
            self.snow.cooldown.insert((q.from, to), at + 60_000);
            self.notice(
                q.from,
                if !yes {
                    "对方婉拒了约战"
                } else {
                    "邀请已经失效"
                },
            );
            self.notice(
                to,
                if !yes {
                    "已婉拒邀请"
                } else {
                    "邀请已过期或距离过远"
                },
            );
            return;
        }
        self.snow.cooldown.remove(&(q.from, to));
        self.begin_snow(vec![q.from, to], Entry::New(Rules::duel()), at);
    }
    pub(in crate::room) fn snow_order(&mut self, id: u16, cmd: Order, at: i64) -> Result<(), u16> {
        let _meter = Club::Snow.action();
        if !self.snow.enabled {
            return Ok(());
        }
        if matches!(cmd, Order::Again { .. }) && !self.accepts(Club::Snow, Admission::Again(0)) {
            self.notice(id, BUSY);
            return Ok(());
        }
        let m = self.members.get_mut(&id).ok_or(REVOKED)?;
        if !m.snow.orders.allow(at, 1000, 12) {
            return Err(SLOW);
        }
        if let Order::Options { allow, busy } = cmd {
            m.snow.enabled = true;
            m.snow.allow = allow;
            m.snow.busy = busy;
            let incoming = self.snow.invites.iter().any(|q| q.to == id);
            if busy || (incoming && !allow) {
                self.cancel_snow(id, "对方暂时无法入场")
            }
            return Ok(());
        }
        if let Some(k) = m.snow.key {
            let Some(game) = self.snow.games.get_mut(&k) else {
                return Ok(());
            };
            if game.recovering && !matches!(cmd, Order::Ready { .. } | Order::Quit { .. }) {
                self.notice(id, "等待对手重新连接");
                return Ok(());
            }
            match cmd {
                Order::Ready { key } if key == k => {
                    let before = game.players.iter().any(|p| p.id == id && p.ready);
                    game.ready(id, at);
                    if !before
                        && game.players.iter().any(|p| p.id == id && p.ready)
                        && game.checkpoint(self.arcade.clock(at), true).is_err()
                    {
                        self.abort_room(Club::Snow, k, at, "checkpoint")
                    }
                }
                Order::Quit { key } if key == k => self.drop_snow(id, key, at, false),
                Order::Again { key } if key == k => {
                    if self.arcade.paused() {
                        self.notice(id, "跨年烟花即将开始，暂停开局")
                    } else if game.vote(id) {
                        let entry = Entry::Rematch(game.rules, game.code);
                        let ids = game.ids();
                        self.snow.games.remove(&k);
                        self.dismiss_viewers(super::Club::Snow, k, at);
                        self.begin_snow(ids, entry, at);
                    }
                }
                _ => {}
            }
            return Ok(());
        }
        if matches!(
            cmd,
            Order::Ready { .. } | Order::Quit { .. } | Order::Again { .. }
        ) {
            return Ok(());
        }
        if matches!(cmd, Order::Cancel) {
            self.cancel_snow(id, "对方已取消邀请");
            self.status_snow(id, at);
            return Ok(());
        }
        if matches!(cmd, Order::Lobby) {
            self.status_snow(id, at);
            return Ok(());
        }
        if self.arcade.paused() {
            self.notice(id, "跨年烟花期间暂停开局");
            return Ok(());
        }
        if !m.available_for_snow() {
            self.notice(id, "请先起身并退出其他互动");
            return Ok(());
        }
        match cmd {
            Order::Invite { player } => self.invite_snow(id, player, at),
            Order::Answer { key, yes } => self.answer_snow(id, key, yes, at),
            Order::Create { .. } | Order::Join { .. } if self.snow.pending(id) => {
                self.notice(id, "请先处理约战邀请")
            }
            Order::Create {
                mode,
                map,
                rounds,
                team_size,
                difficulty,
                fill,
                private,
            } => match Rules::select(mode, map, rounds, team_size) {
                Err(why) => self.notice(id, why),
                Ok(rules) if mode == Mode::Team && !fill && rules.seats() > self.capacity => {
                    self.notice(id, "服务器容纳不了这场团战，请选择更小的队伍")
                }
                Ok(rules) => self.begin_snow(
                    vec![id],
                    Entry::New(Rules {
                        difficulty,
                        fill,
                        private,
                        ..rules
                    }),
                    at,
                ),
            },
            Order::Join { mode, code } => {
                let room = self
                    .snow
                    .games
                    .values()
                    .filter(|g| g.open(mode, at) && code.map_or(!g.rules.private, |n| n == g.code))
                    .map(|g| g.key)
                    .choose(&mut rand::thread_rng());
                if let Some(key) = room {
                    self.begin_snow(vec![id], Entry::Join(key), at)
                } else if code.is_some() {
                    self.notice(id, "房间号或模式不符，或房间已满、已结束")
                } else {
                    self.notice(id, "暂无可加入的房间，可以先创建一间")
                }
            }
            _ => {}
        }
        Ok(())
    }
    pub(super) fn lobby_tick(&mut self, at: i64) {
        if !self.snow.cooldown.is_empty() {
            self.snow.cooldown.retain(|_, until| *until > at)
        }
        let closing = self.arcade.paused();
        if !self.snow.invites.is_empty() {
            let mut expired = vec![];
            self.snow.invites.retain(|q| {
                if closing || q.until <= at {
                    expired.push((q.from, q.to));
                    false
                } else {
                    true
                }
            });
            for (a, b) in expired {
                self.snow.cooldown.insert((a, b), at + 60_000);
                self.notice(a, "约战邀请已过期");
                self.notice(b, "约战邀请已过期");
            }
        }
    }
}
