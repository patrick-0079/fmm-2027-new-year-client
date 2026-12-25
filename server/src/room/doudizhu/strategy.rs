//! No access to hidden hands, the bottom or any RNG. All candidates are
//! produced by the same legal move list sent to a player in this seat.
use super::{Card, Shape, identify, rank};
use crate::room::Difficulty;

pub(super) fn bid(cards: &[Card], base: u8, difficulty: Difficulty) -> u8 {
    let mut n = [0i32; 15];
    for &c in cards {
        n[rank(c)] += 1
    }
    let power = n[14] * 4
        + n[13] * 3
        + n[13] * n[14] * 3
        + n[12] * 2
        + n[11]
        + n.iter().filter(|&&v| v == 4).count() as i32 * 5
        + n.iter().filter(|&&v| v == 3).count() as i32;
    let shape = if difficulty == Difficulty::Hard {
        let run = n[..12].windows(5).any(|a| a.iter().all(|&v| v > 0));
        let plane = n[..12].windows(2).any(|a| a.iter().all(|&v| v >= 3));
        i32::from(run) + 2 * i32::from(plane)
            - i32::from(n[..10].iter().filter(|&&v| v == 1).count() > 5) * 2
    } else {
        0
    };
    let offer = match power + shape - if difficulty == Difficulty::Easy { 2 } else { 0 } {
        16.. => 3,
        12.. => 2,
        8.. => 1,
        _ => 0,
    };
    if offer > base { offer } else { 0 }
}
pub(super) struct Public {
    pub seat: usize,
    pub landlord: usize,
    pub lead: Option<usize>,
    pub counts: [usize; 3],
    pub target: Option<Shape>,
    pub played: [u8; 15],
}
impl Public {
    pub(super) fn pick(&self, hand: &[Card], moves: &[Vec<Card>], d: Difficulty) -> Option<usize> {
        let first = moves.first()?;
        if first.len() == hand.len() {
            return Some(0);
        }
        let next = (self.seat + 1) % 3;
        let farmer = self.seat != self.landlord;
        let friend = farmer && self.lead.is_some_and(|s| s != self.landlord);
        if d == Difficulty::Easy {
            return (!friend).then_some(0);
        }
        let boss_next = farmer && next == self.landlord;
        let desperate = if farmer {
            self.counts[self.landlord] <= 2
        } else {
            self.counts[next].min(self.counts[(next + 1) % 3]) <= 2
        };
        if friend
            && !(boss_next
                && desperate
                && self
                    .target
                    .is_some_and(|s| s.size == self.counts[self.landlord] && s.high < 11))
        {
            return None;
        }
        let hard = d == Difficulty::Hard;
        let mut unseen = self.played;
        for &c in hand {
            unseen[rank(c)] += 1
        }
        let mut best = None;
        // No game tree, sampling, or inferred opponent hand. At most 24
        // move evaluations plus a single remaining-shape check per option.
        for (index, cards) in moves.iter().enumerate().take(24) {
            let Some(shape) = identify(cards) else {
                continue;
            };
            if friend && (shape.doubles() || shape.high < 10) {
                continue;
            }
            let rest = hand
                .iter()
                .copied()
                .filter(|c| !cards.contains(c))
                .collect::<Vec<_>>();
            let last = identify(&rest).is_some();
            let mut score = -(index as i32) * 3;
            if shape.doubles() {
                if !desperate && !last && rest.len() > 4 && self.lead.is_some() {
                    continue;
                }
                score -= 85;
            }
            if self.lead.is_none() {
                score += cards.len() as i32 * 6;
                if farmer
                    && !boss_next
                    && self.counts[next] <= 2
                    && cards.len() == self.counts[next]
                {
                    score += 95 - shape.high as i32 * 7;
                } else if (!farmer || boss_next)
                    && self.counts[next] <= 2
                    && cards.len() == self.counts[next]
                {
                    score -= 90;
                }
            }
            if last {
                score += if hard { 110 } else { 55 };
            }
            if desperate && self.lead.is_some() && self.target.is_some_and(|s| s.size <= 2) {
                score += shape.high as i32 * 5;
            }
            if hard {
                if cards.len() == 1 || cards.len() == 2 {
                    let top = (shape.high + 1..15).all(|k| {
                        let copies = if k < 13 { 4 } else { 1 };
                        copies - (unseen[k] as i32) < cards.len() as i32
                    });
                    if top && (desperate || last) {
                        score += 80
                    }
                }
                if shape.high >= 12 && !last && !desperate {
                    score -= 20
                }
                let mut small = [0u8; 9];
                for c in rest {
                    if rank(c) < 9 {
                        small[rank(c)] += 1
                    }
                }
                score -= small.into_iter().filter(|&v| v == 1).count() as i32 * 4;
            }
            if best.is_none_or(|(value, _)| score > value) {
                best = Some((score, index))
            }
        }
        best.map(|(_, i)| i)
    }
}
