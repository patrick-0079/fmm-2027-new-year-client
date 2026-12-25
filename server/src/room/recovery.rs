//! Recovery is a separate, time-limited cohort and never a directory room.
//! A dormant game cannot tick, accept spectators, or assign itself robots.
//! The first revalidated participant materializes it under the hub lock.
use super::{invites::Game, *};
use crate::{
    archive::{self, Lease, Recovered, Slot},
    db::Identity,
};
use anyhow::ensure;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashSet};
#[derive(Serialize, Deserialize)]
struct Position {
    user: Identity,
    epoch: i64,
    meadow: bool,
    pose: Option<Pose>,
    deadlines: [i64; 3],
    online: bool,
}
#[derive(Serialize, Deserialize)]
pub(super) struct Image<T> {
    pub key: u32,
    pub code: u32,
    pub kind: Game,
    pub clock: i64,
    pub serial: u64,
    pub seats: Vec<(usize, u16)>,
    pub data: T,
}
impl Game {
    pub(super) fn slot(self, key: u32) -> Slot {
        (self as u8 + 2, key)
    }
}
#[derive(Default)]
pub(super) struct Book {
    // IDs are kept here only while a previous-generation identity is unclaimed.
    eligible: BTreeMap<u16, (Identity, i64, i64)>,
    waiting: BTreeMap<(Game, u32), BTreeSet<u16>>,
    until: i64,
    next_save: i64,
    next_expiry: i64,
    next_clock: i64,
    has_clocks: bool,
}
impl Book {
    pub(super) fn summary(&self) -> Value {
        json!({"pendingRooms":self.waiting.len(),"missingPlayers":self.waiting.values().map(BTreeSet::len).sum::<usize>(),
          "eligible":self.eligible.len(),"until":self.until})
    }
    pub(super) fn pending(&self) -> bool {
        !self.waiting.is_empty()
    }
    pub(super) fn retire(&mut self, g: Game, key: u32) {
        self.waiting.remove(&(g, key));
    }
    pub(super) fn reserved(&self, id: u16, at: i64) -> usize {
        self.eligible
            .iter()
            .filter(|(p, (_, _, until))| **p != id && *until > at)
            .count()
    }
    pub(super) fn occupies(&self, id: u16, at: i64) -> bool {
        self.eligible.get(&id).is_some_and(|(_, _, t)| *t > at)
    }
}
impl Hub {
    pub fn restore(&mut self, mut rows: Recovered, at: i64) -> Result<()> {
        if rows.is_empty() {
            return Ok(());
        }
        let span = crate::reliability::settings().reservation_secs as i64 * 1000;
        let max_age = span + 6_000; // one world sample plus a scheduler tick
        self.recovery.until = at + span;
        let mut valid = BTreeSet::new();
        for (&(kind, uid), (_, raw)) in &rows {
            if kind != archive::LEASE {
                continue;
            }
            let Ok(id) = u16::try_from(uid) else { continue };
            let Some((saved, body)) = rows.get(&(archive::WORLD, uid)) else {
                continue;
            };
            if *saved > at + 2_000 || at.saturating_sub(*saved) > max_age {
                continue;
            }
            let profile: Position = rmp_serde::from_slice(body)?;
            let lease: Lease = rmp_serde::from_slice(raw)?;
            if !profile.online
                || lease.user.id != id
                || lease.expires <= at
                || profile.user != lease.user
                || !self.auth.users.valid(lease.user)
            {
                continue;
            }
            let until = (saved + max_age)
                .min(self.recovery.until)
                .min(lease.expires);
            if until <= at {
                continue;
            }
            self.recovery
                .eligible
                .insert(id, (lease.user, profile.epoch, until));
            self.auth.restore_lease(lease, until);
            if let Some(p) = profile
                .pose
                .filter(|p| p.yaw.is_finite() && p.pos.valid_in(profile.meadow))
            {
                self.last_place
                    .insert(id, (until, profile.meadow, p, profile.epoch));
            }
            self.cooldowns.insert(id, profile.deadlines);
            valid.insert(id);
        }
        // This epoch may span several unclean boots. A later, fresh login must
        // never turn an abandoned image into a live match on the next restart.
        for slot @ (kind, uid) in rows.keys().copied() {
            if valid.is_empty()
                || (kind == archive::WORLD || kind == archive::LEASE)
                    && !u16::try_from(uid).is_ok_and(|id| valid.contains(&id))
            {
                archive::delete(slot)?;
            }
        }
        if valid.is_empty() {
            self.recovery.until = 0;
            return Ok(());
        }
        if let Some((_, calendar)) = rows.remove(&archive::CALENDAR) {
            self.restore_calendar(&calendar, at, &valid)?;
        }
        let clocks = rows.remove(&archive::TURN_CLOCKS);
        let mut claimed = HashSet::new();
        for ((tag, key), (_, raw)) in rows {
            let game = match tag {
                2 => Game::Mahjong,
                3 => Game::Doudizhu,
                4 => Game::Property,
                5 => Game::Snow,
                _ => continue,
            };
            // Checkpoint decryption succeeded. Still reject a mismatched instance,
            // phase or duplicate seat before inserting anything into live state.
            let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                if let Some(kind) = game.kind() {
                    self.tables.park(kind, key, &raw, &valid, &claimed, at)
                } else {
                    self.snow.park(key, &raw, &valid, &claimed, at)
                }
            }))
            .unwrap_or_else(|_| Err(anyhow::anyhow!("invalid checkpoint")));
            match result {
                Ok(ids) if !ids.is_empty() => {
                    claimed.extend(ids.iter().copied());
                    self.recovery.waiting.insert((game, key), ids);
                }
                skipped => {
                    archive::delete((tag, key))?;
                    if skipped.is_err() {
                        crate::diagnostics::event(
                            "warn",
                            "archive.invalid_room",
                            json!({"room":key,"game":game.label(),"action":"skip"}),
                        )
                    }
                }
            }
        }
        if let Some((_, data)) = clocks {
            self.tables.restore_clocks(&data, self.arcade.clock(at))?;
            self.recovery.has_clocks = true;
        }
        crate::diagnostics::event(
            "info",
            "restore.staged",
            json!({"rooms":self.recovery.waiting.len(),"eligible":valid.len()}),
        );
        Ok(())
    }
    fn retire_reservation(&mut self, id: u16, at: i64) {
        self.recovery.eligible.remove(&id);
        archive::forget((archive::WORLD, id.into()));
        self.last_place.remove(&id);
        self.cooldowns.remove(&id);
        if let Some((room, ids)) = self
            .recovery
            .waiting
            .iter_mut()
            .find(|(_, ids)| ids.contains(&id))
        {
            let (g, key) = *room;
            ids.remove(&id);
            if g == Game::Snow {
                self.snow.reject_recovery(key, id, at)
            } else {
                self.tables.reject_recovery(key, id)
            }
            self.check_cohort(g, key, at);
        }
    }
    pub(super) fn claim_recovery(&mut self, id: u16, epoch: i64, at: i64) {
        let Some((identity, saved, until)) = self.recovery.eligible.remove(&id) else {
            return;
        };
        if saved != epoch || until <= at || !self.auth.users.valid(identity) {
            self.retire_reservation(id, at);
            return;
        }
        let Some((g, key)) = self
            .recovery
            .waiting
            .iter()
            .find_map(|(r, ids)| ids.contains(&id).then_some(*r))
        else {
            return;
        };
        if g == Game::Snow {
            self.snow.activate(key, id, self.recovery.until);
            if let Some(&(_, field, pose, _)) = self.last_place.get(&id) {
                self.snow.returns.insert(id, (key, field, pose));
            }
        } else {
            self.tables.activate(key)
        }
        Count::ArchiveRestored.hit();
    }
    pub(super) fn recovered(&mut self, id: u16, at: i64) {
        let Some((game, key)) = self
            .recovery
            .waiting
            .iter()
            .find_map(|(&room, ids)| ids.contains(&id).then_some(room))
        else {
            return;
        };
        let Some(m) = self.members.get(&id) else {
            return;
        };
        if m.watch.is_some()
            || (if game == Game::Snow {
                m.snow.key
            } else {
                m.table.key
            }) != Some(key)
        {
            return;
        }
        self.recovery
            .waiting
            .get_mut(&(game, key))
            .unwrap()
            .remove(&id);
        self.check_cohort(game, key, at);
    }
    fn check_cohort(&mut self, game: Game, key: u32, at: i64) {
        let Some(missing) = self.recovery.waiting.get(&(game, key)) else {
            return;
        };
        let outstanding = missing.len();
        let done = at >= self.recovery.until || outstanding == 0;
        if done {
            self.recovery.waiting.remove(&(game, key));
            let clock = self.arcade.clock(at);
            if game == Game::Snow {
                self.thaw_rink(key, clock)
            } else {
                self.thaw_table(key, clock)
            }
        }
        // Keep the authoritative wall clock separate from the paused
        // simulation time. Only the latter drives the table countdown.
        let clock = self.arcade.clock(at);
        let play_at = if game == Game::Snow {
            clock
        } else {
            self.tables.play_at(key, clock)
        };
        let f = control(
            &json!({"type":"service","recovering":!done,"waiting":outstanding,"until":self.recovery.until,"at":at,"playAt":play_at}),
        );
        let mut slow = vec![];
        for (&id, m) in &self.members {
            if (if game == Game::Snow {
                m.snow.key
            } else {
                m.table.key
            }) == Some(key)
                && !m.send(&f)
            {
                slow.push(id)
            }
        }
        for id in slow {
            self.remove(id, SLOW)
        }
    }
    pub(super) fn save_position(&self, id: u16, live: bool) {
        if !archive::enabled() {
            return;
        }
        let Some(m) = self.members.get(&id) else {
            return;
        };
        let Some(user) = self.auth.identity(&m.token) else {
            return;
        };
        let a = &m.avatar;
        let pos = Position {
            user,
            epoch: a.data.epoch,
            pose: a.pose,
            meadow: a.meadow,
            deadlines: a.base_deadlines(),
            online: live,
        };
        if archive::put((archive::WORLD, id.into()), &pos).is_err() {
            crate::diagnostics::limited("archive.position", || json!({"result":"deferred"}));
        }
    }
    pub(super) fn recovery_tick(&mut self, at: i64) {
        if !archive::enabled() {
            return;
        }
        if at >= self.recovery.next_clock {
            self.recovery.next_clock = at + 1000;
            let clocks = self.tables.turn_clocks(self.arcade.clock(at));
            if !clocks.is_empty() {
                if archive::periodic(archive::TURN_CLOCKS, &clocks).is_err() {
                    crate::diagnostics::limited("archive.timer", || json!({"result":"deferred"}));
                } else {
                    self.recovery.has_clocks = true;
                }
            } else if self.recovery.has_clocks {
                archive::forget(archive::TURN_CLOCKS);
                self.recovery.has_clocks = false;
            }
        }
        if at >= self.recovery.next_save {
            self.recovery.next_save = at + 5000;
            for &id in self.members.keys() {
                self.save_position(id, true)
            }
        }
        if at < self.recovery.next_expiry {
            return;
        }
        self.recovery.next_expiry = at + 250;
        let invalid: Vec<_> = self
            .recovery
            .eligible
            .iter()
            .filter_map(|(&id, (user, _, end))| {
                (*end <= at || !self.auth.users.valid(*user)).then_some(id)
            })
            .collect();
        for id in invalid {
            self.retire_reservation(id, at)
        }
        if self.recovery.until != 0 && at >= self.recovery.until {
            let games: Vec<_> = self.recovery.waiting.keys().copied().collect();
            for (game, key) in games {
                self.check_cohort(game, key, at)
            }
            self.recovery.until = 0;
        }
    }
}
pub(super) fn verify<T>(
    image: &Image<T>,
    game: Game,
    key: u32,
    actual: Vec<(usize, u16)>,
    valid: &BTreeSet<u16>,
    claimed: &HashSet<u16>,
    at: i64,
) -> Result<BTreeSet<u16>> {
    ensure!(
        key != 0
            && image.key == key
            && image.kind == game
            && (100000..=999999).contains(&image.code)
    );
    ensure!(image.clock > 0 && image.clock <= at.saturating_add(2000) && image.seats == actual);
    let ids: BTreeSet<_> = actual.iter().map(|v| v.1).collect();
    ensure!(
        ids.len() == actual.len() && !ids.contains(&0) && ids.iter().all(|u| !claimed.contains(u))
    );
    Ok(ids.intersection(valid).copied().collect())
}
