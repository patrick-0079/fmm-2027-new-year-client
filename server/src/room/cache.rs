//! Rebuildable wire bytes only. No authority, deferred writes or cooldowns
//! live in this cache. Subscriber membership stays with the coordinator.
use super::invites::Game;
use crate::{
    metrics::{Count, Time},
    wire,
};
use axum::body::Bytes;
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};

pub(super) const ART: usize = 24 * 1024 * 1024;
const HALL: usize = 8 * 1024 * 1024;

pub(super) struct Lru<K, const LIMIT: usize> {
    data: BTreeMap<K, (u64, Bytes)>,
    order: BTreeSet<(u64, K)>,
    serial: u64,
    used: usize,
}
impl<K, const LIMIT: usize> Default for Lru<K, LIMIT> {
    fn default() -> Self {
        Self {
            data: BTreeMap::new(),
            order: BTreeSet::new(),
            serial: 0,
            used: 0,
        }
    }
}
impl<K: Copy + Ord, const LIMIT: usize> Lru<K, LIMIT> {
    // Charge encoded bytes and space for both indices, even for tiny frames.
    const META: usize = size_of::<(K, u64, Bytes)>() + size_of::<(u64, K)>() + 128;
    pub fn bytes(&self) -> usize {
        self.used
    }
    pub fn get(&mut self, k: K) -> Option<Bytes> {
        let (n, bytes) = self.data.get_mut(&k)?;
        self.order.remove(&(*n, k));
        self.serial += 1;
        *n = self.serial;
        self.order.insert((*n, k));
        Some(bytes.clone())
    }
    pub fn remove(&mut self, k: K) {
        if let Some((n, bytes)) = self.data.remove(&k) {
            self.order.remove(&(n, k));
            self.used -= bytes.len() + Self::META;
        }
    }
    pub fn purge(&mut self, test: impl Fn(&K) -> bool) {
        let keys: Vec<_> = self.data.keys().filter(|k| test(k)).copied().collect();
        for k in keys {
            self.remove(k)
        }
    }
    pub fn put(&mut self, k: K, bytes: Bytes) {
        self.remove(k);
        let added = Self::META + bytes.len();
        if added > LIMIT {
            return;
        }
        while self.used + added > LIMIT {
            let Some(&(_, old)) = self.order.first() else {
                break;
            };
            self.remove(old);
            Count::CacheEvicted.hit();
        }
        self.serial += 1;
        self.used += added;
        self.data.insert(k, (self.serial, bytes));
        self.order.insert((self.serial, k));
    }
}
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Key {
    List(Game),
    Row(Game, u32),
    Public(Game, u32, u32, u64, bool),
}
type Room = (Game, u32);
#[derive(Default)]
pub(super) struct Hall {
    frames: Lru<Key, HALL>,
    issued: u64,
    lists: BTreeMap<Game, u64>,
    watchers: BTreeMap<Room, BTreeSet<u16>>,
    rink_phase: BTreeMap<u32, (bool, bool, bool)>,
}
impl Hall {
    pub fn bytes(&self) -> usize {
        self.frames.bytes()
    }
    pub fn audience(&self, game: Game, key: u32) -> impl Iterator<Item = u16> + '_ {
        self.watchers
            .get(&(game, key))
            .into_iter()
            .flatten()
            .copied()
    }
    pub fn watch(&mut self, game: Game, key: u32, id: u16) {
        self.watchers.entry((game, key)).or_default().insert(id);
        self.changed(game, key);
    }
    pub fn leave(&mut self, game: Game, key: u32, id: u16) {
        if let Some(group) = self.watchers.get_mut(&(game, key)) {
            group.remove(&id);
            if group.is_empty() {
                self.watchers.remove(&(game, key));
            }
            self.changed(game, key);
        }
    }
    pub fn phase(&mut self, key: u32, phase: (bool, bool, bool)) {
        if self.rink_phase.get(&key) != Some(&phase) {
            self.rink_phase.insert(key, phase);
            self.changed(Game::Snow, key)
        }
    }
    pub fn changed(&mut self, game: Game, key: u32) {
        self.lists.remove(&game);
        self.frames.remove(Key::List(game));
        self.frames.remove(Key::Row(game, key));
    }
    // Called even for rooms without spectators. No old code, list or replay
    // can survive a destroyed room or be inherited by its successor.
    pub fn retire(&mut self, game: Game, key: u32) {
        self.changed(game, key);
        if game == Game::Snow {
            self.rink_phase.remove(&key);
        }
        self.frames
            .purge(|k| matches!(*k, Key::Public(g,id,..) if g==game && id==key));
        self.watchers.remove(&(game, key));
    }
    pub fn row(&mut self, game: Game, key: u32, build: impl FnOnce(usize) -> Value) -> Bytes {
        let k = Key::Row(game, key);
        if let Some(bytes) = self.frames.get(k) {
            Count::RowHits.hit();
            return bytes;
        }
        let n = self.watchers.get(&(game, key)).map_or(0, BTreeSet::len);
        let bytes = wire::summary(&build(n));
        self.frames.put(k, bytes.clone());
        Count::RowBuild.hit();
        bytes
    }
    pub fn listing(&mut self, game: Game, build: impl FnOnce(&mut Self) -> Vec<Bytes>) -> Bytes {
        let k = Key::List(game);
        if let Some(bytes) = self.frames.get(k) {
            Count::DirectoryHits.hit();
            return bytes;
        }
        let _span = Time::DirectoryEncode.span();
        let rows = build(self);
        let bytes = wire::listing(game, &rows);
        self.frames.put(k, bytes.clone());
        // Even after an LRU eviction or switching games, a revision can
        // never name two different room lists on a live connection.
        self.issued = self.issued.checked_add(1).expect("directory revision");
        self.lists.insert(game, self.issued);
        Count::DirectoryBuild.hit();
        bytes
    }
    // Only after listing() has refreshed any time-dependent room state.
    // Keep large lists stateless; the browser retains at most 64 KiB.
    pub fn revision(&self, game: Game) -> Option<u64> {
        self.frames
            .data
            .get(&Key::List(game))
            .filter(|(_, bytes)| bytes.len() <= (u16::MAX as usize) - 5)
            .and_then(|_| self.lists.get(&game).copied())
    }
    pub fn expire_public(&mut self, game: Game, key: u32, number: u32, serial: u64) {
        for full in [false, true] {
            self.frames
                .remove(Key::Public(game, key, number, serial, full))
        }
    }
    pub fn remember(
        &mut self,
        game: Game,
        key: u32,
        number: u32,
        serial: u64,
        full: bool,
        body: Bytes,
    ) {
        self.frames
            .put(Key::Public(game, key, number, serial, full), body);
    }
    pub fn public(
        &mut self,
        game: Game,
        key: u32,
        number: u32,
        serial: u64,
        full: bool,
        build: impl FnOnce() -> Value,
    ) -> Bytes {
        let k = Key::Public(game, key, number, serial, full);
        if let Some(frame) = self.frames.get(k) {
            Count::PublicHits.hit();
            return frame;
        }
        Count::PublicEncode.hit();
        let frame = wire::spectator(build());
        self.frames.put(k, frame.clone());
        frame
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn charged_bytes_and_evict_least_recently_used() {
        let mut cache = Lru::<u32, 1024>::default();
        for k in 1..=2 {
            cache.put(k, Bytes::from(vec![42; 230]));
        }
        assert!(cache.get(1).is_some());
        cache.put(3, Bytes::from(vec![42; 230]));
        assert!(cache.get(2).is_none());
        assert!(cache.get(1).is_some());
        assert!(cache.bytes() <= 1024);
        cache.put(1, Bytes::from(vec![42; 1024]));
        assert!(cache.get(1).is_none());
        for i in 4..2000 {
            cache.put(i, Bytes::from(vec![0; (i % 850) as usize]));
            assert!(cache.bytes() <= 1024);
        }
        cache.purge(|_| true);
        assert_eq!(cache.bytes(), 0);
        assert!(cache.order.is_empty());
    }
    #[test]
    fn rooms_cannot_reuse_a_stale_version() {
        let mut h = Hall::default();
        let g = Game::Mahjong;
        let _ = h.listing(g, |_| vec![]);
        let first = h.revision(g).unwrap();
        h.watch(g, 1, 30);
        assert_eq!(h.revision(g), None);
        let row = h.row(g, 1, |n| serde_json::json!({"viewers":n}));
        let _ = h.listing(g, |_| vec![row]);
        let second = h.revision(g).unwrap();
        assert_ne!(second, first);
        let _ = h.listing(g, |_| unreachable!());
        assert_eq!(h.revision(g), Some(second));
        let v = |n| serde_json::json!({"watch":true,"self":null,"broadcast":n,"at":123});
        let a = h.public(g, 1, 2, 1, true, || v(1));
        assert_eq!(a, h.public(g, 1, 2, 1, true, || unreachable!()));
        assert_ne!(a, h.public(g, 1, 2, 2, true, || v(2)));
        h.retire(g, 1);
        assert_eq!(h.revision(g), None);
        assert_eq!(h.bytes(), 0);
        assert_eq!(h.audience(g, 1).count(), 0);
    }
}
