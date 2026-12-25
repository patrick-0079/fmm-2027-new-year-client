//! The sole SQLite connection lives on an OS thread. Jobs admitted by the
//! hub remain ordered even when their WebSocket or HTTP future disappears.
mod queue;
use queue::{Class, Flow, Trust, age, clock};
#[cfg(test)]
mod tests;
use crate::{
    admin,
    catalog::{BADGES, Dress},
    db::{Accounts, Character, Database, Identity},
    diagnostics,
    metrics::{Count, Time},
};
use anyhow::{Result, anyhow, ensure};
use rusqlite::{OptionalExtension, params};
use std::{
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicI64, Ordering},
        mpsc::{self, Receiver, SyncSender},
    },
    thread,
    time::{Duration, Instant},
};
use tokio::sync::oneshot;

pub const CAPACITY: usize = 1024;
const BATCH: usize = 100;
const WINDOW: Duration = Duration::from_millis(1);
pub type Reply<T> = oneshot::Receiver<Result<T>>;

// The writer invalidates stale authorizations before handing off the new
// snapshot. It never needs a hub lock, even on a saturated disk.
#[derive(Clone)]
pub struct Fence(Arc<Vec<AtomicI64>>, Arc<Trust>);
impl Fence {
    fn new() -> Self {
        Self(
            Arc::new((0..=BADGES).map(|_| AtomicI64::new(0)).collect()),
            Arc::default(),
        )
    }
    fn publish(&self, users: &Accounts) {
        for (i, v) in self.0.iter().enumerate().skip(1) {
            let revision = users
                .by_id
                .get(&(i as u16))
                .filter(|a| a.enabled)
                .map_or(0, |a| a.id.revision);
            v.store(revision, Ordering::Release)
        }
    }
    pub fn uncertain(&self) -> bool {
        self.1.frozen()
    }
    pub fn blocked_ms(&self) -> u64 {
        self.1.blocked_ms()
    }
    pub fn valid(&self, id: Identity) -> bool {
        !self.uncertain() && self.confirmed(id)
    }
    // For retaining a live transport only. Never authorize a request with this.
    pub fn confirmed(&self, id: Identity) -> bool {
        self.0
            .get(id.id as usize)
            .is_some_and(|v| v.load(Ordering::Acquire) == id.revision)
    }
}

#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Discovery {
    pub id: u16,
    pub epoch: i64,
    pub category: String,
    pub item: String,
}

pub enum Change {
    Dress(Box<Dress>, i64),
    Name(String),
    Unlock(String, String),
}
#[derive(Copy, Clone)]
pub struct Stamp {
    pub user: Identity,
    pub epoch: i64,
    pub version: i64,
    pub boot: u64,
    pub connection: u64,
    pub seq: u32,
}
impl Stamp {
    fn ticket(self) -> String {
        format!("{:016x}-{}-{}", self.boot, self.connection, self.seq)
    }
}
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Receipt {
    Committed,
    InvalidName,
    Stale,
    Failed,
    Unknown,
}
struct Write {
    stamp: Stamp,
    change: Arc<Change>,
    done: oneshot::Sender<Receipt>,
    queued: Instant,
}
pub struct Operation {
    pub stamp: Stamp,
    pub change: Arc<Change>,
    pub queued: Instant,
    done: oneshot::Receiver<Receipt>,
    writer: Writer,
}
impl Operation {
    pub async fn resolve(mut self) -> (Self, Receipt) {
        let answer = match tokio::time::timeout(Duration::from_secs(3), &mut self.done).await {
            Ok(Ok(v)) if v != Receipt::Unknown => v,
            _ => {
                // Probe through the same FIFO *after* the initial write.
                // Never resubmit an operation just because its reply was late.
                Count::DbProbe.hit();
                let stamp = self.stamp;
                let probe = self.writer.call(move |s| s.probe(stamp));
                match probe {
                    Ok(rx) => match tokio::time::timeout(Duration::from_secs(6), rx).await {
                        Ok(Ok(Ok(answer))) => answer,
                        _ => Receipt::Unknown,
                    },
                    Err(_) => Receipt::Unknown,
                }
            }
        };
        Time::DbReceipt.record(self.queued.elapsed());
        (self, answer)
    }
}
type Work = Box<dyn FnOnce(&mut State) + Send>;
enum Task {
    Call(Work, Instant),
    Mutate(Write),
    Stop,
}
struct Shared {
    fence: Fence,
    snapshot: Mutex<Option<Accounts>>,
    flow: Flow,
    audit: AtomicBool,
    invalidate: AtomicBool,
    stopping: AtomicBool,
    worker: Mutex<Option<thread::JoinHandle<()>>>,
}
#[derive(Clone)]
pub struct Writer {
    tx: SyncSender<Task>,
    shared: Arc<Shared>,
}
struct State {
    db: Database,
    version: i64,
    shared: Arc<Shared>,
}
// Isolate engine availability faults from ordinary uniqueness and validation
// failures. An invalid nickname or an item-specific rollback must not pause
// unrelated reliable writes for everyone else.
fn engine_fault(flow: &Flow, e: &anyhow::Error) {
    use rusqlite::ffi::*;
    flow.failed.store(clock(), Ordering::Relaxed);
    if let Some(c) = e
        .downcast_ref::<rusqlite::Error>()
        .and_then(|e| e.sqlite_error())
        && matches!(
            c.extended_code & 255,
            SQLITE_BUSY
                | SQLITE_LOCKED
                | SQLITE_NOMEM
                | SQLITE_READONLY
                | SQLITE_IOERR
                | SQLITE_CORRUPT
                | SQLITE_FULL
                | SQLITE_CANTOPEN
                | SQLITE_PROTOCOL
                | SQLITE_NOTADB
        )
    {
        flow.pause_writes()
    }
}
fn version(db: &Database) -> Result<i64> {
    Ok(db.sql.query_row("PRAGMA data_version", [], |r| r.get(0))?)
}
impl Writer {
    pub fn start(db: Database) -> Result<(Self, Accounts, Fence)> {
        let v = version(&db)?;
        let users = db.accounts()?;
        let fence = Fence::new();
        fence.publish(&users);
        let shared = Arc::new(Shared {
            fence: fence.clone(),
            snapshot: Mutex::default(),
            flow: Flow::default(),
            audit: AtomicBool::new(false),
            invalidate: AtomicBool::new(false),
            stopping: AtomicBool::new(false),
            worker: Mutex::default(),
        });
        let (tx, rx) = mpsc::sync_channel(CAPACITY);
        let mut state = State {
            db,
            version: v,
            shared: shared.clone(),
        };
        let worker = thread::Builder::new()
            .name("fmm-sqlite".into())
            .spawn(move || state.run(rx))?;
        *shared.worker.lock().unwrap() = Some(worker);
        Ok((Self { tx, shared }, users, fence))
    }
    pub fn depth(&self) -> usize {
        self.shared.flow.queue.lock().unwrap().len()
    }
    pub fn uncertain(&self) -> bool {
        self.shared.fence.uncertain()
    }
    pub fn pressure(&self) -> u8 {
        self.shared.flow.tier()
    }
    // The independent sentry reads only atomics, even if SQLite is wedged.
    pub fn watch_state(&self) -> (bool, u64, u64) {
        let s = &self.shared;
        (
            s.stopping.load(Ordering::Acquire),
            s.flow.in_flight(),
            age(s.fence.1.started.load(Ordering::Acquire)),
        )
    }
    pub fn health(&self) -> serde_json::Value {
        let f = &self.shared.flow;
        serde_json::json!({"capacity":CAPACITY,"tailReserve":16,"writePause":f.suspended(),"queued":self.depth(),"tier":self.pressure(),"oldestMs":f.oldest(),"inFlightMs":f.in_flight(),
         "auditAgeMs":age(f.audited.load(Ordering::Relaxed)), "unverifiedMs":self.shared.fence.blocked_ms(),"verified":!self.uncertain(),
         "lastDoneMs":age(f.last_done.load(Ordering::Relaxed)),"lastErrorMs":age(f.failed.load(Ordering::Relaxed)),"stopped":self.shared.stopping.load(Ordering::Acquire)})
    }
    fn send(&self, class: Class, msg: Task) -> Result<()> {
        let shared = &self.shared;
        let mut q = shared.flow.queue.lock().unwrap();
        ensure!(!shared.stopping.load(Ordering::Acquire), "存档服务正在关闭");
        if !shared.flow.admit(&q, class) || self.tx.try_send(msg).is_err() {
            Count::DbRejected.hit();
            anyhow::bail!("存档队列繁忙，请稍后重试")
        }
        q.push_back(clock());
        Count::DbQueuePeak.peak(q.len());
        Ok(())
    }
    fn call<T: Send + 'static>(
        &self,
        f: impl FnOnce(&mut State) -> Result<T> + Send + 'static,
    ) -> Result<Reply<T>> {
        self.submit(Class::Critical, f)
    }
    fn submit<T: Send + 'static>(
        &self,
        class: Class,
        f: impl FnOnce(&mut State) -> Result<T> + Send + 'static,
    ) -> Result<Reply<T>> {
        let (tx, rx) = oneshot::channel();
        self.send(
            class,
            Task::Call(
                Box::new(move |s| {
                    let result = f(s);
                    if result.is_err() {
                        s.shared.flow.failed.store(clock(), Ordering::Relaxed)
                    }
                    let _ = tx.send(result);
                }),
                Instant::now(),
            ),
        )?;
        Ok(rx)
    }
    pub fn load(&self, id: Identity) -> Result<Reply<Character>> {
        self.submit(Class::Arrival, move |s| {
            ensure!(s.shared.fence.valid(id), "角色权限已变更");
            let _span = Time::DbLoad.span();
            s.db.enter(id.id)
                .inspect_err(|e| engine_fault(&s.shared.flow, e))
        })
    }
    pub fn admin(&self, op: admin::Operation) -> Result<Reply<()>> {
        self.call(move |s| {
            let affected = op.target(&s.db)?;
            op.apply(&mut s.db)?;
            if let Some(id) = affected {
                s.shared.fence.0[id as usize].store(0, Ordering::Release)
            }
            s.read_accounts()
        })
    }
    pub fn refresh(&self) -> Option<Accounts> {
        self.shared.snapshot.lock().unwrap().take()
    }
    pub fn audit(&self) {
        if self.shared.audit.swap(true, Ordering::AcqRel) {
            return;
        }
        self.shared
            .fence
            .1
            .started
            .store(clock(), Ordering::Release);
        if self
            .call(|s| {
                let result = match version(&s.db) {
                    Ok(v)
                        if v == s.version
                            && !s.shared.invalidate.load(Ordering::Acquire)
                            && !s.shared.fence.uncertain() =>
                    {
                        Ok(())
                    }
                    _ => s.read_accounts(),
                };
                s.shared.fence.1.started.store(0, Ordering::Release);
                if result.is_ok() {
                    s.shared.flow.audited.store(clock(), Ordering::Release);
                    s.shared.fence.1.resume();
                }
                s.shared.audit.store(false, Ordering::Release);
                result
            })
            .is_err()
        {
            self.shared.invalidate.store(true, Ordering::Release);
            self.shared.fence.1.block();
            self.shared.fence.1.started.store(0, Ordering::Release);
            self.shared.audit.store(false, Ordering::Release);
            diagnostics::limited("store.audit", || serde_json::json!({"queue":self.depth()}));
        }
    }
    pub fn save(&self, stamp: Stamp, change: Change) -> Result<Operation> {
        let queued = Instant::now();
        let change = Arc::new(change);
        let (tx, done) = oneshot::channel();
        let class = if matches!(change.as_ref(), Change::Unlock(..)) {
            Class::Reliable
        } else {
            Class::Cosmetic
        };
        self.send(
            class,
            Task::Mutate(Write {
                stamp,
                change: change.clone(),
                done: tx,
                queued,
            }),
        )?;
        Ok(Operation {
            stamp,
            change,
            done,
            queued,
            writer: self.clone(),
        })
    }
    pub fn persist(&self, items: Vec<Discovery>) -> Result<Reply<usize>> {
        self.submit(Class::Discovery, move |s| {
            s.persist(&items)
                .inspect_err(|e| engine_fault(&s.shared.flow, e))
        })
    }
    pub async fn stop(self) -> Result<()> {
        {
            let _barrier = self.shared.flow.queue.lock().unwrap();
            self.shared.stopping.store(true, Ordering::Release);
        }
        let Some(worker) = self.shared.worker.lock().unwrap().take() else {
            return Ok(());
        };
        loop {
            match self.tx.try_send(Task::Stop) {
                Ok(()) => break,
                Err(mpsc::TrySendError::Full(_)) => {
                    tokio::time::sleep(Duration::from_millis(10)).await
                }
                Err(mpsc::TrySendError::Disconnected(_)) => return Err(anyhow!("存档线程已退出")),
            }
        }
        while !worker.is_finished() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        worker.join().map_err(|_| anyhow!("存档线程异常退出"))
    }
}

impl Drop for State {
    fn drop(&mut self) {
        self.shared.stopping.store(true, Ordering::Release);
        self.shared.fence.publish(&Accounts::default());
        if thread::panicking() {
            diagnostics::event("error", "store.stopped", serde_json::json!({}));
        }
    }
}

impl State {
    fn read_accounts(&mut self) -> Result<()> {
        let users = (|| -> Result<Accounts> {
            let v = version(&self.db)?;
            let accounts = self.db.accounts()?;
            ensure!(version(&self.db)? == v, "读取权限时数据库发生变化");
            self.version = v;
            Ok(accounts)
        })();
        if let Err(e) = &users {
            diagnostics::storage("refresh", None, e);
            self.version = -1;
        }
        let mut snapshot = self.shared.snapshot.lock().unwrap();
        if let Ok(users) = users {
            self.shared.fence.publish(&users);
            self.shared.invalidate.store(false, Ordering::Release);
            *snapshot = Some(users);
            Ok(())
        } else {
            self.shared.fence.1.block();
            self.shared.invalidate.store(true, Ordering::Release);
            self.shared.flow.failed.store(clock(), Ordering::Relaxed);
            anyhow::bail!("无法刷新服务器权限")
        }
    }
    fn run(&mut self, rx: Receiver<Task>) {
        let mut carry = None;
        while let Some(next) = carry.take().or_else(|| rx.recv().ok()) {
            if matches!(next, Task::Stop) {
                break;
            }
            self.shared.flow.start();
            match next {
                Task::Call(f, start) => {
                    Time::DbBatchWait.record(start.elapsed());
                    f(self)
                }
                Task::Mutate(w) => {
                    let deadline = w.queued + WINDOW;
                    let mut batch = vec![w];
                    // Do not pass reads, admin operations, a fence or shutdown.
                    while batch.len() < BATCH {
                        let msg = if let Some(d) = deadline.checked_duration_since(Instant::now()) {
                            rx.recv_timeout(d).ok()
                        } else {
                            rx.try_recv().ok()
                        };
                        match msg {
                            Some(Task::Mutate(w)) => {
                                self.shared.flow.start();
                                batch.push(w)
                            }
                            other => {
                                carry = other;
                                break;
                            }
                        }
                    }
                    for w in &batch {
                        Time::DbBatchWait.record(w.queued.elapsed());
                    }
                    let replies = self.commit(&batch).unwrap_or_else(|e| {
                        engine_fault(&self.shared.flow, &e);
                        Count::DbErrors.hit();
                        diagnostics::storage("rollback", None, &e);
                        // COMMIT can fail with an indeterminate result. Reconcile
                        // against the ticket, including a batch already applied.
                        batch
                            .iter()
                            .map(|w| self.probe(w.stamp).unwrap_or(Receipt::Unknown))
                            .collect()
                    });
                    for (w, reply) in batch.into_iter().zip(replies) {
                        let _ = w.done.send(reply);
                    }
                }
                Task::Stop => unreachable!(),
            }
            self.shared.flow.done();
        }
    }
    fn probe(&self, stamp: Stamp) -> Result<Receipt> {
        ensure!(self.db.sql.is_autocommit(), "存档事务仍未结束");
        let row: Option<(i64, i64, String)> = self
            .db
            .sql
            .prepare_cached("SELECT epoch,version,ticket FROM profile_revisions WHERE player=?")?
            .query_row([stamp.user.id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .optional()?;
        Ok(match row {
            Some((e, v, t))
                if e == stamp.epoch && v == stamp.version + 1 && t == stamp.ticket() =>
            {
                Receipt::Committed
            }
            Some((e, v, _)) if e == stamp.epoch && v == stamp.version => Receipt::Failed,
            _ => Receipt::Stale,
        })
    }
    fn commit(&self, batch: &[Write]) -> Result<Vec<Receipt>> {
        let handling = Time::DbTransaction.span();
        let tx = self.db.sql.unchecked_transaction()?;
        let mut out = Vec::with_capacity(batch.len());
        for w in batch {
            let s = w.stamp;
            let id = s.user.id;
            tx.execute_batch("SAVEPOINT game_op")?;
            let claimed = tx
                .prepare_cached(
                    "UPDATE profile_revisions SET version=version+1,ticket=?1
              WHERE player=?2 AND epoch=?3 AND version=?4 AND EXISTS
              (SELECT 1 FROM accounts WHERE id=?2 AND revision=?5 AND enabled=1)",
                )?
                .execute(params![s.ticket(), id, s.epoch, s.version, s.user.revision])?;
            let applied = if claimed == 0 {
                let duplicate=tx.prepare_cached(
                    "SELECT 1 FROM profile_revisions WHERE player=? AND epoch=? AND version=? AND ticket=?")?
                    .exists(params![id,s.epoch,s.version+1,s.ticket()])?;
                if duplicate {
                    Receipt::Committed
                } else {
                    Receipt::Stale
                }
            } else {
                let result = match &*w.change {
                    Change::Dress(d, at) => self.db.dress(id, d, *at),
                    Change::Name(n) => self.db.rename(id, n),
                    Change::Unlock(category, item) => self.db.find(id, category, item),
                };
                match result {
                    Ok(()) => Receipt::Committed,
                    Err(e) => {
                        // RAISE(ROLLBACK), disk full and I/O errors may have
                        // rolled back the outer transaction. Never continue in
                        // autocommit mode or release a speculative success.
                        ensure!(!tx.is_autocommit(), "save transaction aborted");
                        tx.execute_batch("ROLLBACK TO game_op")?;
                        if matches!(&*w.change, Change::Name(_)) && !e.is::<rusqlite::Error>() {
                            Receipt::InvalidName
                        } else {
                            Count::DbErrors.hit();
                            engine_fault(&self.shared.flow, &e);
                            diagnostics::storage("operation", Some(id), &e);
                            Receipt::Failed
                        }
                    }
                }
            };
            tx.execute_batch("RELEASE game_op")?;
            out.push(applied)
        }
        drop(handling);
        let _commit = Time::DbCommit.span();
        tx.commit()?;
        Count::DbBatches.hit();
        Ok(out)
    }
    // Items are tied to a particular character epoch, never to the socket.
    // Replaying an already committed batch cannot create a second reward.
    fn persist(&self, batch: &[Discovery]) -> Result<usize> {
        #[cfg(test)]
        tests::checkpoint("before");
        let handling = Time::DbTransaction.span();
        let tx = self.db.sql.unchecked_transaction()?;
        let mut saved = 0;
        {
            let mut q = tx.prepare_cached(
                "INSERT OR IGNORE INTO finds(player,category,item)
                SELECT player,?3,?4 FROM profile_revisions WHERE player=?1 AND epoch=?2",
            )?;
            for d in batch {
                let n = q.execute(params![d.id, d.epoch, d.category, d.item])?;
                if n == 0 {
                    let current = tx
                        .prepare_cached(
                            "SELECT 1 FROM profile_revisions WHERE player=? AND epoch=?",
                        )?
                        .exists(params![d.id, d.epoch])?;
                    if current {
                        // A dropped write must not masquerade as an idempotent retry.
                        ensure!(
                            tx.prepare_cached(
                                "SELECT 1 FROM finds WHERE player=? AND category=? AND item=?"
                            )?
                            .exists(params![d.id, d.category, d.item])?,
                            "收集记录未写入"
                        );
                    } else {
                        Count::DirtyStale.hit();
                    }
                }
                saved += n;
                #[cfg(test)]
                tests::checkpoint("during");
                ensure!(!tx.is_autocommit(), "collection transaction aborted");
            }
        }
        drop(handling);
        let _commit = Time::DbCommit.span();
        tx.commit()?;
        #[cfg(test)]
        tests::checkpoint("after");
        Count::DbBatches.hit();
        Count::FindUpdates.add(saved as u64);
        Ok(saved)
    }
}
