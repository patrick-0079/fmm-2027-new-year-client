//! 星愿大富翁. Only authenticated occupants may select a legal move from
//! their current private snapshot. No currency survives a match.
mod board;
mod cards;
mod economy;
mod events;
#[cfg(test)]
mod simulation;
#[cfg(test)]
mod tests;
mod turns;

use board::{Deed, Site, Tile};
use rand::{Rng, SeedableRng, seq::SliceRandom};
use rand_chacha::ChaCha12Rng as StdRng;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

const TURN: i64 = 20_000;
#[derive(Debug, Copy, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum Map {
    #[default]
    Random,
    Town,
    Meadow,
    Ice,
}
#[derive(Debug, Copy, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Pack {
    Off,
    Normal,
    Party,
}
#[derive(Debug, Copy, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Inflation {
    Off,
    Slow,
    Normal,
    Fast,
}
#[derive(Debug, Copy, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub struct Rules {
    pub seats: usize,
    pub map: Map,
    pub minutes: u16,
    pub cash: i32,
    pub teams: bool,
    pub cards: Pack,
    pub inflation: Inflation,
    pub fill: bool,
}
impl Default for Rules {
    fn default() -> Self {
        Self {
            seats: 4,
            map: Map::Random,
            minutes: 30,
            cash: 10000,
            teams: false,
            cards: Pack::Normal,
            inflation: Inflation::Normal,
            fill: false,
        }
    }
}
impl Rules {
    pub fn valid(self) -> bool {
        (2..=6).contains(&self.seats)
            && matches!(self.minutes, 0 | 15 | 30 | 60)
            && matches!(self.cash, 5000 | 10000 | 20000)
    }
}
#[derive(serde::Serialize, serde::Deserialize, Debug, Clone, Default)]
struct Player {
    pos: usize,
    cash: i32,
    savings: i32,
    bust: bool,
    hand: Vec<u8>,
    rent2: bool,
    sale: bool,
    lucky: u8,
    freeze: bool,
    silent: bool,
    silence_next: bool,
    rest: bool,
    last_stop: Option<u32>,
    auto_rent: bool,
    auto_guard: bool,
    #[serde(default)]
    shield_first: bool,
    auto: bool,
    strikes: u8,
}

#[derive(serde::Deserialize, Clone, Copy, Debug, Serialize, PartialEq, Eq)]
#[serde(tag = "op", rename_all = "camelCase")]
enum Choice {
    Roll,
    Card { slot: usize, target: usize },
    Road { tile: usize },
    Buy { cost: i32 },
    Upgrade { cost: i32 },
    Skip,
    Item { card: u8, cost: i32 },
    Deposit { value: i32 },
    Withdraw { value: i32 },
    Mortgage { tile: usize, value: i32 },
    Payoff { tile: usize, cost: i32 },
    Ride { tile: usize },
    Guard { card: u8 },
    Wish { card: u8 },
}
#[derive(serde::Deserialize, Clone, Copy, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum Phase {
    Roll,
    Walking,
    Fork,
    Plot,
    Shop,
    Bank,
    Station,
    Defend,
    Meteor,
    Rest,
    End,
}

#[derive(serde::Serialize, serde::Deserialize, Debug, Copy, Clone)]
struct Strike {
    from: usize,
    to: usize,
    card: u8,
    tile: usize,
}
#[derive(serde::Deserialize, Debug, Clone, Default, Serialize)]
struct Motion {
    seq: u32,
    who: usize,
    start: i64,
    ms: i64,
    path: Vec<usize>,
    dice: Vec<u8>,
    swap: Option<usize>,
    warp: bool,
}
#[derive(serde::Deserialize, Debug, Copy, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum Event {
    Red,
    Trade,
    Grant,
    Dark,
    Gifts,
    Renew,
    Stars,
    Fireworks,
    Fair,
    Harvest,
    Storm,
}
#[derive(serde::Deserialize, Debug, Clone, Copy, Serialize)]
struct Announcement {
    seq: u32,
    kind: Event,
    at: i64,
}
#[derive(serde::Serialize, serde::Deserialize, Default)]
struct Effects {
    trade: u32,
    dark: u32,
    double: u32,
    fair: u32,
    storm: u32,
    seq: u32,
    latest: Option<Announcement>,
}
#[derive(Default, serde::Serialize, serde::Deserialize)]
struct Bill {
    at: i64,
    due: i32,
    cash: i32,
    savings: i32,
    mortgaged: Vec<(usize, i32)>,
    sold: Vec<(usize, i32)>,
    paid: i32,
    balance: i32,
    rebate: i32,
    owner: Option<usize>,
}
#[derive(serde::Serialize, serde::Deserialize)]
pub struct Game {
    pub step: u32,
    pub result: Option<Value>,
    rng: StdRng,
    settings: Rules,
    map: Map,
    #[serde(skip)]
    tiles: Vec<Tile>,
    plots: Vec<Option<Deed>>,
    #[serde(default)]
    bills: [Option<Bill>; 6],
    traps: Vec<Option<usize>>,
    players: Vec<Player>,
    current: usize,
    starter: usize,
    moves: usize,
    round: u32,
    phase: Phase,
    started: i64,
    end: Option<i64>,
    deadline: i64,
    due: i64,
    auto_at: i64,
    hurry: bool,
    remaining: usize,
    reverse: bool,
    used: bool,
    slides: u8,
    timed_out: bool,
    motion: Motion,
    shop: Vec<(u8, i32)>,
    // A moving pawn must arrive before the five-second response window opens.
    #[serde(default)]
    trap_at: Option<usize>,
    strike: Option<Strike>,
    defense_start: i64,
    event_at: u32,
    next_hour: i64,
    effects: Effects,
    wishes: [bool; 6],
    after_wish: bool,
    history: Vec<(i64, String)>,
}
impl Game {
    pub fn rebuild_map(&mut self) -> bool {
        if !self.settings.valid()
            || self.map == Map::Random
            || self.players.len() != self.settings.seats
            || self.current >= self.players.len()
        {
            return false;
        }
        self.tiles = board::build(self.map);
        self.plots.len() == self.tiles.len()
            && self.traps.len() == self.tiles.len()
            && self
                .trap_at
                .is_none_or(|i| self.phase == Phase::Walking && (i == 6 || i < self.players.len()))
            && (self.strike.is_some() == (self.phase == Phase::Defend))
            && self.strike.is_none_or(|s| {
                s.to < self.players.len()
                    && (s.from < self.players.len() || (s.card == 10 && s.from == 6))
                    && matches!(s.card, 4 | 5 | 10..=14 | 19)
            })
            && self.starter < self.players.len()
            && self
                .traps
                .iter()
                .flatten()
                .all(|&i| i == 6 || i < self.players.len())
            && self
                .plots
                .iter()
                .flatten()
                .all(|d| d.owner < self.players.len() && d.level <= 3)
            && self.players.iter().all(|p| {
                p.pos < self.tiles.len()
                    && p.cash >= 0
                    && p.savings >= 0
                    && p.hand.len() <= 6
                    && p.hand.iter().all(|&c| c < 20)
            })
    }

    pub fn deal(settings: Rules, at: i64, seed: u64) -> Self {
        let mut rng = StdRng::seed_from_u64(seed);
        let map = match settings.map {
            Map::Random => *[Map::Town, Map::Meadow, Map::Ice].choose(&mut rng).unwrap(),
            m => m,
        };
        let tiles = board::build(map);
        let n = tiles.len();
        let now = at;
        let starter = rng.gen_range(0..settings.seats);
        let mut g = Self {
            step: 1,
            result: None,
            map,
            settings,
            tiles,
            plots: vec![None; n],
            bills: Default::default(),
            traps: vec![None; n],
            players: (0..settings.seats)
                .map(|_| Player {
                    cash: settings.cash,
                    auto_rent: true,
                    auto_guard: true,
                    ..Player::default()
                })
                .collect(),
            current: starter,
            starter,
            moves: 0,
            round: 1,
            phase: Phase::Roll,
            started: now,
            end: (settings.minutes != 0).then_some(now + settings.minutes as i64 * 60_000),
            deadline: now + TURN,
            due: 0,
            auto_at: now + 1300,
            hurry: false,
            remaining: 0,
            reverse: false,
            used: false,
            slides: 0,
            timed_out: false,
            motion: Motion::default(),
            shop: vec![],
            trap_at: None,
            strike: None,
            defense_start: 0,
            event_at: rng.gen_range(3..=5),
            next_hour: (at / 3_600_000 + 1) * 3_600_000,
            effects: Effects::default(),
            wishes: [false; 6],
            after_wish: false,
            history: vec![],
            rng,
        };
        for i in 0..settings.seats {
            for _ in 0..3 {
                g.draw(i);
            }
        }
        g
    }
    fn log(&mut self, t: i64, who: usize, s: impl AsRef<str>) {
        let mut msg = String::new();
        if who < self.players.len() {
            msg = format!("#{} ", who + 1)
        }
        msg.push_str(s.as_ref());
        if self.history.len() >= 8 {
            self.history.remove(0);
        }
        self.history.push((t, msg))
    }
    fn everyone(&mut self, t: i64, s: &str) {
        self.log(t, usize::MAX, s)
    }
    fn group(&self, i: usize) -> usize {
        if self.settings.teams { i % 2 } else { i }
    }
    fn enemy(&self, i: usize, j: usize) -> bool {
        self.group(i) != self.group(j) && !self.players[j].bust
    }
    fn alive(&self) -> impl Iterator<Item = usize> + '_ {
        self.players
            .iter()
            .enumerate()
            .filter_map(|(i, p)| (!p.bust).then_some(i))
    }
    pub fn rules(&self) -> Rules {
        self.settings
    }
    pub fn points(&self) -> [i32; 6] {
        std::array::from_fn(|i| {
            if i < self.players.len() {
                self.assets(i)
            } else {
                0
            }
        })
    }
    pub fn map_name(&self) -> Map {
        self.map
    }
    pub fn layout(&self) -> Value {
        json!({"map":self.map,"tiles":self.tiles,"prices":board::PRICES})
    }
    fn stage(&mut self, stage: Phase, now: i64) {
        self.phase = stage;
        self.auto_at = now
            + if self.timed_out {
                80
            } else if stage == Phase::Roll {
                980
            } else {
                610
            };
        self.due = 0;
    }
    fn actor(&self) -> usize {
        self.strike.map_or(self.current, |a| a.to)
    }
    fn revise(&mut self) {
        self.step = self.step.wrapping_add(1)
    }
    pub fn shift(&mut self, delta: i64) {
        self.started += delta;
        if let Some(e) = &mut self.end {
            *e += delta
        }
        for time in [
            &mut self.deadline,
            &mut self.due,
            &mut self.auto_at,
            &mut self.defense_start,
            &mut self.motion.start,
        ] {
            if *time != 0 {
                *time += delta
            }
        }
        if let Some(event) = &mut self.effects.latest {
            event.at += delta
        }
        for b in self.bills.iter_mut().flatten() {
            b.at += delta
        }
        for (t, _) in &mut self.history {
            *t += delta
        }
    }
    pub fn reconnect(&mut self, i: usize) {
        self.players[i].auto = false;
        self.players[i].strikes = 0;
    }
    pub fn preferences(
        &mut self,
        i: usize,
        rent: bool,
        guard: bool,
        shield_first: bool,
        auto: bool,
        at: i64,
    ) {
        let p = &mut self.players[i];
        p.auto_rent = rent;
        p.auto_guard = guard;
        p.shield_first = shield_first;
        p.auto = auto;
        if !auto {
            p.strikes = 0;
        }
        if auto && i == self.actor() {
            self.auto_at = self.auto_at.min(at + 900);
        }
    }

    fn deeds(&self, now: i64) -> Vec<(usize, usize, usize, bool, i32)> {
        self.plots
            .iter()
            .enumerate()
            .filter_map(|(k, d)| d.map(|d| (k, d.owner, d.level, d.lien, self.rent(k, now))))
            .collect()
    }

    fn shared_view(&self, now: i64) -> Value {
        let players:Vec<_>=self.players.iter().enumerate().map(|(j,p)|json!({
           "pos":p.pos,"team":self.group(j),"cash":p.cash,"savings":p.savings,"assets":self.assets(j),
           "bust":p.bust,"count":p.hand.len(),"rent2":p.rent2,"sale":p.sale,"lucky":p.lucky,
           "freeze":p.freeze,"silent":p.silent||p.silence_next,"rest":p.rest,"protected":p.last_stop.filter(|r| r+1>=self.round).map(|r|r+1),"auto":p.auto,"strikes":p.strikes
       })).collect();
        let plots = self.deeds(now);
        let traps: Vec<_> = self
            .traps
            .iter()
            .enumerate()
            .filter_map(|(k, o)| o.map(|v| (k, v)))
            .collect();
        let e = &self.effects;
        json!({"step":self.step,"map":self.map,"round":self.round,"turn":self.current,"actor":self.actor(),
           "phase":self.phase,"started":self.started,"end":self.end,"deadline":self.deadline,"due":self.due,
           "remaining":self.remaining,"reverse":self.reverse,"players":players,
           "plots":plots,"market":self.market(),"bills":&self.bills[..self.players.len()],"subsidies":self.subsidies(),"nextRaise":self.next_raise(),"nextDouble":e.double>self.round,"traps":traps,"motion":self.motion,"event":e.latest,"history":self.history,
           "threat":self.strike.map(|a|a.card),"source":self.strike.map(|a|a.from),"targetTile":self.strike.map(|a|a.tile),"inflation":self.multiplier(),"final":self.hurry,
           "dark":e.dark>=self.round,"trade":e.trade>=self.round,"fair":e.fair>=self.round,
           "storm":e.storm>=self.round,"doubleClock":e.double==self.round,"used":self.used})
    }
    pub fn view(&self, i: usize, at: i64) -> Value {
        let p = &self.players[i];
        let mut frame = self.shared_view(at);
        frame["hand"] = json!(p.hand);
        frame["autoRent"] = json!(p.auto_rent);
        frame["autoGuard"] = json!(p.auto_guard);
        frame["shieldFirst"] = json!(p.shield_first);
        if self.phase == Phase::Shop && self.actor() == i && !p.auto {
            // Display unavailable goods without adding any executable choices.
            frame["offers"] = json!(self.shop);
        }
        frame["choices"] = json!(if p.auto { vec![] } else { self.choices(i) });
        frame
    }
    pub fn gallery(&self, at: i64) -> Value {
        let mut frame = self.shared_view(at);
        frame["visibleHands"] = json!(self.players.iter().map(|p| &p.hand).collect::<Vec<_>>());
        frame
    }
}
