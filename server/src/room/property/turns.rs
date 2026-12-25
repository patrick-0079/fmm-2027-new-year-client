use super::*;

impl Game {
    pub(super) fn choices(&self, i: usize) -> Vec<Choice> {
        use Choice::*;
        let mut a = vec![];
        let p = &self.players[i];
        if p.bust || self.result.is_some() {
            return a;
        }
        if self.phase == Phase::Meteor {
            if self.wishes[i] {
                a.extend((0..20).map(|card| Wish { card }))
            }
            return a;
        }
        if self.actor() != i {
            return a;
        }
        let pos = p.pos;
        match self.phase {
            Phase::Roll => {
                a.push(Roll);
                self.card_options(i, &mut a);
            }
            Phase::Fork => {
                let (tile, alt) = self.tiles[pos].road(self.reverse);
                a.push(Road { tile });
                if let Some(tile) = alt {
                    a.push(Road { tile })
                }
            }
            Phase::Plot => {
                if self.plots[pos].is_some() {
                    a.push(Upgrade {
                        cost: self.tiles[pos].price() / 2,
                    })
                } else {
                    a.push(Buy {
                        cost: self.buy_price(i, pos),
                    })
                }
                a.push(Skip)
            }
            Phase::Shop => {
                for &(card, cost) in &self.shop {
                    if p.cash >= cost {
                        a.push(Item { card, cost })
                    }
                }
                a.push(Skip)
            }
            Phase::Bank => {
                self.banking(i, &mut a);
                a.push(Skip)
            }
            Phase::Station => {
                for (tile, t) in self.tiles.iter().enumerate() {
                    if pos != tile
                        && (t.site == Site::Station
                            || (self.map == Map::Meadow && t.site == Site::Wish))
                    {
                        a.push(Ride { tile })
                    }
                }
                a.push(Skip)
            }
            Phase::Defend => {
                let options: &[u8] = match self.strike.unwrap().card {
                    5 => &[5],
                    10 => &[15],
                    19 => &[19],
                    _ => &[16, 15],
                };
                for &card in options {
                    if p.hand.contains(&card) {
                        a.push(Guard { card })
                    }
                }
                a.push(Skip)
            }
            _ => {}
        }
        a
    }
    pub fn apply(&mut self, i: usize, choice: usize, at: i64) -> bool {
        if self.players[i].auto || self.result.is_some() {
            return false;
        }
        let now = at;
        let limit = match self.phase {
            Phase::Defend | Phase::Meteor => self.due,
            _ => self.deadline,
        };
        if self.end.is_some_and(|e| now >= e)
            || now >= limit
            || self.timed_out
                && i == self.current
                && !matches!(self.phase, Phase::Meteor | Phase::Defend)
        {
            return false;
        }
        let Some(&a) = self.choices(i).get(choice) else {
            return false;
        };
        self.apply_internal(i, a, now);
        if self.phase != Phase::Meteor {
            self.revise();
        }
        true
    }
    fn apply_internal(&mut self, i: usize, a: Choice, t: i64) {
        use Choice::*;
        match a {
            Roll => self.roll(1, 0, t),
            Card { slot, target } => self.use_card(slot, target, t),
            Road { tile } => self.walk(Some(tile), vec![], t),
            Skip if self.phase == Phase::Defend => self.counter(self.strike.unwrap(), None, t),
            Skip => self.done(t),
            Guard { card } => self.counter(self.strike.unwrap(), Some(card), t),
            Wish { card } => self.wish(i, card, t),
            Ride { tile } => {
                self.slides = 2;
                self.warp(tile, None, t)
            }
            _ => self.purchase(a, t),
        }
    }
    pub(super) fn roll(&mut self, n: usize, fixed: usize, now: i64) {
        let i = self.current;
        let values: Vec<u8> = if self.players[i].freeze {
            vec![1]
        } else if fixed != 0 {
            vec![fixed as u8]
        } else {
            (0..n).map(|_| self.rng.gen_range(1..=6)).collect()
        };
        self.remaining = values.iter().map(|&v| v as usize).sum();
        self.log(now, i, format!("掷出 {} 点", self.remaining));
        self.walk(None, values, now)
    }
    pub(super) fn warp(&mut self, to: usize, swap: Option<usize>, now: i64) {
        let i = self.current;
        let from = self.players[i].pos;
        if let Some(j) = swap {
            self.players[j].pos = from;
        }
        self.players[i].pos = to;
        self.remaining = 0;
        self.motion = Motion {
            seq: self.motion.seq.wrapping_add(1),
            who: i,
            start: now,
            ms: 550,
            path: vec![from, to],
            dice: vec![],
            swap,
            warp: true,
        };
        self.stage(Phase::Walking, now);
        self.due = now + 550;
    }
    // Split at every fork so a client never tells the server how many steps
    // it moved. The road choice is validated against the current graph.
    pub(super) fn walk(&mut self, mut first: Option<usize>, dice: Vec<u8>, now: i64) {
        let i = self.current;
        let mut path = vec![self.players[i].pos];
        while self.remaining > 0 {
            let k = self.players[i].pos;
            let (next, alt) = self.tiles[k].road(self.reverse);
            if alt.is_some() && first.is_none() {
                break;
            }
            let to = first.take().unwrap_or(next);
            self.remaining -= 1;
            path.push(to);
            self.players[i].pos = to;
            if to == 0 {
                self.clock_bonus(i, now)
            }
            if let Some(owner) = self.traps[to]
                && (owner == 6 || self.group(i) != self.group(owner))
            {
                self.traps[to] = None;
                if self.can_limit(i, self.round) {
                    if self.players[i].hand.contains(&15) {
                        if !self.players[i].auto_guard {
                            self.trap_at = Some(owner);
                            break;
                        }
                        self.consume(i, 15);
                        self.log(now, i, "护盾挡下路障")
                    } else {
                        self.players[i].last_stop = Some(self.round);
                        self.remaining = 0;
                        self.log(
                            now,
                            i,
                            if owner == 6 {
                                "撞上雪球，停在这里"
                            } else {
                                "遇到路障，停在这里"
                            },
                        );
                    }
                }
            }
        }
        let start = now + if dice.is_empty() { 0 } else { 560 };
        let ms = if self.timed_out { 95 } else { 235 };
        self.stage(Phase::Walking, now);
        self.due = start + ms * (path.len() as i64 - 1);
        self.motion = Motion {
            seq: self.motion.seq.wrapping_add(1),
            who: i,
            start,
            ms,
            path,
            dice,
            swap: None,
            warp: false,
        };
    }
    pub(super) fn begin(&mut self, t: i64) {
        let i = self.current;
        self.deadline = t + TURN;
        self.slides = 0;
        self.used = false;
        self.timed_out = false;
        self.reverse = false;
        self.remaining = 0;
        self.stage(Phase::Roll, t);
        let protected = !self.can_limit(i, self.round);
        let p = &mut self.players[i];
        p.silent |= std::mem::take(&mut p.silence_next);
        if protected {
            p.rest = false;
            p.silent = false;
            p.freeze = false
        }
        if p.rest || p.freeze || p.silent {
            p.last_stop = Some(self.round)
        }
        if (p.rest || p.silent) && p.hand.contains(&19) {
            let tile = p.pos;
            self.ask_defense(
                Strike {
                    from: i,
                    to: i,
                    card: 19,
                    tile,
                },
                t,
            );
            return;
        }
        self.enter_turn(t)
    }
    pub(super) fn enter_turn(&mut self, t: i64) {
        let i = self.current;
        if self.players[i].rest {
            self.players[i].rest = false;
            self.stage(Phase::Rest, t);
            self.due = t + 1300;
            self.log(t, i, "在暖冬小屋休息一回合")
        } else {
            self.stage(Phase::Roll, t);
        }
    }
    pub(super) fn done(&mut self, t: i64) {
        let i = self.current;
        let p = &mut self.players[i];
        p.freeze = false;
        p.silent = false;
        if !self.timed_out && !p.auto && self.phase != Phase::Rest {
            p.strikes = 0
        }
        let live: Vec<_> = self.alive().map(|j| self.group(j)).collect();
        if live.iter().all(|v| Some(v) == live.first()) {
            self.finish(t, "最后幸存");
            return;
        }
        self.stage(Phase::End, t);
        self.due = t + 940
    }
    fn advance(&mut self, t: i64) {
        let mut next_round = false;
        loop {
            self.current = (self.current + 1) % self.players.len();
            self.moves += 1;
            if self.moves == self.players.len() {
                self.moves = 0;
                self.round += 1;
                next_round = true
            }
            if !self.players[self.current].bust {
                break;
            }
        }
        if next_round {
            self.round_events(t)
        }
        if self.phase != Phase::Meteor {
            self.begin(t)
        }
    }

    // Estimate destinations, prioritizing escape from tolls and development
    // over a random path. Never look at opponents' private cards.
    fn road_value(&self, i: usize, k: usize, steps: usize) -> i32 {
        let p = &self.players[i];
        if self.can_limit(i, self.round)
            && self.traps[k].is_some_and(|owner| owner == 6 || self.group(owner) != self.group(i))
        {
            return -1300;
        }
        let bonus = if k == 0 { 1500 } else { 0 };
        if steps > 1 {
            let (next, alt) = self.tiles[k].road(self.reverse);
            let a = self.road_value(i, next, steps - 1);
            return bonus + alt.map_or(a, |j| a.max(self.road_value(i, j, steps - 1)));
        }
        bonus
            + match self.tiles[k].site {
                Site::Plot => match self.plots[k] {
                    None if p.cash >= self.buy_price(i, k) => 1100 + self.tiles[k].price() / 5,
                    Some(d) if d.owner == i && d.level < 3 => 760,
                    Some(d) if self.enemy(i, d.owner) => -self.rent(k, 0),
                    _ => 0,
                },
                Site::Red | Site::Wish => 680,
                Site::Lodge => -750,
                Site::Card => 400,
                _ => 100,
            }
    }
    fn bot(&self, i: usize, difficulty: crate::room::Difficulty) -> Choice {
        use Choice::*;
        let options = self.choices(i);
        let p = &self.players[i];
        // Use the seat's selected preference order, not the last equal score.
        if self.phase == Phase::Defend {
            let shield = Guard { card: 15 };
            return if p.shield_first && options.contains(&shield) {
                shield
            } else {
                options[0]
            };
        }
        if difficulty == crate::room::Difficulty::Easy {
            return options
                .iter()
                .copied()
                .find(|a| matches!(a,Card{slot,..} if matches!(p.hand[*slot],1|7|8|9|19)))
                .or_else(|| {
                    options
                        .iter()
                        .copied()
                        .find(|a| matches!(a, Roll | Road { .. } | Buy { .. } | Upgrade { .. }))
                })
                .unwrap_or(Skip);
        }
        let hard = difficulty == crate::room::Difficulty::Hard;
        let reserve = if hard {
            self.ahead(i, 6)
                .iter()
                .copied()
                .filter(|&k| self.plots[k].is_some_and(|d| self.enemy(i, d.owner)))
                .map(|k| self.rent(k, 0))
                .max()
                .unwrap_or(0)
                .min(2500)
        } else {
            0
        };
        let value = |a: &Choice| match *a {
            Roll => 0,
            Card { slot, target } => match p.hand[slot] {
                0 => {
                    let (main, other) = self.tiles[p.pos].road(self.reverse);
                    let score = self.road_value(i, main, target);
                    if hard {
                        other.map_or(score, |q| score.max(self.road_value(i, q, target)))
                    } else {
                        score
                    }
                }
                1 => 600,
                2 => {
                    if self.road_value(i, self.tiles[p.pos].next, 1) < 0 {
                        230
                    } else {
                        -1
                    }
                }
                3 => {
                    if self.tiles[target].site == Site::Red {
                        440
                    } else {
                        -1
                    }
                }
                4 => self.road_value(i, self.players[target].pos, 1),
                6 => {
                    if self.plots.iter().any(|d| d.is_some_and(|d| d.owner == i)) {
                        520
                    } else {
                        -1
                    }
                }
                7 => 610,
                8 => self.tiles[target].price(),
                9 => 805,
                10 => 110,
                11 | 13 | 14 => 100 + self.assets(target) / 100,
                12 => 350 + self.tiles[target].price() / 4,
                17 => {
                    if self.ahead(i, 6).iter().any(|&k| self.traps[k].is_some()) {
                        775
                    } else {
                        -1
                    }
                }
                18 => 150,
                19 => {
                    if p.freeze {
                        2000
                    } else {
                        80
                    }
                }
                _ => -1,
            },
            Road { tile } => self.road_value(i, tile, self.remaining),
            Buy { cost } | Upgrade { cost }
                if hard && p.cash + p.savings - cost < reserve && !self.completes(p.pos, i) =>
            {
                -50
            }
            Buy { .. } | Upgrade { .. } => 1200,
            Guard { .. } => 900,
            Item { cost, card } if hard && p.cash > cost + reserve + 500 => {
                650 - cost
                    + if matches!(card, 0 | 5 | 8 | 9 | 15 | 16) {
                        500
                    } else {
                        0
                    }
            }
            Item { cost, .. } if p.cash > cost + 1200 => 700 - cost,
            Payoff { cost, .. } if p.cash > cost + 500 => 300,
            Deposit { value: 2000 } if p.cash > 5500 => 100,
            Withdraw { value } if p.cash < 1000 => value,
            Ride { tile } if self.tiles[tile].site == Site::Wish => 500,
            Wish { card } => {
                if card == 0 {
                    500
                } else {
                    1
                }
            }
            Skip => 0,
            _ => -1,
        };
        options
            .iter()
            .max_by_key(|a| value(a))
            .copied()
            .unwrap_or(Skip)
    }
    #[cfg(test)]
    pub fn tick(&mut self, at: i64, away: [bool; 6]) -> bool {
        self.play_tick(at, away, Default::default())
    }
    pub fn play_tick(
        &mut self,
        at: i64,
        away: [bool; 6],
        difficulty: crate::room::Difficulty,
    ) -> bool {
        if self.result.is_some() {
            return false;
        }
        let now = at;
        let mut dirty = false;
        if let Some(end) = self.end.filter(|&end| now >= end) {
            self.finish(end, "限时结束");
            self.revise();
            return true;
        }
        if !self.hurry && self.end.is_some_and(|end| end - now <= 300000) {
            self.hurry = true;
            self.everyone(now, "最终庆典 · 租金 +10%");
            dirty = true
        }
        if self.map == Map::Town && at >= self.next_hour {
            self.next_hour = (at / 3600000 + 1) * 3600000;
            self.announce(Event::Fair, now);
            dirty = true
        }
        let old = self.phase;
        match old {
            Phase::Walking | Phase::Rest | Phase::End => {
                if self.due > now {
                    return dirty;
                }
                match old {
                    Phase::Walking if self.trap_at.is_some() => {
                        let from = self.trap_at.take().unwrap();
                        self.ask_defense(
                            Strike {
                                from,
                                to: self.current,
                                card: 10,
                                tile: self.players[self.current].pos,
                            },
                            now,
                        )
                    }
                    Phase::Walking if self.remaining > 0 => self.stage(Phase::Fork, now),
                    Phase::Walking => self.landed(now),
                    Phase::Rest => self.done(now),
                    _ => self.advance(now),
                }
            }
            Phase::Meteor => {
                for (i, &offline) in away.iter().enumerate().take(self.players.len()) {
                    if self.wishes[i]
                        && (now >= self.due
                            || ((offline || self.players[i].auto) && now >= self.auto_at))
                    {
                        let card = self.rng.gen_range(0..20);
                        self.wish(i, card, now);
                        dirty = true
                    }
                }
                if self.phase == old {
                    return dirty;
                }
            }
            Phase::Defend => {
                let i = self.actor();
                if now >= self.due || ((away[i] || self.players[i].auto) && now >= self.auto_at) {
                    let a = if !self.players[i].auto && !away[i] && now >= self.due {
                        Choice::Skip
                    } else {
                        self.bot(i, difficulty)
                    };
                    self.apply_internal(i, a, now)
                } else {
                    return dirty;
                }
            }
            _ => {
                let i = self.current;
                if !self.timed_out && now >= self.deadline {
                    self.timed_out = true;
                    let p = &mut self.players[i];
                    if !p.auto && !away[i] {
                        p.strikes += 1;
                        if p.strikes >= 2 {
                            p.auto = true;
                        }
                        self.log(now, i, "回合超时 · 自动完成");
                    }
                } else if (!self.timed_out && !self.players[i].auto && !away[i])
                    || now < self.auto_at
                {
                    return dirty;
                }
                let a = self.bot(i, difficulty);
                self.apply_internal(i, a, now);
            }
        }
        self.revise();
        true
    }
}
