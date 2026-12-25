mod admin;
mod archive;
mod art;
mod auth;
mod catalog;
mod db;
mod diagnostics;
use diagnostics::event;
use serde_json::json;
mod game;
mod http;
mod metrics;
use metrics::{Loop, Time};
#[cfg(test)]
mod rehearsal;
mod reliability;
mod room;
mod scene;
mod session;
mod store;
mod wire;

use anyhow::{Context, Result, ensure};
use axum_server::{Handle, tls_rustls::RustlsConfig};
use hyper_util::rt::TokioTimer;
use std::{
    env,
    net::{IpAddr, SocketAddr},
    path::Path,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::signal::unix::{SignalKind, signal};

fn now() -> i64 {
    #[cfg(test)]
    if let Some((start, epoch)) = rehearsal::CLOCK.get() {
        return *epoch + start.elapsed().as_millis() as i64;
    }
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64
}
fn main() -> Result<()> {
    let args: Vec<_> = env::args().skip(1).collect();
    let path = admin::database_path()?;
    if !args.is_empty() && args != ["serve"] {
        return admin::cli(&args, &path);
    }
    // Hold the database and its log rotation lock through the final flush.
    let _instance = admin::exclusive(&path)?.context("数据库已被其他游戏进程使用")?;
    reliability::initialize()?;
    let _log = diagnostics::start(&path)?;
    std::panic::set_hook(Box::new(|info| {
        let location = info
            .location()
            .map(|loc| format!("{}:{}", loc.file(), loc.line()));
        event("error", "runtime.panic", json!({"location":location}));
        eprintln!("fmm panic at {location:?}");
    }));
    event("info", "service.starting", json!({}));
    let workers = env::var("FMM_WORKERS")
        .unwrap_or_else(|_| "1".into())
        .parse::<usize>()?;
    ensure!(matches!(workers, 1 | 2), "FMM_WORKERS 只能取 1 或 2");
    let mut builder = if workers == 1 {
        tokio::runtime::Builder::new_current_thread()
    } else {
        let mut b = tokio::runtime::Builder::new_multi_thread();
        b.worker_threads(2).thread_name("fmm-worker");
        b
    };
    event("info", "service.scheduler", json!({"workers":workers}));
    let runtime = builder.enable_all().build()?;
    let status = runtime.block_on(serve(&path));
    reliability::begin_shutdown();
    runtime.shutdown_timeout(Duration::from_millis(750));
    diagnostics::sweep(true);
    if status.is_ok() {
        event("info", "service.stopped", json!({}))
    } else {
        event("error", "service.failed", json!({}))
    }
    status
}

async fn serve(path: &Path) -> Result<()> {
    let boot = reliability::Boot::begin(path)?;
    if !boot.delay().is_zero() {
        let mut term = signal(SignalKind::terminate())?;
        let mut interrupt = signal(SignalKind::interrupt())?;
        tokio::select! {
          _=term.recv()=>return boot.save(true,false),
          _=interrupt.recv()=>return boot.save(true,false),
          _=tokio::time::sleep(boot.delay())=>{}
        }
    }
    admin::check_before_open(path)
        .inspect_err(|_| event("critical", "storage.integrity", json!({"action":"retain"})))?;
    let host: IpAddr = env::var("FMM_BIND")
        .unwrap_or_else(|_| "127.0.0.1".into())
        .parse()?;
    let port = env::var("PORT")
        .unwrap_or_else(|_| "15790".into())
        .parse()?;
    let addr = SocketAddr::new(host, port);
    let capacity = env::var("FMM_CAPACITY")
        .unwrap_or_else(|_| "80".into())
        .parse()?;
    ensure!((1..=100).contains(&capacity), "房间容量为 1 至 100 人");
    let clients = env::var("FMM_CLIENT_ORIGINS").context("缺少 FMM_CLIENT_ORIGINS")?;
    let tls = match (env::var_os("FMM_CERT"), env::var_os("FMM_KEY")) {
        (Some(cert), Some(key)) => {
            let tls = RustlsConfig::from_pem_file(&cert, &key).await?;
            let config = tls.clone();
            let mut hup = signal(SignalKind::hangup())?;
            reliability::supervise(
                "tls",
                tokio::spawn(async move {
                    while hup.recv().await.is_some() {
                        match config.reload_from_pem_file(&cert, &key).await {
                            Ok(()) => event("info", "tls.reload", json!({"ok":true})),
                            Err(_) => event("error", "tls.reload", json!({"ok":false})),
                        }
                        reliability::maintenance_now();
                    }
                }),
            );
            Some(tls)
        }
        (None, None) if host.is_loopback() => None,
        _ => anyhow::bail!("非环回监听必须同时提供 FMM_CERT 和 FMM_KEY"),
    };
    let db = admin::open_db(path).inspect_err(|e| diagnostics::storage("open", None, e))?;
    let mut hub = room::Hub::new(db, capacity)?;
    let (journal, previous) = archive::Worker::open(path, &boot)
        .inspect_err(|_| event("critical", "archive.open", json!({"action":"retain"})))?;
    hub.restore(previous, now())?;
    journal.finish_restore().await?;
    let app = http::App::new(hub, &clients)?;
    let events = admin::listen(path)?;
    let writer = app.room().await.store.clone();
    let mut monitor = reliability::Guard::start(path, boot, writer)?;
    reliability::publish(app.room().await.gauges());
    let accounts = app.clone();
    reliability::supervise(
        "admin",
        tokio::spawn(admin::receive(events, move |op| {
            let app = accounts.clone();
            async move { app.admin(op).await }
        })),
    );
    let clock = app.clone();
    reliability::supervise(
        "world",
        tokio::spawn(async move {
            let mut reports = std::time::Instant::now();
            let mut tick = tokio::time::interval(Duration::from_millis(100));
            tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
            let mut health = std::time::Instant::now();
            let mut peak = 0;
            loop {
                let planned = tick.tick().await;
                peak = peak.max(planned.elapsed().as_millis().min(u32::MAX as u128) as u32);
                if health.elapsed() >= Duration::from_secs(60) {
                    clock.room().await.health(peak);
                    diagnostics::sweep(false);
                    health = std::time::Instant::now();
                    peak = 0;
                }
                clock.drive(Loop::World, planned).await;
                if reports.elapsed() >= Duration::from_millis(960) {
                    reliability::publish(clock.room().await.gauges());
                    reports = std::time::Instant::now();
                }
            }
        }),
    );
    let arena = app.clone();
    reliability::supervise(
        "snow",
        tokio::spawn(async move {
            let mut tick = tokio::time::interval(Duration::from_millis(50));
            tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
            loop {
                let planned = tick.tick().await;
                arena.drive(Loop::Snow, planned).await;
            }
        }),
    );
    let pictures = app.clone();
    reliability::supervise(
        "art",
        tokio::spawn(async move {
            let mut tick = tokio::time::interval(Duration::from_millis(8));
            tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
            loop {
                let planned = tick.tick().await;
                let mut hub = pictures.lock(Time::ArtWait, Time::ArtHeld).await;
                let _run = Loop::Art.start(planned);
                if !hub.store.uncertain() && !hub.stopping {
                    hub.deliver_art(now());
                }
            }
        }),
    );
    let stop = Handle::new();
    let handle = stop.clone();
    let stopping = app.clone();
    let mut term = signal(SignalKind::terminate())?;
    let mut interrupt = signal(SignalKind::interrupt())?;
    tokio::spawn(async move {
        tokio::select! {_=term.recv()=>{},_=interrupt.recv()=>{}}
        reliability::begin_shutdown();
        stopping.room().await.stopping = true;
        handle.graceful_shutdown(Some(Duration::from_secs(3)));
    });
    let make = app
        .clone()
        .routes()
        .into_make_service_with_connect_info::<SocketAddr>();
    let started = stop.clone();
    let encrypted = tls.is_some();
    tokio::spawn(async move {
        if started.listening().await.is_some() {
            reliability::ready();
            event(
                "info",
                "service.ready",
                json!({"capacity":capacity,"tls":encrypted,"port":port,"schema":4}),
            );
        }
    });
    macro_rules! run {
        ($server:expr) => {{
            let mut server = $server.handle(stop);
            server
                .http_builder()
                .http1()
                .timer(TokioTimer::new())
                .header_read_timeout(Duration::from_secs(6))
                .max_buf_size(16_384)
                .max_headers(48);
            server.http_builder().http2().max_concurrent_streams(24);
            server.serve(make).await
        }};
    }
    // Small pose frames and acknowledgements should not queue behind delayed TCP ACKs.
    let fast = axum_server::accept::NoDelayAcceptor::new();
    let result = if let Some(tls) = tls {
        run!(
            axum_server::bind_rustls(addr, tls)
                .map(|a| a.handshake_timeout(Duration::from_secs(6)).acceptor(fast))
        )
    } else {
        run!(axum_server::bind(addr).acceptor(fast))
    };
    reliability::begin_shutdown();
    let drained = tokio::time::timeout(Duration::from_secs(34), async {
        let stored = app.shutdown().await;
        journal.stop().await?;
        stored
    })
    .await;
    monitor.finish(result.is_ok() && matches!(&drained, Ok(Ok(()))))?;
    result?;
    drained.context("存档线程未在停机预算内排空")?
}
