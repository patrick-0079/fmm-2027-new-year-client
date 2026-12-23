mod admin;
mod art;
mod auth;
mod catalog;
mod db;
mod game;
mod http;
mod room;
mod scene;
mod session;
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
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?
        .block_on(serve(&path))
}

async fn serve(path: &Path) -> Result<()> {
    let _instance = admin::exclusive(path)?.context("数据库已被其他游戏进程使用")?;
    let host: IpAddr = env::var("FMM_BIND")
        .unwrap_or_else(|_| "127.0.0.1".into())
        .parse()?;
    let port = env::var("PORT")
        .unwrap_or_else(|_| "15790".into())
        .parse()?;
    let addr = SocketAddr::new(host, port);
    let capacity = env::var("FMM_CAPACITY")
        .unwrap_or_else(|_| "50".into())
        .parse()?;
    ensure!((1..=100).contains(&capacity), "房间容量为 1 至 100 人");
    let clients = env::var("FMM_CLIENT_ORIGINS").context("缺少 FMM_CLIENT_ORIGINS")?;
    let tls = match (env::var_os("FMM_CERT"), env::var_os("FMM_KEY")) {
        (Some(cert), Some(key)) => {
            let tls = RustlsConfig::from_pem_file(&cert, &key).await?;
            let config = tls.clone();
            let mut hup = signal(SignalKind::hangup())?;
            tokio::spawn(async move {
                while hup.recv().await.is_some() {
                    match config.reload_from_pem_file(&cert, &key).await {
                        Ok(()) => eprintln!("TLS certificate reloaded"),
                        Err(_) => eprintln!("TLS reload failed, keeping active certificate"),
                    }
                }
            });
            Some(tls)
        }
        (None, None) if host.is_loopback() => None,
        _ => anyhow::bail!("非环回监听必须同时提供 FMM_CERT 和 FMM_KEY"),
    };
    let db = admin::open_db(path)?;
    let app = http::App::new(room::Hub::new(db, capacity)?, &clients)?;
    let events = admin::listen(path)?;
    let accounts = app.clone();
    tokio::spawn(admin::receive(events, move |op| accounts.room().admin(op)));
    let clock = app.clone();
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(Duration::from_millis(100));
        tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            tick.tick().await;
            clock.room().tick(now());
        }
    });
    let arena = app.clone();
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(Duration::from_millis(50));
        tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            tick.tick().await;
            arena.room().snow_tick(now());
        }
    });
    let pictures = app.clone();
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(Duration::from_millis(8));
        tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            tick.tick().await;
            pictures.room().deliver_art(now());
        }
    });
    let stop = Handle::new();
    let handle = stop.clone();
    let mut term = signal(SignalKind::terminate())?;
    let mut interrupt = signal(SignalKind::interrupt())?;
    tokio::spawn(async move {
        tokio::select! {_=term.recv()=>{},_=interrupt.recv()=>{}}
        handle.graceful_shutdown(Some(Duration::from_secs(3)));
    });
    let make = app
        .routes()
        .into_make_service_with_connect_info::<SocketAddr>();
    eprintln!(
        "fmm-v3 game API, capacity={capacity}, TLS={}",
        tls.is_some()
    );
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
            server.serve(make).await?;
        }};
    }
    // Small pose frames and acknowledgements should not queue behind delayed TCP ACKs.
    let fast = axum_server::accept::NoDelayAcceptor::new();
    if let Some(tls) = tls {
        run!(
            axum_server::bind_rustls(addr, tls)
                .map(|a| a.handshake_timeout(Duration::from_secs(6)).acceptor(fast))
        )
    } else {
        run!(axum_server::bind(addr).acceptor(fast))
    }
    Ok(())
}
