//! Low-priority, bounded texture delivery. Jobs remember just versions, never
//! account data or a copy of the texture. Visibility is checked on both ends
//! of the queue. All connections share one token bucket.
use super::{Hub, INVALID, Member};
use crate::{art::Versions, wire};
use axum::body::Bytes;
use std::{
    collections::{BTreeMap, VecDeque},
    time::Instant,
};

const BURST: usize = 64 * 1024;
const PER_SECOND: usize = 7_500_000;
const STALE: i64 = 5000;
#[derive(Default)]
pub(super) struct Requests {
    order: VecDeque<u16>,
    jobs: BTreeMap<u16, (Versions, i64)>,
    sent: BTreeMap<u16, (Versions, i64)>,
}

impl Requests {
    pub(super) fn clear(&mut self) {
        *self = Self::default()
    }
    pub(super) fn forget(&mut self, id: u16) {
        if self.jobs.remove(&id).is_some() {
            self.order.retain(|k| *k != id)
        }
        self.sent.remove(&id);
    }
    fn add(&mut self, id: u16, versions: Versions, at: i64) {
        if self
            .sent
            .get(&id)
            .is_some_and(|(v, t)| *v == versions && at - *t < 1000)
        {
            return;
        }
        if self.jobs.insert(id, (versions, at)).is_none() {
            self.order.push_back(id)
        }
    }
    fn pop(&mut self) -> Option<(u16, Versions, i64)> {
        let id = self.order.pop_front()?;
        let (versions, at) = self.jobs.remove(&id)?;
        Some((id, versions, at))
    }
}
pub(super) struct Delivery {
    last: Instant,
    budget: usize,
    cursor: u16,
    pub(super) active: bool,
}
impl Default for Delivery {
    fn default() -> Self {
        Self {
            last: Instant::now(),
            budget: BURST,
            cursor: 0,
            active: false,
        }
    }
}
impl Member {
    fn can_send_picture(&self) -> bool {
        !self.pictures.order.is_empty()
            && self.tx.capacity() > self.tx.max_capacity() / 2
            && self.outbound.available_permits() >= 128 * 1024
    }
    fn sees(&self, other: &Self) -> bool {
        if self.snow.key.is_some() || other.snow.key.is_some() {
            return self.avatar.id != other.avatar.id && self.snow.key == other.snow.key;
        }
        self.avatar.id != other.avatar.id
            && self.avatar.meadow == other.avatar.meadow
            && (!self.avatar.meadow || self.near.contains_key(&other.avatar.id))
    }
}
impl Hub {
    fn visible_parts(&self, id: u16, other: u16, wants: Versions) -> Option<Versions> {
        let peer = self.members.get(&other)?;
        if !self.members.get(&id)?.sees(peer) {
            return None;
        }
        let v = peer.avatar.versions;
        let mask = std::array::from_fn(|i| if wants[i] == v[i] { v[i] } else { 0 });
        (mask != [0; 5]).then_some(mask)
    }
    pub(super) fn request_art(
        &mut self,
        id: u16,
        wants: Vec<(u16, Versions)>,
        at: i64,
    ) -> Result<(), u16> {
        if wants.is_empty() || wants.len() > 24 {
            return Err(INVALID);
        }
        for (other, wanted) in wants {
            if let Some(versions) = self.visible_parts(id, other, wanted) {
                let m = self.members.get_mut(&id).ok_or(INVALID)?;
                m.pictures.add(other, versions, at);
                self.delivery.active = true;
            }
        }
        Ok(())
    }
    pub fn deliver_art(&mut self, at: i64) {
        if !self.delivery.active {
            return;
        }
        let d = &mut self.delivery;
        let elapsed = d.last.elapsed().as_secs_f64();
        d.last = Instant::now();
        d.budget = BURST.min(
            d.budget
                .saturating_add((elapsed * PER_SECOND as f64) as usize),
        );
        let cursor = d.cursor;
        let mut viewers: Vec<_> = self
            .members
            .iter()
            .filter(|(_, m)| {
                m.can_send_picture() && self.auth.active(&m.token, at) == Some(m.avatar.id)
            })
            .map(|(&id, _)| id)
            .collect();
        let offset = viewers.partition_point(|&id| id <= cursor);
        viewers.rotate_left(offset);
        let mut cache: BTreeMap<(u16, Versions), Bytes> = BTreeMap::new();
        // A whole packet fits in 4027 bytes. Do not starve a large packet
        // behind tiny ones, or queue bulk bytes behind a slow connection.
        while !viewers.is_empty() {
            for &id in &viewers {
                if self.delivery.budget < 4032 {
                    return;
                }
                self.delivery.cursor = id;
                let Some((peer, wants, since)) = self.members.get_mut(&id).unwrap().pictures.pop()
                else {
                    continue;
                };
                if at - since >= STALE {
                    continue;
                }
                let Some(mask) = self.visible_parts(id, peer, wants) else {
                    continue;
                };
                let owner = &self.members[&peer];
                if self.auth.active(&owner.token, at) != Some(peer) {
                    continue;
                }
                let frame = cache
                    .entry((peer, mask))
                    .or_insert_with(|| wire::picture(peer, &owner.avatar.data.dress.art, &mask));
                let m = self.members.get_mut(&id).unwrap();
                if m.send(frame) {
                    self.delivery.budget -= frame.len();
                    m.pictures.sent.insert(peer, (mask, at));
                }
            }
            viewers.retain(|id| {
                let m = &self.members[id];
                m.can_send_picture()
            });
        }
        self.delivery.active = self.members.values().any(|m| !m.pictures.order.is_empty());
    }
}
