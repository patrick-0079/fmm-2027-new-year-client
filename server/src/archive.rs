//! Bounded, coalescing checkpoint channel. A room frame may only cross
//! its publication barrier after durable COMMIT. This is not a world save:
//! account/wardrobe data stays solely in the main SQLite database.
mod journal;
use crate::{
    db::Identity,
    diagnostics::event,
    metrics::Count,
    reliability::{self as guard, Boot},
};
use anyhow::{Result, ensure};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeMap,
    path::Path,
    sync::{
        Arc, Condvar, Mutex, OnceLock,
        atomic::{
            AtomicBool, AtomicU64,
            Ordering::{Acquire, Relaxed, Release},
        },
    },
    thread,
    time::{Duration, Instant},
};
use tokio::sync::watch;
pub type Slot = (u8, u32);
pub type Recovered = BTreeMap<Slot, (i64, Vec<u8>)>;
pub const LEASE: u8 = 0;
pub const WORLD: u8 = 1;
pub const CALENDAR: Slot = (6, 0);
pub const TURN_CLOCKS: Slot = (7, 0);
const MAX_ROWS: usize = 1024;
const MAX_RECORD: usize = 384 * 1024;
const MAX_BYTES: usize = 16 * 1024 * 1024;
static PIPE: OnceLock<Arc<Pipe>> = OnceLock::new();
#[derive(Serialize, Deserialize)]
pub struct Lease {
    pub user: Identity,
    pub expires: i64,
    pub digest: [u8; 32],
}
impl Lease {
    pub fn digest(secret: &str) -> [u8; 32] {
        Sha256::digest(secret.as_bytes()).into()
    }
}
struct Update {
    seq: u64,
    at: i64,
    body: Option<Vec<u8>>,
}
#[derive(Default)]
struct Queue {
    rows: BTreeMap<Slot, Update>,
    deadlines: BTreeMap<Slot, u64>,
    bytes: usize,
    last: u64,
    stopping: bool,
}
impl Queue {
    // Tables share a key space. Snow and the shared voting calendar are
    // separate. Only uncommitted state transitions need a publication gate.
    fn require(&mut self, (kind, key): Slot, seq: u64) {
        let slot = match kind {
            2..=4 => (2, key),
            5 | 6 => (kind, key),
            _ => return,
        };
        self.deadlines.insert(slot, seq);
    }
    fn barrier(&self, table: Option<u32>, snow: Option<u32>) -> u64 {
        let mut mark = self.deadlines.get(&CALENDAR).copied().unwrap_or_default();
        for slot in [table.map(|k| (2, k)), snow.map(|k| (5, k))]
            .into_iter()
            .flatten()
        {
            if let Some(&seq) = self.deadlines.get(&slot) {
                mark = mark.max(seq)
            }
        }
        mark
    }
    fn add(&mut self, key: Slot, body: Option<Vec<u8>>) -> Result<u64> {
        let size = body.as_ref().map_or(0, Vec::len);
        let prior = self
            .rows
            .get(&key)
            .and_then(|u| u.body.as_ref())
            .map_or(0, Vec::len);
        let next = self.bytes - prior + size;
        ensure!(
            !self.stopping && size <= MAX_RECORD && next <= MAX_BYTES,
            "恢复存档队列已满"
        );
        ensure!(
            self.rows.contains_key(&key) || self.rows.len() < MAX_ROWS,
            "恢复存档数量超限"
        );
        ensure!(self.last < i64::MAX as u64, "检查点编号已耗尽");
        self.last += 1;
        self.bytes = next;
        self.rows.insert(
            key,
            Update {
                seq: self.last,
                at: crate::now(),
                body,
            },
        );
        Ok(self.last)
    }
}
struct Pipe {
    queue: Mutex<Queue>,
    wake: Condvar,
    done: watch::Sender<u64>,
    issued: AtomicU64,
    committed: AtomicU64,
    heartbeat: AtomicU64,
    inflight: AtomicU64,
    writes: AtomicU64,
    failures: AtomicU64,
    failed: AtomicBool,
    dead: AtomicBool,
}
impl Pipe {
    fn new(watermark: u64) -> Self {
        Self {
            queue: Mutex::new(Queue {
                last: watermark,
                ..Queue::default()
            }),
            wake: Condvar::new(),
            done: watch::channel(watermark).0,
            issued: watermark.into(),
            committed: watermark.into(),
            heartbeat: guard::ms().into(),
            inflight: 0.into(),
            writes: 0.into(),
            failures: 0.into(),
            failed: false.into(),
            dead: false.into(),
        }
    }
    fn submit(&self, key: Slot, value: Option<Vec<u8>>, critical: bool) -> Result<u64> {
        ensure!(!self.dead.load(Acquire), "恢复存档线程已结束");
        let mut q = self.queue.lock().unwrap_or_else(|e| e.into_inner());
        let mark = q.add(key, value)?;
        if critical {
            q.require(key, mark)
        }
        self.issued.store(mark, Release);
        Count::ArchiveQueued.hit();
        self.wake.notify_one();
        Ok(mark)
    }
    fn signal(&self) {
        let q = self.queue.lock().unwrap_or_else(|e| e.into_inner());
        let start = self.inflight.load(Acquire);
        guard::archive_health(
            json!({"ok":!self.failed.load(Acquire)&&!self.dead.load(Acquire),
     "depth":q.rows.len(),"bytes":q.bytes,"issued":self.issued.load(Acquire),"committed":self.committed.load(Acquire),
     "transactions":self.writes.load(Relaxed),"errors":self.failures.load(Relaxed),
     "inFlightMs":if start>0{guard::ms().saturating_sub(start)}else{0}}),
        );
    }
    fn run(&self, mut journal: journal::Journal) -> Result<()> {
        let mut prior = self.committed.load(Acquire);
        let mut tick = Instant::now();
        loop {
            self.heartbeat.store(guard::ms(), Release);
            let (batch, seq) = {
                let mut q = self.queue.lock().unwrap();
                if q.rows.is_empty() && !q.stopping {
                    q = self
                        .wake
                        .wait_timeout(q, Duration::from_millis(500))
                        .unwrap()
                        .0;
                }
                if q.rows.is_empty() {
                    if q.stopping {
                        break;
                    }
                    drop(q);
                    self.signal();
                    continue;
                }
                // Newer state of a room subsumes all of its earlier actions, including
                // hidden simultaneous answers. A tombstone supersedes every live frame.
                if !q.stopping && q.rows.len() < 48 {
                    q = self
                        .wake
                        .wait_timeout_while(q, Duration::from_micros(750), |q| {
                            !q.stopping && q.rows.len() < 48
                        })
                        .unwrap()
                        .0;
                }
                q.bytes = 0;
                (std::mem::take(&mut q.rows), q.last)
            };
            self.inflight.store(guard::ms(), Release);
            let mut backoff = 25;
            loop {
                self.heartbeat.store(guard::ms(), Release);
                let write = {
                    let _time = crate::metrics::Time::CheckpointWrite.span();
                    journal.store(&batch, prior, seq)
                };
                match write {
                    Ok(()) => break,
                    Err(_) => {
                        self.failures.fetch_add(1, Relaxed);
                        Count::ArchiveFailure.hit();
                        if !self.failed.swap(true, Release) {
                            event(
                                "error",
                                "archive.blocked",
                                json!({"action":"check-barrier","records":batch.len()}),
                            )
                        }
                        self.signal();
                        thread::sleep(Duration::from_millis(backoff));
                        backoff = (backoff * 2).min(500);
                    }
                }
            }
            if self.failed.swap(false, Release) {
                event("info", "archive.resumed", json!({"result":"committed"}))
            }
            self.inflight.store(0, Release);
            prior = seq;
            Count::ArchiveWritten.add(batch.len() as u64);
            self.writes.fetch_add(1, Relaxed);
            self.committed.store(seq, Release);
            self.queue
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .deadlines
                .retain(|_, v| *v > seq);
            self.done.send_replace(seq);
            if tick.elapsed() >= Duration::from_millis(750) {
                self.signal();
                tick = Instant::now()
            }
        }
        Ok(())
    }
}
pub struct Worker(Option<thread::JoinHandle<Result<()>>>);
impl Worker {
    pub fn open(path: &Path, boot: &Boot) -> Result<(Self, Recovered)> {
        if !guard::settings().checkpoint {
            return Ok((Self(None), BTreeMap::new()));
        }
        let (journal, old) = journal::Journal::open(
            path,
            boot.previous.unwrap_or(boot.generation),
            boot.previous,
        )?;
        let pipe = Arc::new(Pipe::new(journal.watermark()?));
        let p = pipe.clone();
        let worker = thread::Builder::new()
            .name("fmm-archive".into())
            .spawn(move || {
                let result =
                    std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| p.run(journal)))
                        .unwrap_or_else(|_| Err(anyhow::anyhow!("恢复存档线程异常")));
                p.dead.store(true, Release);
                if result.is_err() {
                    guard::task_dead("checkpoint");
                    p.signal();
                }
                result
            })?;
        PIPE.set(pipe)
            .map_err(|_| anyhow::anyhow!("恢复存档线程重复启动"))?;
        Ok((Self(Some(worker)), old))
    }
    /// Resolve stale-room tombstones from startup before admissions open.
    pub async fn finish_restore(&self) -> Result<()> {
        committed(PIPE.get().map_or(0, |p| p.issued.load(Acquire))).await
    }
    fn request_stop(&self) {
        if let Some(p) = PIPE.get() {
            let mut q = p.queue.lock().unwrap_or_else(|e| e.into_inner());
            q.stopping = true;
            p.wake.notify_one()
        }
    }
    pub async fn stop(mut self) -> Result<()> {
        self.request_stop();
        if let Some(worker) = self.0.take() {
            while !worker.is_finished() {
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
            worker
                .join()
                .map_err(|_| anyhow::anyhow!("恢复存档工作线程异常退出"))??;
        }
        Ok(())
    }
}
impl Drop for Worker {
    fn drop(&mut self) {
        if self.0.is_some() {
            self.request_stop()
        }
    }
}
pub fn enabled() -> bool {
    PIPE.get().is_some()
}
pub fn stalled() -> bool {
    PIPE.get()
        .is_some_and(|p| guard::ms().saturating_sub(p.heartbeat.load(Acquire)) >= 6000)
}
pub fn blocked() -> bool {
    PIPE.get().is_some_and(|p| {
        let start = p.inflight.load(Acquire);
        stalled()
            || p.failed.load(Acquire)
            || p.dead.load(Acquire)
            || start != 0 && guard::ms().saturating_sub(start) > 1800
    })
}
pub fn barrier(table: Option<u32>, snow: Option<u32>) -> u64 {
    let Some(p) = PIPE.get() else { return 0 };
    if p.issued.load(Acquire) == p.committed.load(Acquire) {
        return 0;
    }
    p.queue
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .barrier(table, snow)
}
// A periodic position sample can be superseded without stalling a 20 Hz
// game. Changes to the roster, phase, score or outcome always use put().
pub fn periodic(key: Slot, data: &impl Serialize) -> Result<u64> {
    let Some(p) = PIPE.get() else { return Ok(0) };
    p.submit(key, Some(rmp_serde::to_vec_named(data)?), false)
}
pub fn put(key: Slot, data: &impl Serialize) -> Result<u64> {
    let Some(p) = PIPE.get() else { return Ok(0) };
    p.submit(key, Some(rmp_serde::to_vec_named(data)?), true)
}
pub fn delete(key: Slot) -> Result<u64> {
    if let Some(p) = PIPE.get() {
        p.submit(key, None, true)
    } else {
        Ok(0)
    }
}
pub fn forget(key: Slot) {
    if delete(key).is_err() {
        guard::task_dead("archive.barrier")
    }
}
/// WebSocket writes have a separate (bounded) checkpoint grace period. A
/// temporarily busy journal does not establish that a TCP peer is slow.
pub fn durable(mark: u64) -> bool {
    mark == 0 || PIPE.get().is_none_or(|p| p.committed.load(Acquire) >= mark)
}
pub async fn committed(mark: u64) -> Result<()> {
    if mark == 0 {
        return Ok(());
    }
    let Some(p) = PIPE.get() else { return Ok(()) };
    if p.committed.load(Acquire) >= mark {
        return Ok(());
    }
    let _time = crate::metrics::Time::CheckpointWait.span();
    let mut rx = p.done.subscribe();
    tokio::time::timeout(Duration::from_millis(2500), rx.wait_for(|seq| *seq >= mark)).await??;
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn barriers_are_local_except_for_the_festival() {
        let mut q = Queue::default();
        q.require((3, 21), 7);
        q.require((5, 21), 9);
        q.require((0, 21), 11);
        assert_eq!(q.barrier(Some(21), None), 7);
        assert_eq!(q.barrier(None, Some(21)), 9);
        assert_eq!(q.barrier(Some(22), None), 0);
        q.require(CALENDAR, 12);
        q.require((2, 22), 14);
        assert_eq!(q.barrier(Some(21), None), 12);
        assert_eq!(q.barrier(None, Some(21)), 12);
        assert_eq!(q.barrier(Some(22), None), 14);
    }
    #[test]
    fn newest_version_and_deletion_win() -> Result<()> {
        let mut q = Queue::default();
        let key = (3, 123);
        q.add(key, Some(vec![2, 3, 4]))?;
        q.add((1, 102), Some(vec![0, 0]))?;
        q.add(key, Some(vec![4, 9]))?;
        assert_eq!(q.bytes, 4);
        assert_eq!(q.rows.len(), 2);
        assert_eq!(q.rows[&key].seq, 3);
        q.add(key, None)?;
        assert_eq!(q.bytes, 2);
        assert!(q.rows[&key].body.is_none());
        assert!(q.add(key, Some(vec![0; MAX_RECORD + 1])).is_err());
        Ok(())
    }
}
