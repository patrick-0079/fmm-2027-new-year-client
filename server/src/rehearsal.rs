//! Only linked into Rust test executables. No production clock override,
//! extra routes, global time changes, live accounts or game save access.
use super::*;
use std::{sync::OnceLock, time::Instant};
pub static CLOCK: OnceLock<(Instant, i64)> = OnceLock::new();

#[test]
#[ignore = "long-running local festival rehearsal, invoke separately with --exact"]
fn midnight_pair() -> Result<()> {
    ensure!(env::var("FMM_BIND")? == "127.0.0.1" && env::var("PORT")? == "15792");
    let site_port: u16 = env::var("FMM_REHEARSAL_PORT")
        .unwrap_or_else(|_| "4391".into())
        .parse()?;
    ensure!(site_port >= 1024);
    ensure!(env::var("FMM_CLIENT_ORIGINS")? == format!("http://127.0.0.1:{site_port}"));
    ensure!(env::var_os("FMM_CERT").is_none() && env::var_os("FMM_KEY").is_none());
    let dir = env::temp_dir().join(format!("winter-rehearsal-{}", rand::random::<u64>()));
    admin::private_dir(&dir)?;
    let path = dir.join("show.sqlite");
    {
        let mut db = admin::open_db(&path)?;
        for (name, nick) in [("rehearsal_a", "星河"), ("rehearsal_b", "岁岁")] {
            let record = auth::register(
                &db.setup,
                &auth::identifier(name),
                &env::var("FMM_REHEARSAL_PASSWORD")?,
            )?;
            db.admin("add", name, Some(nick), Some(&record))?;
        }
        for perk in ["cow", "starlight"] {
            db.admin("grant", "rehearsal_a", Some(perk), None)?;
        }
    }
    let _instance = admin::exclusive(&path)?.context("rehearsal already running")?;
    CLOCK
        .set((Instant::now(), 1_798_732_800_000 - 235_000))
        .unwrap();
    let result = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?
        .block_on(async {
            tokio::time::timeout(Duration::from_secs(385), serve(&path))
                .await
                .unwrap_or(Ok(()))
        });
    // The directory was freshly generated and never supplied by the caller.
    std::fs::remove_dir_all(&dir)?;
    result
}

// Only in a forked, offline test executable: stall the single Tokio worker,
// then independently exercise a supervised task that unexpectedly returns.
#[test]
#[ignore = "real 15s watchdog grace, two child processes"]
fn watchdog_failures() -> Result<()> {
    use std::{fs, os::unix::net::UnixDatagram, process::Command, thread};
    const CHILD: &str = "FMM_SELFTEST_WATCHDOG";
    if let Some(mode) = env::var_os(CHILD) {
        let db = env::current_dir()?.join("watch.sqlite");
        ensure!(env::var("FMM_BIND")? == "127.0.0.1" && env::var("PORT")? == "0");
        reliability::initialize()?;
        let _log = diagnostics::start(&db)?;
        return tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()?
            .block_on(async {
                tokio::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(1750)).await;
                    if mode == "freeze" {
                        thread::sleep(Duration::from_secs(44));
                    } else {
                        reliability::supervise("test-return", tokio::spawn(async {}))
                    }
                });
                tokio::time::timeout(Duration::from_secs(47), serve(&db)).await?
            });
    }
    for test in ["freeze", "return"] {
        let dir = env::temp_dir().join(format!("guard-simulation-{}", rand::random::<u64>()));
        admin::private_dir(&dir)?;
        let socket = dir.join("test.sock");
        let events = UnixDatagram::bind(&socket)?;
        events.set_read_timeout(Some(Duration::from_millis(220)))?;
        let mut proc = Command::new(env::current_exe()?)
            .env_clear()
            .current_dir(&dir)
            .args([
                "--exact",
                "rehearsal::watchdog_failures",
                "--ignored",
                "--nocapture",
            ])
            .env(CHILD, test)
            .env("FMM_BIND", "127.0.0.1")
            .env("PORT", "0")
            .env("FMM_CLIENT_ORIGINS", "http://127.0.0.1:4391")
            .env("NOTIFY_SOCKET", &socket)
            .spawn()?;
        let start = Instant::now();
        let mut state = (false, 0, None);
        let result = loop {
            let mut msg = [0u8; 512];
            if let Ok(n) = events.recv(&mut msg) {
                let value = &msg[..n];
                if value.starts_with(b"READY=1") {
                    state.0 = true
                } else if value == b"WATCHDOG=1" {
                    ensure!(state.2.is_none(), "watchdog falsely reports healthy");
                    state.1 += 1;
                } else if value.starts_with(b"STATUS=Critical worker") {
                    state.2 = Some(start.elapsed())
                }
            }
            if let Some(exit) = proc.try_wait()? {
                break exit;
            }
            if start.elapsed() > Duration::from_secs(31) {
                proc.kill()?;
                proc.wait()?;
                anyhow::bail!("no watchdog exit")
            }
        };
        let elapsed = start.elapsed();
        let detected = state.2.context("missing critical notification")?;
        ensure!(state.0 && state.1 > 0 && result.code() == Some(70));
        ensure!(elapsed - detected >= Duration::from_millis(14800));
        let logs = fs::read_to_string(dir.join("logs/game/events.jsonl"))?;
        ensure!(logs.contains("fault.stalled") && logs.contains("fault.unrecoverable"));
        ensure!(test == "freeze" || logs.contains("fault.task"));
        println!(
            "watchdog {test}: detected_ms={} exited_ms={} healthy={}",
            detected.as_millis(),
            elapsed.as_millis(),
            state.1
        );
        drop(events);
        fs::remove_dir_all(dir)?
    }
    Ok(())
}
