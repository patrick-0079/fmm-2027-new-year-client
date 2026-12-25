//! Private, bounded game log. Accept only server-owned fields, never request
//! text, peer addresses, auth material, nicknames or SQLite error strings.
use serde_json::{Value, json};
use std::{
    collections::BTreeMap,
    env,
    fs::{self, File, OpenOptions},
    io::{self, Write},
    os::unix::fs::{OpenOptionsExt, PermissionsExt},
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex, OnceLock,
        atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering},
        mpsc::{RecvTimeoutError, SyncSender, sync_channel},
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

const BYTES: u64 = 8 * 1024 * 1024;
const HISTORY: usize = 5;
const WINDOW: Duration = Duration::from_secs(10);

const NORMAL: usize = 512;
const RESERVED: usize = 128;
const DAY: u64 = 86400;
static SINK: OnceLock<SyncSender<Value>> = OnceLock::new();
static QUEUED: AtomicUsize = AtomicUsize::new(0);
static MISSED: AtomicU64 = AtomicU64::new(0);
static LOST: AtomicU64 = AtomicU64::new(0);
static PROGRESS: AtomicU64 = AtomicU64::new(0);
static ERROR: AtomicBool = AtomicBool::new(false);
static FAILED: AtomicU64 = AtomicU64::new(0);
static RESTARTS: AtomicU64 = AtomicU64::new(0);
static SEQ: AtomicU64 = AtomicU64::new(0);
static FALLBACK: AtomicU64 = AtomicU64::new(0);
static LIMITED: Mutex<BTreeMap<&'static str, (Instant, u32)>> = Mutex::new(BTreeMap::new());
pub fn health() -> Value {
    let last = PROGRESS.load(Ordering::Acquire);
    json!({"depth":QUEUED.load(Ordering::Relaxed),"dropped":LOST.load(Ordering::Relaxed),"errors":FAILED.load(Ordering::Relaxed),
   "restarts":RESTARTS.load(Ordering::Relaxed),"fallback":ERROR.load(Ordering::Acquire),
   "ageMs":if last==0{None}else{Some(crate::reliability::ms().saturating_sub(last))}})
}
pub struct Guard(Arc<AtomicBool>, Option<JoinHandle<()>>);
impl Drop for Guard {
    fn drop(&mut self) {
        self.0.store(true, Ordering::Release);
        if let Some(worker) = self.1.take() {
            let begin = Instant::now();
            while !worker.is_finished() && begin.elapsed() < Duration::from_secs(2) {
                thread::sleep(Duration::from_millis(10))
            }
            if worker.is_finished() {
                let _ = worker.join();
            } else {
                fallback("shutdown-timeout")
            }
        }
    }
}
fn fallback(msg: &'static str) {
    let epoch = crate::reliability::ms() / 5000 + 1;
    if FALLBACK.swap(epoch, Ordering::Relaxed) != epoch {
        // Never send even a sanitized payload to the system journal.
        let _ = writeln!(io::stderr(), "fmm: private log {msg}");
    }
}
struct Writer {
    dir: PathBuf,
    current: Option<(File, u64)>,
    max: u64,
}
impl Writer {
    fn path(&self, i: usize) -> PathBuf {
        if i == 0 {
            self.dir.join("events.jsonl")
        } else {
            self.dir.join(format!("events.jsonl.{i}"))
        }
    }
    fn open(&mut self) -> io::Result<()> {
        fs::create_dir_all(&self.dir)?;
        if self.dir.is_symlink() {
            return Err(io::Error::other("log directory is a link"));
        }
        fs::set_permissions(&self.dir, fs::Permissions::from_mode(0o700))?;
        let path = self.path(0);
        if path.is_symlink() {
            return Err(io::Error::other("log is a link"));
        }
        let file = OpenOptions::new()
            .create(true)
            .append(true)
            .custom_flags(libc::O_NOFOLLOW)
            .mode(0o600)
            .open(path)?;
        file.set_permissions(fs::Permissions::from_mode(0o600))?;
        let len = file.metadata()?.len();
        self.current = Some((file, len));
        Ok(())
    }
    fn write(&mut self, line: &[u8]) -> io::Result<()> {
        if self.current.is_none() {
            self.open()?
        }
        if self
            .current
            .as_ref()
            .is_some_and(|(_, len)| *len + line.len() as u64 > self.max)
        {
            self.current = None;
            for i in (1..=HISTORY).rev() {
                match fs::rename(self.path(i - 1), self.path(i)) {
                    Err(e) if e.kind() == io::ErrorKind::NotFound => {}
                    r => r?,
                }
            }
            self.open()?;
        }
        let (file, len) = self.current.as_mut().unwrap();
        file.write_all(line)?;
        *len += line.len() as u64;
        Ok(())
    }
}
// Daily, role-specific archives are in addition to the small compatibility
// stream used by the local CLI. A hard global size cap takes precedence over age.
struct Files {
    hot: Writer,
    day: u64,
    next_check: Instant,
    bytes: u64,
    budget: u64,
    low: bool,
}
fn archive(kind: &str, severity: &str) -> (&'static str, u64) {
    match (kind, severity) {
        ("incident" | "security" | "audit" | "recovery", _) | (_, "CRITICAL" | "AUDIT") => {
            ("protected", 30)
        }
        ("metrics", _) => ("metrics", 14),
        (_, "DEBUG" | "TRACE") => ("debug", 1),
        _ => ("game", 7),
    }
}
fn seconds() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
impl Files {
    fn new(dir: PathBuf, budget: u64) -> Self {
        Self {
            hot: Writer {
                dir,
                current: None,
                max: BYTES.min(budget / 24),
            },
            day: 0,
            next_check: Instant::now(),
            bytes: budget,
            budget,
            low: false,
        }
    }
    fn rotate(&mut self, now: u64) -> io::Result<()> {
        let dir = &self.hot.dir;
        let free = crate::reliability::disk_free(dir);
        self.low = free.is_some_and(|v| v < 128 * 1024 * 1024);
        let max_archive = self
            .budget
            .saturating_sub(self.hot.max * (HISTORY as u64 + 1));
        let target = if self.low {
            max_archive / 8
        } else {
            max_archive.saturating_sub(self.hot.max)
        };
        let mut total = 0;
        let mut kept = vec![];
        let day = now / DAY;
        for entry in fs::read_dir(dir)? {
            let e = entry?;
            if !e.file_type()?.is_file() {
                continue;
            }
            let name = e.file_name().to_string_lossy().into_owned();
            let meta = e.metadata()?;
            let stamp = meta
                .modified()?
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs();
            if name == "events.jsonl"
                || name
                    .strip_prefix("events.jsonl.")
                    .is_some_and(|n| n.parse::<usize>().is_ok_and(|v| v <= HISTORY))
            {
                if stamp / DAY < day {
                    fs::remove_file(e.path())?
                }
                continue;
            }
            let Some((kind, date)) = name.strip_suffix(".jsonl").and_then(|s| s.split_once('-'))
            else {
                continue;
            };
            let (day_part, part) = date.split_once('-').unwrap_or((date, "0"));
            let (Ok(created), Ok(chunk)) = (day_part.parse::<u64>(), part.parse::<u64>()) else {
                continue;
            };
            let days = match kind {
                "protected" => 30,
                "metrics" => 14,
                "game" => 7,
                "debug" => 1,
                _ => continue,
            };
            if created.saturating_add(days) <= day {
                fs::remove_file(e.path())?;
                continue;
            }
            total += meta.len();
            kept.push((
                kind == "protected",
                created,
                if chunk == 0 { u64::MAX } else { chunk },
                e.path(),
                meta.len(),
            ));
        }
        kept.sort();
        for (_, _, _, file, size) in kept {
            if total <= target {
                break;
            }
            fs::remove_file(file)?;
            total = total.saturating_sub(size);
        }
        self.day = day;
        self.bytes = total;
        self.next_check = Instant::now() + Duration::from_secs(60);
        Ok(())
    }
    fn append(&mut self, item: &Value) -> io::Result<()> {
        let now = seconds();
        if self.day != now / DAY
            || Instant::now() >= self.next_check
            || self.bytes >= self.budget - self.hot.max * (HISTORY as u64 + 1)
        {
            // Close the old inode before purging the hot stream at a UTC day change.
            self.hot.current = None;
            if !self.hot.dir.exists() {
                self.hot.open()?
            }
            if self.hot.dir.is_symlink() {
                return Err(io::Error::other("log link"));
            }
            self.rotate(now)?;
        }
        let (group, _) = archive(
            item["category"].as_str().unwrap_or_default(),
            item["severity"].as_str().unwrap_or_default(),
        );
        if self.low && group != "protected" {
            return Err(io::Error::other("disk low"));
        }
        let mut line = serde_json::to_vec(item)?;
        line.push(b'\n');
        if line.len() > 512 * 1024 {
            return Err(io::Error::other("large log event"));
        }
        self.hot.write(&line)?;
        if self.low {
            return Ok(());
        }
        let file = self.hot.dir.join(format!("{group}-{}.jsonl", now / DAY));
        // Bound each daily fragment. Purging an old fragment must never erase a
        // whole busy day's category or a live file descriptor.
        if file
            .symlink_metadata()
            .is_ok_and(|m| m.is_file() && m.len() + line.len() as u64 > self.hot.max)
        {
            let chunk = self
                .hot
                .dir
                .join(format!("{group}-{}-{}.jsonl", now / DAY, crate::now()));
            if !chunk.exists() {
                fs::rename(&file, &chunk)?
            }
        }
        let mut out = OpenOptions::new()
            .create(true)
            .append(true)
            .mode(0o600)
            .custom_flags(libc::O_NOFOLLOW)
            .open(file)?;
        out.write_all(&line)?;
        self.bytes += line.len() as u64;
        Ok(())
    }
    fn save(&mut self, item: Value) {
        if self.append(&item).is_err() {
            self.hot.current = None;
            FAILED.fetch_add(1, Ordering::Relaxed);
            ERROR.store(true, Ordering::Release);
            fallback("unavailable");
            self.next_check = Instant::now() + Duration::from_secs(1);
        } else if ERROR.swap(false, Ordering::AcqRel) {
            let _ = self.append(&record(
                "info",
                "log.recovered",
                json!({"errors":FAILED.load(Ordering::Relaxed)}),
            ));
        }
    }
}
fn category(name: &str, level: &str) -> &'static str {
    match name.split('.').next().unwrap_or_default() {
        "account" | "operator" => "audit",
        "login" | "auth" | "http" | "tls" => "security",
        "store" | "storage" | "progress" | "backup" => "storage",
        "guard" | "quota" | "limit" => "limit",
        "restore" | "archive" | "safety" => "recovery",
        "fault" | "runtime" | "log" => "incident",
        _ if name == "service.metrics" || name == "service.health" => "metrics",
        _ if name == "ws.denied" => "security",
        _ if level == "critical" || level == "error" => "incident",
        _ => "game",
    }
}
fn record(level: &'static str, name: &'static str, fields: Value) -> Value {
    let cat = category(name, level);
    let severity = if cat == "audit" {
        "AUDIT".to_owned()
    } else {
        level.to_ascii_uppercase()
    };
    let ts = crate::now();
    json!({"ts":ts,"pid":std::process::id(),"level":level,"severity":severity,
  "category":cat,"event":name,"id":format!("{:x}-{:x}-{:x}",ts,std::process::id(),SEQ.fetch_add(1,Ordering::Relaxed)),
  "version":crate::reliability::VERSION,"data":fields})
}
pub fn start(path: &Path) -> io::Result<Guard> {
    let dir = env::var_os("FMM_LOG_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| path.with_file_name("logs"))
        .join("game");
    let budget = crate::reliability::settings().max_logs_mib as u64 * 1024 * 1024;
    let (tx, rx) = sync_channel::<Value>(NORMAL + RESERVED);
    let flag = Arc::new(AtomicBool::new(false));
    let stop = flag.clone();
    let worker = thread::Builder::new()
        .name("game-log".into())
        .spawn(move || {
            let mut writer = Files::new(dir.clone(), budget);
            loop {
                PROGRESS.store(crate::reliability::ms(), Ordering::Release);
                match rx.recv_timeout(Duration::from_millis(100)) {
                    Ok(item) => {
                        QUEUED.fetch_sub(1, Ordering::AcqRel);
                        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                            writer.save(item);
                            let n = MISSED.swap(0, Ordering::Relaxed);
                            if n != 0 {
                                writer.save(record("warn", "log.overflow", json!({"lost":n})))
                            }
                        }));
                        if result.is_err() {
                            RESTARTS.fetch_add(1, Ordering::Relaxed);
                            ERROR.store(true, Ordering::Release);
                            fallback("writer restart");
                            writer = Files::new(dir.clone(), budget);
                        }
                    }
                    Err(RecvTimeoutError::Timeout) if !stop.load(Ordering::Acquire) => {}
                    _ => break,
                }
                if stop.load(Ordering::Acquire) && QUEUED.load(Ordering::Acquire) == 0 {
                    break;
                }
            }
        })?;
    SINK.set(tx)
        .map_err(|_| io::Error::other("log already started"))?;
    Ok(Guard(flag, Some(worker)))
}
fn reserve(used: &AtomicUsize, critical: bool) -> bool {
    let max = if critical { NORMAL + RESERVED } else { NORMAL };
    used.fetch_update(Ordering::AcqRel, Ordering::Acquire, |n| {
        (n < max).then_some(n + 1)
    })
    .is_ok()
}
pub fn event(level: &'static str, name: &'static str, fields: Value) {
    let Some(tx) = SINK.get() else { return };
    let critical = matches!(level, "critical" | "error" | "audit")
        || matches!(category(name, level), "audit" | "recovery")
        || matches!(name, "service.stopped" | "guard.changed" | "service.ready");
    if reserve(&QUEUED, critical) {
        if tx.try_send(record(level, name, fields)).is_ok() {
            return;
        }
        QUEUED.fetch_sub(1, Ordering::AcqRel);
    }
    MISSED.fetch_add(1, Ordering::Relaxed);
    LOST.fetch_add(1, Ordering::Relaxed);
    if critical {
        fallback("critical overflow")
    }
}
// Categories are constants, not user-provided keys. A burst cannot grow this
// table, flood the disk, or hide rare errors in unrelated categories.
pub fn limited(name: &'static str, fields: impl FnOnce() -> Value) {
    if SINK.get().is_none() {
        return;
    }
    let mut counts = LIMITED.lock().unwrap_or_else(|e| e.into_inner());
    let now = Instant::now();
    let stat = counts.entry(name).or_insert((now, 0));
    if now.duration_since(stat.0) >= WINDOW {
        summary(name, stat.1);
        *stat = (now, 0)
    }
    stat.1 = stat.1.saturating_add(1);
    if stat.1 <= 8 {
        drop(counts);
        event("warn", name, fields())
    }
}
fn summary(name: &str, n: u32) {
    if n > 8 {
        event(
            "warn",
            "log.suppressed",
            json!({"source":name,"suppressed":n-8}),
        )
    }
}
pub fn sweep(all: bool) {
    LIMITED
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .retain(|name, (start, n)| {
            if all || start.elapsed() >= WINDOW {
                summary(name, *n);
                false
            } else {
                true
            }
        })
}
pub fn storage(op: &'static str, player: Option<u16>, err: &anyhow::Error) {
    let code = err
        .downcast_ref::<rusqlite::Error>()
        .and_then(|e| e.sqlite_error())
        .map(|e| e.extended_code);
    let kind = if code.is_some() {
        "sqlite"
    } else if err.is::<io::Error>() {
        "io"
    } else if err.is::<serde_json::Error>() {
        "json"
    } else {
        "validation"
    };
    event(
        "error",
        "storage.failed",
        json!({"op":op,"player":player,"kind":kind,"sqlite":code}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reserve_audit_slots_and_private_archives() {
        let used = AtomicUsize::new(NORMAL);
        assert!(!reserve(&used, false));
        for _ in 0..RESERVED {
            assert!(reserve(&used, true))
        }
        assert!(!reserve(&used, true));
        assert_eq!(
            record("info", "account.change", json!({}))["severity"],
            "AUDIT"
        );
        for (name, level, days) in [
            ("service.metrics", "INFO", 14),
            ("login.failed", "WARN", 30),
            ("diagnostic", "DEBUG", 1),
            ("pvp.create", "INFO", 7),
        ] {
            assert_eq!(archive(category(name, level), level).1, days)
        }
    }
    #[test]
    fn rotates_complete_records_with_private_modes() {
        let dir = std::env::temp_dir().join(format!(
            "fmm-log-{}-{}",
            std::process::id(),
            rand::random::<u32>()
        ));
        let mut writer = Writer {
            dir: dir.clone(),
            current: None,
            max: 265,
        };
        for i in 0..35 {
            let mut line = record("info", "test.event", json!({"conn":i})).to_string();
            line.push('\n');
            writer.write(line.as_bytes()).unwrap()
        }
        assert_eq!(fs::read_dir(&dir).unwrap().count(), HISTORY + 1);
        assert_eq!(fs::metadata(&dir).unwrap().permissions().mode() & 0o077, 0);
        for i in 0..=HISTORY {
            let path = writer.path(i);
            let raw = fs::read_to_string(&path).unwrap();
            assert!(raw.ends_with('\n') && raw.len() <= 265);
            let last: Value = serde_json::from_str(raw.lines().last().unwrap()).unwrap();
            assert_eq!(last["data"]["conn"], 34 - i);
            assert_eq!(fs::metadata(&path).unwrap().permissions().mode() & 0o077, 0);
            fs::remove_file(path).unwrap();
        }
        fs::remove_dir(dir).unwrap();
    }
}
