//! A room offer points at an existing game and never reserves a seat. The
//! ordinary snow duel (two players in the world creating a game) stays separate.
use super::{BTreeMap, Budget, Hub, Member, REVOKED, SLOW, Value, control, json, tables};
use serde::{Deserialize, Serialize};

const DURATION: i64 = 15_000;
const RETRY: i64 = 60_000;

#[derive(Clone, Copy, Deserialize, Serialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "camelCase")]
pub enum Game {
    Mahjong,
    Doudizhu,
    Property,
    Snow,
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
pub enum Order {
    Presence { available: bool },
    List { game: Game, key: u32 },
    Send { game: Game, key: u32, to: u16 },
    Reply { token: u32, yes: bool },
    Cancel { token: u32 },
}

#[derive(Default)]
pub(super) struct Preferences {
    available: bool,
    orders: Budget,
    sends: Budget,
}

#[derive(Clone, Copy)]
struct Offer {
    from: u16,
    to: u16,
    game: Game,
    key: u32,
    until: i64,
}

#[derive(Default)]
pub(super) struct Book {
    pending: BTreeMap<u32, Offer>,
    cooldown: BTreeMap<(u16, u16), i64>,
    serial: u32,
    sweep: i64,
}

impl Book {
    pub(super) fn incoming(&self, id: u16) -> bool {
        self.pending.values().any(|q| q.to == id)
    }
    fn retry(&self, from: u16, to: u16) -> i64 {
        self.cooldown.get(&(from, to)).copied().unwrap_or(0)
    }
    fn remaining(&self, game: Game, key: u32, free: usize) -> usize {
        let outstanding = self
            .pending
            .values()
            .filter(|q| q.game == game && q.key == key)
            .count();
        free.saturating_sub(outstanding)
    }
}

impl Game {
    pub(super) fn kind(self) -> Option<tables::Kind> {
        match self {
            Self::Mahjong => Some(tables::Kind::Mahjong),
            Self::Doudizhu => Some(tables::Kind::Doudizhu),
            Self::Property => Some(tables::Kind::Property),
            Self::Snow => None,
        }
    }
    fn member(self, m: &Member, key: u32) -> bool {
        if m.watch.is_some() {
            return false;
        }
        if self == Self::Snow {
            m.snow.key == Some(key)
        } else {
            m.table.key == Some(key)
        }
    }
}

impl Hub {
    fn offer_send(&mut self, id: u16, mut msg: Value) {
        msg["type"] = json!("roomInvite");
        if self
            .members
            .get(&id)
            .is_some_and(|m| !m.send(&control(&msg)))
        {
            self.remove(id, SLOW)
        }
    }

    fn openings(
        &self,
        from: u16,
        game: Game,
        key: u32,
        at: i64,
    ) -> Option<(u32, usize, &'static str)> {
        if !game.member(self.members.get(&from)?, key) {
            return None;
        }
        if let Some(kind) = game.kind() {
            let (code, free) = self.tables.room_openings(key, kind)?;
            Some((code, free, ""))
        } else {
            self.snow.room_openings(key, at)
        }
    }

    // A room member's world pose is frozen at the entry point. Never compare
    // arena coordinates with those of players in town or in the meadow.
    fn invite_near(&self, from: u16, to: u16, game: Game) -> bool {
        let (Some(a), Some(b)) = (self.members.get(&from), self.members.get(&to)) else {
            return false;
        };
        from != to
            && b.offers.available
            && b.in_world()
            && b.avatar.seat.is_none()
            // Browsing a game lobby may block a direct duel, but the player
            // can separately opt in to receiving named room invitations.
            && (game != Game::Snow || b.snow.enabled)
            && a.avatar.meadow == b.avatar.meadow
            && a.avatar
                .pose
                .zip(b.avatar.pose)
                .is_some_and(|(l, r)| l.pos.distance(r.pos) <= 12.)
            && !self.snow.pending(to)
            && !self.tables.reserved(to)
    }

    fn invite_list(&mut self, id: u16, game: Game, key: u32, at: i64) {
        let Some((code, free, _)) = self.openings(id, game, key, at) else {
            self.offer_send(
                id,
                json!({"op":"closed","game":game,"key":key,"message":"房间已满或暂时无法加入"}),
            );
            return;
        };
        let people: Vec<_> = self
            .members
            .iter()
            .filter_map(|(&to, m)| {
                if !self.invite_near(id, to, game) {
                    return None;
                }
                let mut row =
                    json!({"id":to,"name":m.avatar.data.name,"retry":self.offers.retry(id,to)});
                if let Some((&token, q)) = self.offers.pending.iter().find(|(_, q)| q.to == to) {
                    if q.from != id || q.game != game || q.key != key {
                        return None;
                    }
                    row["token"] = json!(token);
                    row["until"] = json!(q.until);
                }
                Some(row)
            })
            .collect();
        self.offer_send(
            id,
            json!({"op":"list","game":game,"key":key,"code":code,"free":free,
            "remaining":self.offers.remaining(game,key,free),"people":people}),
        );
    }

    fn invite_player(&mut self, from: u16, game: Game, key: u32, to: u16, at: i64) {
        let Some((code, free, mode)) = self.openings(from, game, key, at) else {
            self.invite_list(from, game, key, at);
            return;
        };
        let message = if !self.invite_near(from, to, game) || self.offers.incoming(to) {
            "对方暂时无法接收邀请"
        } else if self.offers.remaining(game, key, free) == 0 {
            "已邀请足够的玩家，请等待回应"
        } else if self.offers.retry(from, to) > at {
            "刚刚邀请过这位玩家，请稍后再试"
        } else if !self
            .members
            .get_mut(&from)
            .unwrap()
            .offers
            .sends
            .allow(at, 30_000, 12)
        {
            "邀请过于频繁，请稍后再试"
        } else {
            ""
        };
        if !message.is_empty() {
            self.offer_send(from, json!({"op":"notice","message":message}));
        } else {
            self.offers.serial = self.offers.serial.wrapping_add(1).max(1);
            let token = self.offers.serial;
            let until = at + DURATION;
            self.offers.cooldown.insert((from, to), at + RETRY);
            self.offers.pending.insert(
                token,
                Offer {
                    from,
                    to,
                    game,
                    key,
                    until,
                },
            );
            self.offer_send(
                to,
                json!({"op":"offer","token":token,"game":game,"key":key,
                "code":code,"mode":mode,"name":self.members[&from].avatar.data.name,"until":until}),
            );
        }
        self.invite_list(from, game, key, at);
    }

    fn end_offer(&mut self, token: u32, message: &str) {
        if let Some(q) = self.offers.pending.remove(&token) {
            for id in [q.from, q.to] {
                self.offer_send(id, json!({"op":"end","token":token,"message":message}));
            }
        }
    }

    fn reply_room(&mut self, to: u16, token: u32, yes: bool, at: i64) -> Result<(), u16> {
        let Some(&q) = self.offers.pending.get(&token).filter(|q| q.to == to) else {
            self.offer_send(to, json!({"op":"end","token":token,"message":"邀请已失效"}));
            return Ok(());
        };
        if !yes {
            self.end_offer(token, "邀请已婉拒");
            return Ok(());
        }
        // Check again under the hub lock, including any just-committed seat,
        // scene or account changes. Never fall back to some other open room.
        self.flush_shots(at);
        let Some((code, _, _)) = self.openings(q.from, q.game, q.key, at).filter(|_| {
            q.until > at
                && self.offers.pending.contains_key(&token)
                && self.invite_near(q.from, to, q.game)
        }) else {
            self.end_offer(token, "邀请已失效");
            return Ok(());
        };
        self.offers.pending.remove(&token);
        let result = if let Some(kind) = q.game.kind() {
            self.table_order(to, kind, tables::Order::Join { code: Some(code) }, at)
        } else {
            self.join_invited_snow(to, q.key, at);
            Ok(())
        };
        let ok = self
            .members
            .get(&to)
            .is_some_and(|m| q.game.member(m, q.key));
        if ok {
            self.offers.cooldown.remove(&(q.from, to));
        }
        for id in [q.from, to] {
            self.offer_send(id,json!({"op":"end","token":token,"message":if ok {"已加入房间"} else {"未能加入房间"}}));
        }
        result
    }

    pub(super) fn cancel_room_invites(&mut self, id: u16) {
        let affected: Vec<_> = self
            .offers
            .pending
            .iter()
            .filter_map(|(&k, q)| (q.to == id || q.from == id).then_some(k))
            .collect();
        for token in affected {
            self.end_offer(token, "玩家已离开，邀请失效")
        }
    }

    pub(super) fn invite_order(&mut self, id: u16, cmd: Order, at: i64) -> Result<(), u16> {
        let m = self.members.get_mut(&id).ok_or(REVOKED)?;
        if !m.offers.orders.allow(at, 1000, 12) {
            return Err(SLOW);
        }
        match cmd {
            Order::Presence { available } => {
                m.offers.available = available;
                if !available && self.offers.incoming(id) {
                    self.cancel_room_invites(id);
                }
            }
            Order::List { game, key } => self.invite_list(id, game, key, at),
            Order::Send { game, key, to } => self.invite_player(id, game, key, to, at),
            Order::Reply { token, yes } => return self.reply_room(id, token, yes, at),
            Order::Cancel { token } => {
                if self
                    .offers
                    .pending
                    .get(&token)
                    .is_some_and(|q| q.from == id)
                {
                    self.end_offer(token, "邀请已撤回")
                }
            }
        }
        Ok(())
    }

    pub(super) fn invite_tick(&mut self, at: i64) {
        if self.offers.sweep > at {
            return;
        }
        self.offers.sweep = at + 250;
        self.offers.cooldown.retain(|_, t| *t > at);
        if self.offers.pending.is_empty() {
            return;
        }
        // Ordinary joins take priority. If a seat disappears, keep just
        // the oldest offers that still fit, regardless of who sent them.
        let mut keep: Vec<(Game, u32)> = Vec::new();
        let mut expired = Vec::new();
        for (&token, q) in &self.offers.pending {
            if q.until <= at {
                expired.push((token, "邀请已过期"));
                continue;
            }
            if !self.invite_near(q.from, q.to, q.game) {
                expired.push((token, "对方已离开附近或正在忙"));
                continue;
            }
            let n = keep.iter().filter(|&&r| r == (q.game, q.key)).count();
            if self
                .openings(q.from, q.game, q.key, at)
                .is_none_or(|(_, free, _)| free <= n)
            {
                expired.push((token, "房间已满或暂时无法加入"));
                continue;
            }
            keep.push((q.game, q.key));
        }
        for (token, message) in expired {
            self.end_offer(token, message);
        }
    }
}
