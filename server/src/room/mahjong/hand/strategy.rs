//! One-turn decisions from a seat's own tiles, visible tiles, scores and
//! public declarations. No opponent hand, remaining wall order or ura.
use super::*;
use crate::room::Difficulty::{self, *};
use std::collections::HashMap;

// A suit's possible (meld, incomplete group, pair) counts fit in 50 bits.
// Factor by suit so tenpai/ukeire probes share nearly all their subproblems.
#[derive(Default)]
struct Search {
    memo: HashMap<u32, u64>,
}
const NO_PAIR: u64 = 0x5555555555555;
const MASK: u64 = (1 << 50) - 1;
const ROOM: u64 = 0xff | (0xff << 10) | (0xff << 20) | (0xff << 30) | (0xff << 40);
fn join(mut a: u64, b: u64) -> u64 {
    let mut out = 0;
    while a != 0 {
        let u = a.trailing_zeros();
        a &= a - 1;
        let mut t = b;
        if u % 2 == 1 {
            t &= NO_PAIR
        }
        while t != 0 {
            let v = t.trailing_zeros();
            t &= t - 1;
            if (u % 10) + (v % 10) < 10 && u + v < 50 {
                out |= 1u64 << (u + v)
            }
        }
    }
    out
}
impl Search {
    fn groups(&mut self, a: &mut [u8]) -> u64 {
        let Some(i) = a.iter().position(|&n| n > 0) else {
            return 1;
        };
        let key = a.iter().fold(0u32, |k, &n| k * 5 + n as u32)
            + if a.len() == 7 { 3_000_000 } else { 0 };
        if let Some(&r) = self.memo.get(&key) {
            return r;
        }
        a[i] -= 1;
        let mut result = self.groups(a); // single
        if a[i] > 0 {
            a[i] -= 1;
            let tails = self.groups(a);
            result |= (tails & NO_PAIR) << 1 | (tails & ROOM) << 2;
            if a[i] > 0 {
                a[i] -= 1;
                result |= self.groups(a) << 10;
                a[i] += 1;
            }
            a[i] += 1;
        }
        if a.len() == 9 {
            for j in i + 1..=(i + 2).min(8) {
                if a[j] == 0 {
                    continue;
                }
                a[j] -= 1;
                result |= (self.groups(a) & ROOM) << 2;
                if j == i + 1 && j < 8 && a[j + 1] > 0 {
                    a[j + 1] -= 1;
                    result |= self.groups(a) << 10;
                    a[j + 1] += 1;
                }
                a[j] += 1;
            }
        }
        a[i] += 1;
        result &= MASK;
        self.memo.insert(key, result);
        result
    }
    fn distance(&mut self, a: &mut [u8; 34], exposed: usize) -> i32 {
        let mut r = 1u64 << (exposed * 10);
        for chunk in a.chunks_mut(9) {
            r = join(r, self.groups(chunk))
        }
        let mut best = 8;
        while r != 0 {
            let k = r.trailing_zeros() as i32;
            r &= r - 1;
            let m = k / 10;
            let t = (k % 10) / 2;
            best = best.min(8 - 2 * m - t.min(4 - m) - k % 2);
        }
        if exposed == 0 {
            let distinct = a.iter().filter(|&&v| v > 0).count() as i32;
            let pairs = a.iter().filter(|&&v| v > 1).count() as i32;
            best = best.min(6 - pairs + (7 - distinct).max(0));
            let mut missing = 13;
            let mut head = 0;
            for &t in &score::ORPHANS {
                let n = a[t as usize];
                missing -= i32::from(n > 0);
                head |= i32::from(n >= 2);
            }
            best = best.min(missing - head);
        }
        best
    }
    fn improvement(&mut self, a: &mut [u8; 34], shown: usize, d: i32, known: &[u8; 34]) -> i32 {
        let mut count = 0;
        for t in 0..34 {
            if known[t] >= 4 {
                continue;
            }
            a[t] += 1;
            if self.distance(a, shown) < d {
                count += i32::from(4 - known[t])
            }
            a[t] -= 1;
        }
        count
    }
}

impl Hand {
    pub(super) fn strategy(&self, i: usize, difficulty: Difficulty) -> usize {
        let menu = &self.options[i];
        if let Some(idx) = menu.iter().position(|a| matches!(a, Ron | Tsumo)) {
            return idx;
        }
        if menu.len() <= 1 {
            return 0;
        }
        let p = &self.players[i];
        let round = 27 + ((self.bank.round / 4) % 4) as u8;
        let value = |k: u8| k >= 31 || k == round || k == self.bank.wind(i);
        let known = self.visible_counts(i);
        let c = counts(&p.tiles);
        let exposed = p.melds.len();
        let mut search = Search::default();
        let threats: Vec<_> = self
            .players
            .iter()
            .enumerate()
            .filter(|(j, q)| *j != i && q.riichi > 0)
            .map(|(_, q)| &q.river)
            .collect();
        let leading = self.bank.points.iter().all(|&n| n <= self.bank.points[i]);
        if let Some(offer) = self.offer {
            let k = face(offer.tile);
            let pass = menu.iter().position(|a| matches!(a, Pass)).unwrap_or(0);
            let distance = search.distance(&mut c.clone(), exposed);
            let has_value = p
                .melds
                .iter()
                .any(|m| m.kind != Kind::Chi && value(m.base()))
                || (27..34).any(|x| c[x] >= 3 && value(x as u8));
            let mut best = (0, pass);
            for (idx, a) in menu.iter().enumerate() {
                let tiles = match a {
                    Chi { tiles } | Pon { tiles } | Kan { tiles } => tiles,
                    _ => continue,
                };
                let yaku = value(k) && !matches!(a, Chi { .. });
                let tanyao = !terminal(k)
                    && p.melds
                        .iter()
                        .flat_map(|m| &m.tiles)
                        .all(|&t| !terminal(face(t)))
                    && p.tiles.iter().filter(|&&t| terminal(face(t))).count() <= 1;
                if !yaku && !has_value && !tanyao {
                    continue;
                }
                if difficulty == Easy && !yaku {
                    continue;
                }
                if !threats.is_empty() && distance >= 2 && !yaku {
                    continue;
                }
                let mut rest = c;
                for &t in tiles {
                    rest[face(t) as usize] -= 1
                }
                let gain = distance - search.distance(&mut rest, exposed + 1);
                if gain < 0 || gain == 0 && !yaku {
                    continue;
                }
                let kan = matches!(a, Kan { .. });
                if kan && (difficulty == Easy || !threats.is_empty() || self.live.len() < 10) {
                    continue;
                }
                let priority = 8 * gain
                    + i32::from(yaku) * 4
                    + i32::from(kan)
                    + i32::from(matches!(a, Pon { .. }) && !kan && !threats.is_empty());
                if priority > best.0 {
                    best = (priority, idx)
                }
            }
            return best.1;
        }
        if difficulty != Easy && threats.is_empty() && self.live.len() >= 8 {
            for (idx, a) in menu.iter().enumerate() {
                if matches!(a, Added { .. }) {
                    return idx;
                }
                if let Closed { tile } = a {
                    let mut after = c;
                    after[*tile as usize] = 0;
                    if search.distance(&mut after, exposed + 1)
                        <= search.distance(&mut c.clone(), exposed)
                    {
                        return idx;
                    }
                }
            }
        }
        let mut shortlist = Vec::new();
        for (idx, a) in menu.iter().enumerate() {
            let Discard { tile, waits } = a else { continue };
            let k = face(*tile);
            let j = k as usize;
            let mut rest = c;
            rest[j] -= 1;
            let d = search.distance(&mut rest, exposed);
            let safe = threats
                .iter()
                .filter(|river| river.iter().any(|x| face(x.tile) == k))
                .count() as i32;
            let nearby = if j >= 27 {
                0
            } else {
                (j / 9 * 9..j / 9 * 9 + 9)
                    .filter(|x| j.abs_diff(*x) <= 2)
                    .map(|x| i32::from(rest[x]))
                    .sum::<i32>()
            };
            let mut quality = -d * 200
                - 6 * nearby
                - 10 * i32::from(rest[j])
                - 6 * i32::from(value(k) && known[j] < 3)
                - 35 * i32::from(*tile >= 34)
                - 30 * self.dora().iter().filter(|&&t| score::dora(t) == k).count() as i32;
            if difficulty != Easy {
                quality += safe
                    * if difficulty == Hard && (leading || d > 1) {
                        244
                    } else {
                        72
                    };
                if !threats.is_empty() {
                    quality += 3 * i32::from(known[j])
                }
            }
            if d == 0 {
                quality += 18
                    * waits
                        .iter()
                        .map(|&t| i32::from(4u8.saturating_sub(known[t as usize])))
                        .sum::<i32>()
            }
            shortlist.push((quality, idx, d, rest, *tile));
        }
        shortlist.sort_by_key(|x| std::cmp::Reverse(x.0));
        let probes = match difficulty {
            Easy => 0,
            Normal => 2,
            Hard => 4,
        };
        for (base, _, d, rest, _) in shortlist.iter_mut().take(probes) {
            if *d > 0 {
                *base += 3 * search.improvement(rest, exposed, *d, &known)
            }
        }
        let Some((_, idx, _, _, t)) = shortlist.into_iter().max_by_key(|e| e.0) else {
            return 0;
        };
        if let Some(ready) = menu
            .iter()
            .position(|a| matches!(a,Riichi{tile} if *tile==t))
            && let Discard { waits, .. } = &menu[idx]
            && waits.iter().any(|&w| known[w as usize] < 4)
        {
            let mut hidden = p.tiles.clone();
            hidden.remove(hidden.iter().position(|&x| x == t).unwrap());
            let already = waits.iter().all(|&w| {
                score::score(
                    &hidden,
                    &p.melds,
                    w,
                    Context {
                        round,
                        wind: self.bank.wind(i),
                        ..Default::default()
                    },
                )
                .is_some()
            });
            if !(difficulty == Hard
                && leading
                && already
                && (self.live.len() < 18 || !threats.is_empty()))
            {
                return ready;
            }
        }
        idx
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn regular_special_and_exposed_distances() {
        let mut s = Search::default();
        assert_eq!(s.distance(&mut counts(&score::ORPHANS), 0), 0);
        assert_eq!(
            s.distance(&mut counts(&[0, 0, 1, 1, 5, 5, 7, 7, 8, 8, 30, 30, 31]), 0),
            0
        );
        assert_eq!(
            s.distance(&mut counts(&[0, 1, 2, 11, 12, 13, 27, 27, 27, 31]), 1),
            0
        );
        assert_eq!(
            s.distance(&mut counts(&[0, 1, 2, 11, 12, 13, 27, 27, 27, 31, 31]), 1),
            -1
        );
    }
}
