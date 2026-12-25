//! Scheduled checks run outside both the game and the writer threads. Only a
//! read-only SQLite handle is used. No ACME clients or outbound connections.
use super::*;
use std::process::{Command, Stdio};
const MIDNIGHT: i64 = 1_798_732_800_000;
const WINDOW: [(i64, &str); 8] = [
    (-900, "health"),
    (-600, "certificates"),
    (-300, "backup"),
    (-180, "pause"),
    (-60, "priority-clock"),
    (0, "fireworks"),
    (60, "gradual"),
    (120, "resume"),
];
fn valid_for(path: &Path, secs: u32) -> Result<bool> {
    let mut child = Command::new("openssl")
        .args(["x509", "-noout", "-in"])
        .arg(path)
        .arg("-checkend")
        .arg(secs.to_string())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()?;
    let start = Instant::now();
    loop {
        if let Some(result) = child.try_wait()? {
            ensure!(matches!(result.code(), Some(0 | 1)), "证书读取失败");
            return Ok(result.success());
        }
        if start.elapsed() > Duration::from_secs(2) {
            let _ = child.kill();
            let _ = child.wait();
            anyhow::bail!("证书检查超时")
        }
        thread::sleep(Duration::from_millis(10))
    }
}
fn certificate() -> &'static str {
    let Some(path) = env::var_os("FMM_CERT") else {
        return "disabled";
    };
    let p = Path::new(&path);
    if !p.is_file() {
        return "invalid";
    }
    // IP certificates are short-lived. Warn below 48 h and escalate at 12 h.
    for (seconds, state) in [(0, "expired"), (43200, "urgent"), (172800, "renew")] {
        match valid_for(p, seconds) {
            Ok(false) => return state,
            Err(_) => return "invalid",
            _ => {}
        }
    }
    "ok"
}
fn backup(db: &Path) -> Result<u64> {
    let dir = db.with_added_extension("safety");
    ensure!(!dir.is_symlink());
    let required = db.metadata()?.len().saturating_mul(2) + (512 << 20);
    ensure!(
        host::free(db.parent().unwrap()).is_some_and(|v| v >= required),
        "磁盘空间不足，保留现有备份"
    );
    let file = crate::admin::verified_backup(db, &dir)?;
    let mut files = vec![];
    for e in fs::read_dir(&dir)? {
        let e = e?;
        if e.file_type()?.is_file()
            && e.file_name()
                .to_str()
                .is_some_and(|s| s.starts_with("garden-") && s.ends_with(".sqlite"))
        {
            files.push(e.path());
        }
    }
    files.sort();
    for old in files.iter().rev().skip(3) {
        if old != &file {
            fs::remove_file(old)?
        }
    }
    Ok(file.metadata()?.len())
}
fn verify_last(db: &Path) -> Result<Option<i64>> {
    let dir = db.with_added_extension("safety");
    if !dir.exists() {
        return Ok(None);
    }
    ensure!(!dir.is_symlink());
    let mut latest = None;
    for entry in fs::read_dir(&dir)? {
        let e = entry?;
        if !e.file_type()?.is_file() {
            continue;
        }
        if let Some(ts) = e.file_name().to_str().and_then(|s| {
            s.strip_suffix(".sqlite")?
                .strip_prefix("garden-")?
                .split_once('-')?
                .0
                .parse::<i64>()
                .ok()
        }) && latest.as_ref().is_none_or(|(saved, _)| ts > *saved)
        {
            latest = Some((ts, e.path()))
        }
    }
    if let Some((ts, file)) = latest {
        crate::admin::check_before_open(&file)?;
        Ok(Some(ts))
    } else {
        Ok(None)
    }
}
pub fn start(s: Arc<Runtime>) -> Result<thread::JoinHandle<()>> {
    Ok(thread::Builder::new()
        .name("fmm-maint".into())
        .spawn(move || {
            let _exit = TaskGuard(&s, "maintenance");
            let mut status = json!({});
            let mut last = crate::now() - 1000;
            let mut check = 0;
            let mut interval = 0;
            let mut initial = true;
            while !s.done.load(Ordering::Acquire) {
                let at = crate::now();
                if initial {
                    match verify_last(&s.db) {
                        Ok(Some(ts)) => {
                            status["lastBackup"] = json!(ts);
                            status["priorBackupValid"] = json!(true);
                            status["backupOk"] = json!(true)
                        }
                        Ok(None) => {}
                        Err(_) => {
                            status["priorBackupValid"] = json!(false);
                            status["backupOk"] = json!(false);
                            event("error", "backup.invalid", json!({"action":"retain"}))
                        }
                    }
                    initial = false;
                }
                for (seconds, step) in WINDOW {
                    let due = MIDNIGHT + seconds * 1000;
                    if due > last && due <= at {
                        event("info", "service.festival", json!({"step":step,"at":at}));
                        status["festival"] = json!(step);
                        match step {
                            "health" => {
                                status["scheduleHealth"] =
                                    s.snapshot.lock().unwrap_or_else(|e| e.into_inner())["service"]
                                        .clone();
                            }
                            "certificates" => {
                                s.check_cert.store(true, Ordering::Release);
                                status["priorBackupValid"] =
                                    json!(verify_last(&s.db).is_ok_and(|v| v.is_some()));
                            }
                            "backup" => s.backup.store(true, Ordering::Release),
                            _ => {}
                        }
                    }
                }
                last = last.max(at);
                if s.check_cert.swap(false, Ordering::AcqRel) || at >= check {
                    let cert = certificate();
                    if status["certificate"] != cert {
                        event(
                            if matches!(cert, "ok" | "disabled") {
                                "info"
                            } else {
                                "warn"
                            },
                            "tls.check",
                            json!({"result":cert}),
                        );
                    }
                    status["certificate"] = json!(cert);
                    status["checkedAt"] = json!(at);
                    check = at + 30 * 60_000;
                }
                // Also keep a verified daily local copy. Never perform nonessential
                // maintenance during the show or its recovery confirmation window.
                let due = status["lastBackup"]
                    .as_i64()
                    .is_some_and(|v| at - v > 86_400_000)
                    || status["lastBackup"].is_null() && ms() >= 60_000;
                let periodic = due
                    && at >= interval
                    && !(MIDNIGHT - 900_000..=MIDNIGHT + 145_000).contains(&at);
                if s.backup.swap(false, Ordering::AcqRel) || periodic {
                    let t = Instant::now();
                    let result = backup(&s.db);
                    interval = at + 900_000;
                    status["backupOk"] = json!(result.is_ok());
                    status["backupMs"] = json!(t.elapsed().as_millis());
                    if let Ok(bytes) = result {
                        status["lastBackup"] = json!(at);
                        status["priorBackupValid"] = json!(true);
                        status["backupBytes"] = json!(bytes);
                        event(
                            "info",
                            "backup.verified",
                            json!({"bytes":bytes,"ms":t.elapsed().as_millis()}),
                        )
                    } else {
                        event("error", "backup.failed", json!({"action":"retain"}))
                    }
                }
                *s.maintenance.lock().unwrap_or_else(|e| e.into_inner()) = status.clone();
                thread::park_timeout(Duration::from_secs(1));
            }
        })?)
}
