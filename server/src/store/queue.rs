//! One FIFO, not a priority queue. Admission reserves the tail for audits,
//! administrative invalidations and reconciliation of an accepted write.
use super::CAPACITY;
use std::collections::VecDeque;
use std::sync::{
    Mutex, OnceLock,
    atomic::{AtomicU64, Ordering},
};
use std::time::Instant;

pub(crate) fn clock() -> u64 {
    static ZERO: OnceLock<Instant> = OnceLock::new();
    ZERO.get_or_init(Instant::now).elapsed().as_millis() as u64 + 1
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Class {
    Cosmetic,
    Discovery,
    Arrival,
    Reliable,
    Critical,
}
pub(crate) fn pressure(depth: usize, age: u64) -> u8 {
    // Age is considered even with one hung statement and an otherwise empty FIFO.
    [(50, 250), (70, 750), (85, 1500), (95, 3000)]
        .iter()
        .filter(|&&(pct, ms)| depth * 100 >= CAPACITY * pct || age >= ms)
        .count() as u8
}
#[derive(Default)]
pub(super) struct Flow {
    pub queue: Mutex<VecDeque<u64>>,
    running: AtomicU64,
    pub last_done: AtomicU64,
    pub failed: AtomicU64,
    pub suspended_until: AtomicU64,
    pub audited: AtomicU64,
}
impl Flow {
    pub fn in_flight(&self) -> u64 {
        age(self.running.load(Ordering::Acquire))
    }
    pub fn oldest(&self) -> u64 {
        self.queue.lock().unwrap().front().map_or(0, |&at| age(at))
    }
    pub fn tier(&self) -> u8 {
        let q = self.queue.lock().unwrap();
        self.tier_at(&q)
    }
    pub fn pause_writes(&self) {
        let now = clock();
        self.failed.store(now, Ordering::Relaxed);
        self.suspended_until.store(now + 1500, Ordering::Release);
    }
    pub fn suspended(&self) -> bool {
        clock() < self.suspended_until.load(Ordering::Acquire)
    }
    pub fn tier_at(&self, q: &VecDeque<u64>) -> u8 {
        pressure(
            q.len(),
            self.in_flight().max(q.front().map_or(0, |&at| age(at))),
        )
        .max(if self.suspended() { 3 } else { 0 })
    }
    pub fn admit(&self, q: &VecDeque<u64>, class: Class) -> bool {
        if q.len() >= CAPACITY {
            return false;
        }
        let level = self.tier_at(q);
        if crate::reliability::disk() >= 3 && matches!(class, Class::Cosmetic | Class::Discovery) {
            return false;
        }
        if self.suspended() && class != Class::Critical {
            return false;
        }
        match class {
            Class::Cosmetic => level < 2,
            Class::Discovery => level < 3,
            Class::Arrival => level < 4,
            // New durable unlocks may use the reliability reserve, but the final
            // 16 slots must stay available for audits, revocations and probes.
            Class::Reliable => q.len() < CAPACITY - 16 && crate::reliability::disk() < 5,
            Class::Critical => true,
        }
    }
    pub fn start(&self) {
        let t = self
            .queue
            .lock()
            .unwrap()
            .pop_front()
            .expect("accepted database task");
        self.running
            .compare_exchange(0, t, Ordering::AcqRel, Ordering::Relaxed)
            .ok();
    }
    pub fn done(&self) {
        self.last_done.store(clock(), Ordering::Release);
        self.running.store(0, Ordering::Release);
    }
}
pub fn age(stamp: u64) -> u64 {
    if stamp == 0 {
        0
    } else {
        clock().saturating_sub(stamp)
    }
}
#[derive(Default)]
pub(super) struct Trust {
    unknown: AtomicU64,
    pub started: AtomicU64,
}
impl Trust {
    pub fn block(&self) {
        self.unknown
            .compare_exchange(0, clock(), Ordering::AcqRel, Ordering::Relaxed)
            .ok();
    }
    pub fn resume(&self) {
        self.unknown.store(0, Ordering::Release)
    }
    pub fn frozen(&self) -> bool {
        let start = self.started.load(Ordering::Acquire);
        if start != 0 && age(start) >= 2500 && self.started.load(Ordering::Acquire) == start {
            self.block()
        }
        self.unknown.load(Ordering::Acquire) != 0
    }
    pub fn blocked_ms(&self) -> u64 {
        age(self.unknown.load(Ordering::Acquire))
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn admission_thresholds_include_inflight_age() {
        assert_eq!(CAPACITY, 1024);
        for (floor, tier) in [(512, 1), (717, 2), (871, 3), (973, 4)] {
            assert_eq!(pressure(floor - 1, 0), tier - 1);
            assert_eq!(pressure(floor, 0), tier);
        }
        for (ms, tier) in [(250, 1), (750, 2), (1500, 3), (3000, 4)] {
            assert_eq!(pressure(0, ms), tier);
            assert_eq!(pressure(0, ms - 1), tier - 1);
        }
        let f = Flow::default();
        let q = VecDeque::from(vec![clock(); 973]);
        assert!(f.admit(&q, Class::Critical));
        assert!(!f.admit(&q, Class::Arrival));
        assert!(f.admit(&q, Class::Reliable));
        let q = VecDeque::from(vec![clock(); CAPACITY - 16]);
        assert!(!f.admit(&q, Class::Reliable));
        assert!(f.admit(&q, Class::Critical));
        let q = VecDeque::from(vec![clock(); 871]);
        assert!(!f.admit(&q, Class::Discovery));
        assert!(f.admit(&q, Class::Arrival));
        let q = VecDeque::from(vec![clock(); 717]);
        assert!(!f.admit(&q, Class::Cosmetic));
        assert!(f.admit(&q, Class::Discovery));
        f.pause_writes();
        assert!(!f.admit(&q, Class::Reliable));
        assert!(f.admit(&q, Class::Critical));
    }
}
