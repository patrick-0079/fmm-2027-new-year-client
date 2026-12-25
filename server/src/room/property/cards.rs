use super::*;

const NAMES: [&str; 20] = [
    "遥控骰子",
    "双倍骰子",
    "反向卡",
    "传送卡",
    "换位卡",
    "免租卡",
    "双倍租金卡",
    "打折卡",
    "建筑卡",
    "红包卡",
    "路障卡",
    "冰冻卡",
    "拆迁卡",
    "沉默卡",
    "偷卡手套",
    "护盾卡",
    "反弹卡",
    "清扫卡",
    "幸运星",
    "月光铃",
];
impl Game {
    pub(super) fn draw(&mut self, i: usize) -> bool {
        if self.settings.cards == Pack::Off || self.players[i].hand.len() >= 6 {
            return false;
        }
        let card = self.rng.gen_range(0..20);
        self.players[i].hand.push(card);
        true
    }
    pub(super) fn consume(&mut self, i: usize, card: u8) {
        if let Some(k) = self.players[i].hand.iter().position(|c| *c == card) {
            self.players[i].hand.remove(k);
        }
    }
    // A restriction that has already affected movement this round or the
    // previous one prevents a second forced stop. A pending one cannot stack.
    pub(super) fn can_limit(&self, i: usize, round: u32) -> bool {
        self.players[i]
            .last_stop
            .is_none_or(|last| last + 1 < round)
    }
    pub(super) fn ahead(&self, i: usize, count: usize) -> Vec<usize> {
        let start = self.players[i].pos;
        let mut out = vec![];
        let mut front = vec![start];
        for _ in 0..count {
            let mut next = vec![];
            for p in front {
                let (primary, alt) = self.tiles[p].road(self.reverse);
                for k in [Some(primary), alt].into_iter().flatten() {
                    if k != start && !out.contains(&k) {
                        out.push(k);
                        next.push(k)
                    }
                }
            }
            front = next;
        }
        out
    }
    pub(super) fn card_options(&self, i: usize, out: &mut Vec<Choice>) {
        let p = &self.players[i];
        if self.used || p.silent {
            return;
        }
        for (slot, &id) in p.hand.iter().enumerate() {
            let mut add = |target| out.push(Choice::Card { slot, target });
            match id {
                0 if !p.freeze => {
                    for j in 1..=6 {
                        add(j)
                    }
                }
                1 if !p.freeze => add(0),
                2 | 9 | 17 | 19 => add(0),
                3 if !p.freeze => {
                    for (j, t) in self.tiles.iter().enumerate() {
                        if j != p.pos && t.site != Site::Plot && t.site != Site::Clock {
                            add(j)
                        }
                    }
                }
                4 | 11 | 13 | 14 => {
                    for (j, b) in self.players.iter().enumerate() {
                        if !self.enemy(i, j) {
                            continue;
                        }
                        if id == 4 && (p.freeze || p.pos == b.pos) {
                            continue;
                        }
                        if id == 14 && b.hand.is_empty() {
                            continue;
                        }
                        let when = self.round
                            + u32::from(
                                (j + self.players.len() - self.starter) % self.players.len()
                                    < self.moves,
                            );
                        if (id == 11 || id == 13)
                            && (!self.can_limit(j, when)
                                || b.freeze
                                || b.silent
                                || b.silence_next
                                || b.rest)
                        {
                            continue;
                        }
                        add(j)
                    }
                }
                6 if !p.rent2 => add(0),
                7 if !p.sale => add(0),
                8 | 12 => {
                    for (k, d) in self.plots.iter().enumerate() {
                        if let Some(d) = d.filter(|d| !d.lien)
                            && ((id == 8 && d.owner == i && d.level < 3)
                                || (id == 12 && self.enemy(i, d.owner) && d.level > 0))
                        {
                            add(k)
                        }
                    }
                }
                10 => {
                    for k in self.ahead(i, 6) {
                        if self.traps[k].is_none() && k != 0 {
                            add(k)
                        }
                    }
                }
                18 if p.lucky == 0 => add(0),
                _ => {}
            }
        }
    }
    pub(super) fn use_card(&mut self, slot: usize, to: usize, now: i64) {
        let i = self.current;
        let id = self.players[i].hand.remove(slot);
        self.used = true;
        self.log(now, i, format!("使用{}", NAMES[id as usize]));
        match id {
            0 => return self.roll(0, to, now),
            1 => return self.roll(2, 0, now),
            2 => self.reverse = true,
            3 => return self.warp(to, None, now),
            4 | 11..=14 => {
                let target = if id == 12 {
                    self.plots[to].unwrap().owner
                } else {
                    to
                };
                let attack = Strike {
                    from: i,
                    to: target,
                    card: id,
                    tile: to,
                };
                let p = &self.players[target];
                if p.hand.contains(&16) || p.hand.contains(&15) {
                    if !p.auto_guard {
                        return self.ask_defense(attack, now);
                    }
                    let card = if p.hand.contains(&15) && (p.shield_first || !p.hand.contains(&16))
                    {
                        15
                    } else {
                        16
                    };
                    self.counter(attack, Some(card), now);
                    return;
                }
                self.hit(attack, now);
                return;
            }
            6 => self.players[i].rent2 = true,
            7 => self.players[i].sale = true,
            8 => self.plots[to].as_mut().unwrap().level += 1,
            9 => self.earn(i, 800),
            10 => self.traps[to] = Some(i),
            17 => {
                for k in self.ahead(i, 8) {
                    self.traps[k] = None
                }
            }
            18 => self.players[i].lucky = 2,
            19 => self.clear_status(i),
            _ => unreachable!(),
        }
        self.stage(Phase::Roll, now);
    }
    fn clear_status(&mut self, i: usize) {
        let p = &mut self.players[i];
        p.freeze = false;
        p.silent = false;
        p.silence_next = false;
        p.rest = false;
        self.draw(i);
    }
    pub(super) fn ask_defense(&mut self, a: Strike, now: i64) {
        self.stage(Phase::Defend, now);
        self.strike = Some(a);
        self.defense_start = now;
        self.due = now + 5000;
    }
    pub(super) fn counter(&mut self, a: Strike, c: Option<u8>, now: i64) {
        if self.strike.take().is_some() {
            self.deadline += now - self.defense_start;
        }
        if a.card == 19 {
            if c == Some(19) {
                self.consume(a.to, 19);
                self.used = true;
                self.clear_status(a.to);
                self.log(now, a.to, "月光铃解控 · 本回合已用卡");
            }
            return self.enter_turn(now);
        }
        if a.card == 10 {
            if c == Some(15) {
                self.consume(a.to, 15);
                self.log(now, a.to, "护盾挡下路障");
                if self.remaining > 0 {
                    return self.walk(None, vec![], now);
                }
            } else {
                self.players[a.to].last_stop = Some(self.round);
                self.remaining = 0;
                self.log(
                    now,
                    a.to,
                    if a.from == 6 {
                        "撞上雪球，停在这里"
                    } else {
                        "遇到路障，停在这里"
                    },
                );
            }
            return self.landed(now);
        }
        if let Some(card) = c {
            self.consume(a.to, card);
            self.log(now, a.to, format!("使用{}", NAMES[card as usize]));
            if card == 16 {
                // Swapping is symmetric. Do not "warp" back onto the same
                // square and grant a second landing to the attacker.
                if a.card == 4 {
                    return self.stage(Phase::Roll, now);
                }
                // A reflected hit does not re-enter the reaction window.
                let tile = if a.card == 12 {
                    self.plots
                        .iter()
                        .position(|d| {
                            d.is_some_and(|d| d.owner == a.from && d.level > 0 && !d.lien)
                        })
                        .unwrap_or(self.tiles.len())
                } else {
                    a.tile
                };
                return self.hit(
                    Strike {
                        from: a.to,
                        to: a.from,
                        tile,
                        card: a.card,
                    },
                    now,
                );
            }
            if a.card == 5 {
                return self.done(now);
            }
            self.stage(Phase::Roll, now)
        } else if a.card == 5 {
            self.pay_rent(now)
        } else {
            self.hit(a, now)
        }
    }
    fn hit(&mut self, a: Strike, now: i64) {
        let j = a.to;
        match a.card {
            4 => return self.warp(self.players[j].pos, Some(j), now),
            11 | 13 => {
                // The active player has already used a card. A reflected
                // silence must take effect on their next turn instead.
                if j == self.current && a.card == 13 {
                    if self.can_limit(j, self.round + 1) {
                        self.players[j].silence_next = true;
                    }
                    self.stage(Phase::Roll, now);
                    return;
                }
                let p = &mut self.players[j];
                if !p.freeze && !p.silent && !p.rest {
                    if a.card == 11 {
                        p.freeze = true
                    } else {
                        p.silent = true
                    }
                    if j == self.current {
                        if self.can_limit(j, self.round) {
                            self.players[j].last_stop = Some(self.round);
                        } else {
                            self.players[j].freeze = false;
                            self.players[j].silent = false;
                        }
                    }
                }
            }
            12 => {
                if let Some(Some(d)) = self.plots.get_mut(a.tile) {
                    d.level = d.level.saturating_sub(1)
                }
            }
            14 => {
                let n = self.players[j].hand.len();
                if n != 0 && self.players[a.from].hand.len() < 6 {
                    let k = self.rng.gen_range(0..n);
                    let c = self.players[j].hand.remove(k);
                    self.players[a.from].hand.push(c);
                }
            }
            _ => unreachable!(),
        }
        self.stage(Phase::Roll, now);
    }
}
