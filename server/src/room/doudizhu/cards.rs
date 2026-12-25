//! The single 54-card deck uses physical card ids. A normal rank occupies
//! four consecutive ids starting with 3. Jokers are 52 and 53.
use serde::Serialize;
pub type Card = u8;
pub fn rank(c: Card) -> usize {
    if c < 52 {
        usize::from(c / 4)
    } else {
        usize::from(c) - 39
    }
}

#[derive(serde::Deserialize, Clone, Copy, PartialEq, Eq, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    Single,
    Pair,
    Triple,
    ThreeOne,
    ThreePair,
    Straight,
    Pairs,
    Plane,
    PlaneSingles,
    PlanePairs,
    FourSingles,
    FourPairs,
    Bomb,
    Rocket,
}
use Kind::*;

#[derive(serde::Deserialize, Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct Shape {
    pub kind: Kind,
    pub high: usize,
    pub size: usize,
}
impl Shape {
    pub fn doubles(self) -> bool {
        matches!(self.kind, Bomb | Rocket)
    }
    pub fn beats(self, other: Self) -> bool {
        if self.kind == other.kind {
            return self.size == other.size && self.high > other.high;
        }
        self.kind == Rocket || self.kind == Bomb && other.kind != Rocket
    }
}
pub fn identify(cards: &[Card]) -> Option<Shape> {
    let n = cards.len();
    if !(1..=20).contains(&n) {
        return None;
    }
    let mut used = 0_u64;
    let mut counts = [0_usize; 15];
    for &c in cards {
        if c > 53 || used & (1 << c) != 0 {
            return None;
        }
        used |= 1 << c;
        counts[rank(c)] += 1;
    }
    let of = |kind, high| {
        Some(Shape {
            kind,
            high,
            size: n,
        })
    };
    if n == 2 && counts[13] == 1 && counts[14] == 1 {
        return of(Rocket, 14);
    }
    let low = counts.iter().position(|&v| v != 0)?;
    let high = counts.iter().rposition(|&v| v != 0)?;
    if high == low {
        return of(
            match n {
                1 => Single,
                2 => Pair,
                3 => Triple,
                4 => Bomb,
                _ => return None,
            },
            high,
        );
    }
    let distinct = counts.iter().filter(|&&v| v > 0).count();
    let pairs = counts.iter().filter(|&&v| v == 2).count();
    if let Some(four) = counts.iter().position(|&v| v == 4) {
        return match (n, pairs) {
            (6, _) => of(FourSingles, four),
            (8, 2) => of(FourPairs, four),
            _ => None,
        };
    }
    if let Some(first) = counts.iter().position(|&v| v == 3) {
        let last = counts.iter().rposition(|&v| v == 3)?;
        if first == last {
            return match (n, pairs) {
                (4, _) => of(ThreeOne, first),
                (5, 1) => of(ThreePair, first),
                _ => None,
            };
        }
        // All triples belong to the fuselage. Wings cannot borrow the
        // fourth card of a fuselage rank. Two singles may form a pair.
        if last >= 12 || counts[first..=last].iter().any(|&v| v != 3) {
            return None;
        }
        let length = last + 1 - first;
        if n == 3 * length {
            return of(Plane, last);
        }
        if n == 4 * length {
            return of(PlaneSingles, last);
        }
        if n == 5 * length && pairs == length {
            return of(PlanePairs, last);
        }
        return None;
    }
    if high >= 12 || high + 1 - low != distinct {
        return None;
    }
    if distinct >= 5 && n == distinct {
        return of(Straight, high);
    }
    if distinct >= 3 && distinct == pairs {
        return of(Pairs, high);
    }
    None
}

type Groups = [Vec<Card>; 15];
fn group(hand: &[Card]) -> Groups {
    let mut g: Groups = Default::default();
    for &c in hand {
        g[rank(c)].push(c);
    }
    g
}

// Build one cheap set of kickers per core. Arbitrary alternative legal
// kickers remain playable without needing a giant list of permutations.
fn attach(g: &Groups, core: &[Card], need: usize, paired: bool) -> Option<Vec<Card>> {
    let mut out = core.to_vec();
    let mut options = Vec::new();
    for (r, stack) in g.iter().enumerate() {
        if core.iter().any(|&c| rank(c) == r) || stack.is_empty() {
            continue;
        }
        let len = stack.len();
        if paired {
            if len >= 2 {
                options.push(((len - 2) * 18 + r, &stack[..2]))
            }
        } else {
            let cost = (len - 1) * 8 + r + usize::from(len == 4) * 22 + usize::from(r >= 13) * 12;
            options.push((cost, &stack[..1]));
            if len >= 2 {
                options.push((cost + 1, &stack[1..2]))
            }
        }
    }
    if options.len() < need {
        return None;
    }
    options.sort_by_key(|&(k, _)| k);
    for (_, part) in options.into_iter().take(need) {
        out.extend_from_slice(part)
    }
    Some(out)
}

pub fn suggestions(hand: &[Card], target: Option<Shape>) -> Vec<Vec<Card>> {
    if target.is_some_and(|t| t.kind == Rocket) {
        return vec![];
    }
    let g = group(hand);
    let mut moves = vec![];
    let mut offer = |cards: Vec<Card>| {
        let Some(shape) = identify(&cards) else {
            return;
        };
        if target.is_some_and(|t| !shape.beats(t)) {
            return;
        }
        let reward = if target.is_none() {
            cards.len() as i32 * 5
        } else {
            0
        };
        let mut penalty = 0;
        let mut n = [0; 15];
        for &c in &cards {
            n[rank(c)] += 1
        }
        for (r, stack) in g.iter().enumerate() {
            if n[r] > 0 && n[r] < stack.len() {
                penalty += match stack.len() {
                    4 => 100,
                    3 => 24,
                    _ => 12,
                }
            }
            if r >= 13 && n[r] > 0 && !g[13].is_empty() && !g[14].is_empty() {
                penalty += 32
            }
        }
        let cost = shape.high as i32 + penalty - reward;
        // Prefer a complete finish. Otherwise suggest intact combinations
        // before breaking groups, with bombs and the rocket kept in reserve.
        let key = (
            cards.len() != hand.len(),
            shape.doubles(),
            penalty > 0,
            penalty >= 90,
            cost,
            shape.high,
        );
        moves.push((key, cards));
    };
    let wanted = |k: Kind| target.is_none_or(|t| t.kind == k);
    for stack in &g {
        for (width, kind) in [(1, Single), (2, Pair), (3, Triple), (4, Bomb)] {
            if stack.len() >= width && (kind == Bomb || wanted(kind)) {
                offer(stack[..width].to_vec())
            }
        }
        for (kind, width, need, paired) in [
            (ThreeOne, 3, 1, false),
            (ThreePair, 3, 1, true),
            (FourSingles, 4, 2, false),
            (FourPairs, 4, 2, true),
        ] {
            if wanted(kind)
                && stack.len() >= width
                && let Some(cards) = attach(&g, &stack[..width], need, paired)
            {
                offer(cards)
            }
        }
    }
    for (width, min, kind) in [(1, 5, Straight), (2, 3, Pairs), (3, 2, Plane)] {
        if !(wanted(kind) || width == 3 && (wanted(PlaneSingles) || wanted(PlanePairs))) {
            continue;
        }
        for start in 0..=12 - min {
            let mut core = vec![];
            for stack in &g[start..12] {
                if stack.len() < width {
                    break;
                }
                core.extend_from_slice(&stack[..width]);
                let count = core.len() / width;
                if count < min {
                    continue;
                }
                if wanted(kind) {
                    offer(core.clone())
                }
                if width == 3 {
                    for (k, paired) in [(PlaneSingles, false), (PlanePairs, true)] {
                        if wanted(k)
                            && let Some(cards) = attach(&g, &core, count, paired)
                        {
                            offer(cards)
                        }
                    }
                }
            }
        }
    }
    if !g[13].is_empty() && !g[14].is_empty() {
        offer(vec![52, 53])
    }
    moves.sort_by_key(|(key, _)| *key);
    // Keep hints compact without ever hiding bombs behind a long run of singles.
    let mut tips: Vec<_> = moves.into_iter().map(|(_, cards)| cards).collect();
    if tips.len() > 24 {
        let bombs = tips.split_off(
            tips.iter()
                .position(|v| v.len() != hand.len() && identify(v).is_some_and(|s| s.doubles()))
                .unwrap_or(tips.len()),
        );
        tips.truncate(24 - bombs.len());
        tips.extend(bombs)
    }
    tips
}
