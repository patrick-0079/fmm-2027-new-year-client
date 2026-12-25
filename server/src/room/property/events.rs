use super::*;
use Event::*;

impl Game {
    pub(super) fn announce(&mut self, kind: Event, t: i64) {
        self.effects.seq = self.effects.seq.wrapping_add(1);
        self.effects.latest = Some(Announcement {
            kind,
            seq: self.effects.seq,
            at: t,
        });
        let indices: Vec<_> = self.alive().collect();
        let text = match kind {
            Red => {
                for i in indices {
                    self.earn(i, 500)
                }
                "红包雨 · 每人 +500"
            }
            Trade => {
                self.effects.trade = self.round;
                "商业繁荣 · 商铺租金 +30%"
            }
            Grant => {
                if let Some(min) = indices.iter().map(|&i| self.assets(i)).min() {
                    for i in indices {
                        if self.assets(i) == min {
                            self.earn(i, 1000)
                        }
                    }
                }
                "暖冬补贴 · 资产最低者 +1000"
            }
            Dark => {
                self.effects.dark = self.round;
                "小镇停电 · 本轮租金减半"
            }
            Gifts => {
                for i in indices {
                    if !self.draw(i) {
                        self.earn(i, 300)
                    }
                }
                "冰雪嘉年华 · 每人一张道具，满手折现"
            }
            Renew => {
                for i in indices {
                    let ok: Vec<_> = self
                        .plots
                        .iter()
                        .enumerate()
                        .filter_map(|(k, d)| {
                            d.is_some_and(|d| d.owner == i && !d.lien && d.level < 3)
                                .then_some(k)
                        })
                        .collect();
                    if let Some(&tile) = ok.choose(&mut self.rng) {
                        self.plots[tile].as_mut().unwrap().level += 1;
                    }
                }
                "建筑翻新 · 每人随机一栋免费升级"
            }
            Stars => {
                self.after_wish = self.phase != Phase::End;
                self.stage(Phase::Meteor, t);
                self.due = t + 12000;
                self.wishes = [false; 6];
                for i in indices {
                    self.wishes[i] = true
                }
                "星愿流星雨 · 每人选一张道具"
            }
            Fireworks => {
                self.effects.double = self.round + 1;
                "烟花庆典 · 下一轮钟楼奖励翻倍"
            }
            Fair => {
                self.effects.fair = self.round;
                "钟楼庆典 · 商业街租金 +20%"
            }
            Harvest => {
                for i in indices {
                    let n = self
                        .plots
                        .iter()
                        .filter(|d| d.is_some_and(|d| d.owner == i && !d.lien))
                        .count();
                    self.earn(i, 100 + 30 * n as i32);
                }
                "花田丰收 · 每人 +100，每块地再加 30"
            }
            Storm => {
                self.effects.storm = self.round;
                let mut spots: Vec<_> = (1..self.tiles.len())
                    .filter(|&j| self.traps[j].is_none() && self.tiles[j].site != Site::Slide)
                    .collect();
                spots.shuffle(&mut self.rng);
                for j in spots.into_iter().take(3) {
                    self.traps[j] = Some(6)
                }
                "暴风雪 · 雪球落在三处道路"
            }
        };
        self.everyone(t, text);
    }
    pub(super) fn news(&mut self, now: i64, lucky: bool) {
        let mut events = vec![Red, Trade, Grant, Renew, Fireworks];
        if !lucky {
            events.push(Dark)
        }
        if self.settings.cards != Pack::Off {
            events.extend([Gifts, Stars])
        }
        if let Some(last) = self.effects.latest {
            events.retain(|e| *e != last.kind);
        }
        if self.effects.double == self.round {
            events.retain(|e| *e != Fireworks)
        }
        let event = *events.choose(&mut self.rng).unwrap();
        self.announce(event, now);
    }
    pub(super) fn wish(&mut self, i: usize, card: u8, t: i64) {
        let p = &mut self.players[i];
        if p.hand.len() == 6 {
            p.hand.remove(0);
        }
        p.hand.push(card);
        self.wishes[i] = false;
        if !self.wishes.contains(&true) {
            if self.after_wish {
                self.done(t)
            } else {
                self.begin(t)
            }
        }
    }
    pub(super) fn round_events(&mut self, t: i64) {
        if self.settings.cards == Pack::Party {
            for i in 0..self.players.len() {
                if !self.players[i].bust {
                    self.draw(i);
                }
            }
        }
        if self.round.is_multiple_of(3) {
            match self.map {
                Map::Town => self.announce(Fair, t),
                Map::Meadow => self.announce(Harvest, t),
                Map::Ice => self.announce(Storm, t),
                Map::Random => unreachable!(),
            }
        }
        if self.round >= self.event_at {
            self.event_at = self.round + self.rng.gen_range(3..=5);
            self.news(t, false);
        }
    }
    pub(super) fn take_luck(&mut self, i: usize) -> bool {
        let p = &mut self.players[i];
        if p.lucky == 0 {
            return false;
        }
        p.lucky -= 1;
        true
    }
    pub(super) fn landed(&mut self, now: i64) {
        let i = self.current;
        let pos = self.players[i].pos;
        let site = self.tiles[pos].site;
        match site {
            Site::Plot => return self.plot(now),
            Site::Clock => {}
            Site::Red => {
                let prize = self.rng.gen_range(3..=12) * 100;
                self.earn(i, prize);
                self.log(now, i, format!("拆红包 +{prize}"))
            }
            Site::Shop if self.settings.cards != Pack::Off && self.players[i].hand.len() < 6 => {
                let mut pool: Vec<u8> = (0..20).collect();
                pool.shuffle(&mut self.rng);
                let sale = if self.settings.cards == Pack::Party {
                    2
                } else {
                    1
                };
                self.shop = pool
                    .into_iter()
                    .take(3)
                    .map(|card| (card, (200 + 100 * (card as i32 % 4)) / sale))
                    .collect();
                self.stage(Phase::Shop, now);
                return;
            }
            Site::Wish => match self.rng.gen_range(0..4) {
                0 if !self.players[i].sale => {
                    self.players[i].sale = true;
                    self.log(now, i, "许愿成功 · 下次买地半价")
                }
                1 if !self.players[i].rent2 => {
                    self.players[i].rent2 = true;
                    self.log(now, i, "许愿成功 · 下次收租翻倍")
                }
                2 if self.players[i].lucky == 0 => {
                    self.players[i].lucky = 2;
                    self.log(now, i, "许愿成功 · 两次好运")
                }
                _ => {
                    self.earn(i, 700);
                    self.log(now, i, "许愿成功 +700")
                }
            },
            Site::Slide if self.slides < 2 && !self.players[i].freeze => {
                self.slides += 1;
                self.remaining = self.rng.gen_range(2..=4);
                self.log(now, i, format!("冰面滑行 {} 格", self.remaining));
                self.walk(None, vec![], now);
                return;
            }
            Site::Slide | Site::Station if self.players[i].freeze => {
                self.log(now, i, "冰冻中 · 本回合不能滑行或换乘")
            }
            Site::Station if self.slides < 2 => {
                self.stage(Phase::Station, now);
                return;
            }
            Site::Bank => {
                self.stage(Phase::Bank, now);
                return;
            }
            Site::Lodge => {
                if self.can_limit(i, self.round + 1) {
                    self.players[i].rest = true;
                    self.log(now, i, "暖冬小屋 · 下回合休息")
                } else {
                    self.earn(i, 400);
                    self.log(now, i, "小屋暖茶 +400")
                }
            }
            Site::News => {
                let lucky = self.take_luck(i);
                self.news(now, lucky);
                if self.phase == Phase::Meteor {
                    return;
                }
            }
            Site::Wheel => {
                let amount = if self.take_luck(i) || self.rng.gen_bool(0.58) {
                    self.rng.gen_range(4..=12) * 100
                } else {
                    -self.rng.gen_range(3..=9) * 100
                };
                if amount > 0 {
                    self.earn(i, amount)
                } else {
                    self.charge(i, -amount, now);
                }
                self.log(now, i, format!("幸运转盘 {amount:+}"))
            }
            Site::Card | Site::Shop => {
                if self.draw(i) {
                    self.log(now, i, "得到一张道具")
                } else {
                    self.earn(i, 400);
                    self.log(now, i, "道具折现 +400")
                }
            }
            _ => {}
        }
        self.done(now)
    }
}
