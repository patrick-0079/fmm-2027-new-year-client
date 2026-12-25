//! Private, seat-specific guidance. Every count uses only what that seat can see.
use super::*;

impl Hand {
    pub(super) fn visible_counts(&self, i: usize) -> [u8; 34] {
        let mut seen = counts(&self.players[i].tiles);
        let mut mark = |t: Tile| seen[face(t) as usize] += 1;
        for &t in self.dora() {
            mark(t)
        }
        for other in &self.players {
            for d in other.river.iter().filter(|d| !d.taken) {
                mark(d.tile)
            }
            for m in &other.melds {
                for &t in &m.tiles {
                    mark(t)
                }
            }
        }
        if self.turn != i
            && let Some(o) = self.offer
            && o.source != Source::River
        {
            mark(o.tile)
        }
        seen
    }
    // bits: yaku for ron, yaku for tsumo, own river, temporary, riichi
    // furiten, closed-kan restriction. Red fives share a wait with normal fives.
    pub(super) fn explain(
        &self,
        i: usize,
        discard: Option<Tile>,
        waiting: &[Tile],
        seen: &[u8; 34],
    ) -> Vec<[u8; 3]> {
        if waiting.is_empty() {
            return vec![];
        }
        let p = &self.players[i];
        let mut rest = p.tiles.clone();
        if let Some(t) = discard {
            let Some(idx) = rest.iter().position(|&x| x == t) else {
                return vec![];
            };
            rest.remove(idx);
        } else if self.turn == i && self.draw.is_some() {
            rest.pop();
        }
        if rest.len() + 3 * p.melds.len() != 13 {
            return vec![];
        }
        let own = p.river.iter().any(|d| waiting.contains(&face(d.tile)))
            || discard.is_some_and(|t| waiting.contains(&face(t)));
        let blocks = if own { 4 } else { 0 }
            | if p.missed {
                if p.riichi > 0 { 16 } else { 8 }
            } else {
                0
            };
        let cx = Context {
            round: 27 + ((self.bank.round / 4) % 4) as Tile,
            wind: self.bank.wind(i),
            riichi: p.riichi,
            ..Context::default()
        };
        waiting
            .iter()
            .map(|&t| {
                let offer = self
                    .offer
                    .filter(|o| self.turn != i && discard.is_none() && face(o.tile) == t);
                let mut flags = blocks;
                let ron = if let Some(o) = offer {
                    let hand = self.score(i, o.tile, false);
                    if o.source == Source::Closed
                        && !hand
                            .as_ref()
                            .is_some_and(|s| s.yaku.iter().any(|(y, _)| y.starts_with("国士无双")))
                    {
                        flags |= 32;
                        false
                    } else {
                        hand.is_some()
                    }
                } else {
                    score::score(&rest, &p.melds, t, cx).is_some()
                };
                let draw = if discard.is_none()
                    && self.turn == i
                    && self.draw.is_some_and(|d| face(d) == t)
                {
                    self.score(i, self.draw.unwrap(), true).is_some()
                } else {
                    score::score(&rest, &p.melds, t, Context { tsumo: true, ..cx }).is_some()
                };
                [
                    t,
                    4u8.saturating_sub(seen[t as usize]),
                    flags | u8::from(ron) | (u8::from(draw) << 1),
                ]
            })
            .collect()
    }

    pub(super) fn add_hints(&self, i: usize, frame: &mut Value) {
        let seen = self.visible_counts(i);
        let p = &self.players[i];
        frame["waitInfo"] = json!(self.explain(i, None, &p.waits, &seen));
        for (a, j) in self.options[i]
            .iter()
            .zip(frame["choices"].as_array_mut().unwrap())
        {
            if let Discard { tile, waits } = a
                && !waits.is_empty()
            {
                j["info"] = json!(self.explain(i, Some(*tile), waits, &seen));
            }
        }
    }
}
