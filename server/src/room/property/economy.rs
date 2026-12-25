use super::*;

impl Game {
    pub(super) fn assets(&self, i: usize) -> i32 {
        let p = &self.players[i];
        if p.bust {
            return 0;
        }
        self.plots
            .iter()
            .enumerate()
            .filter_map(|(k, d)| {
                d.filter(|d| d.owner == i).map(|d| {
                    let t = &self.tiles[k];
                    d.value(t) - if d.lien { d.loan(t) } else { 0 }
                })
            })
            .sum::<i32>()
            + p.cash
            + p.savings
    }
    fn interval(&self) -> Option<u32> {
        match self.settings.inflation {
            Inflation::Off => None,
            Inflation::Slow => Some(8),
            Inflation::Normal => Some(5),
            Inflation::Fast => Some(3),
        }
    }
    pub(super) fn next_raise(&self) -> Option<u32> {
        let n = self.interval()?;
        (self.multiplier() < 250).then_some(1 + ((self.round - 1) / n + 1) * n)
    }
    pub(super) fn multiplier(&self) -> i32 {
        self.interval()
            .map_or(100, |n| 100 + 15 * ((self.round - 1) / n).min(10) as i32)
    }
    pub(super) fn rent(&self, k: usize, _now: i64) -> i32 {
        self.plots[k].map_or(0, |d| self.quote(k, d))
    }
    pub(super) fn completes(&self, k: usize, owner: usize) -> bool {
        self.tiles
            .iter()
            .enumerate()
            .filter(|(j, v)| *j != k && v.block == self.tiles[k].block && v.site == Site::Plot)
            .all(|(j, _)| self.plots[j].is_some_and(|f| f.owner == owner && !f.lien))
    }
    const RATES: [i32; 4] = [15, 30, 55, 90];
    fn quote(&self, k: usize, d: Deed) -> i32 {
        if d.lien {
            return 0;
        }
        let t = &self.tiles[k];
        let complete = self.completes(k, d.owner);
        // Round once, including in every client preview.
        let mut rent = (t.price() * Self::RATES[d.level]) as f64 / 100.;
        rent *= self.multiplier() as f64 / 100.;
        if complete {
            rent *= 1.25
        }
        if self.effects.dark >= self.round {
            rent *= 0.5
        }
        if t.grade == 1 || t.grade == 2 {
            if self.effects.trade >= self.round {
                rent *= 1.30
            }
            if self.effects.fair >= self.round {
                rent *= 1.20
            }
        }
        if self.hurry {
            rent *= 1.10
        }
        if self.players[d.owner].rent2 {
            rent *= 2.0
        }
        rent.round() as i32
    }
    fn rebate_pct(&self, i: usize) -> i32 {
        if self.settings.teams && i % 2 == 1 {
            match self.players.len() {
                3 => 40,
                5 => 30,
                _ => 0,
            }
        } else {
            0
        }
    }
    // Public market sheet for the current pawn. A vacant site quotes purchase,
    // a developed site quotes the next level or redemption at this instant.
    pub(super) fn market(&self) -> Value {
        let i = self.current;
        let quotes: Vec<_> = self
            .tiles
            .iter()
            .enumerate()
            .filter(|(_, t)| t.site == Site::Plot)
            .map(|(k, t)| {
                let owned = self.plots[k];
                let d = owned.unwrap_or(Deed {
                    owner: i,
                    level: 0,
                    lien: false,
                });
                let cost = match owned {
                    None => self.buy_price(i, k),
                    Some(x) if x.lien => x.repay(t),
                    Some(x) if x.level < 3 => t.price() / 2,
                    _ => 0,
                };
                let after = Deed {
                    owner: d.owner,
                    lien: false,
                    level: if owned.is_some() && !d.lien {
                        (d.level + 1).min(3)
                    } else {
                        d.level
                    },
                };
                let before = t.price() * Self::RATES[d.level] / 100;
                let flags = i32::from(self.completes(k, d.owner))
                    | (i32::from(self.players[d.owner].rent2) << 1);
                [
                    k as i32,
                    before,
                    cost,
                    self.quote(k, after),
                    d.loan(t),
                    d.repay(t),
                    flags,
                ]
            })
            .collect();
        json!(quotes)
    }
    pub(super) fn subsidies(&self) -> Vec<i32> {
        (0..self.players.len())
            .map(|i| self.rebate_pct(i))
            .collect()
    }
    pub(super) fn earn(&mut self, i: usize, n: i32) {
        self.players[i].cash = (self.players[i].cash + n).min(200_000_000)
    }
    pub(super) fn clock_bonus(&mut self, i: usize, now: i64) {
        let award = if self.effects.double == self.round {
            3000
        } else {
            1500
        };
        let interest = self.players[i].savings / 25;
        self.earn(i, award + interest);
        self.log(now, i, format!("经过钟楼 +{award} · 利息 +{interest}"));
    }
    // Deposits are liquid. Pledge smaller buildings first and sell only if
    // necessary. A creditor can never collect more than the debtor owned.
    pub(super) fn charge(&mut self, i: usize, n: i32, now: i64) -> i32 {
        let debit = &mut self.players[i];
        let mut bill = Bill {
            at: now,
            due: n,
            cash: debit.cash.min(n),
            ..Bill::default()
        };
        let draw = (n - debit.cash).max(0).min(debit.savings);
        bill.savings = draw;
        debit.cash += draw;
        debit.savings -= draw;
        if debit.cash < n {
            let mut deeds: Vec<_> = self
                .plots
                .iter()
                .enumerate()
                .filter_map(|(k, d)| {
                    d.filter(|d| d.owner == i)
                        .map(|d| (d.value(&self.tiles[k]), k))
                })
                .collect();
            deeds.sort_unstable();
            for &(_, k) in &deeds {
                if self.players[i].cash >= n {
                    break;
                }
                let d = self.plots[k].as_mut().unwrap();
                if !d.lien {
                    d.lien = true;
                    bill.mortgaged.push((k, d.loan(&self.tiles[k])));
                    self.players[i].cash += d.loan(&self.tiles[k]);
                    self.log(now, i, format!("自动抵押 {} 号地", k + 1));
                }
            }
            for &(_, k) in &deeds {
                if self.players[i].cash >= n {
                    break;
                }
                let d = self.plots[k].take().unwrap();
                let amount = d.value(&self.tiles[k]) - d.loan(&self.tiles[k]);
                bill.sold.push((k, amount));
                self.players[i].cash += amount;
                self.log(now, i, format!("变卖 {} 号地", k + 1));
            }
        }
        let paid = self.players[i].cash.min(n);
        self.players[i].cash -= paid;
        if paid < n {
            self.players[i].bust = true;
            self.players[i].hand.clear();
            for trap in &mut self.traps {
                if *trap == Some(i) {
                    *trap = None
                }
            }
            self.log(now, i, "资金耗尽，破产离场");
        }
        bill.paid = paid;
        bill.balance = self.players[i].cash;
        self.bills[i] = Some(bill);
        paid
    }
    pub(super) fn pay_rent(&mut self, now: i64) {
        let i = self.current;
        let pos = self.players[i].pos;
        let d = self.plots[pos].unwrap();
        let rent = self.rent(pos, now);
        self.players[d.owner].rent2 = false;
        // Insurance for the outnumbered side reduces their extra exposure
        // without changing the owner's posted rent or the starting funds.
        let rebate = self.rebate_pct(i) * rent / 100;
        let paid = self.charge(i, rent - rebate, now);
        let bill = self.bills[i].as_mut().unwrap();
        bill.rebate = rebate;
        bill.owner = Some(d.owner);
        self.earn(d.owner, paid + rebate);
        self.log(now, i, format!("向 #{} 交租 {paid}", d.owner + 1));
        if rebate > 0 {
            self.log(now, i, format!("少人队租金补贴 {rebate}"))
        }
        self.done(now)
    }
    pub(super) fn plot(&mut self, now: i64) {
        let i = self.current;
        let pos = self.players[i].pos;
        if let Some(d) = self.plots[pos] {
            if d.lien {
                self.log(now, i, "地块已抵押，免租");
            } else if self.enemy(i, d.owner) {
                if self.players[i].hand.contains(&5) {
                    if !self.players[i].auto_rent {
                        self.ask_defense(
                            Strike {
                                from: d.owner,
                                to: i,
                                card: 5,
                                tile: pos,
                            },
                            now,
                        );
                        return;
                    }
                    self.consume(i, 5);
                    self.log(now, i, "使用免租卡");
                } else {
                    self.pay_rent(now);
                    return;
                }
            } else if d.owner != i {
                self.log(now, i, "队友地块，免租")
            } else if d.owner == i
                && d.level < 3
                && self.players[i].cash >= self.tiles[pos].price() / 2
            {
                self.stage(Phase::Plot, now);
                return;
            }
        } else if self.players[i].cash >= self.buy_price(i, pos) {
            self.stage(Phase::Plot, now);
            return;
        } else {
            self.log(now, i, "现金不够买地")
        }
        self.done(now)
    }
    pub(super) fn buy_price(&self, i: usize, k: usize) -> i32 {
        self.tiles[k].price() / if self.players[i].sale { 2 } else { 1 }
    }
    pub(super) fn banking(&self, i: usize, actions: &mut Vec<Choice>) {
        let p = &self.players[i];
        for amount in [500, 2000] {
            if p.cash >= amount && p.savings + amount <= 200_000_000 {
                actions.push(Choice::Deposit { value: amount })
            }
            if p.savings > amount {
                actions.push(Choice::Withdraw { value: amount })
            }
        }
        if p.savings > 0 {
            actions.push(Choice::Withdraw { value: p.savings })
        }
        for (tile, d) in self.plots.iter().enumerate() {
            if let Some(d) = d.filter(|d| d.owner == i) {
                let t = &self.tiles[tile];
                if !d.lien {
                    actions.push(Choice::Mortgage {
                        tile,
                        value: d.loan(t),
                    })
                } else if p.cash >= d.repay(t) {
                    actions.push(Choice::Payoff {
                        tile,
                        cost: d.repay(t),
                    })
                }
            }
        }
    }
    pub(super) fn purchase(&mut self, a: Choice, now: i64) {
        let i = self.current;
        let pos = self.players[i].pos;
        let p = &mut self.players[i];
        let text = match a {
            Choice::Buy { cost } => {
                p.cash -= cost;
                p.sale = false;
                self.plots[pos] = Some(Deed {
                    owner: i,
                    level: 0,
                    lien: false,
                });
                format!("购入 {} 号地 −{cost}", pos + 1)
            }
            Choice::Upgrade { cost } => {
                p.cash -= cost;
                self.plots[pos].as_mut().unwrap().level += 1;
                format!("升级 {} 号地 −{cost}", pos + 1)
            }
            Choice::Item { cost, card } => {
                p.cash -= cost;
                p.hand.push(card);
                format!("购入道具 −{cost}")
            }
            Choice::Deposit { value } => {
                p.cash -= value;
                p.savings += value;
                format!("存入银行 {value}")
            }
            Choice::Withdraw { value } => {
                p.cash += value;
                p.savings -= value;
                format!("提取存款 {value}")
            }
            Choice::Mortgage { tile, value } => {
                p.cash += value;
                self.plots[tile].as_mut().unwrap().lien = true;
                format!("抵押 {} 号地 +{value}", tile + 1)
            }
            Choice::Payoff { tile, cost } => {
                p.cash -= cost;
                self.plots[tile].as_mut().unwrap().lien = false;
                format!("赎回 {} 号地 −{cost}", tile + 1)
            }
            _ => unreachable!(),
        };
        self.log(now, i, text);
        self.done(now);
    }
    pub(super) fn finish(&mut self, now: i64, reason: &str) {
        let points = &self.points()[..self.players.len()];
        let mut totals = [0; 6];
        for (i, &v) in points.iter().enumerate() {
            totals[self.group(i)] += v as i64
        }
        // When teams differ in size, compare per-seat values. Use the
        // original team sizes even after bankruptcies. Cross multiplication
        // avoids rounding ties and reduces to total assets for equal teams.
        let score = |side: usize| {
            if self.settings.teams && points.len() % 2 == 1 {
                totals[side] * (points.len() / 2 + side) as i64
            } else {
                totals[side]
            }
        };
        let high = self
            .alive()
            .map(|i| score(self.group(i)))
            .max()
            .unwrap_or_default();
        let winners: Vec<_> = (0..points.len())
            .filter(|&i| {
                score(self.group(i)) == high && self.alive().any(|j| self.group(i) == self.group(j))
            })
            .collect();
        self.result = Some(
            json!({"reason":reason,"winners":winners,"totals":totals,"duration":now-self.started,
          "round":self.round,"map":self.map,"teams":self.settings.teams,"bills":&self.bills[..points.len()],"bust":self.players.iter().map(|p|p.bust).collect::<Vec<_>>(),"subsidies":self.subsidies(),"final":self.deeds(now)}),
        );
    }
}
