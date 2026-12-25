//! Read-only Linux samples. No subprocesses, argument lists or user fields.
//! Missing counters / wraps / a newly seen TID do not mean 0% utilization.
use serde_json::{Value, json};
use std::{
    collections::BTreeMap,
    ffi::CString,
    fs,
    mem::MaybeUninit,
    os::unix::ffi::OsStrExt,
    path::{Path, PathBuf},
};
fn read(p: impl AsRef<Path>) -> Option<String> {
    fs::read_to_string(p).ok()
}
fn field(source: &str, key: &str) -> Option<u64> {
    source.lines().find_map(|line| {
        let mut it = line.split_ascii_whitespace();
        if it.next()? != key {
            return None;
        }
        it.next()?.parse().ok()
    })
}
fn scalar(p: impl AsRef<Path>) -> Option<u64> {
    read(p)?.trim().parse().ok()
}
fn some(source: &str, kind: &str) -> Option<f64> {
    source
        .lines()
        .find(|line| line.starts_with(kind))?
        .split_ascii_whitespace()
        .find_map(|s| s.strip_prefix("avg10=")?.parse().ok())
}
fn cg() -> PathBuf {
    let base = Path::new("/sys/fs/cgroup");
    if let Some(path) = read("/proc/self/cgroup")
        .as_deref()
        .and_then(|s| s.lines().find_map(|s| s.strip_prefix("0::/")))
        && !path.starts_with('/')
        && path.split('/').all(|part| part != "..")
    {
        let p = base.join(path);
        if p.join("cgroup.controllers").is_file() {
            return p;
        }
    }
    base.to_owned()
}
pub fn free(dir: &Path) -> Option<u64> {
    let path = CString::new(dir.as_os_str().as_bytes()).ok()?;
    let mut buf = MaybeUninit::<libc::statvfs>::uninit();
    // SAFETY: C string and writeable statvfs buffer live through the call;
    // only read fields on success.
    let stat = unsafe {
        if libc::statvfs(path.as_ptr(), buf.as_mut_ptr()) != 0 {
            return None;
        }
        buf.assume_init()
    };
    Some((stat.f_frsize as u64).saturating_mul(stat.f_bavail as u64))
}
fn snmp(s: &str, key: &str) -> Option<u64> {
    let mut lines = s.lines().filter(|s| s.starts_with("Tcp:"));
    let idx = lines
        .next()?
        .split_ascii_whitespace()
        .position(|s| s == key)?;
    lines
        .next()?
        .split_ascii_whitespace()
        .nth(idx)?
        .parse()
        .ok()
}
fn net(s: &str, loopback: bool) -> Option<[u64; 8]> {
    let mut result = [0; 8];
    let mut any = false;
    for (name, counters) in s.lines().filter_map(|line| line.split_once(':')) {
        if (name.trim() == "lo") != loopback {
            continue;
        }
        let fields: Vec<_> = counters.split_ascii_whitespace().take(12).collect();
        for (slot, i) in result.iter_mut().zip([0, 1, 2, 3, 8, 9, 10, 11]) {
            *slot += fields.get(i)?.parse::<u64>().ok()?;
        }
        any = true;
    }
    any.then_some(result)
}
fn cpu_time(stat: &str) -> Option<(u64, u64)> {
    let v = stat
        .lines()
        .next()?
        .strip_prefix("cpu ")?
        .split_ascii_whitespace()
        .take(8)
        .map(|n| n.parse::<u64>().ok())
        .collect::<Option<Vec<_>>>()?;
    Some((v.iter().sum(), v.get(3)? + v.get(4)?))
}
fn proc_stat(s: &str) -> Option<(String, u64, u64)> {
    let (name, rest) = s.rsplit_once(") ")?;
    let title = name.split_once('(')?.1;
    let role = match title {
        "game-log" | "fmm-sqlite" | "fmm-game" | "fmm-worker" | "fmm-guard" | "fmm-archive"
        | "fmm-control" | "fmm-notice" | "fmm-sentry" | "fmm-maint" => title,
        "tokio-runtime-w" => "blocking",
        _ => "other",
    };
    let f: Vec<_> = rest.split_ascii_whitespace().take(20).collect();
    Some((
        role.into(),
        f.get(11)?.parse::<u64>().ok()? + f.get(12)?.parse::<u64>().ok()?,
        f.get(19)?.parse().ok()?,
    ))
}
fn delta(now: Option<u64>, old: Option<u64>) -> Option<u64> {
    now?.checked_sub(old?)
}
fn pct(part: f64, total: f64) -> Option<f64> {
    (total > 0.).then(|| (part * 10000. / total).round() / 100.)
}
fn ratio(part: Option<u64>, total: Option<u64>) -> Option<f64> {
    pct(part? as f64, total? as f64)
}
fn nic(now: Option<[u64; 8]>, old: Option<[u64; 8]>) -> Value {
    let d = |i: usize| -> Option<u64> { now?[i].checked_sub(old?[i]) };
    json!({"rxBytes":d(0),"rxPackets":d(1),"rxErrors":d(2),"rxDrops":d(3),"txBytes":d(4),"txPackets":d(5),"txErrors":d(6),"txDrops":d(7)})
}
#[derive(Default)]
struct Totals {
    cpu: Option<(u64, u64)>,
    process: Option<u64>,
    group: Option<u64>,
    throttle: Option<u64>,
    rx: Option<[u64; 8]>,
    local: Option<[u64; 8]>,
    retrans: Option<u64>,
    sent: Option<u64>,
    read: Option<u64>,
    write: Option<u64>,
    io_wait: Option<u64>,
    oom: Option<u64>,
    threads: BTreeMap<u32, (u64, u64, Option<u64>)>,
}
pub struct Host {
    cgroup: PathBuf,
    ticks: u64,
    last: Totals,
    path: PathBuf,
}
impl Host {
    pub fn new(path: &Path) -> Self {
        // SAFETY: sysconf takes an integer selector only.
        let hz = unsafe { libc::sysconf(libc::_SC_CLK_TCK) };
        Self {
            cgroup: cg(),
            ticks: hz.max(0) as u64,
            last: Totals::default(),
            path: path.to_owned(),
        }
    }
    pub fn sample(&mut self, elapsed_ms: u64) -> Value {
        let last = &self.last;
        let mut t = Totals::default();
        let group = &self.cgroup;
        let cpu = read(group.join("cpu.stat")).unwrap_or_default();
        t.group = field(&cpu, "usage_usec");
        t.throttle = field(&cpu, "throttled_usec");
        let quota = read(group.join("cpu.max")).and_then(|s| {
            let (q, p) = s.trim().split_once(' ')?;
            let d = p.parse::<u64>().ok()?;
            if d == 0 {
                return None;
            }
            Some(q.parse::<u64>().ok()? as f64 / d as f64)
        });
        let status = read("/proc/self/status").unwrap_or_default();
        t.cpu = read("/proc/stat").and_then(|s| cpu_time(&s));
        let busy = t.cpu.zip(last.cpu).and_then(|((n, i), (a, b))| {
            let total = n.checked_sub(a)?;
            pct(total.checked_sub(i.checked_sub(b)?)? as f64, total as f64)
        });
        t.process = read("/proc/self/stat")
            .and_then(|s| proc_stat(&s))
            .map(|r| r.1);
        let share = |v: Option<u64>| pct(v? as f64 * 1000., self.ticks as f64 * elapsed_ms as f64);
        let process = share(delta(t.process, last.process));
        let mut threads = vec![];
        if let Ok(dir) = fs::read_dir("/proc/self/task") {
            for th in dir.flatten().take(128) {
                let Some(id) = th.file_name().to_str().and_then(|s| s.parse::<u32>().ok()) else {
                    continue;
                };
                let p = th.path();
                let Some((name, time, start)) = read(p.join("stat")).and_then(|s| proc_stat(&s))
                else {
                    continue;
                };
                let name = if id == std::process::id() {
                    "fmm-game".to_owned()
                } else {
                    name
                };
                let wait = read(p.join("schedstat"))
                    .and_then(|s| s.split_ascii_whitespace().nth(1)?.parse::<u64>().ok());
                let ref_ = last.threads.get(&id).filter(|(_, s, _)| *s == start);
                let usage = share(delta(Some(time), ref_.map(|v| v.0)));
                t.threads.insert(id, (time, start, wait));
                threads.push(json!({"tid":id,"role":name,"cpuPct":usage,"queueUs":delta(wait,ref_.and_then(|v|v.2)).map(|v|v/1000)}));
            }
        }
        let mem = read("/proc/meminfo").unwrap_or_default();
        let limit = scalar(group.join("memory.max"));
        let current = scalar(group.join("memory.current"));
        t.oom = read(group.join("memory.events")).and_then(|s| field(&s, "oom_kill"));
        let mut psi = json!({});
        for k in ["cpu", "memory", "io"] {
            let resource = read(group.join(format!("{k}.pressure"))).unwrap_or_default();
            let system = read(format!("/proc/pressure/{k}")).unwrap_or_default();
            psi[k] = json!({"some":some(&resource,"some "),"full":some(&resource,"full "),
                       "hostSome":some(&system,"some "),"hostFull":some(&system,"full ")});
        }
        let sn = read("/proc/net/snmp").unwrap_or_default();
        t.sent = snmp(&sn, "OutSegs");
        t.retrans = snmp(&sn, "RetransSegs");
        let dev = read("/proc/net/dev").unwrap_or_default();
        t.rx = net(&dev, false);
        t.local = net(&dev, true);
        let io = read("/proc/self/io").unwrap_or_default();
        t.read = field(&io, "read_bytes:");
        t.write = field(&io, "write_bytes:");
        t.io_wait = read("/proc/stat").and_then(|s| {
            s.lines()
                .next()?
                .split_ascii_whitespace()
                .nth(5)?
                .parse()
                .ok()
        });
        let fd = fs::read_dir("/proc/self/fd")
            .ok()
            .map(|v| v.count().saturating_sub(1) as u64);
        let fd_limit = read("/proc/self/limits").and_then(|s| {
            s.lines().find_map(|l| {
                l.strip_prefix("Max open files")?
                    .split_ascii_whitespace()
                    .next()?
                    .parse()
                    .ok()
            })
        });
        let wal = self.path.as_os_str();
        let mut path = wal.to_owned();
        path.push("-wal");
        let wal_bytes = match fs::metadata(path) {
            Ok(m) => Some(m.len()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Some(0),
            _ => None,
        };
        let mut sidecar = self
            .path
            .with_added_extension("recovery.sqlite")
            .into_os_string();
        sidecar.push("-wal");
        let archive_wal = match fs::metadata(sidecar) {
            Ok(m) => Some(m.len()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Some(0),
            _ => None,
        };
        let avail = self.path.parent().and_then(free);
        let local_only = t.rx.is_none()
            && t.local.is_some()
            && std::env::var("FMM_BIND")
                .ok()
                .and_then(|s| s.parse::<std::net::IpAddr>().ok())
                .is_some_and(|ip| ip.is_loopback());
        let cpu_group = ratio(delta(t.group, last.group), Some(1000 * elapsed_ms));
        let retrans = delta(t.retrans, last.retrans);
        let sent = delta(t.sent, last.sent);
        let output = json!({
          "cpu":{"hostPct":busy,"processPct":process,"cgroupPct":cpu_group,"quotaCores":quota,
            "limitPct":cpu_group.zip(quota).and_then(|(v,q)|pct(v,q*100.)),
            "throttledUs":delta(t.throttle,last.throttle),"threads":threads},
          "memory":{"rssKiB":field(&status,"VmRSS:"),"availableKiB":field(&mem,"MemAvailable:"),
            "current":current,"limit":limit,"usedPct":ratio(current,limit),"oomKilled":delta(t.oom,last.oom)},
          "psi":psi,
          "io":{"readBytes":delta(t.read,last.read),"writtenBytes":delta(t.write,last.write),
            "hostWaitTicks":delta(t.io_wait,last.io_wait),"free":avail,"dbWal":wal_bytes,"recoveryWal":archive_wal},
          "fd":{"used":fd,"limit":fd_limit,"usedPct":ratio(fd,fd_limit)},
          "network":{"localOnly":local_only,"external":nic(t.rx,last.rx),"loopback":nic(t.local,last.local),
            "outSegments":sent,"retrans":retrans,"retransPct":ratio(retrans,sent)}
        });
        self.last = t;
        output
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn directional_net_diffs_do_not_treat_missing_data_as_zero() {
        let sample = " lo: 100 3 1 0 0 0 0 0 90 2 0 0\n eth0: 51 7 0 2 0 0 0 0 7 2 1 0";
        assert_eq!(net(sample, true).unwrap()[0], 100);
        assert_eq!(net(sample, false).unwrap()[0], 51);
        assert_eq!(nic(net(sample, false), Some([0; 8]))["txErrors"], 1);
        assert_eq!(nic(None, Some([0; 8]))["rxBytes"], Value::Null);
        assert_eq!(
            snmp("Tcp: OutSegs RetransSegs\nTcp: 23 4", "RetransSegs"),
            Some(4)
        );
        assert_eq!(some("some avg10=1.46 avg60=0", "some "), Some(1.46));
        assert_eq!(delta(Some(3), Some(7)), None);
    }
    #[test]
    fn local_readers_are_real() {
        let mut h = Host::new(&std::env::temp_dir().join("not-a-database"));
        let first = h.sample(1000);
        let next = h.sample(1000);
        assert!(first["cpu"]["processPct"].is_null());
        assert!(next["cpu"]["processPct"].is_number());
        assert!(next["memory"]["rssKiB"].is_number());
        assert!(next["io"]["free"].is_number());
        assert!(next["fd"]["usedPct"].is_number());
        assert!(
            next["cpu"]["threads"]
                .as_array()
                .is_some_and(|v| !v.is_empty())
        );
    }
}
