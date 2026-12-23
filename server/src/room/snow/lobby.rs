//! Social and matchmaking rules. Queues contain only currently connected ids.
use super::{
    Arena, Hub, Invitation, Member, Mode, Order, REVOKED, SLOW, TEAM_SIZES, intermission, json,
};

impl Member {
    pub(super) fn available_for_snow(&self) -> bool {
        self.snow.enabled
            && self.snow.key.is_none()
            && !self.snow.busy
            && self.avatar.seat.is_none()
    }
}
impl Arena {
    fn waiting(&self, id: u16) -> Option<usize> {
        self.teams
            .iter()
            .position(|q| q.contains(&id))
            .map(|i| TEAM_SIZES[i])
    }
    fn visitors(&self, mode: Mode, at: i64) -> usize {
        self.games
            .values()
            .filter(|g| g.open(mode, at))
            .map(|g| g.online())
            .sum()
    }
    fn pending(&self, id: u16) -> bool {
        self.invites.iter().any(|q| q.involves(id))
    }
}
impl Hub {
    fn nearby_pair(&self, a: u16, b: u16) -> bool {
        let (Some(left), Some(right)) = (self.members.get(&a), self.members.get(&b)) else {
            return false;
        };
        if a == b
            || !left.available_for_snow()
            || !right.available_for_snow()
            || !right.snow.allow
            || self.snow.waiting(a).is_some()
            || self.snow.waiting(b).is_some()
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
        let team_size = self.snow.waiting(id);
        let queue = team_size.map(|_| Mode::Team);
        let counts = self.snow.teams.each_ref().map(Vec::len);
        self.snow_send(
            id,
            json!({"type":"snow","op":"lobby","at":at,
            "nearby":nearby,"queue":queue,"teamSize":team_size,"teamCounts":counts,
            "closed":intermission(at),"counts":{"duel":self.snow.visitors(Mode::Duel,at),
            "team":counts[0],"free":self.snow.visitors(Mode::Free,at)}}),
        );
    }
    pub(super) fn cancel_snow(&mut self, id: u16, why: &str) {
        for queue in &mut self.snow.teams {
            queue.retain(|&player| player != id);
        }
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
            self.begin_snow(vec![to, from], Mode::Duel, at, false);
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
        self.begin_snow(vec![q.from, to], Mode::Duel, at, false);
    }
    fn join_team(&mut self, id: u16, size: usize, at: i64) {
        let Some(index) = TEAM_SIZES.iter().position(|&n| n == size) else {
            self.notice(id, "每队可选 2 到 5 人");
            return;
        };
        let total = size * 2;
        if total > self.capacity {
            self.notice(id, "当前服务器容纳不了这场团战，请选择更小的队伍");
            return;
        }
        let queue = &mut self.snow.teams[index];
        queue.push(id);
        if queue.len() == total {
            let ids = std::mem::take(queue);
            self.begin_snow(ids, Mode::Team, at, false);
        }
    }
    pub(in crate::room) fn snow_order(&mut self, id: u16, cmd: Order, at: i64) -> Result<(), u16> {
        if !self.snow.enabled {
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
            match cmd {
                Order::Ready { key } if key == k => game.ready(id, at),
                Order::Quit { key } if key == k => {
                    game.retire(id, at);
                    self.leave_rink(id, key, at);
                }
                Order::Again { key } if key == k => {
                    if intermission(at) {
                        self.notice(id, "跨年烟花即将开始，暂停开局")
                    } else if game.vote(id) {
                        let mode = game.mode;
                        let ids = game.ids();
                        self.snow.games.remove(&k);
                        self.begin_snow(ids, mode, at, true);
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
        if intermission(at) {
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
            Order::Queue { mode, team_size } => {
                if self.snow.pending(id) {
                    self.notice(id, "请先处理约战邀请");
                    return Ok(());
                }
                if self.snow.waiting(id).is_none() {
                    if mode == Mode::Team {
                        self.join_team(id, team_size.unwrap_or(2), at);
                    } else if team_size.is_some() {
                        self.notice(id, "只有红蓝团战能选择每队人数");
                    } else {
                        self.begin_snow(vec![id], mode, at, false);
                    }
                }
                if self.snow.waiting(id).is_some() {
                    self.status_snow(id, at)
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
        let closing = intermission(at);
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
        if self.snow.teams.iter().any(|q| !q.is_empty()) {
            let mut removed = vec![];
            for queue in &mut self.snow.teams {
                queue.retain(|&id| {
                    if !closing
                        && self
                            .members
                            .get(&id)
                            .is_some_and(|m| m.available_for_snow() && at - m.last_seen < 10_000)
                    {
                        true
                    } else {
                        removed.push(id);
                        false
                    }
                });
            }
            for id in removed {
                self.notice(
                    id,
                    if closing {
                        "跨年烟花期间暂停开局"
                    } else {
                        "已退出匹配"
                    },
                )
            }
        }
    }
}
