//! The server owns no terrain chunks. The area of interest (AOI) contains live
//! actors, one acknowledgement baseline per neighbour and short lived effects.
use super::{FIRE_RANGE2, Hub, INVALID, SLOW};
use crate::{
    game::Flight,
    wire::{self, Pose, Snapshot, control},
};
use axum::body::Bytes;
use serde_json::json;
use std::collections::BTreeMap;

const ENTER: f64 = 60.0;
const LEAVE: f64 = 75.0;
fn interested(known: bool, d2: f64) -> bool {
    let threshold = if known { LEAVE } else { ENTER };
    d2 <= threshold * threshold
}

impl Hub {
    pub(super) fn place(&mut self, id: u16, pose: Pose, meadow: bool, at: i64) -> Result<(), u16> {
        let m = self.members.get_mut(&id).ok_or(INVALID)?;
        if !m.in_world() {
            return Ok(());
        }
        if meadow == m.avatar.meadow {
            m.avatar.pose = Some(pose);
            return Ok(());
        }
        if !m.crossings.allow(at, 10_000, 6) {
            return Err(SLOW);
        }
        if meadow && !m.avatar.has_bell() {
            return Err(INVALID);
        }
        m.near.clear();
        m.pictures.clear();
        m.avatar.meadow = meadow;
        m.avatar.seat = None;
        m.avatar.stand = None;
        m.avatar.pose = Some(pose);
        m.avatar.sent = None;
        self.withdraw(id, !meadow);
        self.arrive(id, at, super::Arrival::Map)
    }
    pub(super) fn arrive(&mut self, id: u16, at: i64, origin: super::Arrival) -> Result<(), u16> {
        let from_snow = matches!(origin, super::Arrival::Snow);
        let from_mahjong = matches!(origin, super::Arrival::Table(super::Mahjong));
        let from_property = matches!(origin, super::Arrival::Table(super::Property));
        let from_doudizhu = matches!(origin, super::Arrival::Table(super::Doudizhu));
        let avatar = &self.members.get(&id).ok_or(SLOW)?.avatar;
        let meadow = avatar.meadow;
        let frame = if meadow {
            control(
                &json!({"type":"zone","meadow":true,"fromSnow":from_snow,"fromMahjong":from_mahjong,"fromDoudizhu":from_doudizhu,"fromProperty":from_property,"at":at,"peers":[],
                "hanging":self.field.hanging(avatar.pose.map(|p|p.pos))}),
            )
        } else {
            let others: Vec<_> = self
                .members
                .iter()
                .filter(|(other, m)| **other != id && m.in_world() && !m.avatar.meadow)
                .map(|(_, m)| m.avatar.public())
                .collect();
            control(
                &json!({"type":"zone","meadow":false,"fromSnow":from_snow,"fromMahjong":from_mahjong,"fromDoudizhu":from_doudizhu,"fromProperty":from_property,"at":at,"peers":others,
                "hanging":self.world.hanging(None),"scenes":self.world.scenes.snapshot()}),
            )
        };
        let member = self.members.get(&id).ok_or(SLOW)?;
        if !member.send(&frame) {
            return Err(SLOW);
        }
        if !meadow {
            let join = control(&json!({"type":"join","peer":member.avatar.public(),"at":at}));
            self.broadcast(Some(id), join);
            self.full = true;
        }
        Ok(())
    }
    pub(super) fn withdraw(&mut self, id: u16, meadow: bool) {
        let frame = control(&json!({"type":"leave","id":id}));
        let mut slow = vec![];
        for (&peer, m) in &mut self.members {
            if peer == id || !m.in_world() {
                continue;
            }
            let was_visible = if meadow {
                m.near.remove(&id).is_some()
            } else {
                !m.avatar.meadow
            };
            m.pictures.forget(id);
            if was_visible && !m.send(&frame) {
                slow.push(peer)
            }
        }
        for peer in slow {
            self.remove(peer, SLOW)
        }
    }
    pub(super) fn meadow_tick(&mut self, at: i64, full: bool) {
        // At the 100 player hard cap a flat sweep is bounded by 9,900 cheap
        // squared-distance tests per tick. No world-sized spatial index.
        let active: Vec<_> = self
            .members
            .iter()
            .filter_map(|(&id, m)| {
                if !m.in_world() || !m.avatar.meadow {
                    return None;
                }
                let pose = m.avatar.pose?;
                Some((id, pose.pos, pose.quantize(id)))
            })
            .collect();
        if active.is_empty() {
            return;
        }
        let mut joins = BTreeMap::new();
        let mut slow = vec![];
        for &(id, pos, _) in &active {
            let mut snapshot = Snapshot::meadow(at, full, self.members[&id].near.len());
            for &(peer, other, state) in &active {
                if id == peer {
                    continue;
                }
                let known = self.members[&id].near.contains_key(&peer);
                if !interested(known, pos.range2(other)) {
                    if known {
                        let m = self.members.get_mut(&id).unwrap();
                        m.near.remove(&peer);
                        m.pictures.forget(peer);
                        if !m.send(&control(&json!({"type":"leave","id":peer}))) {
                            slow.push(id);
                            break;
                        }
                    }
                    continue;
                }
                if !known {
                    let join=joins.entry(peer).or_insert_with(||control(&json!({"type":"join","peer":self.members[&peer].avatar.public(),"at":at})));
                    if !self.members[&id].send(join) {
                        slow.push(id);
                        break;
                    }
                }
                let previous = self.members.get_mut(&id).unwrap().near.insert(peer, state);
                snapshot.write(state, previous);
            }
            if !self.members[&id].near.is_empty()
                && let Some(frame) = snapshot.finish()
            {
                crate::metrics::Count::SnapshotPeers.add(self.members[&id].near.len() as u64);
                crate::metrics::Count::SnapshotBytes.add(frame.len() as u64);
                if !self.members[&id].send(&frame) {
                    slow.push(id)
                }
            }
        }
        for id in slow {
            self.remove(id, SLOW)
        }
    }
    pub(super) fn fire_to_viewers(&mut self, at: i64, shots: &[(u16, Flight)]) {
        if shots.is_empty() {
            return;
        }
        // Reuse the same packed bytes for observers with identical visibility.
        // A u128 mask covers the maximum of 100 simultaneous senders.
        let mut packets: BTreeMap<u128, Bytes> = BTreeMap::new();
        let mut slow = Vec::new();
        for (&id, m) in &self.members {
            if !m.in_world() || !m.avatar.meadow {
                continue;
            }
            let Some(pose) = m.avatar.pose else { continue };
            let mut mask = 0_u128;
            for (bit, (_, shot)) in shots.iter().enumerate() {
                if shot.pos.range2(pose.pos) <= FIRE_RANGE2 {
                    mask |= 1_u128 << bit
                }
            }
            if mask == 0
                || (mask.count_ones() == 1 && shots[mask.trailing_zeros() as usize].0 == id)
            {
                continue;
            }
            let frame = packets.entry(mask).or_insert_with(|| {
                let visible: Vec<_> = shots
                    .iter()
                    .enumerate()
                    .filter(|(i, _)| (mask >> i) & 1 != 0)
                    .map(|(_, q)| q.clone())
                    .collect();
                wire::volley(at, &visible)
            });
            if !m.send(frame) {
                slow.push(id)
            }
        }
        for id in slow {
            self.remove(id, SLOW)
        }
    }
}
#[cfg(test)]
mod tests {
    use super::interested;
    #[test]
    fn hysteresis_uses_horizontal_metres() {
        assert!(interested(false, 60.0 * 60.0));
        assert!(!interested(false, 60.01 * 60.01));
        assert!(interested(true, 75.0 * 75.0));
        assert!(!interested(true, 75.01 * 75.01));
    }
}
