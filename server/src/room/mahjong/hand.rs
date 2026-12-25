//! Authoritative turn state. Each seat gets only its own legal menu and hand.
//! A reply indexes that menu at one (hand, step). Choices received concurrently
//! stay private until all potential winners have answered.
use super::score::{self, Context, Kind, Meld, Score, Tile, counts, face, sort, terminal, waits};
use rand::seq::SliceRandom;
use serde::Serialize;
use serde_json::{Value, json};
use std::array;
mod insight;
mod strategy;
#[cfg(test)]
mod tests;

pub type Points = [i32; 4];
const TURN_MS: i64 = 20_000;
const CLAIM_MS: i64 = 8_000;
const AUTO_MS: i64 = 760;
const SOUTH_FOUR: u32 = 7;
#[derive(serde::Serialize, serde::Deserialize, Clone, Copy, Debug)]
pub struct Bank {
    pub points: Points,
    pub round: u32,
    pub dealer: usize,
    pub honba: i32,
    pub sticks: i32,
    #[serde(default)]
    pub hanchan: bool,
    #[serde(default)]
    pub finished: bool,
    // The opening balance belongs to the series, not the running binary.
    #[serde(default)]
    opening_points: Option<i32>,
}
impl Bank {
    pub fn new(dealer: usize) -> Self {
        Self::open(dealer, false)
    }
    pub fn new_hanchan(dealer: usize) -> Self {
        Self::open(dealer, true)
    }
    pub fn open(dealer: usize, hanchan: bool) -> Self {
        let points = Self::starting_points(hanchan);
        Self {
            points: [points; 4],
            round: 0,
            dealer,
            honba: 0,
            sticks: 0,
            hanchan,
            finished: false,
            opening_points: Some(points),
        }
    }
    pub fn starting_points(hanchan: bool) -> i32 {
        if hanchan {
            super::HANCHAN_POINTS
        } else {
            super::ENDLESS_POINTS
        }
    }
    pub fn initial_points(&self) -> i32 {
        // Pre-field checkpoints used the opposite values. Keep the original
        // net scores until a new series opens, even after another restart.
        self.opening_points
            .unwrap_or(if self.hanchan { 50_000 } else { 25_000 })
    }
    fn wind(&self, p: usize) -> Tile {
        27 + ((p + 4 - self.dealer) % 4) as u8
    }
    fn rotate(&mut self) {
        self.dealer = (self.dealer + 1) % 4;
        self.round = self.round.wrapping_add(1);
    }
    fn close_hanchan(&mut self, result: &mut Value) {
        self.finished = true;
        // Only rotate() advances either counter. Stable sorting therefore
        // breaks ties in the original East 1 order even after dealer repeats.
        let first = (self.dealer + 4 - self.round as usize % 4) % 4;
        let mut ranking: [usize; 4] = array::from_fn(|i| (first + i) % 4);
        ranking.sort_by_key(|&i| std::cmp::Reverse(self.points[i]));
        result["ranking"] = json!(ranking);
        // A win has already claimed its pool. A draw may leave sticks after
        // tenpai or nagashi payments, all of which go to the final leader.
        if self.sticks > 0 {
            let leader = ranking[0];
            result["finalSticks"] = json!(self.sticks);
            result["finalRecipient"] = json!(leader);
            self.points[leader] += self.sticks * 1000;
            self.sticks = 0;
        }
    }
}
#[derive(serde::Deserialize, Default, Clone, Serialize)]
struct Drop {
    tile: Tile,
    side: bool,
    taken: bool,
}
#[derive(serde::Serialize, serde::Deserialize, Clone, Default)]
struct Player {
    tiles: Vec<Tile>,
    river: Vec<Drop>,
    melds: Vec<Meld>,
    riichi: u8,
    ippatsu: bool,
    missed: bool,
    waits: Vec<Tile>,
}
impl Player {
    fn closed(&self) -> bool {
        self.melds.iter().all(|m| m.kind == Kind::Closed)
    }
    fn furiten(&self) -> bool {
        self.missed
            || self
                .river
                .iter()
                .any(|r| self.waits.contains(&face(r.tile)))
    }
    fn remove(&mut self, t: Tile) {
        let i = self
            .tiles
            .iter()
            .rposition(|&x| x == t)
            .expect("validated action");
        self.tiles.remove(i);
    }
    fn update(&mut self) {
        sort(&mut self.tiles);
        self.waits = waits(&self.tiles, &self.melds)
    }
}
#[derive(serde::Deserialize, Debug, Clone, Serialize, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum Choice {
    Discard { tile: Tile, waits: Vec<Tile> },
    Riichi { tile: Tile },
    Chi { tiles: Vec<Tile> },
    Pon { tiles: Vec<Tile> },
    Kan { tiles: Vec<Tile> },
    Added { tile: Tile },
    Closed { tile: Tile },
    Ron,
    Tsumo,
    Pass,
    Abort,
}
use Choice::*;
impl Choice {
    fn priority(&self) -> u8 {
        match self {
            Ron => 3,
            Pon { .. } | Kan { .. } => 2,
            Chi { .. } => 1,
            _ => 0,
        }
    }
}
#[derive(serde::Serialize, serde::Deserialize, Copy, Clone, PartialEq, Debug)]
enum Source {
    River,
    Added,
    Closed,
}
#[derive(serde::Serialize, serde::Deserialize, Copy, Clone)]
struct Offer {
    tile: Tile,
    source: Source,
    declare: u8,
}
#[derive(serde::Serialize, serde::Deserialize)]
pub struct Hand {
    pub bank: Bank,
    initial: Points,
    players: [Player; 4],
    live: Vec<Tile>,
    dead: [Tile; 14],
    kans: usize,
    indicators: usize,
    turn: usize,
    draw: Option<Tile>,
    rinshan: bool,
    offer: Option<Offer>,
    options: [Vec<Choice>; 4],
    votes: [Option<Choice>; 4],
    pub step: u32,
    pub since: i64,
    pub deadline: i64,
    pub result: Option<Value>,
    event: Value,
}
fn wall(rng: &mut impl rand::Rng) -> Vec<Tile> {
    let mut wall: Vec<_> = (0..34).flat_map(|v| [v; 4]).collect();
    for (i, k) in [4, 13, 22].into_iter().enumerate() {
        wall[k * 4] = 34 + i as u8
    }
    wall.shuffle(rng);
    wall
}
fn array_delta(after: Points, before: Points) -> Points {
    array::from_fn(|i| after[i] - before[i])
}
fn ceil(v: i32) -> i32 {
    (v + 99) / 100 * 100
}
impl Hand {
    pub fn deal(bank: Bank, at: i64, rng: &mut impl rand::Rng) -> Self {
        let mut live = wall(rng);
        let dead = live.split_off(122).try_into().unwrap();
        let players = array::from_fn(|_| {
            let tiles = live.split_off(live.len() - 13);
            let mut p = Player {
                tiles,
                ..Player::default()
            };
            p.update();
            p
        });
        let mut h = Self {
            bank,
            initial: bank.points,
            players,
            dead,
            live,
            kans: 0,
            indicators: 1,
            turn: bank.dealer,
            draw: None,
            rinshan: false,
            offer: None,
            options: Default::default(),
            votes: Default::default(),
            step: 0,
            since: at,
            deadline: at,
            result: None,
            event: Value::Null,
        };
        h.draw_tile(bank.dealer, false, at);
        h
    }
    fn dora(&self) -> &[Tile] {
        &self.dead[4..4 + self.indicators]
    }
    fn ura(&self) -> &[Tile] {
        &self.dead[9..9 + self.indicators]
    }
    fn untouched(&self) -> bool {
        self.players.iter().all(|p| p.melds.is_empty())
    }
    fn score(&self, i: usize, t: Tile, tsumo: bool) -> Option<Score> {
        let p = &self.players[i];
        let robbed = self.offer.is_some_and(|o| o.source != Source::River);
        let cx = Context {
            tsumo,
            round: 27 + ((self.bank.round / 4) % 4) as Tile,
            wind: self.bank.wind(i),
            riichi: p.riichi,
            ippatsu: p.ippatsu,
            first: p.river.is_empty() && self.untouched() && tsumo,
            last: self.live.is_empty() && !self.rinshan && !robbed,
            rinshan: self.rinshan && tsumo,
            robbed,
            dora: self.dora(),
            ura: self.ura(),
        };
        let hand = if tsumo {
            &p.tiles[..p.tiles.len() - 1]
        } else {
            &p.tiles
        };
        score::score(hand, &p.melds, t, cx)
    }
    fn reset(&mut self, at: i64, ms: i64) {
        self.options = Default::default();
        self.votes = Default::default();
        self.step += 1;
        self.since = at;
        self.deadline = at + ms;
    }
    fn draw_tile(&mut self, i: usize, replacement: bool, at: i64) {
        let Some(next) = self.live.pop() else {
            self.exhausted();
            return;
        };
        let tile = if replacement {
            let t = self.dead[self.kans - 1];
            self.dead[self.kans - 1] = next;
            t
        } else {
            next
        };
        self.turn = i;
        self.draw = Some(tile);
        self.rinshan = replacement;
        self.offer = None;
        let p = &mut self.players[i];
        if p.riichi == 0 {
            p.missed = false
        }
        p.tiles.push(tile);
        self.turn_options(&[], at);
    }
    fn turn_options(&mut self, forbidden: &[Tile], at: i64) {
        self.reset(at, TURN_MS);
        let i = self.turn;
        let p = &self.players[i];
        let mut actions = Vec::new();
        if let Some(t) = self.draw {
            if self.score(i, t, true).is_some() {
                actions.push(Tsumo)
            }
            let c = counts(&p.tiles);
            if p.river.is_empty()
                && self.untouched()
                && score::ORPHANS
                    .iter()
                    .filter(|&&x| c[x as usize] > 0)
                    .count()
                    >= 9
            {
                actions.push(Abort)
            }
            if self.kans < 4 && !self.live.is_empty() {
                for (k, &n) in c.iter().enumerate() {
                    if n == 4
                        && (p.riichi == 0
                            || (face(t) == k as Tile
                                && score::locked_kan(&p.tiles[..p.tiles.len() - 1], &p.melds, t)))
                    {
                        actions.push(Closed { tile: k as Tile });
                    }
                }
                if p.riichi == 0 {
                    for m in &p.melds {
                        if m.kind == Kind::Pon
                            && let Some(&tile) = p.tiles.iter().find(|&&t| face(t) == m.base())
                        {
                            actions.push(Added { tile })
                        }
                    }
                }
            }
        }
        let ready =
            p.closed() && p.riichi == 0 && self.bank.points[i] >= 1000 && self.live.len() >= 4;
        let mut seen = [false; 37];
        for (index, &tile) in p.tiles.iter().enumerate() {
            if seen[tile as usize]
                || forbidden.contains(&face(tile))
                || (p.riichi > 0 && Some(tile) != self.draw)
            {
                continue;
            }
            seen[tile as usize] = true;
            let mut rest = p.tiles.clone();
            rest.remove(index);
            let waiting = waits(&rest, &p.melds);
            if ready && !waiting.is_empty() {
                actions.push(Riichi { tile });
            }
            actions.push(Discard {
                tile,
                waits: waiting,
            });
        }
        debug_assert!(actions.iter().any(|a| matches!(a, Discard { .. })));
        self.options[i] = actions;
    }
    fn discard(&mut self, tile: Tile, riichi: bool, at: i64) {
        let i = self.turn;
        let first = self.untouched() && self.players[i].river.is_empty();
        let p = &mut self.players[i];
        p.remove(tile);
        p.update();
        p.ippatsu = false;
        let side = riichi || (p.riichi > 0 && p.river.iter().all(|r| !r.side || r.taken));
        p.river.push(Drop {
            tile,
            side,
            taken: false,
        });
        self.indicators = self.kans + 1;
        self.rinshan = false;
        self.event = json!({"seat":i,"kind":if riichi{"立直"}else{"出牌"},"tile":tile});
        self.offer(
            Offer {
                tile,
                source: Source::River,
                declare: if riichi { 1 + u8::from(first) } else { 0 },
            },
            at,
        )
    }
    fn four_kans(&self) -> bool {
        self.kans == 4
            && self
                .players
                .iter()
                .filter(|p| p.melds.iter().any(Meld::quad))
                .count()
                > 1
    }
    fn offer(&mut self, o: Offer, at: i64) {
        self.reset(at, CLAIM_MS);
        self.draw = None;
        self.offer = Some(o);
        let k = face(o.tile);
        let allow_calls = o.source == Source::River && !self.live.is_empty() && !self.four_kans();
        for offset in 1..=3 {
            let i = (self.turn + offset) % 4;
            let mut actions = Vec::new();
            if self.players[i].waits.contains(&k) && !self.players[i].furiten() {
                let value = self.score(i, o.tile, false);
                if value.is_some_and(|s| {
                    o.source != Source::Closed
                        || s.yaku.iter().any(|(y, _)| y.starts_with("国士无双"))
                }) {
                    actions.push(Ron)
                } else if o.source == Source::River {
                    // A completed shape with no yaku is still a passed wait.
                    self.players[i].missed = true;
                }
            }
            let p = &self.players[i];
            if allow_calls && p.riichi == 0 {
                let tiles: Vec<_> = p.tiles.iter().copied().filter(|&t| face(t) == k).collect();
                if tiles.len() == 3 && self.kans < 4 {
                    actions.push(Kan {
                        tiles: tiles.clone(),
                    })
                }
                for (a, &one) in tiles.iter().enumerate() {
                    for &two in &tiles[a + 1..] {
                        let call = Pon {
                            tiles: vec![one, two],
                        };
                        if !actions.contains(&call) {
                            actions.push(call)
                        }
                    }
                }
                if offset == 1 && k < 27 {
                    for start in k.saturating_sub(2)..=k {
                        if start / 9 != k / 9 || start % 9 > 6 {
                            continue;
                        }
                        let parts: Vec<_> = (start..=start + 2).filter(|&n| n != k).collect();
                        let banned = kuikae(k, start);
                        for (a, &one) in p
                            .tiles
                            .iter()
                            .enumerate()
                            .filter(|(_, t)| face(**t) == parts[0])
                        {
                            for (b, &two) in p
                                .tiles
                                .iter()
                                .enumerate()
                                .filter(|(_, t)| face(**t) == parts[1])
                            {
                                let c = Chi {
                                    tiles: vec![one, two],
                                };
                                if !actions.contains(&c)
                                    && p.tiles.iter().enumerate().any(|(j, &t)| {
                                        j != a && j != b && !banned.contains(&face(t))
                                    })
                                {
                                    actions.push(c)
                                }
                            }
                        }
                    }
                }
            }
            if !actions.is_empty() {
                actions.push(Pass)
            }
            self.options[i] = actions;
        }
        if self.options.iter().all(Vec::is_empty) {
            self.resolve(at)
        }
    }

    pub fn choose(&mut self, i: usize, step: u32, choice: usize, at: i64) -> bool {
        if self.result.is_some() || self.step != step {
            return false;
        }
        let Some(action) = self.options[i].get(choice).cloned() else {
            return false;
        };
        if self.offer.is_some() {
            if action != Ron && self.options[i].contains(&Ron) {
                self.players[i].missed = true
            }
            self.votes[i] = Some(action);
            self.options[i].clear();
            if self.options.iter().all(Vec::is_empty) {
                self.resolve(at)
            }
        } else {
            match action {
                Discard { tile, .. } => self.discard(tile, false, at),
                Riichi { tile } => self.discard(tile, true, at),
                Tsumo => self.won(vec![i], self.draw.unwrap(), true),
                Closed { tile } | Added { tile } => {
                    let closed = matches!(action, Closed { .. });
                    self.indicators = self.kans + 1;
                    self.event = json!({"seat":i,"kind":if closed{"暗杠"}else{"加杠"},"tile":tile});
                    self.offer(
                        Offer {
                            tile,
                            source: if closed {
                                Source::Closed
                            } else {
                                Source::Added
                            },
                            declare: 0,
                        },
                        at,
                    )
                }
                Abort => self.abort("九种九牌"),
                _ => return false,
            }
        }
        true
    }
    fn resolve(&mut self, at: i64) {
        let o = self.offer.expect("open reaction");
        let order = [
            (self.turn + 1) % 4,
            (self.turn + 2) % 4,
            (self.turn + 3) % 4,
        ];
        let winners: Vec<_> = order
            .iter()
            .copied()
            .filter(|&i| self.votes[i] == Some(Ron))
            .collect();
        if !winners.is_empty() {
            return self.won(winners, o.tile, false);
        }
        self.offer = None;
        if o.source != Source::River {
            let i = self.turn;
            let p = &mut self.players[i];
            if o.source == Source::Closed {
                let tiles = p.tiles.extract_if(.., |t| face(*t) == o.tile).collect();
                p.melds.push(Meld {
                    kind: Kind::Closed,
                    tiles,
                    from: i,
                    called: o.tile,
                });
                self.indicators += 1;
            } else {
                p.remove(o.tile);
                let m = p
                    .melds
                    .iter_mut()
                    .find(|m| m.kind == Kind::Pon && m.base() == face(o.tile))
                    .expect("validated pon");
                m.tiles.push(o.tile);
                m.kind = Kind::Added;
            }
            return self.replace(i, at);
        }
        if o.declare > 0 {
            let p = &mut self.players[self.turn];
            p.riichi = o.declare;
            p.ippatsu = true;
            self.bank.points[self.turn] -= 1000;
            self.bank.sticks += 1;
            if self.players.iter().all(|p| p.riichi != 0) {
                return self.abort("四家立直");
            }
        }
        if self.four_kans() {
            return self.abort("四杠散了");
        }
        if (27..=30).contains(&o.tile)
            && self.untouched()
            && self
                .players
                .iter()
                .all(|p| p.river.len() == 1 && p.river[0].tile == o.tile)
        {
            return self.abort("四风连打");
        }
        for priority in [2, 1] {
            for i in order {
                if let Some(v) = &self.votes[i]
                    && v.priority() == priority
                {
                    self.call(i, v.clone(), o.tile, at);
                    return;
                }
            }
        }
        self.draw_tile((self.turn + 1) % 4, false, at);
    }
    fn cancel_ippatsu(&mut self) {
        for p in &mut self.players {
            p.ippatsu = false
        }
    }
    fn replace(&mut self, i: usize, at: i64) {
        self.cancel_ippatsu();
        self.players[i].update();
        self.kans += 1;
        self.draw_tile(i, true, at)
    }
    fn call(&mut self, i: usize, choice: Choice, tile: Tile, at: i64) {
        let (kind, mut tiles, label) = match choice {
            Chi { tiles } => (Kind::Chi, tiles, "吃"),
            Pon { tiles } => (Kind::Pon, tiles, "碰"),
            Kan { tiles } => (Kind::Kan, tiles, "明杠"),
            _ => unreachable!(),
        };
        self.cancel_ippatsu();
        self.players[self.turn].river.last_mut().unwrap().taken = true;
        let p = &mut self.players[i];
        for &t in &tiles {
            p.remove(t)
        }
        tiles.push(tile);
        sort(&mut tiles);
        let forbidden = if kind == Kind::Chi {
            kuikae(face(tile), face(tiles[0]))
        } else {
            vec![face(tile)]
        };
        p.melds.push(Meld {
            kind,
            tiles,
            from: self.turn,
            called: tile,
        });
        self.event = json!({"seat":i,"kind":label,"tile":tile});
        self.turn = i;
        if kind == Kind::Kan {
            self.replace(i, at)
        } else {
            p.waits.clear();
            self.turn_options(&forbidden, at)
        }
    }
    // Never look at another seat's hand or at future draws for auto play.
    fn auto(&self, i: usize) -> usize {
        let menu = &self.options[i];
        menu.iter()
            .position(|a| matches!(a, Ron | Tsumo))
            .or_else(|| menu.iter().position(|a| matches!(a, Pass)))
            .or_else(|| {
                menu.iter()
                    .position(|a| matches!(a,Discard{tile,..} if Some(*tile)==self.draw))
            })
            .unwrap_or(0)
    }
    #[cfg(test)]
    pub fn tick(&mut self, at: i64, away: [bool; 4]) -> bool {
        self.play_tick(at, away, Default::default())
    }
    pub fn play_tick(
        &mut self,
        at: i64,
        away: [bool; 4],
        difficulty: crate::room::Difficulty,
    ) -> bool {
        if self.result.is_some() {
            return false;
        }
        let step = self.step;
        let mut changed = false;
        for (i, auto) in away.iter().enumerate() {
            if self.step != step || self.result.is_some() {
                break;
            }
            if self.options[i].is_empty() {
                continue;
            }
            let locked = self.players[i].riichi != 0 && self.options[i].len() == 1;
            if at >= self.deadline || ((*auto || locked) && at >= self.since + AUTO_MS) {
                let choice = if *auto {
                    self.strategy(i, difficulty)
                } else {
                    self.auto(i)
                };
                changed |= self.choose(i, step, choice, at)
            }
        }
        changed
    }

    fn transfer(&mut self, from: usize, to: usize, cost: i32) {
        self.bank.points[from] -= cost;
        self.bank.points[to] += cost
    }
    fn pay(&mut self, i: usize, s: &Score, tsumo: bool, bonus: i32) {
        let dealer = i == self.bank.dealer;
        let mut base = s.base;
        let mult = if dealer { 6 } else { 4 };
        if let Some((payer, limit)) = s.liable {
            let share = 8000 * limit;
            base -= share;
            if tsumo {
                self.transfer(payer, i, share * mult + bonus * 300)
            } else {
                self.transfer(payer, i, share * mult / 2);
                self.transfer(self.turn, i, share * mult / 2)
            }
        }
        if tsumo {
            for j in 0..4 {
                if j == i {
                    continue;
                }
                let scale = if dealer || j == self.bank.dealer {
                    2
                } else {
                    1
                };
                self.transfer(
                    j,
                    i,
                    ceil(scale * base) + if s.liable.is_some() { 0 } else { 100 * bonus },
                )
            }
        } else {
            self.transfer(self.turn, i, ceil(mult * base) + bonus * 300)
        }
    }
    fn won(&mut self, winners: Vec<usize>, t: Tile, tsumo: bool) {
        let mut wins = vec![];
        let sticks = self.bank.sticks;
        let mut show_ura = false;
        for (index, &i) in winners.iter().enumerate() {
            let s = self.score(i, t, tsumo).expect("validated scoring choice");
            let pre = self.bank.points;
            self.pay(i, &s, tsumo, if index == 0 { self.bank.honba } else { 0 });
            let paid = self.bank.points[i] - pre[i];
            let payment = array_delta(self.bank.points, pre);
            if index == 0 {
                self.bank.points[i] += self.bank.sticks * 1000;
                self.bank.sticks = 0;
            }
            let p = &self.players[i];
            let mut tiles = p.tiles.clone();
            if tsumo {
                tiles.pop();
            }
            show_ura |= p.riichi > 0;
            wins.push(json!({"seat":i,"points":paid,"payments":payment,"riichi":p.riichi,"bonus":if index==0{self.bank.honba*300}else{0},"liable":s.liable,"award":if index==0{sticks*1000}else{0},"score":s,"tiles":tiles,"win":t,"melds":p.melds}));
        }
        let repeat = winners.contains(&self.bank.dealer);
        let result = json!({"reason":if tsumo{"自摸"}else{"荣和"},"from":self.turn,"wins":wins,
            "dora":self.dora(),"ura":if show_ura{self.ura()}else{&[] as &[Tile]}});
        self.finish(result, repeat, true)
    }
    fn abort(&mut self, reason: &str) {
        self.finish(json!({"reason":reason}), true, false)
    }
    fn exhausted(&mut self) {
        let ready: Vec<_> = (0..4)
            .filter(|&i| !self.players[i].waits.is_empty())
            .collect();
        let nagashi: Vec<_> = (0..4)
            .filter(|&i| {
                let p = &self.players[i];
                !p.river.is_empty() && p.river.iter().all(|r| !r.taken && terminal(face(r.tile)))
            })
            .collect();
        if !nagashi.is_empty() {
            for &i in &nagashi {
                self.pay(
                    i,
                    &Score {
                        base: 2000,
                        ..Score::default()
                    },
                    true,
                    0,
                )
            }
        } else if (1..=3).contains(&ready.len()) {
            let n = ready.len() as i32;
            for i in 0..4 {
                self.bank.points[i] += if ready.contains(&i) {
                    3000 / n
                } else {
                    -3000 / (4 - n)
                }
            }
        }
        self.finish(json!({"reason":if !nagashi.is_empty(){"流局满贯"}else{"荒牌流局"},"ready":ready,"nagashi":nagashi}),
            ready.contains(&self.bank.dealer),false)
    }
    fn finish(&mut self, mut result: Value, repeat: bool, win: bool) {
        result["deposits"] =
            json!(
                self.players
                    .each_ref()
                    .map(|p| if p.riichi > 0 { 1000 } else { 0 })
            );
        result["round"] = json!(self.bank.round);
        result["dealer"] = json!(self.bank.dealer);
        result["honba"] = json!(self.bank.honba);
        if self.bank.hanchan && self.bank.round == SOUTH_FOUR {
            self.bank.close_hanchan(&mut result);
        } else {
            if !repeat {
                self.bank.rotate()
            }
            self.bank.honba = if repeat || !win {
                self.bank.honba + 1
            } else {
                0
            };
        }
        result["carried"] = json!(self.bank.sticks * 1000);
        result["repeat"] = json!(repeat && !self.bank.finished);
        result["delta"] = json!(array_delta(self.bank.points, self.initial));
        self.options = Default::default();
        self.result = Some(result);
    }
    pub fn shift(&mut self, delta: i64) {
        self.since += delta;
        self.deadline += delta
    }
    fn shared_view(&self) -> Value {
        let hands: Vec<_> = self
            .players
            .iter()
            .map(|h| {
                json!({
                    "count":h.tiles.len(),"river":h.river,"melds":h.melds,"riichi":h.riichi
                })
            })
            .collect();
        json!({"step":self.step,"turn":self.turn,"remaining":self.live.len(),"dora":self.dora(),
            "claim":self.offer.map(|q|q.tile),"event":self.event,"deadline":self.deadline,
            "hands":hands})
    }
    pub fn view(&self, i: usize) -> Value {
        let p = &self.players[i];
        let mut frame = self.shared_view();
        frame["tiles"] = json!(p.tiles);
        frame["draw"] = json!(if self.turn == i { self.draw } else { None });
        frame["waits"] = json!(p.waits);
        frame["furiten"] = json!(p.furiten());
        frame["choices"] = json!(self.options[i]);
        self.add_hints(i, &mut frame);
        frame
    }
    pub fn gallery(&self) -> Value {
        let mut frame = self.shared_view();
        frame["visibleHands"] = json!(self.players.iter().map(|h| &h.tiles).collect::<Vec<_>>());
        frame
    }
}
fn kuikae(k: Tile, first: Tile) -> Vec<Tile> {
    let mut forbidden = vec![k];
    if first == k && k % 9 <= 5 {
        forbidden.push(k + 3)
    }
    if first + 2 == k && !first.is_multiple_of(9) {
        forbidden.push(first - 1)
    }
    forbidden
}
