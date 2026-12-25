//! Recoverable discoveries, independent of a socket or a particular match.
//! All irreversible grants take the versioned, commit-before-ack path.
use super::{Hub, SLOW};
use crate::{
    db::Character,
    diagnostics,
    metrics::Count,
    store::{Discovery, Reply, Writer},
    wire::control,
};
use serde_json::json;
use std::collections::BTreeMap;
use tokio::sync::oneshot::error::TryRecvError;

const BATCH: usize = 128;
const CAP: usize = 4096;
const FLUSH_MS: i64 = 5000;
const WARN_MS: i64 = 10000;
const BLOCK_MS: i64 = 30000;

struct Batch {
    items: Vec<Discovery>,
    reply: Reply<usize>,
}

#[derive(Default)]
pub(super) struct Book {
    // In-flight keys stay in this map until that exact batch is acknowledged.
    dirty: BTreeMap<Discovery, i64>,
    flight: Option<Batch>,
    failures: u32,
    retry_at: i64,
    warned: i64,
    force: bool,
}
impl Book {
    pub fn len(&self) -> usize {
        self.dirty.len()
    }
    pub fn age(&self, at: i64) -> i64 {
        self.dirty.values().min().map_or(0, |v| (at - v).max(0))
    }
    pub fn pending(&self, key: &Discovery) -> bool {
        self.dirty.contains_key(key)
    }
    pub fn add(&mut self, key: Discovery, at: i64) -> bool {
        if self.pending(&key) {
            return true;
        }
        if self.len() >= CAP || self.age(at) >= BLOCK_MS {
            Count::DirtyRejected.hit();
            return false;
        }
        self.dirty.insert(key, at);
        true
    }
    pub fn for_user(&self, id: u16) -> Vec<Discovery> {
        self.dirty.keys().filter(|d| d.id == id).cloned().collect()
    }
    pub fn force(&mut self) {
        self.force = true
    }
    // Between an asynchronous SELECT and installing the new member a flush can
    // complete. Merge both the read-time overlay and the still pending keys.
    pub fn restore(
        &self,
        id: u16,
        data: &mut Character,
        overlay: Vec<Discovery>,
    ) -> Vec<(String, String)> {
        let pending = self.for_user(id);
        for d in overlay
            .iter()
            .chain(&pending)
            .filter(|d| d.epoch == data.epoch)
        {
            data.collected
                .entry(d.category.clone())
                .or_default()
                .insert(d.item.clone());
        }
        pending
            .into_iter()
            .filter(|d| d.epoch == data.epoch)
            .map(|d| (d.category, d.item))
            .collect()
    }
    fn fail(&mut self, at: i64, e: &anyhow::Error) {
        self.failures = self.failures.saturating_add(1);
        self.retry_at = at + (250 << self.failures.min(4));
        self.force = true;
        Count::DirtyRetries.hit();
        diagnostics::storage("progress", None, e)
    }
    fn poll(&mut self, writer: &Writer, at: i64) -> Vec<Discovery> {
        let mut saved = Vec::new();
        if let Some(mut batch) = self.flight.take() {
            match batch.reply.try_recv() {
                Ok(Ok(_)) => {
                    self.retry_at = 0;
                    self.failures = 0;
                    saved = batch.items;
                    for d in &saved {
                        self.dirty.remove(d);
                    }
                }
                Ok(Err(e)) => self.fail(at, &e),
                Err(TryRecvError::Closed) => self.fail(at, &anyhow::anyhow!("收集进度未收到回执")),
                Err(TryRecvError::Empty) => self.flight = Some(batch),
            }
        }
        if self.dirty.is_empty() {
            self.force = false;
            self.warned = 0;
            return saved;
        }
        let age = self.age(at);
        if age >= WARN_MS && (self.warned == 0 || at - self.warned >= WARN_MS) {
            self.warned = at;
            diagnostics::event(
                "warn",
                "progress.lag",
                json!({"pending":self.len(),"ms":age,"retries":self.failures}),
            );
        }
        let tier = writer.pressure().max(crate::reliability::disk());
        // Coalesce twice as many repeatable items when the FIFO is half full.
        // Keep the same age deadline and honor explicit flushes.
        let batch_size = if tier >= 1 { BATCH * 2 } else { BATCH };
        if self.flight.is_none()
            && tier < 3
            && at >= self.retry_at
            && (self.force || self.len() >= batch_size || age >= FLUSH_MS)
        {
            let mut keys = self.dirty.iter().collect::<Vec<_>>();
            keys.sort_unstable_by_key(|(_, start)| **start);
            let items = keys
                .into_iter()
                .take(batch_size)
                .map(|(d, _)| d.clone())
                .collect::<Vec<_>>();
            match writer.persist(items.clone()) {
                Ok(reply) => {
                    self.force = self.len() > items.len();
                    self.flight = Some(Batch { items, reply })
                }
                Err(e) => self.fail(at, &e),
            }
        }
        saved
    }
}

impl Hub {
    pub fn drain_progress(&mut self, at: i64) -> bool {
        self.progress.force();
        self.write_back(at);
        self.progress.len() == 0
    }
    pub(super) fn write_back(&mut self, at: i64) {
        let items = self.progress.poll(&self.store, at);
        if items.is_empty() {
            return;
        }
        let mut confirmed = BTreeMap::<u16, Vec<(String, String)>>::new();
        for d in items {
            if let Some(m) = self.members.get(&d.id)
                && m.avatar.data.epoch == d.epoch
                // Queue a verified receipt even while a re-audit is pending. Only
                // the WS gate may actually send it, after renewed authorization.
                && self.auth.retained(&m.token, at) == Some(d.id)
            {
                confirmed
                    .entry(d.id)
                    .or_default()
                    .push((d.category, d.item));
            }
        }
        for (id, entries) in confirmed {
            if let Some(m) = self.members.get(&id)
                && !m.send(&control(&json!({"type":"saved","items":entries})))
            {
                self.remove(id, SLOW)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn key(id: u16, epoch: i64) -> Discovery {
        Discovery {
            id,
            epoch,
            category: "stamps".into(),
            item: "fox".into(),
        }
    }
    #[test]
    fn insertion_is_idempotent_and_stops_before_losing_progress() {
        let mut b = Book::default();
        assert!(b.add(key(1, 1), 1000));
        assert!(b.add(key(1, 1), 30000));
        assert!(!b.add(key(2, 1), 31000));
        assert_eq!(b.len(), 1);
        assert!(b.add(key(1, 1), 41000));
        for id in 2..=CAP as u16 {
            assert!(b.add(key(id, 1), 1001));
        }
        assert!(!b.add(key(1, 2), 1002));
        assert_eq!(b.len(), CAP)
    }
}
