//! Four-player riichi. Tile codes keep red fives distinct until shape analysis.
//! A face, never a position in the shuffled wall, goes on the wire.
use serde::Serialize;

pub type Tile = u8;
pub const ORPHANS: [Tile; 13] = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
pub fn face(t: Tile) -> Tile {
    if t >= 34 { 4 + (t - 34) * 9 } else { t }
}
pub fn sort(tiles: &mut [Tile]) {
    tiles.sort_unstable_by_key(|&t| (face(t), t))
}
pub fn terminal(t: Tile) -> bool {
    t >= 27 || matches!(t % 9, 0 | 8)
}
pub(super) fn dora(t: Tile) -> Tile {
    match face(t) {
        8 | 17 | 26 => face(t) - 8,
        30 => 27,
        33 => 31,
        n => n + 1,
    }
}
pub fn counts(ts: &[Tile]) -> [u8; 34] {
    let mut r = [0; 34];
    for &t in ts {
        r[face(t) as usize] += 1
    }
    r
}
#[derive(serde::Deserialize, Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    Chi,
    Pon,
    Kan,
    Closed,
    Added,
}
#[derive(serde::Deserialize, Debug, Clone, Serialize)]
pub struct Meld {
    pub kind: Kind,
    pub tiles: Vec<Tile>,
    pub from: usize,
    pub called: Tile,
}
impl Meld {
    pub fn base(&self) -> Tile {
        face(self.tiles[0])
    }
    pub fn quad(&self) -> bool {
        matches!(self.kind, Kind::Kan | Kind::Closed | Kind::Added)
    }
}
#[derive(Copy, Clone, Default, Debug)]
pub struct Context<'a> {
    pub tsumo: bool,
    pub round: Tile, // winds are 27..=30
    pub wind: Tile,
    pub riichi: u8,
    pub ippatsu: bool,
    pub first: bool,
    pub last: bool,
    pub rinshan: bool,
    pub robbed: bool,
    pub dora: &'a [Tile],
    pub ura: &'a [Tile],
}
impl Context<'_> {
    // Only the dealer starts with a complete hand and no distinct first draw.
    // A non-dealer winning on their first draw still has a real wait.
    fn heavenly(self) -> bool {
        self.first && self.tsumo && self.wind == 27
    }
}
#[derive(Debug, Clone, Default, Serialize)]
pub struct Score {
    pub base: i32,
    pub han: i32,
    pub fu: i32,
    #[serde(rename = "fuParts", skip_serializing_if = "Vec::is_empty")]
    pub parts: Vec<(&'static str, i32)>,
    pub limit: &'static str,
    pub yaku: Vec<(&'static str, i32)>,
    pub yakuman: i32,
    #[serde(skip)]
    pub liable: Option<(usize, i32)>,
}
impl Score {
    fn add(&mut self, y: &'static str, n: i32) {
        if n > 0 && self.yakuman == 0 {
            self.yaku.push((y, n));
            self.han += n
        }
    }
    fn max(&mut self, y: &'static str, n: i32) {
        if self.yakuman == 0 {
            self.yaku.clear();
            self.han = 0
        }
        self.yaku.push((y, n));
        self.yakuman += n
    }
    fn total(mut self, all: &[Tile], cx: &Context) -> Option<Self> {
        if self.yakuman > 0 {
            self.base = 8000 * self.yakuman;
            self.limit = "役满";
            self.parts.clear();
            self.fu = 0;
        } else {
            // Indicators alone are never a yaku.
            if self.han == 0 {
                return None;
            }
            let n = counts(all);
            let bonus = |ds: &[Tile]| ds.iter().map(|&t| i32::from(n[dora(t) as usize])).sum();
            self.add("宝牌", bonus(cx.dora));
            self.add("赤宝牌", all.iter().filter(|&&t| t >= 34).count() as i32);
            if cx.riichi > 0 {
                self.add("里宝牌", bonus(cx.ura))
            }
            (self.base, self.limit) = match self.han {
                13..=i32::MAX => (8000, "累计役满"),
                11..=12 => (6000, "三倍满"),
                8..=10 => (4000, "倍满"),
                6 | 7 => (3000, "跳满"),
                5 => (2000, "满贯"),
                h => {
                    let b = self.fu << (h + 2);
                    if b >= 2000 { (2000, "满贯") } else { (b, "") }
                }
            }
        }
        Some(self)
    }
}

#[derive(Debug, Clone, Copy, Default)]
struct Group {
    start: Tile,
    run: bool,
    open: bool,
    quad: bool,
}
impl Group {
    fn contains(&self, t: Tile) -> bool {
        self.start == t || (self.run && (self.start..=self.start + 2).contains(&t))
    }
}
// Enumerate only complete partitions. The callback may stop at the first one
// for ordinary wait/tenpai queries, or visit every alternative for scoring.
fn split(n: &mut [u8; 34], groups: &mut Vec<Group>, f: &mut impl FnMut(&[Group]) -> bool) -> bool {
    let Some(i) = n.iter().position(|&c| c > 0) else {
        return f(groups);
    };
    if n[i] >= 3 {
        n[i] -= 3;
        groups.push(Group {
            start: i as Tile,
            ..Group::default()
        });
        let ok = split(n, groups, f);
        groups.pop();
        n[i] += 3;
        if ok {
            return true;
        }
    }
    if i < 27 && i % 9 < 7 && n[i + 1] > 0 && n[i + 2] > 0 {
        n[i] -= 1;
        n[i + 1] -= 1;
        n[i + 2] -= 1;
        groups.push(Group {
            start: i as Tile,
            run: true,
            ..Group::default()
        });
        let ok = split(n, groups, f);
        groups.pop();
        n[i] += 1;
        n[i + 1] += 1;
        n[i + 2] += 1;
        return ok;
    }
    false
}
fn regular(n: &mut [u8; 34], mut f: impl FnMut(Tile, &[Group]) -> bool) -> bool {
    let mut sets = Vec::with_capacity(4);
    for i in 0..34 {
        if n[i] < 2 {
            continue;
        }
        n[i] -= 2;
        let done = split(n, &mut sets, &mut |s| f(i as Tile, s));
        n[i] += 2;
        if done {
            return true;
        }
    }
    false
}
fn orphans(n: &[u8; 34]) -> bool {
    ORPHANS.iter().all(|&t| n[t as usize] > 0) && ORPHANS.iter().any(|&t| n[t as usize] == 2)
}
fn pairs(n: &[u8; 34]) -> bool {
    n.iter().filter(|&&c| c == 2).count() == 7
}
pub fn waits(hand: &[Tile], melds: &[Meld]) -> Vec<Tile> {
    let mut n = counts(hand);
    let mut owned = n;
    for m in melds {
        for &t in &m.tiles {
            owned[face(t) as usize] += 1
        }
    }
    (0..34)
        .filter(|&i| {
            if owned[i as usize] >= 4 {
                return false;
            }
            n[i as usize] += 1;
            let ok =
                (melds.is_empty() && (pairs(&n) || orphans(&n))) || regular(&mut n, |_, _| true);
            n[i as usize] -= 1;
            ok
        })
        .collect()
}
// A riichi ankan must keep the original triplet intact in every interpretation.
pub fn locked_kan(hand: &[Tile], melds: &[Meld], draw: Tile) -> bool {
    let before = waits(hand, melds);
    let k = face(draw);
    let rest: Vec<_> = hand.iter().copied().filter(|&t| face(t) != k).collect();
    if before.is_empty() || rest.len() + 3 != hand.len() || waits(&rest, melds) != before {
        return false;
    }
    let mut n = counts(hand);
    before.iter().all(|&w| {
        n[w as usize] += 1;
        let broken = regular(&mut n, |pair, g| {
            pair == k || g.iter().any(|s| s.run && s.contains(k))
        });
        n[w as usize] -= 1;
        !broken
    })
}
fn common(all: &[Tile], cx: &Context, closed: bool) -> Score {
    let mut s = Score::default();
    if cx.first && cx.tsumo {
        s.max(if cx.wind == 27 { "天和" } else { "地和" }, 1)
    }
    if cx.riichi > 0 {
        s.add(
            if cx.riichi == 2 {
                "两立直"
            } else {
                "立直"
            },
            cx.riichi as i32,
        );
        if cx.ippatsu {
            s.add("一发", 1)
        }
    }
    if cx.tsumo && closed {
        s.add("门前清自摸和", 1)
    }
    if cx.robbed {
        s.add("抢杠", 1)
    }
    if cx.rinshan {
        s.add("岭上开花", 1)
    }
    if cx.last {
        s.add(
            if cx.tsumo {
                "海底摸月"
            } else {
                "河底捞鱼"
            },
            1,
        )
    }
    let faces: Vec<_> = all.iter().copied().map(face).collect();
    if faces.iter().all(|&t| t >= 27) {
        s.max("字一色", 1)
    }
    if faces
        .iter()
        .all(|t| matches!(t, 19 | 20 | 21 | 23 | 25 | 32))
    {
        s.max("绿一色", 1)
    }
    if faces.iter().all(|&t| terminal(t)) {
        if faces.iter().all(|&t| t < 27) {
            s.max("清老头", 1)
        } else {
            s.add("混老头", 2)
        }
    }
    if faces.iter().all(|&t| !terminal(t)) {
        s.add("断幺九", 1)
    }
    if let Some(t) = faces.iter().find(|&&t| t < 27)
        && faces.iter().all(|&u| u >= 27 || u / 9 == *t / 9)
    {
        if faces.iter().any(|&u| u >= 27) {
            s.add("混一色", 2 + i32::from(closed))
        } else {
            s.add("清一色", 5 + i32::from(closed))
        }
    }
    s
}
fn value(t: Tile, cx: &Context) -> i32 {
    i32::from(t >= 31) + i32::from(t == cx.round) + i32::from(t == cx.wind)
}

struct Shape<'a> {
    pair: Tile,
    sets: &'a [Group],
    // None is a single tile wait on the pair.
    completed: Option<usize>,
    winning: Tile,
    closed: bool,
}
impl Shape<'_> {
    fn evaluate(&self, mut s: Score, cx: &Context, melds: &[Meld]) -> Score {
        let head = value(self.pair, cx) * 2;
        let mut fu = 20 + head;
        s.parts.push(("副底", 20));
        if head > 0 {
            s.parts.push(("役牌雀头", head));
        }
        let mut runs = [0usize; 27];
        let mut triples = [false; 34];
        let (mut sequences, mut hidden, mut quads) = (0, 0, 0);
        let pair_wait = self.completed.is_none();
        let mut narrow = pair_wait;
        let mut outside = terminal(self.pair);
        let mut honors = self.pair >= 27;
        for (i, g) in self.sets.iter().enumerate() {
            let k = g.start;
            let by_win = self.completed == Some(i);
            if g.run {
                runs[k as usize] += 1;
                sequences += 1;
                narrow |= by_win
                    && (self.winning == k + 1
                        || (k % 9 == 0 && self.winning == k + 2)
                        || (k % 9 == 6 && self.winning == k));
                outside &= matches!(k % 9, 0 | 6);
            } else {
                let open = g.open || (by_win && !cx.tsumo);
                if !open {
                    hidden += 1
                }
                if g.quad {
                    quads += 1
                }
                let extra = (if open { 2 } else { 4 })
                    * (if terminal(k) { 2 } else { 1 })
                    * (if g.quad { 4 } else { 1 });
                fu += extra;
                s.parts.push((
                    match (g.quad, open, terminal(k)) {
                        (true, false, true) => "幺九暗杠",
                        (true, false, false) => "中张暗杠",
                        (true, true, true) => "幺九明杠",
                        (true, true, false) => "中张明杠",
                        (false, false, true) => "幺九暗刻",
                        (false, false, false) => "中张暗刻",
                        (false, true, true) => "幺九明刻",
                        (false, true, false) => "中张明刻",
                    },
                    extra,
                ));
                outside &= terminal(k);
                honors |= k >= 27;
                triples[k as usize] = true;
                if k == cx.wind {
                    s.add("自风牌", 1)
                }
                if k == cx.round {
                    s.add("场风牌", 1)
                }
                if k >= 31 {
                    s.add(["役牌·白", "役牌·发", "役牌·中"][(k - 31) as usize], 1)
                }
            }
        }
        if narrow {
            s.parts.push((
                if pair_wait {
                    "单骑"
                } else {
                    "边张或嵌张"
                },
                2,
            ));
            fu += 2
        }
        let dragons = triples[31..].iter().filter(|&&b| b).count();
        let winds = triples[27..31].iter().filter(|&&b| b).count();
        if dragons == 3 {
            s.max("大三元", 1)
        }
        if dragons == 2 && self.pair >= 31 {
            s.add("小三元", 2)
        }
        if winds == 4 {
            s.max("大四喜", 2)
        }
        if winds == 3 && (27..31).contains(&self.pair) {
            s.max("小四喜", 1)
        }
        // Pao applies only to the liable component, not to other stacked yakuman.
        if dragons == 3 || winds == 4 {
            let mut exposed = 0;
            for m in melds {
                if m.kind == Kind::Closed || m.kind == Kind::Chi {
                    continue;
                }
                if if dragons == 3 {
                    m.base() >= 31
                } else {
                    (27..31).contains(&m.base())
                } {
                    exposed += 1;
                    if exposed == if dragons == 3 { 3 } else { 4 } {
                        s.liable = Some((m.from, if dragons == 3 { 1 } else { 2 }))
                    }
                }
            }
        }
        if hidden == 4 {
            if pair_wait || cx.heavenly() {
                s.max("四暗刻单骑", 2)
            } else {
                s.max("四暗刻", 1)
            }
        } else if hidden == 3 {
            s.add("三暗刻", 2)
        }
        if quads == 4 {
            s.max("四杠子", 1)
        } else if quads == 3 {
            s.add("三杠子", 2)
        }
        if sequences == 0 {
            s.add("对对和", 2)
        } else if outside {
            if honors {
                s.add("混全带幺九", 1 + i32::from(self.closed))
            } else {
                s.add("纯全带幺九", 2 + i32::from(self.closed))
            }
        }
        if self.closed {
            match runs.iter().map(|n| n / 2).sum::<usize>() {
                2 => s.add("二杯口", 3),
                1 => s.add("一杯口", 1),
                _ => (),
            }
        }
        if (0..7).any(|i| runs[i] > 0 && runs[i + 9] > 0 && runs[i + 18] > 0) {
            s.add("三色同顺", 1 + i32::from(self.closed))
        }
        if (0..9).any(|i| triples[i] && triples[i + 9] && triples[i + 18]) {
            s.add("三色同刻", 2)
        }
        if [0, 9, 18]
            .iter()
            .any(|&i| runs[i] > 0 && runs[i + 3] > 0 && runs[i + 6] > 0)
        {
            s.add("一气通贯", 1 + i32::from(self.closed))
        }
        if self.closed && fu == 20 {
            s.add("平和", 1);
            s.fu = if cx.tsumo { 20 } else { 30 };
            if !cx.tsumo {
                s.parts.push(("门清荣和", 10))
            }
        } else {
            if cx.tsumo {
                s.parts.push(("自摸", 2))
            } else if self.closed {
                s.parts.push(("门清荣和", 10))
            }
            fu += if cx.tsumo {
                2
            } else if self.closed {
                10
            } else {
                0
            };
            s.fu = ((fu + 9) / 10 * 10).max(30);
            if s.fu > fu {
                s.parts.push((
                    if fu == 20 {
                        "副露最低符"
                    } else {
                        "进位"
                    },
                    s.fu - fu,
                ));
            }
        }
        s
    }
}
/// The winning tile is supplied separately for wait/fu and concealed triplets.
pub fn score(hand: &[Tile], melds: &[Meld], win: Tile, cx: Context) -> Option<Score> {
    if hand.len() + 3 * melds.len() != 13 {
        return None;
    }
    let mut all = hand.to_vec();
    all.push(win);
    let mut n = counts(&all);
    let winning = face(win);
    for m in melds {
        all.extend_from_slice(&m.tiles)
    }
    if counts(&all).iter().any(|&n| n > 4) {
        return None;
    }
    let closed = melds.iter().all(|m| m.kind == Kind::Closed);
    let mut base = common(&all, &cx, closed);
    let mut best: Option<Score> = None;
    let mut check = |s: Score| {
        if let Some(candidate) = s.total(&all, &cx)
            && best.as_ref().is_none_or(|b| {
                (candidate.base, candidate.han, candidate.fu) > (b.base, b.han, b.fu)
            })
        {
            best = Some(candidate)
        }
    };
    if melds.is_empty() {
        if orphans(&n) {
            if n[winning as usize] == 2 || cx.heavenly() {
                base.max("国士无双十三面", 2)
            } else {
                base.max("国士无双", 1)
            }
            return base.total(&all, &cx);
        }
        if pairs(&n) {
            let mut s = base.clone();
            s.fu = 25;
            s.parts.push(("七对子固定符", 25));
            s.add("七对子", 2);
            check(s)
        }
        let offset = usize::from(winning / 9) * 9;
        if winning < 27
            && n[offset] >= 3
            && n[offset + 8] >= 3
            && n[offset + 1..offset + 8].iter().all(|&v| v > 0)
            && n[offset..offset + 9].iter().sum::<u8>() == 14
        {
            if cx.heavenly() || n[winning as usize] > if terminal(winning) { 3 } else { 1 } {
                base.max("纯正九莲宝灯", 2)
            } else {
                base.max("九莲宝灯", 1)
            }
        }
    }
    regular(&mut n, |pair, concealed| {
        let mut sets = concealed.to_vec();
        for m in melds {
            sets.push(Group {
                start: m.base(),
                run: m.kind == Kind::Chi,
                open: m.kind != Kind::Closed,
                quad: m.quad(),
            })
        }
        let mut consider = |completed| {
            let shape = Shape {
                pair,
                sets: &sets,
                completed,
                winning,
                closed,
            };
            check(shape.evaluate(base.clone(), &cx, melds));
        };
        if pair == winning {
            consider(None)
        }
        for (i, g) in concealed.iter().enumerate() {
            if g.contains(winning) {
                consider(Some(i))
            }
        }
        false
    });
    best
}
