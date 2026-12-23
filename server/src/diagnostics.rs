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
        Mutex, OnceLock,
        atomic::{AtomicU64, Ordering},
        mpsc::{SyncSender, sync_channel},
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

const BYTES: u64 = 8 * 1024 * 1024;
const HISTORY: usize = 5;
const WINDOW: Duration = Duration::from_secs(10);
static SINK: OnceLock<SyncSender<Option<Value>>> = OnceLock::new();
static MISSED: AtomicU64 = AtomicU64::new(0);
static LIMITED: Mutex<BTreeMap<&'static str, (Instant, u32)>> = Mutex::new(BTreeMap::new());

pub struct Guard(Option<JoinHandle<()>>);
impl Drop for Guard {
    fn drop(&mut self) {
        if let Some(s) = SINK.get() {
            let _ = s.send(None);
        }
        if let Some(worker) = self.0.take() {
            let _ = worker.join();
        }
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
    fn record(&mut self, event: Value) {
        let mut line = event.to_string();
        line.push('\n');
        if self.write(line.as_bytes()).is_err() {
            if self.current.take().is_some() {
                eprintln!("fmm: private log unavailable, using stderr");
            }
            let _ = io::stderr().write_all(line.as_bytes());
        }
    }
}
fn record(level: &'static str, event: &'static str, fields: Value) -> Value {
    json!({"ts":crate::now(),"pid":std::process::id(),"level":level,"event":event,"data":fields})
}
pub fn start(path: &Path) -> io::Result<Guard> {
    let dir = env::var_os("FMM_LOG_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| path.with_file_name("logs"));
    // Do not change permissions on an arbitrary admin-supplied directory.
    let dir = dir.join("game");
    let (tx, rx) = sync_channel::<Option<Value>>(512);
    let job = thread::Builder::new()
        .name("game-log".into())
        .spawn(move || {
            let mut writer = Writer {
                dir,
                current: None,
                max: BYTES,
            };
            while let Ok(Some(item)) = rx.recv() {
                writer.record(item);
                let n = MISSED.swap(0, Ordering::Relaxed);
                if n > 0 {
                    writer.record(record("warn", "log.overflow", json!({"lost":n})))
                }
            }
        })?;
    SINK.set(tx)
        .map_err(|_| io::Error::other("log already started"))?;
    Ok(Guard(Some(job)))
}
pub fn event(level: &'static str, name: &'static str, fields: Value) {
    if let Some(tx) = SINK.get()
        && tx.try_send(Some(record(level, name, fields))).is_err()
    {
        MISSED.fetch_add(1, Ordering::Relaxed);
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
    fn rotates_complete_records_with_private_modes() {
        let dir = std::env::temp_dir().join(format!(
            "fmm-log-{}-{}",
            std::process::id(),
            rand::random::<u32>()
        ));
        let mut writer = Writer {
            dir: dir.clone(),
            current: None,
            max: 145,
        };
        for i in 0..35 {
            writer.record(record("info", "test.event", json!({"conn":i})))
        }
        assert_eq!(fs::read_dir(&dir).unwrap().count(), HISTORY + 1);
        assert_eq!(fs::metadata(&dir).unwrap().permissions().mode() & 0o077, 0);
        for i in 0..=HISTORY {
            let path = writer.path(i);
            let raw = fs::read_to_string(&path).unwrap();
            assert!(raw.ends_with('\n') && raw.len() <= 145);
            let last: Value = serde_json::from_str(raw.lines().last().unwrap()).unwrap();
            assert_eq!(last["data"]["conn"], 34 - i);
            assert_eq!(fs::metadata(&path).unwrap().permissions().mode() & 0o077, 0);
            fs::remove_file(path).unwrap();
        }
        fs::remove_dir(dir).unwrap();
    }
}
