//! Fixed cardinality process metrics. No per-user, token or frame fields.
//! Only the periodic reporter allocates JSON or writes to the log channel.
use serde_json::{Value, json};
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use std::time::{Duration, Instant};

// Exact microseconds to 16 us and 16 subdivisions per power of two thereafter.
// The last bin is deliberately saturating. Keep max separately, including stalls.
const BINS: usize = 400;
fn bucket(us: u64) -> usize {
    if us < 16 {
        return us as usize;
    }
    let shift = us.ilog2() as usize - 4;
    (shift * 16 + (us >> shift) as usize).min(BINS - 1)
}
fn upper(i: usize) -> u64 {
    if i < 16 {
        return i as u64;
    }
    let shift = i / 16 - 1;
    (((i % 16 + 17) as u64) << shift) - 1
}
struct Histogram {
    bins: [AtomicU64; BINS],
    max: AtomicU64,
}
impl Histogram {
    const fn new() -> Self {
        Self {
            bins: [const { AtomicU64::new(0) }; BINS],
            max: AtomicU64::new(0),
        }
    }
    fn record(&self, d: Duration) {
        let us = d.as_nanos().div_ceil(1000).min(u64::MAX as u128) as u64;
        self.max.fetch_max(us, Relaxed);
        self.bins[bucket(us)].fetch_add(1, Relaxed);
    }
    fn take(&self, full: bool) -> Option<Value> {
        let mut total = 0;
        let mut pairs = Vec::new();
        for (i, b) in self.bins.iter().enumerate() {
            if b.load(Relaxed) == 0 {
                continue;
            }
            let n = b.swap(0, Relaxed);
            total += n;
            pairs.push((upper(i), n));
        }
        if total == 0 {
            return None;
        }
        let max = self.max.swap(0, Relaxed);
        let pct = |p: u64| {
            let goal = (total * p).div_ceil(100);
            let mut seen = 0;
            for &(v, n) in &pairs {
                seen += n;
                if seen >= goal {
                    return v;
                }
            }
            max
        };
        let mut v = json!({"n":total,"p50":pct(50),"p95":pct(95),"p99":pct(99),"max":max});
        if full {
            v["bins"] = json!(pairs)
        }
        Some(v)
    }
}
macro_rules! timings {
    ($($name:ident),*)=>{
        #[derive(Clone,Copy)]
        pub enum Time { $($name),* }
        const TIMINGS:&[&str]=&[$(stringify!($name)),*];
        static HISTOGRAMS:[Histogram;TIMINGS.len()]=[const {Histogram::new()};TIMINGS.len()];
    };
}
timings!(
    WorldLate,
    WorldRun,
    SnowLate,
    SnowRun,
    ArtLate,
    ArtRun,
    LoginWait,
    LoginHeld,
    SessionWait,
    SessionHeld,
    MessageWait,
    MessageHeld,
    SaveWait,
    SaveHeld,
    WorldWait,
    WorldHeld,
    SnowWait,
    SnowHeld,
    ArtWait,
    ArtHeld,
    LoginRun,
    LoginQueue,
    LoginCompute,
    DbLoad,
    DbBatchWait,
    DbTransaction,
    DbCommit,
    DbReceipt,
    SendWait,
    RoundTrip,
    Broadcast,
    TableBroadcast,
    DirectoryEncode,
    ActorWait,
    ActorHeld,
    ActorBarrier,
    ActorQueue,
    ActorRun,
    SnowRoom,
    Directory,
    TableTick,
    ArtEncode,
    BlockEncode,
    CheckpointWrite,
    CheckpointWait,
    MahjongOrder,
    DoudizhuOrder,
    PropertyOrder,
    SnowOrder
);
impl Time {
    #[inline]
    pub fn record(self, d: Duration) {
        HISTOGRAMS[self as usize].record(d);
    }
    #[inline]
    pub fn span(self) -> Span {
        Span(self, Instant::now())
    }
}
pub struct Span(Time, Instant);
impl Drop for Span {
    fn drop(&mut self) {
        self.0.record(self.1.elapsed())
    }
}
macro_rules! counts {
    ($($name:ident),*)=>{
        #[derive(Clone,Copy)]
        pub enum Count { $($name),* }
        const COUNTS:&[&str]=&[$(stringify!($name)),*];
        static COUNTERS:[AtomicU64;COUNTS.len()]=[const {AtomicU64::new(0)};COUNTS.len()];
    }
}
counts!(
    WorldSkipped,
    WorldLatePeriod,
    WorldOverrun,
    SnowSkipped,
    SnowLatePeriod,
    SnowOverrun,
    ArtSkipped,
    ArtLatePeriod,
    ArtOverrun,
    Inbound,
    Outbound,
    Messages,
    Frames,
    SendQueuePeak,
    SendBytesPeak,
    SlowWrites,
    SendOverflow,
    OrderlyClose,
    UnexpectedClose,
    Logins,
    DbBatches,
    DbProbe,
    DbRejected,
    DbErrors,
    DirtyRetries,
    DirtyStale,
    DirtyRejected,
    Launches,
    TownSnowballs,
    DbQueuePeak,
    DressUpdates,
    FindUpdates,
    RenameUpdates,
    DirectoryBuild,
    PublicEncode,
    ArtBuild,
    PublicHits,
    ArtHits,
    DirectoryHits,
    DirectoryReuse,
    RowHits,
    RowBuild,
    CacheEvicted,
    ActorQueuePeak,
    ActorJobs,
    ActorRejected,
    ActorStale,
    SnapshotBytes,
    SnapshotPeers,
    PackedFrames,
    PackedAnchors,
    PackedInput,
    PackedOutput,
    WsResume,
    WsFrozen,
    WsRebaseline,
    ArchiveQueued,
    ArchiveWritten,
    ArchiveRestored,
    ArchiveFailure,
    RoomEviction,
    RejectedAdmission,
    AuthHold,
    ProtectionShift
);
impl Count {
    pub fn add(self, n: u64) {
        COUNTERS[self as usize].fetch_add(n, Relaxed);
    }
    pub fn hit(self) {
        self.add(1)
    }
    pub fn peak(self, n: usize) {
        COUNTERS[self as usize].fetch_max(n as u64, Relaxed);
    }
}
#[derive(Clone, Copy)]
pub enum Loop {
    World,
    Snow,
    Art,
}
impl Loop {
    pub fn period(self) -> Duration {
        Duration::from_millis(match self {
            Self::World => 100,
            Self::Snow => 50,
            Self::Art => 8,
        })
    }
    fn tags(self) -> (Time, Time, Count, Count, Count) {
        use Count::*;
        use Time::*;
        match self {
            Self::World => (
                WorldLate,
                WorldRun,
                WorldSkipped,
                WorldLatePeriod,
                WorldOverrun,
            ),
            Self::Snow => (SnowLate, SnowRun, SnowSkipped, SnowLatePeriod, SnowOverrun),
            Self::Art => (ArtLate, ArtRun, ArtSkipped, ArtLatePeriod, ArtOverrun),
        }
    }
    pub fn start(self, planned: tokio::time::Instant) -> Execution {
        let late = planned.elapsed();
        let period = self.period();
        let (lag, _, skipped, missed, _) = self.tags();
        lag.record(late);
        if late >= period {
            missed.hit();
            skipped.add((late.as_nanos() / period.as_nanos()) as u64);
        }
        Execution(self, Instant::now())
    }
}
pub struct Execution(Loop, Instant);
impl Drop for Execution {
    fn drop(&mut self) {
        crate::reliability::beat(self.0);
        let d = self.1.elapsed();
        let (_, run, _, _, overrun) = self.0.tags();
        run.record(d);
        if d >= self.0.period() {
            overrun.hit()
        }
    }
}
// The watchdog is the sole consumer. The live console, minute report and
// incident snapshots all read the same sample, never race a swap-to-zero.
pub fn take(gauges: Value, window: Duration) -> Value {
    let mut us = serde_json::Map::new();
    for (name, h) in TIMINGS.iter().zip(&HISTOGRAMS) {
        if let Some(values) = h.take(true) {
            us.insert(name.to_string(), values);
        }
    }
    let mut counts = serde_json::Map::new();
    for (name, c) in COUNTS.iter().zip(&COUNTERS) {
        counts.insert(name.to_string(), json!(c.swap(0, Relaxed)));
    }
    json!({"ms":window.as_millis() as u64,"gauges":gauges,"us":us,"count":counts})
}

#[derive(Default)]
pub struct Window {
    ms: u64,
    counters: std::collections::BTreeMap<String, u64>,
    hist: std::collections::BTreeMap<String, (u64, std::collections::BTreeMap<u64, u64>)>,
}
impl Window {
    pub fn merge(&mut self, sample: &Value) {
        self.ms += sample["ms"].as_u64().unwrap_or_default();
        if let Some(counts) = sample["count"].as_object() {
            for (k, v) in counts {
                let v = v.as_u64().unwrap_or_default();
                let n = self.counters.entry(k.clone()).or_default();
                if k.ends_with("Peak") {
                    *n = (*n).max(v)
                } else {
                    *n += v
                }
            }
        }
        if let Some(times) = sample["us"].as_object() {
            for (k, v) in times {
                let (peak, bins) = self.hist.entry(k.clone()).or_default();
                *peak = (*peak).max(v["max"].as_u64().unwrap_or_default());
                if let Some(points) = v["bins"].as_array() {
                    for p in points {
                        if let (Some(x), Some(n)) = (p[0].as_u64(), p[1].as_u64()) {
                            *bins.entry(x).or_default() += n
                        }
                    }
                }
            }
        }
    }
    pub fn summary(&self, gauges: &Value) -> Value {
        let mut us = json!({});
        for (name, (max, bins)) in &self.hist {
            let n: u64 = bins.values().sum();
            let pct = |p: u64| {
                let goal = (n * p).div_ceil(100);
                let mut seen = 0;
                for (&upper, &freq) in bins {
                    seen += freq;
                    if seen >= goal {
                        return upper;
                    }
                }
                *max
            };
            us[name] = json!({"n":n,"p50":pct(50),"p95":pct(95),"p99":pct(99),"max":max});
        }
        json!({"ms":self.ms,"count":self.counters,"us":us,"gauges":gauges})
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn summary_merges_counts_not_percentiles() {
        let mut w = Window::default();
        for (n, m) in [(10, 900), (990, 8)] {
            w.merge(&json!({"ms":1000,"count":{"SendBytesPeak":m,"Frames":n},"us":{"SendWait":{"max":m,"bins":[[m,n]]}}}));
        }
        let s = w.summary(&Value::Null);
        assert_eq!(s["us"]["SendWait"]["p99"], 8);
        assert_eq!(s["us"]["SendWait"]["max"], 900);
        assert_eq!(s["count"]["Frames"], 1000);
        assert_eq!(s["count"]["SendBytesPeak"], 900);
    }
    #[test]
    fn bounded_histograms_preserve_counts_and_quantiles() {
        for us in (0..=200_000).chain([1_000_000, 10_000_000]) {
            let u = upper(bucket(us));
            assert!(u >= us && u - us <= us / 16);
        }
        let h = Histogram::new();
        for v in 1..=100 {
            h.record(Duration::from_micros(v))
        }
        let s = h.take(true).unwrap();
        assert_eq!(s["n"], 100);
        assert_eq!(s["max"], 100);
        assert_eq!(s["p99"], 99);
        assert!(h.take(true).is_none());
    }
}
