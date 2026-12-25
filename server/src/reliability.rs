//! Game reliability is optional and local-only. Transport authorization and
//! the bounded storage FIFO are invariants even in observation/off mode.
mod boot;
mod control;
mod host;
mod maintenance;
mod monitor;
mod policy;
use crate::{diagnostics::event, metrics::Loop, store::Writer};
use anyhow::{Context, Result, ensure};
pub use boot::Boot;
pub use control::cli;
pub use host::free as disk_free;
use policy::{Levels, Mode, Settings};
use serde_json::{Value, json};
use std::{
    collections::VecDeque,
    env, fs,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex, OnceLock,
        atomic::{AtomicBool, AtomicU8, AtomicU64, Ordering},
    },
    thread,
    time::{Duration, Instant},
};
pub const VERSION: &str = match option_env!("FMM_RELEASE_ID") {
    Some(v) => v,
    None => concat!(env!("CARGO_PKG_VERSION"), "-local.6"),
};
const AUTO: u8 = 255;
const OBSERVE: u8 = 254;
static SETTINGS: OnceLock<Settings> = OnceLock::new();
static SERVICE: OnceLock<Arc<Runtime>> = OnceLock::new();
static DONE: [AtomicU64; 3] = [const { AtomicU64::new(0) }; 3];
static QUIT: AtomicBool = AtomicBool::new(false);
static DEATH: AtomicU64 = AtomicU64::new(0);
pub fn ms() -> u64 {
    static START: OnceLock<Instant> = OnceLock::new();
    START.get_or_init(Instant::now).elapsed().as_millis() as u64 + 1
}
pub fn beat(lane: Loop) {
    DONE[lane as usize].store(ms(), Ordering::Release)
}
pub fn settings() -> &'static Settings {
    SETTINGS.get_or_init(Settings::default)
}
pub fn initialize() -> Result<()> {
    SETTINGS
        .set(Settings::load()?)
        .map_err(|_| anyhow::anyhow!("保护参数重复初始化"))
}
pub fn begin_shutdown() {
    if !QUIT.swap(true, Ordering::AcqRel) {
        notify(b"STOPPING=1");
        event("info", "service.draining", json!({"budgetMs":42000}));
    }
}
pub fn notify(data: &[u8]) {
    use std::os::{linux::net::SocketAddrExt, unix::net::UnixDatagram};
    let Some(addr) = env::var_os("NOTIFY_SOCKET") else {
        return;
    };
    if let Ok(sock) = UnixDatagram::unbound() {
        let _ = sock.set_nonblocking(true);
        if let Some(name) = addr.as_encoded_bytes().strip_prefix(b"@") {
            if let Ok(a) = std::os::unix::net::SocketAddr::from_abstract_name(name) {
                let _ = sock.send_to_addr(data, &a);
            }
        } else if Path::new(&addr).is_absolute() {
            let _ = sock.send_to(data, addr);
        }
    }
}
pub fn ready() {
    if let Some(s) = SERVICE.get() {
        s.ready.store(ms(), Ordering::Release);
    }
    notify(b"READY=1\nSTATUS=Game API ready");
}
/// Drop on an unexpected return or panic; normal shutdown sets done first.
struct TaskGuard<'a>(&'a Runtime, &'static str);
impl Drop for TaskGuard<'_> {
    fn drop(&mut self) {
        if !self.0.done.load(Ordering::Acquire) {
            task_dead(self.1)
        }
    }
}
pub fn task_dead(name: &'static str) {
    if !QUIT.load(Ordering::Acquire) {
        DEATH.store(ms(), Ordering::Release);
        event(
            "critical",
            "fault.task",
            json!({"worker":name,"action":"watchdog"}),
        )
    }
}
pub fn supervise(name: &'static str, job: tokio::task::JoinHandle<()>) {
    tokio::spawn(async move {
        let _ = job.await;
        task_dead(name)
    });
}
#[derive(Default)]
struct Snapshot {
    at: u64,
    v: Value,
}
struct Runtime {
    db: PathBuf,
    boot: Boot,
    ready: AtomicU64,
    heartbeat: AtomicU64,
    done: AtomicBool,
    manual: AtomicU8,
    backup: AtomicBool,
    recover: AtomicBool,
    check_cert: AtomicBool,
    safe: AtomicU8,
    level: AtomicU8,
    gate: AtomicU8,
    transient: AtomicU8,
    disk: AtomicU8,
    crisis: AtomicU64,
    snapshot: Mutex<Value>,
    gauges: Mutex<Snapshot>,
    events: Mutex<VecDeque<Value>>,
    timeline: Mutex<VecDeque<Value>>,
    maintenance: Mutex<Value>,
    archive: Mutex<Value>,
}
impl Runtime {
    fn new(db: &Path, boot: Boot) -> Self {
        let penalty = boot.penalty;
        let mode = match settings().mode {
            Mode::Auto => AUTO,
            Mode::Observe | Mode::Off => OBSERVE,
        };
        Self {
            db: db.to_owned(),
            boot,
            ready: AtomicU64::new(0),
            heartbeat: AtomicU64::new(ms()),
            done: AtomicBool::new(false),
            manual: AtomicU8::new(mode),
            safe: AtomicU8::new(penalty),
            level: AtomicU8::new(0),
            gate: AtomicU8::new(if mode == AUTO { penalty } else { 0 }),
            transient: AtomicU8::new(0),
            disk: AtomicU8::new(0),
            crisis: AtomicU64::new(0),
            backup: AtomicBool::new(false),
            recover: AtomicBool::new(false),
            check_cert: AtomicBool::new(true),
            snapshot: Mutex::new(json!({"starting":true,"version":VERSION})),
            gauges: Mutex::default(),
            events: Mutex::default(),
            timeline: Mutex::default(),
            maintenance: Mutex::default(),
            archive: Mutex::default(),
        }
    }
    fn apply(&self, observed: Levels, saturated: bool) -> (u8, u8, u8) {
        let manual = self.manual.load(Ordering::Acquire);
        let (w, gate, disk) = match manual {
            OBSERVE => (0, 0, 0),
            AUTO => (observed.world(), observed.admission(), observed.disk),
            v => (v, v, observed.disk),
        };
        self.transient.store(w.max(observed.fd), Ordering::Release);
        self.level.store(w, Ordering::Release);
        self.gate.store(gate, Ordering::Release);
        self.disk.store(disk, Ordering::Release);
        if w == 5 && (manual == 5 || saturated) {
            let _ = self
                .crisis
                .compare_exchange(0, ms(), Ordering::AcqRel, Ordering::Relaxed);
        } else {
            self.crisis.store(0, Ordering::Release)
        }
        (w, gate, disk)
    }
}
pub fn publish(gauges: Value) {
    if let Some(s) = SERVICE.get() {
        *s.gauges.lock().unwrap_or_else(|e| e.into_inner()) = Snapshot {
            at: ms(),
            v: gauges,
        };
    }
}
fn load(f: impl FnOnce(&Runtime) -> &AtomicU8) -> u8 {
    SERVICE.get().map_or(0, |s| f(s).load(Ordering::Acquire))
}
pub fn level() -> usize {
    load(|s| &s.level) as usize
}
pub fn login_level() -> usize {
    let level = gate();
    if level == 5 && safe() && self_level_not_critical() {
        return 4;
    }
    level
}
fn self_level_not_critical() -> bool {
    SERVICE
        .get()
        .is_some_and(|s| s.transient.load(Ordering::Acquire) < 5)
}
pub fn gate() -> usize {
    load(|s| &s.gate) as usize
}
pub fn disk() -> u8 {
    load(|s| &s.disk)
}
pub fn safe() -> bool {
    SERVICE.get().is_some_and(|s| {
        s.safe.load(Ordering::Acquire) >= 5 && s.manual.load(Ordering::Acquire) == AUTO
    })
}
pub fn crisis_ms() -> u64 {
    let start = SERVICE
        .get()
        .map_or(0, |s| s.crisis.load(Ordering::Acquire));
    if start == 0 {
        0
    } else {
        ms().saturating_sub(start)
    }
}
pub fn maintenance_now() {
    if let Some(s) = SERVICE.get() {
        s.check_cert.store(true, Ordering::Release)
    }
}
pub fn retry_ms() -> u32 {
    (1200 + gate() as u32 * 600) + (rand::random::<u32>() % 1001)
}
pub fn limits() -> Value {
    let l = level();
    let cfg = settings();
    json!({"level":l,"admission":gate(),"safe":safe(),"fire":[cfg.common_fire_ms[l],cfg.heavy_fire_ms[l]],
 "snow":cfg.snow_ms[l],"dress":cfg.dress_ms[l],"hall":cfg.hall_ms[l],"spectator":cfg.spectator_hz[l]})
}
pub struct Guard {
    state: Arc<Runtime>,
    jobs: Vec<thread::JoinHandle<()>>,
}
impl Guard {
    pub fn start(path: &Path, boot: Boot, writer: Writer) -> Result<Self> {
        let state = Arc::new(Runtime::new(path, boot));
        SERVICE
            .set(state.clone())
            .map_err(|_| anyhow::anyhow!("运行保障线程重复启动"))?;
        let mut guard = Self {
            state: state.clone(),
            jobs: vec![],
        };
        guard.jobs.push(control::start(state.clone())?);
        guard
            .jobs
            .push(monitor::watch(state.clone(), writer.clone())?);
        guard.jobs.push(monitor::start(state.clone(), writer)?);
        if settings().mode != Mode::Off {
            guard.jobs.push(maintenance::start(state)?)
        }
        event(
            "audit",
            "operator.settings",
            json!({"settings":settings(),"generation":guard.state.boot.generation}),
        );
        Ok(guard)
    }
    pub fn finish(&mut self, clean: bool) -> Result<()> {
        self.stop();
        if clean {
            self.state.boot.save(true, true)?
        }
        Ok(())
    }
    fn stop(&mut self) {
        self.state.done.store(true, Ordering::Release);
        let start = Instant::now();
        for h in self.jobs.drain(..) {
            h.thread().unpark();
            while !h.is_finished() && start.elapsed() < Duration::from_millis(1200) {
                thread::sleep(Duration::from_millis(5))
            }
            if h.is_finished() {
                let _ = h.join();
            } else {
                event("warn", "safety.stop_timeout", json!({}));
            }
        }
    }
}
impl Drop for Guard {
    fn drop(&mut self) {
        self.stop()
    }
}

pub fn archive_health(v: Value) {
    if let Some(s) = SERVICE.get() {
        *s.archive.lock().unwrap_or_else(|e| e.into_inner()) = v
    }
}
