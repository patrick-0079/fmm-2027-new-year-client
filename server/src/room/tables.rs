//! Shared, transient tables. The room code identifies a table, never a player.
//! Seats, consent epochs and disconnect reservations span the games, while
//! dealing, legal actions, scores and private views belong to each ruleset.
use super::Bytes;
use super::protection::{Admission, BUSY, Cost};
use super::{BTreeMap, Budget, Hub, Pose, REVOKED, SLOW, Value, control, json};
use super::{doudizhu, invites::Game as Club, mahjong, property};
use crate::{http::App, wire};
use rand::{Rng, seq::IteratorRandom};
use serde::Deserialize;
use std::array;

#[derive(Deserialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum MahjongMode {
    Endless,
    Hanchan,
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
pub enum Order {
    Lobby,
    Create {
        #[serde(default)]
        mode: Option<MahjongMode>,
        #[serde(default)]
        difficulty: super::Difficulty,
        #[serde(default)]
        private: bool,
        #[serde(default)]
        fill: bool,
    },
    Build {
        #[serde(default)]
        difficulty: super::Difficulty,
        #[serde(default)]
        private: bool,
        rules: property::Rules,
    },
    Options {
        key: u32,
        hand: u32,
        rent: bool,
        guard: bool,
        #[serde(default, rename = "shieldFirst")]
        shield_first: bool,
        auto: bool,
    },
    Join {
        code: Option<u32>,
    },
    Return,
    Ready {
        key: u32,
        epoch: u32,
        yes: bool,
    },
    Act {
        key: u32,
        hand: u32,
        step: u32,
        choice: usize,
    },
    Bid {
        key: u32,
        hand: u32,
        step: u32,
        value: u8,
    },
    Play {
        key: u32,
        hand: u32,
        step: u32,
        cards: Vec<u8>,
    },
    Pass {
        key: u32,
        hand: u32,
        step: u32,
    },
    Leave {
        key: u32,
    },
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Kind {
    Mahjong,
    Doudizhu,
    Property,
}
use Kind::{Doudizhu, Mahjong, Property};
impl Order {
    fn turn(&self) -> Option<(u32, u32, u32)> {
        match *self {
            Self::Act {
                key, hand, step, ..
            }
            | Self::Bid {
                key, hand, step, ..
            }
            | Self::Pass { key, hand, step }
            | Self::Play {
                key, hand, step, ..
            } => Some((key, hand, step)),
            _ => None,
        }
    }
    pub(super) fn game_action(&self) -> bool {
        self.turn().is_some()
    }
}
impl Kind {
    pub fn tag(self) -> &'static str {
        match self {
            Mahjong => "mahjong",
            Doudizhu => "doudizhu",
            Property => "property",
        }
    }
    fn name(self) -> &'static str {
        match self {
            Mahjong => "花灯雀舍",
            Doudizhu => "花火斗地主",
            Property => "星愿大富翁",
        }
    }
    fn size(self) -> usize {
        match self {
            Mahjong => 4,
            Doudizhu => 3,
            Property => 4,
        }
    }
    fn event(self, stage: Stage, fields: Value) {
        use Stage::*;
        let label = match (self, stage) {
            (Mahjong, Enter) => "mahjong.enter",
            (Doudizhu, Enter) => "doudizhu.enter",
            (Mahjong, Leave) => "mahjong.leave",
            (Doudizhu, Leave) => "doudizhu.leave",
            (Mahjong, Start) => "mahjong.start",
            (Doudizhu, Start) => "doudizhu.start",
            (Mahjong, Finish) => "mahjong.finish",
            (Doudizhu, Finish) => "doudizhu.finish",
            (Property, Enter) => "property.enter",
            (Property, Leave) => "property.leave",
            (Property, Start) => "property.start",
            (Property, Finish) => "property.finish",
        };
        crate::diagnostics::event("info", label, fields)
    }
}
enum Stage {
    Enter,
    Leave,
    Start,
    Finish,
}
#[derive(serde::Serialize, serde::Deserialize, Clone, Copy)]
enum Bank {
    Tiles(mahjong::Bank),
    Cards([i32; 3]),
    Estates(property::Rules, [i32; 6]),
}
impl Bank {
    fn new_hanchan() -> Self {
        Self::Tiles(mahjong::Bank::new_hanchan(
            rand::thread_rng().gen_range(0..4),
        ))
    }
    fn describe_mahjong(&self, frame: &mut Value) {
        if let Self::Tiles(m) = self {
            frame["mode"] = json!(if m.hanchan { "hanchan" } else { "endless" });
            frame["round"] = json!(m.round);
            frame["finished"] = json!(m.finished);
        }
    }
    fn new(kind: Kind) -> Self {
        match kind {
            Mahjong => Self::Tiles(mahjong::Bank::new(rand::thread_rng().gen_range(0..4))),
            Doudizhu => Self::Cards([0; 3]),
            Property => {
                let rules = property::Rules::default();
                Self::Estates(rules, [rules.cash; 6])
            }
        }
    }
    fn kind(&self) -> Kind {
        match self {
            Self::Tiles(_) => Mahjong,
            Self::Cards(_) => Doudizhu,
            Self::Estates(..) => Property,
        }
    }
    fn points(&self) -> &[i32] {
        match self {
            Self::Tiles(b) => &b.points,
            Self::Cards(p) => p,
            Self::Estates(settings, p) => &p[..settings.seats],
        }
    }
    fn deal(self, at: i64) -> Hand {
        let rng = &mut rand::thread_rng();
        match self {
            Self::Tiles(b) => Hand::Tiles(Box::new(mahjong::Hand::deal(b, at, rng))),
            Self::Cards(b) => Hand::Cards(Box::new(doudizhu::Hand::deal(b, at, rng))),
            Self::Estates(r, _) => {
                Hand::Estates(Box::new(property::Game::deal(r, at, rand::random())))
            }
        }
    }
}
#[derive(serde::Serialize, serde::Deserialize)]
enum Hand {
    Tiles(Box<mahjong::Hand>),
    Cards(Box<doudizhu::Hand>),
    Estates(Box<property::Game>),
}
impl Hand {
    fn step(&self) -> u32 {
        match self {
            Self::Tiles(h) => h.step,
            Self::Cards(h) => h.step,
            Self::Estates(g) => g.step,
        }
    }
    fn balance(&self) -> Bank {
        match self {
            Self::Tiles(h) => Bank::Tiles(h.bank),
            Self::Cards(h) => Bank::Cards(h.points),
            Self::Estates(g) => Bank::Estates(g.rules(), g.points()),
        }
    }
    fn take_report(&mut self) -> Option<Value> {
        match self {
            Self::Tiles(h) => h.result.take(),
            Self::Cards(h) => h.result.take(),
            Self::Estates(g) => g.result.take(),
        }
    }
    fn view(&self, i: usize, at: i64) -> Value {
        match self {
            Self::Tiles(h) => h.view(i),
            Self::Cards(h) => h.view(i),
            Self::Estates(g) => g.view(i, at),
        }
    }
    // The gallery can inspect every dealt hand, never a seat's legal actions,
    // preferences or undealt cards. It is only reachable from a listed room.
    fn public(&self, at: i64) -> Value {
        match self {
            Self::Tiles(h) => h.gallery(),
            Self::Cards(h) => h.gallery(),
            Self::Estates(g) => g.gallery(at),
        }
    }
    fn shift(&mut self, delta: i64) {
        match self {
            Self::Tiles(g) => g.shift(delta),
            Self::Cards(g) => g.shift(delta),
            Self::Estates(g) => g.shift(delta),
        }
    }
    fn tick(
        &mut self,
        at: i64,
        seats: &[Option<Participant>],
        difficulty: super::Difficulty,
    ) -> bool {
        let away = |i: usize| {
            seats
                .get(i)
                .and_then(|s| s.as_ref())
                .is_some_and(|p| p.away || p.id == 0)
        };
        match self {
            Self::Tiles(h) => h.play_tick(at, array::from_fn(away), difficulty),
            Self::Cards(h) => h.play_tick(at, array::from_fn(away), difficulty),
            Self::Estates(g) => g.play_tick(at, array::from_fn(away), difficulty),
        }
    }
    fn apply(&mut self, i: usize, cmd: Order, at: i64) -> bool {
        match (self, cmd) {
            (Self::Tiles(h), Order::Act { step, choice, .. }) => h.choose(i, step, choice, at),
            (Self::Estates(g), Order::Act { choice, .. }) => g.apply(i, choice, at),
            (Self::Cards(h), Order::Play { cards, .. }) => h.play(i, cards, at),
            (Self::Cards(h), Order::Pass { .. }) => h.pass(i, at),
            (Self::Cards(h), Order::Bid { value, .. }) => h.bid(i, value, at),
            _ => false,
        }
    }
}

#[derive(Default)]
pub(super) struct Seat {
    pub(super) key: Option<u32>,
    pub(super) orders: Budget,
    pub(super) pieces: bool,
}
type ReturnPlace = Option<(bool, Pose)>;
#[derive(serde::Serialize, serde::Deserialize)]
struct Participant {
    id: u16,
    name: String,
    ready: bool,
    away: bool,
    // An explicit departure returns to the world, while a socket failure
    // automatically restores the active hand on the next authenticated join.
    quit: bool,
    home: ReturnPlace,
    piece: Option<Value>,
}
impl Participant {
    fn control(&self, recovering: bool) -> &'static str {
        if self.quit {
            "left"
        } else if self.id == 0 {
            "bot"
        } else if self.away && recovering {
            "reconnecting"
        } else if self.away {
            "away"
        } else {
            "player"
        }
    }
    fn new(id: u16, name: String, home: ReturnPlace) -> Self {
        Self {
            id,
            name,
            home,
            piece: None,
            away: false,
            quit: false,
            ready: false,
        }
    }
}
#[derive(serde::Serialize, serde::Deserialize)]
struct Table {
    // All recipients of a public transition get this same serial. A choice
    // token may legally span multiple transitions (e.g. simultaneous wishes).
    broadcast: u64,
    // The public history cannot refer to any private frame or vice versa.
    #[serde(skip)]
    streams: Vec<wire::History>,
    #[serde(skip)]
    recovering: bool,
    #[serde(skip)]
    frozen_at: Option<i64>,
    #[serde(skip)]
    spectators: wire::History,
    key: u32,
    code: u32,
    seats: Vec<Option<Participant>>,
    epoch: u32,
    number: u32,
    // The most recent deal owns the bank, including any unclaimed sticks.
    // Zero is a permanent fill bot in that seat. Never reconstruct this
    // from the seats at settlement: an absent human may now be a bot.
    #[serde(default)]
    lineup: Vec<u16>,
    confirm_at: Option<i64>,
    bank: Bank,
    hand: Option<Hand>,
    report: Option<Value>,
    layout_dirty: bool,
    fill: bool,
    private: bool,
    #[serde(default)]
    difficulty: super::Difficulty,
}
impl Table {
    fn new(key: u32, code: u32, kind: Kind) -> Self {
        Self {
            broadcast: 0,
            streams: Vec::new(),
            recovering: false,
            frozen_at: None,
            spectators: wire::History::default(),
            key,
            code,
            seats: (0..kind.size()).map(|_| None).collect(),
            epoch: 0,
            number: 0,
            lineup: Vec::new(),
            confirm_at: None,
            bank: Bank::new(kind),
            hand: None,
            report: None,
            layout_dirty: true,
            fill: false,
            private: false,
            difficulty: Default::default(),
        }
    }
    fn index(&self, id: u16) -> Option<usize> {
        self.seats
            .iter()
            .position(|s| s.as_ref().is_some_and(|p| p.id == id))
    }
    fn listed(&self) -> bool {
        !self.recovering && !self.private && !self.vacant()
    }
    fn vacant(&self) -> bool {
        !self.seats.iter().flatten().any(|p| p.id != 0 && !p.away)
    }
    fn host(&self) -> Option<usize> {
        self.seats
            .iter()
            .position(|s| s.as_ref().is_some_and(|p| p.id != 0 && !p.away))
    }
    fn replace_with_bot(&mut self, i: usize) {
        let Some(p) = self.seats[i].as_mut() else {
            return;
        };
        p.id = 0;
        p.piece = None;
        p.quit = true;
        p.away = true;
    }
    fn open(&self) -> bool {
        !self.recovering && self.hand.is_none() && self.seats.iter().any(Option::is_none)
    }
    fn reset_ready(&mut self) {
        self.confirm_at = None;
        self.epoch = self.epoch.wrapping_add(1);
        for p in self.seats.iter_mut().flatten() {
            p.ready = false
        }
    }
    fn join(&mut self, p: Participant) -> bool {
        if let Some(i) = self.index(p.id) {
            if let Some(prev) = &self.seats[i]
                && prev.away
                && (self.hand.is_some() || self.recovering && !prev.quit)
            {
                if let Some(Hand::Estates(g)) = &mut self.hand {
                    g.reconnect(i);
                }
                self.layout_dirty = true;
                self.seats[i] = Some(p);
                return true;
            }
            return false;
        }
        let Some(i) = self.seats.iter().position(Option::is_none) else {
            return false;
        };
        if self.hand.is_some() {
            return false;
        }
        self.layout_dirty = true;
        // A visitor may have occupied a returning player's seat while
        // waiting. Only rearrange unconfirmed seats, never the score bank.
        let seat = self.lineup.iter().position(|&id| id == p.id).unwrap_or(i);
        self.seats.swap(i, seat);
        self.seats[seat] = Some(p);
        self.reset_ready();
        true
    }
    fn leave(&mut self, id: u16, quit: bool) {
        let Some(i) = self.index(id) else { return };
        self.layout_dirty = true;
        if self.hand.is_some() {
            let p = self.seats[i].as_mut().unwrap();
            p.away = true;
            p.quit = quit;
            if quit && self.bank.kind() == Property {
                self.replace_with_bot(i)
            }
        } else {
            self.seats[i] = None;
            self.reset_ready()
        }
    }
    fn ready(&mut self, id: u16, epoch: u32, yes: bool, at: i64) -> bool {
        let fill = self.fill;
        if epoch != self.epoch || self.hand.is_some() || (self.open() && !fill) {
            return false;
        }
        let Some(i) = self.index(id) else {
            return false;
        };
        self.seats[i].as_mut().unwrap().ready = yes;
        // Votes arrive on independent sockets. Do not deal between two
        // nearly simultaneous votes when one player is cancelling.
        if self.seats.iter().flatten().all(|s| s.ready && !s.away) {
            self.confirm_at.get_or_insert(at.saturating_add(50));
        } else {
            self.confirm_at = None;
        }
        true
    }
    // Waiting-room preview and actual deal use exactly the same comparison.
    // Empty seats count as bots only when fill is enabled. A legacy snapshot
    // without a lineup can finish its hand, but cannot carry into another.
    fn score_reset(&self) -> bool {
        self.bank.kind() != Property
            && self.number != 0
            && self.hand.is_none()
            && (self.fill || self.seats.iter().all(Option::is_some))
            && self
                .lineup
                .iter()
                .copied()
                .ne(self.seats.iter().map(|s| s.as_ref().map_or(0, |p| p.id)))
    }
    fn confirmed(&mut self, at: i64) -> bool {
        if self.confirm_at.is_some_and(|deadline| at >= deadline)
            && self.hand.is_none()
            && (!self.open() || self.fill)
            && !self.vacant()
            && self.seats.iter().flatten().all(|s| s.ready && !s.away)
        {
            if self.fill {
                for (j, seat) in self.seats.iter_mut().enumerate() {
                    if seat.is_none() {
                        *seat = Some(Participant::new(
                            0,
                            ["米团", "小栗", "雪花", "桃酥", "团子", "阿星"][j].into(),
                            None,
                        ));
                    }
                }
            }
            if self.bank.kind() != Property {
                // A new half-game is a fresh bank, not a new room. Keep
                // the hand serial monotonic to reject delayed actions.
                let changed = self.score_reset();
                if let Bank::Tiles(m) = self.bank
                    && m.hanchan
                    && (m.finished || changed)
                {
                    self.bank = Bank::new_hanchan();
                } else if changed {
                    self.bank = Bank::new(self.bank.kind());
                }
                self.lineup.clear();
                self.lineup
                    .extend(self.seats.iter().flatten().map(|p| p.id));
            }
            self.layout_dirty = true;
            self.number = self.number.wrapping_add(1);
            self.reset_ready();
            self.report = None;
            self.hand = Some(self.bank.deal(at));
            self.bank
                .kind()
                .event(Stage::Start, json!({"room":self.key,"hand":self.number}));
            return true;
        }
        false
    }
    fn settle(&mut self) {
        let Some(hand) = self.hand.as_mut() else {
            return;
        };
        let Some(mut r) = hand.take_report() else {
            return;
        };
        Club::for_table(self.bank.kind()).settled();
        self.bank = hand.balance();
        r["controls"] = json!(
            self.seats
                .iter()
                .flatten()
                .map(|p| p.control(false))
                .collect::<Vec<_>>()
        );
        r["bots"] = json!(
            self.seats
                .iter()
                .flatten()
                .map(|s| s.id == 0 || s.away)
                .collect::<Vec<_>>()
        );
        r["names"] = json!(
            self.seats
                .iter()
                .flatten()
                .map(|p| &p.name)
                .collect::<Vec<_>>()
        );
        r["points"] = json!(self.bank.points());
        r["number"] = json!(self.number);
        self.bank.kind().event(
            Stage::Finish,
            json!({"room":self.key,"hand":self.number,"reason":r["reason"]}),
        );
        for seat in &mut self.seats {
            let p = seat.as_ref().unwrap();
            if p.away || p.id == 0 {
                *seat = None
            }
        }
        if let Bank::Estates(r, p) = &mut self.bank {
            *p = [r.cash; 6]
        }
        self.layout_dirty = true;
        self.report = Some(r);
        self.hand = None;
        self.reset_ready()
    }
    fn tick(&mut self, at: i64) -> bool {
        if self.recovering {
            return false;
        }
        let _meter = Club::for_table(self.bank.kind()).calc();
        if self.confirm_at.is_some() && crate::reliability::gate() >= 4 {
            self.reset_ready();
            return true;
        }
        let _time = crate::metrics::Time::TableTick.span();
        if self.confirmed(at) {
            return true;
        }
        if self
            .hand
            .as_mut()
            .is_some_and(|hand| hand.tick(at, &self.seats, self.difficulty))
        {
            self.settle();
            return true;
        }
        false
    }
    // A personal reply does not consume a room broadcast serial. Other
    // participants must not learn the order of private decisions.
    fn play(&mut self, i: usize, cmd: Order, at: i64) -> Option<Value> {
        let kind = self.bank.kind();
        if self.recovering {
            return Some(
                json!({"type":kind.tag(),"op":"notice","message":"正在等待同桌玩家重新连接"}),
            );
        }
        let notice = |message: &str| json!({"type":kind.tag(),"op":"notice","message":message});
        let Some((_, _, step)) = cmd
            .turn()
            .filter(|(k, h, _)| self.key == *k && self.number == *h)
        else {
            return Some(notice("已在房间中"));
        };
        if self.tick(at) && self.hand.as_ref().is_none_or(|h| h.step() != step) {
            return None;
        }
        if !self
            .hand
            .as_mut()
            .is_some_and(|h| h.step() == step && h.apply(i, cmd, at))
        {
            return Some(notice("操作无效或已过期，请重新选择"));
        }
        self.settle();
        if kind != Property && self.hand.as_ref().is_some_and(|h| h.step() == step) {
            let mut ack = self.view(i, at);
            ack["personal"] = json!(true);
            return Some(ack);
        }
        None
    }
    fn view(&self, i: usize, at: i64) -> Value {
        self.frame(i, at, false)
    }
    fn frame(&self, i: usize, at: i64, watching: bool) -> Value {
        let b = self.hand.as_ref().map_or(self.bank, Hand::balance);
        let seats: Vec<_> = self
            .seats
            .iter()
            .enumerate()
            .map(|(j, s)| {
                s.as_ref().map(|p| {
                    let newcomer = self.hand.is_none() && self.lineup.get(j) != Some(&p.id);
                    let points = match b {
                        Bank::Tiles(m) if newcomer => mahjong::Bank::starting_points(m.hanchan),
                        Bank::Cards(_) if newcomer => 0,
                        _ => b.points()[j],
                    };
                    json!({"name":p.name,"points":points,"ready":p.ready,"away":p.away,"bot":p.id==0 || (p.away && (!self.recovering || p.quit)),"control":p.control(self.recovering)})
                })
            })
            .collect();
        let mut frame = json!({"type":b.kind().tag(),"op":"table","difficulty":self.difficulty,"key":self.key,"code":self.code,
            "self":if watching{None}else{Some(i)},"watch":watching,"broadcast":self.broadcast,"host":self.host(),"private":self.private,"fill":self.fill,"at":at,"seats":seats,"epoch":self.epoch,"number":self.number,
            "play":self.hand.as_ref().map(|h|if watching{h.public(at)}else{h.view(i,at)}),"report":self.report});
        if let Bank::Estates(r, _) = b {
            frame["rules"] = json!(r);
            for (seat, meta) in self
                .seats
                .iter()
                .zip(frame["seats"].as_array_mut().unwrap())
            {
                if let Some(p) = seat
                    && self.layout_dirty
                {
                    meta["piece"] = json!(p.piece);
                }
            }
            if self.layout_dirty
                && let Some(Hand::Estates(g)) = &self.hand
            {
                frame["board"] = g.layout();
            }
        }
        if self.score_reset() {
            frame["scoreReset"] = json!(true);
        }
        if let Bank::Tiles(m) = b {
            b.describe_mahjong(&mut frame);
            frame["initialPoints"] = json!(m.initial_points());
            frame["dealer"] = json!(m.dealer);
            frame["honba"] = json!(m.honba);
            frame["sticks"] = json!(m.sticks);
        }
        frame
    }
}
pub(super) struct Tables {
    mahjong: bool,
    doudizhu: bool,
    property: bool,
    games: BTreeMap<u32, Table>,
    parked: BTreeMap<u32, Table>,
    serial: u32,
}
impl Tables {
    pub(super) fn discard(&mut self, key: u32) {
        self.games.remove(&key);
    }
    pub(super) fn costs(&self) -> impl Iterator<Item = Cost> + '_ {
        self.games.values().map(|t| {
            let humans = t
                .seats
                .iter()
                .flatten()
                .filter(|p| !p.away && p.id != 0)
                .count();
            Cost {
                game: Club::for_table(t.bank.kind()),
                key: t.key,
                live: t.hand.is_some(),
                humans,
                bots: t.seats.iter().flatten().count() - humans,
                reserved: if t.fill {
                    t.seats.iter().filter(|p| p.is_none()).count()
                } else {
                    0
                },
                progress: t.broadcast,
                private: t.private,
            }
        })
    }
    pub(super) fn keys(&self) -> impl Iterator<Item = u32> + '_ {
        self.games.keys().copied()
    }
    pub(super) fn room_openings(&self, key: u32, kind: Kind) -> Option<(u32, usize)> {
        let t = self.games.get(&key)?;
        (t.bank.kind() == kind && !t.private && t.open())
            .then(|| (t.code, t.seats.iter().filter(|s| s.is_none()).count()))
    }
    pub(super) fn reserved(&self, id: u16) -> bool {
        self.find(id).is_some()
    }
    pub(super) fn new() -> Self {
        Self {
            mahjong: std::env::var("FMM_MAHJONG").as_deref() != Ok("0"),
            doudizhu: std::env::var("FMM_DOUDIZHU").as_deref() != Ok("0"),
            property: std::env::var("FMM_PROPERTY").as_deref() != Ok("0"),
            games: BTreeMap::new(),
            parked: BTreeMap::new(),
            serial: 0,
        }
    }
    pub(super) fn enabled(&self, kind: Kind) -> bool {
        match kind {
            Mahjong => self.mahjong,
            Doudizhu => self.doudizhu,
            Property => self.property,
        }
    }
    pub(super) fn robots(&self) -> usize {
        self.games
            .values()
            .map(|g| g.seats.iter().flatten().filter(|p| p.id == 0).count())
            .sum()
    }
    pub(super) fn rooms(&self, kind: Kind) -> usize {
        self.games
            .values()
            .filter(|t| t.bank.kind() == kind)
            .count()
    }
    fn find(&self, id: u16) -> Option<(&Table, &Participant)> {
        self.games
            .values()
            .find_map(|g| Some((g, g.seats[g.index(id)?].as_ref()?)))
    }
    pub(super) fn resume(&self, id: u16) -> Option<(u32, Kind, ReturnPlace)> {
        let (g, p) = self.find(id)?;
        (p.away && !p.quit && (g.hand.is_some() || g.recovering)).then_some((
            g.key,
            g.bank.kind(),
            p.home,
        ))
    }
    pub(super) fn location(&self, key: u32) -> Option<(&'static str, &'static str)> {
        self.games.get(&key).map(|t| {
            (
                t.bank.kind().name(),
                if t.hand.is_some() {
                    "对局中"
                } else {
                    "等待开局"
                },
            )
        })
    }
    fn create(&mut self, kind: Kind) -> u32 {
        let mut code = rand::thread_rng().gen_range(100000..1000000);
        while self
            .games
            .values()
            .chain(self.parked.values())
            .any(|t| t.code == code)
        {
            code = 100000 + (code - 99999) % 900000
        }
        loop {
            self.serial = self.serial.wrapping_add(1).max(1);
            if !self.games.contains_key(&self.serial) && !self.parked.contains_key(&self.serial) {
                break;
            }
        }
        self.games
            .insert(self.serial, Table::new(self.serial, code, kind));
        self.serial
    }
}

impl Hub {
    pub(super) fn table_directory(&mut self, kind: Kind) -> super::Bytes {
        let game = Club::for_table(kind);
        if !self.tables.enabled(kind) {
            return crate::wire::listing(game, &[]);
        }
        self.hall.listing(game,|hall|self.tables.games.values().filter(|t|t.bank.kind()==kind&&t.listed()).map(|t|hall.row(game,t.key,|viewers|{
            let players:Vec<_>=t.seats.iter().flatten().map(|s|json!({"name":s.name,"bot":s.id==0||s.away,"control":s.control(t.recovering)})).collect();
            let mut row=json!({"key":t.key,"code":t.code,"players":players,"max":t.seats.len(),"open":t.open(),"live":t.hand.is_some(),
                "viewers":viewers,"fill":t.fill,"difficulty":t.difficulty});
            t.bank.describe_mahjong(&mut row);
            if let Bank::Estates(rules,_)=t.bank{
                row["rules"]=json!(rules);
                if let Some(Hand::Estates(g))=&t.hand{row["map"]=json!(g.map_name())}
            }
            row
        })).collect())
    }
    pub(super) fn table_enter_from_list(
        &mut self,
        id: u16,
        kind: Kind,
        key: Option<u32>,
        code: u32,
        watch: bool,
        at: i64,
    ) {
        let Some(t) = self.tables.games.values().find(|t| {
            t.bank.kind() == kind
                && key.is_none_or(|v| !t.private && v == t.key)
                && t.code == code
                && !t.vacant()
        }) else {
            self.arcade_note(id, "未找到该房间，可能已关闭");
            return;
        };
        let key = t.key;
        if watch {
            if !t.listed() {
                self.arcade_note(id, "仅大厅公开房间允许观战");
                return;
            }
            if t.hand.is_none() {
                self.arcade_note(id, "这局尚未开始或已经结束");
                return;
            }
            let game = Club::for_table(kind);
            if !self.accepts(game, Admission::View) {
                self.busy(id);
                return;
            }
            let body = self
                .hall
                .public(game, key, t.number, t.broadcast, true, || {
                    let mut packet = t.frame(0, at, true);
                    if !t.layout_dirty
                        && let Some(Hand::Estates(g)) = &t.hand
                    {
                        packet["board"] = g.layout();
                        for (s, meta) in t.seats.iter().zip(packet["seats"].as_array_mut().unwrap())
                        {
                            if let Some(p) = s {
                                meta["piece"] = json!(p.piece)
                            }
                        }
                    }
                    packet
                });
            // The joiner's initial view includes layout and its own timestamp.
            // It never becomes the baseline of an existing viewer.
            self.tables.games.get_mut(&key).unwrap().spectators.clear();
            self.begin_watch(id, game, key, code);
            if self.members.get(&id).is_some_and(|m| {
                m.watching(game, key) && !m.send(&crate::wire::observing(&body, at, true))
            }) {
                self.remove(id, SLOW)
            }
        } else if t.open() {
            self.enter_table(id, key, at, false)
        } else if t.listed() && t.hand.is_some() {
            self.arcade_note(id, "本局已开始，可以选择观战")
        } else {
            self.arcade_note(id, "房间已满或刚刚开局，请等下一局")
        }
    }
    pub(super) fn table_fill(
        &mut self,
        id: u16,
        kind: Kind,
        key: u32,
        epoch: u32,
        enabled: bool,
        at: i64,
    ) {
        if enabled
            && let Some(t) = self.tables.games.get(&key)
            && !t.fill
            && !self.accepts(
                Club::for_table(kind),
                Admission::Fill(t.seats.iter().filter(|p| p.is_none()).count()),
            )
        {
            self.busy(id);
            return;
        }
        let Some(t) = self.tables.games.get_mut(&key) else {
            return;
        };
        if t.bank.kind() != kind
            || t.recovering
            || t.hand.is_some()
            || t.epoch != epoch
            || t.host() != t.index(id)
            || t.index(id).is_none()
        {
            self.arcade_note(id, "仅房主能在等待时更改补位设置");
            return;
        }
        if enabled != t.fill {
            t.fill = enabled;
            if let Bank::Estates(r, _) = &mut t.bank {
                r.fill = enabled
            }
            t.reset_ready();
        }
        self.table_sync(key, at)
    }
    pub(super) fn drop_table(&mut self, id: u16, key: u32, at: i64) {
        let Some(m) = self.members.get_mut(&id) else {
            return;
        };
        let Some(t) = self.tables.games.get_mut(&key) else {
            return;
        };
        let kind = t.bank.kind();
        let Some(i) = t.index(id) else { return };
        m.table.key = None;
        m.table.pieces = false;
        m.pictures.clear();
        m.avatar.sent = None;
        t.leave(id, true);
        if t.hand.is_some() {
            t.replace_with_bot(i)
        }
        self.table_sync(key, at);
        if self.arrive(id, at, super::Arrival::Table(kind)).is_err() {
            self.remove(id, SLOW)
        }
        self.notify_break(id)
    }
    pub(super) fn resume_tables(&mut self, delta: i64, at: i64, forfeit: bool) {
        let keys: Vec<_> = self.tables.games.keys().copied().collect();
        for key in keys {
            if let Some(t) = self.tables.games.get_mut(&key) {
                if t.recovering {
                    continue;
                }
                if let Some(confirm) = &mut t.confirm_at {
                    *confirm = confirm.saturating_add(delta);
                }
                if let Some(h) = &mut t.hand {
                    h.shift(delta)
                }
                for i in 0..t.seats.len() {
                    if forfeit && t.seats[i].as_ref().is_some_and(|p| p.away && p.id != 0) {
                        t.replace_with_bot(i)
                    }
                }
                t.layout_dirty = true;
                self.table_sync(key, at)
            }
        }
    }
    pub(super) fn table_replace(&mut self, id: u16, key: u32) {
        // Same-account authenticated socket handoff occurs under this lock.
        // There is no interval without a connected player in between.
        if let Some(t) = self.tables.games.get_mut(&key) {
            t.leave(id, false);
            if t.hand.is_none() {
                self.table_sync(key, crate::now())
            }
        }
    }
    fn table_send(&mut self, id: u16, msg: Value) {
        if self
            .members
            .get(&id)
            .is_some_and(|m| !m.send(&control(&msg)))
        {
            self.remove(id, SLOW)
        }
    }
    fn table_notice(&mut self, id: u16, kind: Kind, message: &str) {
        self.table_send(
            id,
            json!({"type":kind.tag(),"op":"notice","message":message}),
        )
    }
    fn table_sync(&mut self, key: u32, at: i64) {
        let Some(t) = self.tables.games.get_mut(&key) else {
            return;
        };
        let game = Club::for_table(t.bank.kind());
        if t.vacant() {
            self.tables.games.remove(&key);
            self.dismiss_viewers(game, key, at);
            return;
        }
        let watching = self.hall.audience(game, key).next().is_some();
        let _meter = game.send_time();
        let Ok(update) =
            std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| t.prepare(at, watching)))
        else {
            self.abort_room(game, key, at, "encode");
            return;
        };
        if t.save(self.arcade.clock(at)).is_err() {
            self.abort_room(game, key, at, "checkpoint");
            return;
        }
        for id in self.publish_table(update) {
            self.remove(id, SLOW)
        }
    }
    fn publish_table(&mut self, p: Publication) -> Vec<u16> {
        let Publication {
            game,
            key,
            number,
            serial,
            dirty,
            personal,
            public,
        } = p;
        self.directory = None;
        if dirty {
            self.hall.changed(game, key);
            self.hall
                .expire_public(game, key, number.wrapping_sub(1), serial - 1);
        }
        self.hall.expire_public(game, key, number, serial - 1);
        let mut slow = vec![];
        for (id, bytes) in personal {
            if let Some(m) = self.members.get(&id)
                && m.table.key == Some(key)
                && m.watch.is_none()
                && !m.send(&bytes)
            {
                slow.push(id)
            }
        }
        if let Some((full, body, frame)) = public {
            self.hall.remember(game, key, number, serial, full, body);
            for id in self.hall.audience(game, key) {
                if self
                    .members
                    .get(&id)
                    .is_some_and(|m| m.watching(game, key) && !m.send(&frame))
                {
                    slow.push(id)
                }
            }
        }
        slow
    }
    pub(super) fn table_disconnect(&mut self, id: u16, key: u32, quit: bool, at: i64) {
        self.cancel_room_invites(id);
        if let Some(g) = self.tables.games.get_mut(&key) {
            g.bank.kind().event(
                Stage::Leave,
                json!({"room":key,"player":id,"auto":g.hand.is_some(),"quit":quit}),
            );
            g.leave(id, quit);
            self.table_sync(key, at)
        }
    }
    fn enter_table(&mut self, id: u16, key: u32, at: i64, returning: bool) {
        if !returning
            && let Some(t) = self.tables.games.get(&key)
            && !t.vacant()
            && t.index(id).is_none()
            && !self.accepts(Club::for_table(t.bank.kind()), Admission::Seat)
        {
            self.table_notice(id, t.bank.kind(), BUSY);
            return;
        }
        let Some(m) = self.members.get(&id) else {
            return;
        };
        let home = m.avatar.pose.map(|p| (m.avatar.meadow, p));
        let name = m.avatar.data.name.clone();
        let Some(t) = self.tables.games.get_mut(&key) else {
            return;
        };
        let kind = t.bank.kind();
        let resumed = t.index(id).is_some();
        let mut participant = Participant::new(id, name, home);
        if kind == Property {
            participant.piece =
                Some(json!({"id":id,"dress":m.avatar.data.dress,"art":m.avatar.versions}));
        }
        if !t.join(participant) {
            self.table_notice(id, kind, "房间已满或对局已开始");
            return;
        }
        let m = self.members.get_mut(&id).unwrap();
        m.table.key = Some(key);
        m.table.pieces = kind == Property;
        kind.event(
            Stage::Enter,
            json!({"room":key,"player":id,"conn":m.generation,"resume":resumed}),
        );
        m.near.clear();
        m.pictures.clear();
        m.avatar.sent = None;
        let field = m.avatar.meadow;
        self.cancel_room_invites(id);
        if !returning {
            self.cancel_snow(id, "对方正在玩小游戏");
            self.withdraw(id, field);
        }
        self.table_sync(key, at)
    }
    pub(super) fn table_restore(&mut self, id: u16, key: u32, at: i64) {
        self.enter_table(id, key, at, true)
    }
    pub(super) fn table_order(
        &mut self,
        id: u16,
        kind: Kind,
        cmd: Order,
        at: i64,
    ) -> Result<(), u16> {
        if !self.tables.enabled(kind) {
            return Ok(());
        }
        let _meter = Club::for_table(kind).action();
        let task = match &cmd {
            Order::Create { fill, .. } => Some(Admission::New {
                humans: 1,
                bots: if *fill { kind.size() - 1 } else { 0 },
            }),
            Order::Build { rules, .. } => Some(Admission::New {
                humans: 1,
                bots: if rules.fill {
                    rules.seats.saturating_sub(1).min(6)
                } else {
                    0
                },
            }),
            Order::Ready { yes: true, .. } => Some(Admission::Again(0)),
            _ => None,
        };
        if task.is_some_and(|a| !self.accepts(Club::for_table(kind), a)) {
            self.table_notice(id, kind, BUSY);
            return Ok(());
        }
        let m = self.members.get_mut(&id).ok_or(REVOKED)?;
        if !m.table.orders.allow(at, 1000, 12) {
            return Err(SLOW);
        }
        if let Some(k) = m.table.key {
            let Some(t) = self.tables.games.get_mut(&k) else {
                return Err(REVOKED);
            };
            if t.bank.kind() != kind {
                self.table_notice(id, kind, "请先离开当前牌桌");
                return Ok(());
            }
            let Some(i) = t.index(id) else {
                return Err(REVOKED);
            };
            if t.recovering && !matches!(cmd, Order::Leave { .. }) {
                self.table_notice(id, kind, "等待同桌玩家重新连接");
                return Ok(());
            }
            match cmd {
                Order::Leave { key } if k == key => {
                    m.table.key = None;
                    m.table.pieces = false;
                    m.pictures.clear();
                    m.avatar.sent = None;
                    self.table_disconnect(id, key, true, at);
                    return self.arrive(id, at, super::Arrival::Table(kind));
                }
                Order::Options {
                    key,
                    hand,
                    rent,
                    guard,
                    shield_first,
                    auto,
                } if k == key && hand == t.number && kind == Property => {
                    if let Some(Hand::Estates(g)) = &mut t.hand {
                        g.preferences(i, rent, guard, shield_first, auto, at);
                    } else {
                        return Ok(());
                    }
                }
                Order::Ready { key, epoch, yes } if k == key => {
                    if !t.ready(id, epoch, yes, at) {
                        self.table_notice(id, kind, "请等所有人到齐后重新确认");
                        return Ok(());
                    }
                }
                cmd if cmd.game_action() => {
                    let Ok(reply) = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                        t.play(i, cmd, at)
                    })) else {
                        self.abort_room(Club::for_table(kind), k, at, "command");
                        return Ok(());
                    };
                    if let Some(msg) = reply {
                        if msg["personal"] == true && t.save(at).is_err() {
                            self.abort_room(Club::for_table(kind), k, at, "checkpoint");
                            return Ok(());
                        }
                        self.table_send(id, msg);
                        return Ok(());
                    }
                }
                _ => {
                    self.table_notice(id, kind, "已在房间中");
                    return Ok(());
                }
            }
            self.table_sync(k, at);
            return Ok(());
        }
        if m.snow.key.is_some() || m.avatar.seat.is_some() {
            self.table_notice(id, kind, "请先离开雪场或起身");
            return Ok(());
        }
        let reserved = self
            .tables
            .find(id)
            .map(|(g, _)| (g.key, g.code, g.bank.kind()));
        let active = reserved
            .filter(|r| r.2 == kind)
            .map(|(key, code, _)| (key, code));
        if matches!(cmd, Order::Lobby) {
            let openings = self
                .tables
                .games
                .values()
                .filter(|g| g.bank.kind() == kind && !g.private && g.open())
                .count();
            self.table_send(id,json!({"type":kind.tag(),"op":"lobby","openings":openings,"back":active.map(|a|a.1)}));
            return Ok(());
        }
        if reserved.is_some() && active.is_none() {
            self.table_notice(id, kind, "你在另一种玩法中仍有托管对局，请先返回");
            return Ok(());
        }
        self.flush_shots(at);
        if !self.members.contains_key(&id) {
            return Ok(());
        }
        let key = match (cmd, active) {
            (Order::Return, Some((k, _))) => k,
            (Order::Join { code: Some(code) }, Some((k, c))) if c == code => k,
            (_, Some(_)) => {
                self.table_notice(id, kind, "上一局仍在托管中，请先返回");
                return Ok(());
            }
            (Order::Return, None) => {
                self.table_notice(id, kind, "原对局已结束");
                return Ok(());
            }
            (
                Order::Build {
                    rules,
                    private,
                    difficulty,
                },
                None,
            ) if kind == Property => {
                if !rules.valid() {
                    self.table_notice(id, kind, "请检查人数、初始资金与比赛时间");
                    return Ok(());
                }
                let key = self.tables.create(kind);
                let t = self.tables.games.get_mut(&key).unwrap();
                t.fill = rules.fill;
                t.private = private;
                t.difficulty = difficulty;
                t.bank = Bank::Estates(rules, [rules.cash; 6]);
                t.seats.resize_with(rules.seats, || None);
                key
            }
            (
                Order::Create {
                    private,
                    fill,
                    difficulty,
                    mode,
                },
                None,
            ) => {
                if kind != Mahjong && mode.is_some() {
                    self.table_notice(id, kind, "该对局模式仅适用于麻将");
                    return Ok(());
                }
                let key = self.tables.create(kind);
                let t = self.tables.games.get_mut(&key).unwrap();
                if mode == Some(MahjongMode::Hanchan) {
                    t.bank = Bank::new_hanchan();
                }
                t.private = private;
                t.difficulty = difficulty;
                t.fill = fill;
                if let Bank::Estates(rules, _) = &mut t.bank {
                    rules.fill = fill
                }
                key
            }
            (Order::Join { code }, None) => {
                let choice = self
                    .tables
                    .games
                    .values()
                    .filter(|t| {
                        t.bank.kind() == kind
                            && code.map_or(!t.private, |v| t.code == v)
                            && t.open()
                    })
                    .choose(&mut rand::thread_rng());
                let Some(t) = choice else {
                    self.table_notice(
                        id,
                        kind,
                        if code.is_some() {
                            "找不到空位，请检查房号或等本局结束"
                        } else {
                            "暂时没有空位，试试创建房间"
                        },
                    );
                    return Ok(());
                };
                t.key
            }
            _ => {
                self.table_notice(id, kind, "你还没有加入房间");
                return Ok(());
            }
        };
        self.enter_table(id, key, at, false);
        Ok(())
    }
    pub(super) fn table_tick(&mut self, at: i64) {
        if self.tables.games.is_empty() {
            return;
        }
        let mut dirty = Vec::new();
        let mut failed = vec![];
        for t in self.tables.games.values_mut() {
            match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| t.tick(at))) {
                Ok(true) => dirty.push(t.key),
                Ok(false) => {}
                Err(_) => failed.push((t.key, Club::for_table(t.bank.kind()))),
            }
        }
        for (key, game) in failed {
            self.abort_room(game, key, at, "tick")
        }
        for k in dirty {
            self.table_sync(k, at)
        }
    }
}

struct Publication {
    game: Club,
    key: u32,
    number: u32,
    serial: u64,
    dirty: bool,
    personal: Vec<(u16, Bytes)>,
    public: Option<(bool, Bytes, Bytes)>,
}
impl Table {
    fn prepare(&mut self, at: i64, watching: bool) -> Publication {
        let _time = crate::metrics::Time::TableBroadcast.span();
        self.broadcast += 1;
        let game = Club::for_table(self.bank.kind());
        if self.layout_dirty {
            self.streams.clear();
            self.spectators.clear();
        }
        self.streams
            .resize_with(self.seats.len(), wire::History::default);
        let mut personal = Vec::with_capacity(self.seats.len());
        for (i, slot) in self.seats.iter().enumerate() {
            let Some(p) = slot.as_ref().filter(|p| !p.away && p.id != 0) else {
                self.streams[i].clear();
                continue;
            };
            let raw = wire::raw(&self.view(i, at));
            personal.push((p.id, self.streams[i].send(raw, at)));
        }
        if !watching {
            self.spectators.clear()
        }
        let public = watching.then(|| {
            crate::metrics::Count::PublicEncode.hit();
            let body = wire::spectator(self.frame(0, at, true));
            let frame = self
                .spectators
                .send(wire::observation(&body, at, false), at);
            (self.layout_dirty || game != Club::Property, body, frame)
        });
        let dirty = self.layout_dirty || self.hand.is_none();
        self.layout_dirty = false;
        Publication {
            game,
            key: self.key,
            number: self.number,
            serial: self.broadcast,
            dirty,
            personal,
            public,
        }
    }
}

pub(super) fn execute(
    app: &App,
    key: u32,
    at: i64,
    actor: Option<(u16, u64)>,
    input: Option<(u16, Kind, Order)>,
) -> Result<(), u16> {
    let (mut table, watching) = app.concurrent(|hub| {
        hub.actor_valid(actor)?;
        let table = hub.tables.games.remove(&key).ok_or(REVOKED)?;
        let watching = hub
            .hall
            .audience(Club::for_table(table.bank.kind()), key)
            .next()
            .is_some();
        Ok::<_, u16>((table, watching))
    })?;
    // Only this task owns the hand. Return the table before signalling
    // completion, including on stale input and single-recipient responses.
    let mut reply = None;
    let changed = if let Some((id, kind, cmd)) = input {
        let answer = match table.index(id) {
            Some(i) if table.bank.kind() == kind => table.play(i, cmd, at),
            _ => Some(json!({"type":kind.tag(),"op":"notice","message":"请先离开当前牌桌"})),
        };
        reply = answer.map(|v| (id, control(&v)));
        reply.is_none()
    } else {
        table.tick(at)
    };
    let publication = changed.then(|| table.prepare(at, watching));
    if (changed || reply.is_some()) && table.save(at).is_err() {
        crate::reliability::task_dead("archive.actor");
        return Err(SLOW);
    }
    app.concurrent(|hub| {
        let previous = hub.tables.games.insert(key, table);
        debug_assert!(previous.is_none());
        if let Some(update) = publication {
            let slow = hub.publish_table(update);
            hub.actors.slow.extend(slow);
        }
        if let Some((id, msg)) = reply
            && let Some(m) = hub.members.get(&id)
            && m.watch.is_none()
            && m.table.key == Some(key)
            && !m.send(&msg)
        {
            hub.actors.slow.insert(id);
        }
    });
    Ok(())
}
// Crash images include the hidden response vector and the exact score bank.
// Histories and cosmetics are rederived after a validated reconnect.
impl Table {
    fn seat_keys(&self) -> Vec<(usize, u16)> {
        self.seats
            .iter()
            .enumerate()
            .filter_map(|(i, p)| {
                p.as_ref()
                    .filter(|p| p.id != 0 && !p.quit)
                    .map(|p| (i, p.id))
            })
            .collect()
    }
    fn save(&self, at: i64) -> anyhow::Result<()> {
        if !crate::archive::enabled() {
            return Ok(());
        }
        let game = Club::for_table(self.bank.kind());
        let image = super::recovery::Image {
            key: self.key,
            code: self.code,
            kind: game,
            clock: self.frozen_at.unwrap_or(at),
            serial: self.broadcast,
            seats: self.seat_keys(),
            data: self,
        };
        crate::archive::put(game.slot(self.key), &image)?;
        Ok(())
    }
}
// One small encrypted time sample per second across all live tables, not
// another copy of each hand. A sample can only advance the exact checkpoint
// it refers to. Shelved tables retain their original time through restarts.
impl Tables {
    pub(super) fn turn_clocks(&self, now: i64) -> Vec<(Club, u32, u32, u64, i64)> {
        self.games
            .values()
            .chain(self.parked.values())
            .filter(|t| t.hand.is_some())
            .map(|t| {
                (
                    Club::for_table(t.bank.kind()),
                    t.key,
                    t.code,
                    t.broadcast,
                    t.frozen_at.unwrap_or(now),
                )
            })
            .collect()
    }
    pub(super) fn restore_clocks(&mut self, data: &[u8], at: i64) -> anyhow::Result<()> {
        let anchors: Vec<(Club, u32, u32, u64, i64)> = rmp_serde::from_slice(data)?;
        for (game, key, code, serial, clock) in anchors {
            if let Some(t) = self.parked.get_mut(&key)
                && t.hand.is_some()
                && Club::for_table(t.bank.kind()) == game
                && t.code == code
                && t.broadcast == serial
                && clock <= at
                && t.frozen_at.is_some_and(|previous| previous < clock)
            {
                t.frozen_at = Some(clock)
            }
        }
        Ok(())
    }
    pub(super) fn play_at(&self, key: u32, at: i64) -> i64 {
        self.games.get(&key).and_then(|t| t.frozen_at).unwrap_or(at)
    }
    pub(super) fn park(
        &mut self,
        kind: Kind,
        key: u32,
        bytes: &[u8],
        valid: &std::collections::BTreeSet<u16>,
        claimed: &std::collections::HashSet<u16>,
        at: i64,
    ) -> anyhow::Result<std::collections::BTreeSet<u16>> {
        use anyhow::ensure;
        let image: super::recovery::Image<Table> = rmp_serde::from_slice(bytes)?;
        let t = &image.data;
        ensure!(
            self.enabled(kind)
                && !self.parked.contains_key(&key)
                && !self.parked.values().any(|v| v.code == t.code)
        );
        ensure!(
            t.bank.kind() == kind
                && t.key == key
                && t.code == image.code
                && t.broadcast == image.serial
        );
        let count = match t.bank {
            Bank::Estates(r, _) => {
                ensure!(r.valid());
                r.seats
            }
            _ => kind.size(),
        };
        ensure!(t.seats.len() == count && t.seats.len() <= 6);
        if let Bank::Tiles(m) = t.bank {
            ensure!(!m.hanchan || m.round <= 7);
            if m.finished {
                ensure!(m.hanchan && m.round == 7 && m.sticks == 0);
                ensure!(t.hand.is_none() && t.report.is_some());
            }
            if let Some(Hand::Tiles(h)) = &t.hand {
                ensure!(h.bank.hanchan == m.hanchan && !h.bank.finished && h.bank.round == m.round);
                ensure!(h.bank.initial_points() == m.initial_points());
            }
        }
        if !t.lineup.is_empty() {
            ensure!(kind != Property && t.lineup.len() == count && t.number > 0);
            for (i, &id) in t.lineup.iter().enumerate() {
                ensure!(id == 0 || !t.lineup[..i].contains(&id));
                if t.hand.is_some() {
                    // A human can be replaced while suspended. A different
                    // human can never inherit that seat during a deal.
                    ensure!(
                        t.seats[i]
                            .as_ref()
                            .is_some_and(|p| { p.id == id || (p.id == 0 && p.quit) })
                    );
                }
            }
        }
        if let Some(h) = &t.hand {
            // Comparing the hand kind must never evaluate prices. Property
            // omits the derived board from checkpoints, and a deed cannot be
            // priced until its map has been reconstructed below.
            ensure!(matches!(
                (h, kind),
                (Hand::Tiles(_), Mahjong)
                    | (Hand::Cards(_), Doudizhu)
                    | (Hand::Estates(_), Property)
            ));
            ensure!(t.number > 0 && t.seats.iter().all(Option::is_some));
        }
        let ids = super::recovery::verify(
            &image,
            Club::for_table(kind),
            key,
            t.seat_keys(),
            valid,
            claimed,
            at,
        )?;
        if !ids.is_empty() {
            let mut t = image.data;
            // An undealt room has no previous results to preserve. Apply
            // current opening points before anyone sees the recovered lobby.
            if t.number == 0
                && let Bank::Tiles(m) = &mut t.bank
            {
                *m = mahjong::Bank::open(m.dealer, m.hanchan);
            }
            if let Some(Hand::Estates(g)) = &mut t.hand {
                ensure!(g.rules().seats == count && g.rebuild_map())
            }
            t.layout_dirty = true;
            t.recovering = true;
            t.frozen_at = Some(image.clock);
            for seat in &mut t.seats {
                let Some(p) = seat.as_mut().filter(|p| p.id != 0) else {
                    continue;
                };
                p.away = true;
                p.ready = false;
                p.piece = None;
                if !ids.contains(&p.id) {
                    if t.hand.is_some() {
                        p.quit = true;
                        p.id = 0
                    } else {
                        // A waiting room needs a free seat, not an absent
                        // robot whose ready flag can never be set.
                        *seat = None
                    }
                }
            }
            t.confirm_at = None;
            if t.hand.is_none() {
                t.reset_ready()
            }
            self.serial = self.serial.max(key);
            self.parked.insert(key, t);
        }
        Ok(ids)
    }
    pub(super) fn reject_recovery(&mut self, key: u32, id: u16) {
        if let Some(t) = self
            .parked
            .get_mut(&key)
            .or_else(|| self.games.get_mut(&key))
            && t.recovering
            && let Some(i) = t.index(id)
        {
            if t.hand.is_some() {
                t.replace_with_bot(i)
            } else {
                t.seats[i] = None
            }
        }
    }
    pub(super) fn activate(&mut self, key: u32) {
        if let Some(t) = self.parked.remove(&key) {
            self.games.insert(key, t);
        }
    }
}
impl Hub {
    pub(super) fn thaw_table(&mut self, key: u32, at: i64) {
        if let Some(t) = self.tables.parked.remove(&key) {
            // A room with no returnees never enters the live vacancy path.
            crate::archive::forget(Club::for_table(t.bank.kind()).slot(key));
            return;
        }
        let Some(t) = self.tables.games.get_mut(&key).filter(|v| v.recovering) else {
            return;
        };
        let held = t.frozen_at.take().unwrap_or(at);
        if let Some(hand) = &mut t.hand {
            hand.shift(at.saturating_sub(held).max(0))
        }
        t.recovering = false;
        for i in 0..t.seats.len() {
            if t.seats[i].as_ref().is_some_and(|p| p.id != 0 && p.away) {
                if t.hand.is_some() {
                    t.replace_with_bot(i)
                } else {
                    t.seats[i] = None
                }
            }
        }
        t.layout_dirty = true;
        self.table_sync(key, at);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn player(id: u16) -> Participant {
        Participant::new(id, format!("旅人{id}"), None)
    }
    fn image(t: &Table, at: i64) -> Vec<u8> {
        let image = super::super::recovery::Image {
            key: t.key,
            code: t.code,
            kind: Club::for_table(t.bank.kind()),
            clock: at,
            serial: t.broadcast,
            seats: t.seat_keys(),
            data: t,
        };
        rmp_serde::to_vec_named(&image).unwrap()
    }
    fn start(t: &mut Table, at: i64) {
        let voters: Vec<_> = t.seats.iter().flatten().map(|s| s.id).collect();
        for id in voters {
            assert!(t.ready(id, t.epoch, true, at));
        }
        assert!(!t.tick(at + 49));
        assert!(t.tick(at + 50) && t.hand.is_some());
    }
    // Controlled end states exercise table transitions independently of
    // shuffling and AI. Payment rules are tested against real hands separately.
    fn finish_tiles(t: &mut Table) {
        let Some(Hand::Tiles(h)) = &mut t.hand else {
            panic!()
        };
        h.bank.points = [-1_000, 99_000, 55_000, 45_000];
        h.bank.sticks = 2;
        h.bank.honba = 3;
        h.bank.dealer = 2;
        h.bank.round = 6;
        h.result = Some(json!({"reason":"荒牌流局","carried":2000}));
        t.settle();
    }
    fn finish_cards(t: &mut Table, points: [i32; 3]) {
        let Some(Hand::Cards(h)) = &mut t.hand else {
            panic!()
        };
        h.points = points;
        h.result = Some(json!({"reason":"地主胜"}));
        t.settle();
    }
    #[test]
    fn hanchan_ends_once_then_restarts_on_unanimous_ready() {
        let mut t = Table::new(11, 123456, Mahjong);
        t.bank = Bank::new_hanchan();
        for id in 1..=4 {
            assert!(t.join(player(id)));
        }
        start(&mut t, 100);
        assert_eq!(t.view(0, 150)["initialPoints"], 25_000);
        let mut m = mahjong::Bank::new_hanchan(1);
        m.round = 7;
        m.points = [-500, 55_500, 25_000, 20_000];
        m.honba = 2;
        t.bank = Bank::Tiles(m);
        t.hand = Some(t.bank.deal(180));
        let Some(Hand::Tiles(h)) = &mut t.hand else {
            panic!()
        };
        h.bank.finished = true;
        h.result = Some(json!({"reason":"荒牌流局","ranking":[1,2,3,0]}));
        t.settle();
        let result = t.frame(0, 200, true);
        assert_eq!(result["finished"], true);
        assert_eq!(result["mode"], "hanchan");
        assert_eq!(result["round"], 7);
        assert_eq!(result["report"]["points"], json!(m.points));
        t.settle();
        assert_eq!(result, t.frame(0, 200, true));
        let mut rooms = Tables::new();
        rooms
            .park(
                Mahjong,
                t.key,
                &image(&t, 201),
                &[1, 2, 3, 4].into(),
                &Default::default(),
                202,
            )
            .unwrap();
        let mut t = rooms.parked.remove(&t.key).unwrap();
        for id in 1..=4 {
            assert!(t.join(player(id)));
        }
        t.recovering = false;
        for id in 1..=3 {
            assert!(t.ready(id, t.epoch, true, 300));
        }
        assert!(!t.tick(400));
        assert_eq!(t.view(0, 400)["report"], result["report"]);
        assert!(t.ready(4, t.epoch, true, 401));
        assert!(t.ready(4, t.epoch, false, 425));
        assert!(!t.tick(500));
        assert_eq!(t.bank.points(), m.points);
        start(&mut t, 600);
        let fresh = t.view(0, 655);
        assert_eq!(fresh["number"], 2);
        assert_eq!(fresh["mode"], "hanchan");
        assert_eq!(fresh["finished"], false);
        assert_eq!(fresh["round"], 0);
        assert_eq!(fresh["honba"], 0);
        assert_eq!(fresh["sticks"], 0);
        assert!(fresh["report"].is_null());
        assert_eq!(t.bank.points(), [25_000; 4]);
    }
    #[test]
    fn hanchan_carries_until_a_permanent_substitution() {
        let mut t = Table::new(13, 123456, Mahjong);
        t.bank = Bank::new_hanchan();
        t.fill = true;
        for id in 1..=4 {
            assert!(t.join(player(id)));
        }
        start(&mut t, 100);
        t.leave(2, false);
        let Some(Hand::Tiles(h)) = &mut t.hand else {
            panic!()
        };
        h.bank.points = [-1_000, 49_000, 25_000, 25_000];
        h.bank.sticks = 2;
        h.bank.round = 5;
        h.result = Some(json!({"reason":"荒牌流局","carried":2000}));
        t.settle();
        assert!(t.join(player(2)));
        start(&mut t, 200);
        assert_eq!(t.view(0, 260)["round"], 5);
        assert_eq!(t.bank.points(), [-1_000, 49_000, 25_000, 25_000]);
        let Some(Hand::Tiles(h)) = &mut t.hand else {
            panic!()
        };
        h.result = Some(json!({"reason":"荒牌流局","carried":2000}));
        t.settle();
        t.leave(2, true);
        assert!(t.join(player(5)));
        assert_eq!(t.view(0, 290)["seats"][1]["points"], 25_000);
        t.leave(5, true);
        assert!(t.score_reset());
        start(&mut t, 300);
        assert_eq!(t.lineup, [1, 0, 3, 4]);
        let v = t.view(0, 360);
        assert_eq!(v["mode"], "hanchan");
        assert_eq!(v["round"], 0);
        assert_eq!(v["sticks"], 0);
        assert_eq!(t.bank.points(), [25_000; 4]);
    }
    #[test]
    fn same_players_reclaim_seats_even_after_visits_and_cancelled_deal() {
        let mut t = Table::new(1, 123456, Mahjong);
        for id in 1..=4 {
            assert!(t.join(player(id)));
        }
        start(&mut t, 100);
        finish_tiles(&mut t);
        let original = t.report.clone();
        t.leave(2, true);
        assert!(!t.score_reset());
        assert!(t.join(player(5)));
        let waiting = t.frame(0, 200, true);
        assert_eq!(waiting["scoreReset"], true);
        assert_eq!(waiting["seats"][0]["points"], -1000);
        assert_eq!(waiting["seats"][1]["points"], 50_000);
        assert_eq!(waiting["report"]["points"][1], 99_000);
        for id in [1, 5, 3, 4] {
            assert!(t.ready(id, t.epoch, true, 200));
        }
        assert!(t.ready(5, t.epoch, false, 225));
        assert!(!t.tick(250));
        t.leave(3, false);
        assert!(t.join(player(2)));
        assert_eq!(t.index(5), Some(2));
        t.leave(5, true);
        let mut renamed = player(3);
        renamed.name = "新昵称".into();
        assert!(t.join(renamed));
        assert!(!t.score_reset());
        assert_eq!(t.report, original);
        start(&mut t, 300);
        let v = t.view(0, 351);
        assert_eq!(v["number"], 2);
        assert_eq!(v["initialPoints"], 50_000);
        assert_eq!(v["round"], 6);
        assert_eq!(v["dealer"], 2);
        assert_eq!(v["honba"], 3);
        assert_eq!(v["sticks"], 2);
        assert_eq!(v["seats"][0]["points"], -1000);
        assert_eq!(v["seats"][1]["points"], 99_000);
        assert_eq!(v["seats"][2]["points"], 55_000);
        assert!(v.get("lineup").is_none());
        assert!(v["seats"][2].get("id").is_none());
        finish_tiles(&mut t);
        t.leave(2, true);
        assert!(t.join(player(5)));
        start(&mut t, 400);
        let v = t.view(1, 451);
        assert_eq!(v["number"], 3);
        for key in ["round", "honba", "sticks"] {
            assert_eq!(v[key], 0);
        }
        assert!(v["dealer"].as_u64().unwrap() < 4);
        assert_eq!(t.bank.points(), [50_000; 4]);
        assert!(!t.score_reset());
    }
    #[test]
    fn fill_bots_carry_only_their_own_deals_and_never_inherit_absent_players() {
        let mut t = Table::new(7, 123456, Doudizhu);
        t.fill = true;
        for id in 1..=3 {
            assert!(t.join(player(id)));
        }
        start(&mut t, 100);
        t.leave(3, false);
        assert!(!t.score_reset());
        finish_cards(&mut t, [12, -6, -6]);
        assert!(t.score_reset());
        assert!(t.join(player(3)));
        assert!(!t.score_reset());
        start(&mut t, 200);
        assert_eq!(t.bank.points(), [12, -6, -6]);
        t.replace_with_bot(2);
        finish_cards(&mut t, [14, -7, -7]);
        assert!(t.score_reset());
        start(&mut t, 300);
        assert_eq!(t.bank.points(), [0; 3]);
        assert_eq!(t.lineup, [1, 2, 0]);
        finish_cards(&mut t, [-8, 4, 4]);
        assert!(!t.score_reset());
        start(&mut t, 400);
        assert_eq!(t.bank.points(), [-8, 4, 4]);
        finish_cards(&mut t, [-10, 5, 5]);
        assert!(t.join(player(3)));
        assert!(t.score_reset());
        start(&mut t, 500);
        assert_eq!(t.bank.points(), [0; 3]);
        assert_eq!(t.number, 5);
    }
    #[test]
    fn recovery_preserves_dealt_identity_not_the_temporary_controller() {
        let mut t = Table::new(3, 123456, Mahjong);
        t.fill = true;
        for id in 1..=3 {
            assert!(t.join(player(id)));
        }
        start(&mut t, 100);
        t.replace_with_bot(2);
        let valid = [1, 2].into();
        let mut rooms = Tables::new();
        rooms
            .park(
                Mahjong,
                t.key,
                &image(&t, 200),
                &valid,
                &Default::default(),
                201,
            )
            .unwrap();
        let mut restored = rooms.parked.remove(&t.key).unwrap();
        assert_eq!(restored.lineup, [1, 2, 3, 0]);
        for id in 1..=2 {
            assert!(restored.join(player(id)));
        }
        restored.recovering = false;
        finish_tiles(&mut restored);
        assert!(restored.score_reset());
        assert!(restored.join(player(3)));
        assert!(!restored.score_reset());
        start(&mut restored, 300);
        assert_eq!(restored.bank.points(), [-1_000, 99_000, 55_000, 45_000]);
        assert_eq!(restored.view(0, 351)["sticks"], 2);
        t.lineup = vec![1, 2, 3, 0, 5];
        assert!(
            rooms
                .park(
                    Mahjong,
                    t.key,
                    &image(&t, 200),
                    &valid,
                    &Default::default(),
                    201
                )
                .is_err()
        );
    }
    #[test]
    fn historic_checkpoints_keep_started_balances_but_open_with_current_rules() {
        for (hanchan, old, new) in [(false, 25_000, 50_000), (true, 50_000, 25_000)] {
            for dealt in [false, true] {
                let mut t = Table::new(12, 123456, Mahjong);
                // Checkpoints written before opening_points existed.
                let bank = serde_json::from_value(json!({
                    "points": [old, old, old, old], "hanchan": hanchan,
                    "round": 0, "dealer": 1, "honba": 0, "sticks": 0
                }))
                .unwrap();
                t.bank = Bank::Tiles(bank);
                for id in 1..=4 {
                    assert!(t.join(player(id)));
                }
                if dealt {
                    start(&mut t, 100);
                }
                let mut rooms = Tables::new();
                rooms
                    .park(
                        Mahjong,
                        t.key,
                        &image(&t, 200),
                        &[1, 2, 3, 4].into(),
                        &Default::default(),
                        201,
                    )
                    .unwrap();
                let mut restored = rooms.parked.remove(&t.key).unwrap();
                let expected = if dealt { old } else { new };
                assert_eq!(restored.view(0, 202)["initialPoints"], expected);
                assert_eq!(restored.bank.points(), [expected; 4]);
                if dealt {
                    for id in 1..=4 {
                        assert!(restored.join(player(id)));
                    }
                    restored.recovering = false;
                    let Some(Hand::Tiles(h)) = &mut restored.hand else {
                        panic!()
                    };
                    h.result = Some(json!({"reason":"荒牌流局"}));
                    restored.settle();
                    restored.leave(4, true);
                    assert!(restored.join(player(5)));
                    assert_eq!(restored.view(0, 250)["seats"][3]["points"], new);
                    start(&mut restored, 300);
                    assert_eq!(restored.view(0, 351)["initialPoints"], new);
                    assert_eq!(restored.bank.points(), [new; 4]);
                }
            }
        }
    }
    #[test]
    fn missing_lineup_preserves_report_but_cannot_transfer_points() {
        let mut t = Table::new(4, 123456, Mahjong);
        for id in 1..=4 {
            assert!(t.join(player(id)));
        }
        start(&mut t, 100);
        t.lineup.clear();
        let Some(Hand::Tiles(h)) = &mut t.hand else {
            panic!()
        };
        h.bank.points = [49_000, 51_000, 50_000, 50_000];
        assert_eq!(t.view(0, 150)["initialPoints"], 50_000);
        let Some(Hand::Tiles(h)) = &mut t.hand else {
            panic!()
        };
        h.result = Some(json!({"reason":"荒牌流局"}));
        t.settle();
        let waiting = t.view(0, 151);
        assert_eq!(waiting["initialPoints"], 50_000);
        assert_eq!(waiting["seats"][0]["points"], 50_000);
        assert_eq!(waiting["report"]["points"][0], 49_000);
        assert_eq!(waiting["scoreReset"], true);
        start(&mut t, 200);
        assert_eq!(t.bank.points(), [50_000; 4]);
        assert_eq!(t.lineup, [1, 2, 3, 4]);
    }
    #[test]
    fn all_deals_restore_private_choices_scores_and_settle_once() {
        for kind in [Mahjong, Doudizhu, Property] {
            let valid = (1..=kind.size() as u16).collect();
            let mut t = Table::new(34, 165821, kind);
            t.private = true;
            let mut at = 10_000;
            for i in 1..=kind.size() as u16 {
                let mut p = player(i);
                p.home = Some((
                    true,
                    Pose {
                        pos: crate::wire::Point {
                            x: 19_030.123,
                            y: 0.,
                            z: -14522.,
                        },
                        yaw: 0.5,
                        crouching: true,
                        grounded: true,
                    },
                ));
                assert!(t.join(p));
            }
            let epoch = t.epoch;
            for i in 1..=kind.size() as u16 {
                assert!(t.ready(i, epoch, true, at))
            }
            at += 51;
            assert!(t.tick(at) && t.hand.is_some());
            for n in 0..512 {
                t.broadcast += 1;
                let raw = image(&t, at);
                let mut rooms = Tables::new();
                let ids = rooms
                    .park(kind, t.key, &raw, &valid, &Default::default(), at + 4000)
                    .unwrap();
                assert_eq!(ids, valid);
                assert!(rooms.games.is_empty());
                rooms.activate(t.key);
                let mut restored = rooms.games.remove(&t.key).unwrap();
                assert!(restored.recovering && !restored.listed() && !restored.open());
                assert!(!restored.tick(at + 60_000));
                assert_eq!(restored.number, t.number);
                assert_eq!(restored.broadcast, t.broadcast);
                assert_eq!(restored.bank.points(), t.bank.points());
                assert_eq!(restored.lineup, t.lineup);
                assert_eq!(restored.report, t.report);
                if let Some(h) = &t.hand {
                    let recovered = restored.hand.as_ref().unwrap();
                    assert_eq!(h.public(at), recovered.public(at));
                    for i in 0..kind.size() {
                        assert_eq!(h.view(i, at), recovered.view(i, at))
                    }
                } else {
                    assert!(restored.report.is_some());
                    let final_report = restored.report.clone();
                    restored.settle();
                    assert_eq!(restored.report, final_report);
                    assert_eq!(restored.number, 1);
                    break;
                }
                assert!(n < 511, "table failed to reach settlement");
                at += 25_000;
                t.tick(at);
            }
            let raw = image(&t, at);
            let mut tables = Tables::new();
            assert!(
                tables
                    .park(kind, t.key + 1, &raw, &valid, &Default::default(), at)
                    .is_err()
            );
            assert!(
                tables
                    .park(kind, t.key, &raw, &valid, &[1_u16].into(), at)
                    .is_err()
            );
        }
    }
    #[test]
    fn cancellation_wins_either_socket_arrival_order_even_with_fill() {
        for kind in [Mahjong, Doudizhu, Property] {
            for reversed in [false, true] {
                let mut t = Table::new(1, 123456, kind);
                t.fill = true;
                for id in 1..=3 {
                    assert!(t.join(player(id)));
                }
                let e = t.epoch;
                assert!(t.ready(1, e, true, 0) && t.ready(2, e, true, 0));
                let mut votes = [(2, false), (3, true)];
                if reversed {
                    votes.reverse()
                }
                for (i, (id, yes)) in votes.into_iter().enumerate() {
                    assert!(t.ready(id, e, yes, 10 + i as i64));
                    assert!(!t.tick(10 + i as i64));
                }
                assert!(!t.tick(100) && t.hand.is_none());
                assert_eq!(t.number, 0);
                assert!(t.ready(2, e, true, 110));
                assert!(!t.tick(159));
                assert!(t.tick(160));
                assert_eq!(t.number, 1);
                assert!(!t.ready(3, e, false, 161))
            }
        }
    }
    #[test]
    fn full_table_unanimity_offline_end_and_rematch() {
        let mut t = Table::new(12, 123456, Mahjong);
        for id in 1..=3 {
            assert!(t.join(player(id)))
        }
        let old = t.epoch;
        assert!(!t.ready(1, old, true, 0));
        assert!(t.join(player(4)));
        assert!(!t.ready(1, old, true, 0));
        let epoch = t.epoch;
        for id in 1..=3 {
            assert!(t.ready(id, epoch, true, 0))
        }
        assert!(t.hand.is_none());
        assert!(t.ready(2, epoch, false, 0));
        assert!(t.ready(4, epoch, true, 0));
        assert!(t.hand.is_none());
        assert!(t.ready(2, epoch, true, 0));
        assert!(!t.tick(49) && t.hand.is_none());
        assert!(t.tick(50));
        assert_eq!(t.number, 1);
        assert!(!t.ready(1, epoch, true, 0));
        let before = t.view(1, 0);
        for other in before["play"]["hands"].as_array().unwrap() {
            assert!(other.get("tiles").is_none())
        }
        t.leave(2, false);
        assert!(!t.open());
        assert!(t.join(player(2)));
        assert_eq!(t.view(1, 0)["play"]["tiles"], before["play"]["tiles"]);
        t.leave(3, true);
        assert!(!t.join(player(5)));
        for i in 1..200 {
            if t.hand.is_none() {
                break;
            }
            t.tick(i * 21000);
        }
        assert!(t.hand.is_none() && t.report.is_some() && t.open());
        assert_eq!(t.number, 1);
        assert!(t.join(player(5)));
        assert!(t.seats.iter().flatten().all(|p| !p.ready));
        let epoch = t.epoch;
        for id in [1, 2, 4, 5] {
            assert!(t.ready(id, epoch, true, 10000000))
        }
        assert!(!t.tick(10000049) && t.hand.is_none());
        assert!(t.tick(10000050));
        assert_eq!(t.number, 2);
        assert!(t.report.is_none() && t.hand.is_some());
    }
}
