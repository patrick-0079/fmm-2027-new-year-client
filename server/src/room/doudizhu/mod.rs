//! Three-person, single-deck, score-bidding Dou Dizhu.
//! The server shuffles, deals and judges every turn. Nothing here uses
//! account perks, inventory, hidden opponent cards or the player's clock.
mod cards;
mod strategy;
#[cfg(test)]
mod tests;
use cards::{Card, Shape, identify, rank, suggestions};
use rand::{Rng, seq::SliceRandom};
use serde::Serialize;
use serde_json::{Value, json};
use std::array;

const BID_MS: i64 = 15_000;
const TURN_MS: i64 = 20_000;
const AUTO_MS: i64 = 1100;
const NO_MOVE_MS: i64 = 1750;
#[derive(serde::Deserialize, Clone, Debug, Serialize)]
struct Play {
    seat: usize,
    cards: Vec<Card>,
    shape: Option<Shape>,
}

#[derive(serde::Serialize, serde::Deserialize)]
pub struct Hand {
    pub step: u32,
    pub result: Option<Value>,
    pub points: [i32; 3],
    hands: [Vec<Card>; 3],
    bottom: [Card; 3],
    deals: u8,
    first: usize,
    bids: [Option<u8>; 3],
    base: u8,
    landlord: Option<usize>,
    lead: Option<usize>,
    turn: usize,
    played: [usize; 3],
    moves: [Option<Play>; 3],
    history: Vec<Play>,
    bombs: u8,
    rockets: u8,
    tips: Vec<Vec<Card>>,
    since: i64,
    deadline: i64,
}
impl Hand {
    pub fn deal(points: [i32; 3], at: i64, rng: &mut impl Rng) -> Self {
        let first = rng.gen_range(0..3);
        let mut hand = Self {
            step: 0,
            result: None,
            points,
            hands: Default::default(),
            bottom: [0; 3],
            deals: 0,
            first,
            bids: [None; 3],
            base: 0,
            landlord: None,
            lead: None,
            turn: first,
            played: [0; 3],
            moves: Default::default(),
            history: vec![],
            bombs: 0,
            rockets: 0,
            tips: vec![],
            since: at,
            deadline: at,
        };
        hand.shuffle(at, rng);
        hand
    }
    fn shuffle(&mut self, at: i64, rng: &mut impl Rng) {
        let mut deck: [Card; 54] = array::from_fn(|i| i as Card);
        deck.shuffle(rng);
        for (i, h) in self.hands.iter_mut().enumerate() {
            *h = deck[17 * i..17 * (i + 1)].to_vec();
            h.sort_unstable_by(|a, b| b.cmp(a));
        }
        self.bottom.copy_from_slice(&deck[51..]);
        self.deals += 1;
        self.bids = [None; 3];
        self.next(self.first, at);
    }
    fn current(&self) -> Option<Shape> {
        self.lead.and_then(|seat| self.moves[seat].as_ref()?.shape)
    }
    fn next(&mut self, seat: usize, at: i64) {
        self.step += 1;
        self.since = at;
        self.turn = seat;
        self.deadline = at
            + if self.landlord.is_some() {
                TURN_MS
            } else {
                BID_MS
            };
        if self.landlord.is_some() {
            self.tips = suggestions(&self.hands[seat], self.current());
            if self.tips.is_empty() {
                self.deadline = at + NO_MOVE_MS
            }
        }
    }
    fn valid(&self, seat: usize) -> bool {
        self.result.is_none() && self.turn == seat
    }
    pub fn bid(&mut self, seat: usize, value: u8, at: i64) -> bool {
        if !self.valid(seat)
            || self.landlord.is_some()
            || value > 3
            || (value != 0 && value <= self.base)
        {
            return false;
        }
        self.bids[seat] = Some(value);
        self.base = self.base.max(value);
        if self.base < 3 && self.bids.contains(&None) {
            self.next((seat + 1) % 3, at);
        } else if self.base == 0 && self.deals < 3 {
            self.first = (self.first + 1) % 3;
            self.shuffle(at, &mut rand::thread_rng());
        } else {
            // Rotate the opening bidder at each redeal. A third all-pass
            // makes the opener landlord for one point, even if all seats left.
            let boss = if self.base > 0 {
                self.bids
                    .iter()
                    .position(|&v| v == Some(self.base))
                    .unwrap()
            } else {
                self.base = 1;
                self.first
            };
            self.landlord = Some(boss);
            self.hands[boss].extend(self.bottom);
            self.hands[boss].sort_unstable_by(|a, b| b.cmp(a));
            self.next(boss, at);
        }
        true
    }
    pub fn pass(&mut self, seat: usize, at: i64) -> bool {
        if !self.valid(seat) || self.lead.is_none() {
            return false;
        }
        self.record(seat, vec![], None);
        let next = (seat + 1) % 3;
        if self.lead == Some(next) {
            self.moves = Default::default();
            self.lead = None;
        }
        self.next(next, at);
        true
    }
    fn record(&mut self, seat: usize, cards: Vec<Card>, shape: Option<Shape>) {
        let p = Play { seat, cards, shape };
        self.moves[seat] = Some(p.clone());
        self.history.push(p);
    }
    pub fn play(&mut self, seat: usize, mut cards: Vec<Card>, at: i64) -> bool {
        if !self.valid(seat) || self.landlord.is_none() {
            return false;
        }
        let Some(shape) = identify(&cards) else {
            return false;
        };
        if self.current().is_some_and(|s| !shape.beats(s))
            || !cards.iter().all(|c| self.hands[seat].contains(c))
        {
            return false;
        }
        self.hands[seat].retain(|c| !cards.contains(c));
        self.played[seat] += 1;
        match shape.kind {
            cards::Kind::Bomb => self.bombs += 1,
            cards::Kind::Rocket => self.rockets += 1,
            _ => {}
        }
        // Display the core together, before any attached singles or pairs.
        let mut n = [0; 15];
        for &c in &cards {
            n[rank(c)] += 1
        }
        cards.sort_unstable_by_key(|&c| (n[rank(c)], c));
        cards.reverse();
        self.record(seat, cards, Some(shape));
        self.lead = Some(seat);
        if self.hands[seat].is_empty() {
            self.finish(seat)
        } else {
            self.next((seat + 1) % 3, at)
        }
        true
    }
    fn exposed(&self) -> [u8; 15] {
        let mut out = [0; 15];
        for &c in self.history.iter().flat_map(|m| &m.cards) {
            out[rank(c)] += 1
        }
        out
    }
    fn factors(&self) -> Vec<(usize, &'static str)> {
        self.history
            .iter()
            .filter_map(|m| {
                let s = m.shape?;
                s.doubles().then_some((
                    m.seat,
                    if s.kind == cards::Kind::Rocket {
                        "王炸"
                    } else {
                        "炸弹"
                    },
                ))
            })
            .collect()
    }
    fn finish(&mut self, winner: usize) {
        let boss = self.landlord.unwrap();
        let won = winner == boss;
        let spring = if won && (0..3).all(|i| i == boss || self.played[i] == 0) {
            "春天"
        } else if !won && self.played[boss] == 1 {
            "反春天"
        } else {
            ""
        };
        let multiple = 1_i32 << (self.bombs + self.rockets + u8::from(!spring.is_empty()));
        let unit = multiple * i32::from(self.base);
        let delta: [i32; 3] =
            array::from_fn(|i| (if i == boss { 2 } else { -1 }) * if won { unit } else { -unit });
        for (score, d) in self.points.iter_mut().zip(delta) {
            *score += d
        }
        self.result = Some(json!({
            "reason":if won {"地主胜利"}else{"农民胜利"},"winner":winner,"landlord":boss,
            "base":self.base,"multiple":multiple,"unit":unit,"spring":spring,"bombs":self.bombs,
            "rockets":self.rockets,"factors":self.factors(),"bottom":self.bottom,"delta":delta,"left":self.hands,"last":self.history.last()
        }))
    }
    #[cfg(test)]
    pub fn tick(&mut self, at: i64, away: [bool; 3]) -> bool {
        self.play_tick(at, away, Default::default())
    }
    pub fn play_tick(
        &mut self,
        at: i64,
        away: [bool; 3],
        difficulty: crate::room::Difficulty,
    ) -> bool {
        let i = self.turn;
        if self.result.is_some() || (at < self.deadline && (!away[i] || at < self.since + AUTO_MS))
        {
            return false;
        }
        let Some(boss) = self.landlord else {
            // Never wager on an active human's behalf on timeout.
            let value = if away[i] {
                strategy::bid(&self.hands[i], self.base, difficulty)
            } else {
                0
            };
            return self.bid(i, value, at);
        };
        let info = strategy::Public {
            seat: i,
            landlord: boss,
            lead: self.lead,
            counts: self.hands.each_ref().map(|h| h.len()),
            target: self.current(),
            played: self.exposed(),
        };
        let behavior = if away[i] {
            difficulty
        } else {
            crate::room::Difficulty::Easy
        };
        match info.pick(&self.hands[i], &self.tips, behavior) {
            Some(n) => self.play(i, self.tips[n].clone(), at),
            None => self.pass(i, at),
        }
    }
    pub fn shift(&mut self, delta: i64) {
        self.since += delta;
        self.deadline += delta
    }
    fn shared_view(&self) -> Value {
        let visible = self.landlord.is_some();
        json!({"step":self.step,"turn":self.turn,"deadline":self.deadline,"bidder":self.first,
        "deals":self.deals,"bids":self.bids,"base":self.base,"landlord":self.landlord,
        "bottom":visible.then_some(self.bottom),"lead":self.lead,"moves":self.moves,
        "counts":self.hands.each_ref().map(|h|h.len()),
        "multiple":1_u32<<(self.bombs+self.rockets),"bombs":self.bombs,"rockets":self.rockets,
        "out":self.exposed(),"factors":self.factors(),"recent":&self.history[self.history.len().saturating_sub(6)..]})
    }
    pub fn view(&self, seat: usize) -> Value {
        let mut frame = self.shared_view();
        frame["cards"] = json!(self.hands[seat]);
        frame["tips"] = json!(if self.turn == seat {
            &self.tips[..]
        } else {
            &[]
        });
        frame
    }
    pub fn gallery(&self) -> Value {
        let mut frame = self.shared_view();
        frame["visibleHands"] = json!(self.hands);
        frame
    }
}
