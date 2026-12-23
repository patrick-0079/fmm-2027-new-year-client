//! Game API only. There is deliberately no static file service, SPA fallback,
//! URL bearer token, cookie or account registration endpoint.
use crate::{
    now,
    room::{Hub, INVALID},
    session::{Fault, is_key},
    wire::{self, PROTOCOL},
};
use anyhow::{Result, ensure};
use axum::{
    Json, Router,
    body::to_bytes,
    extract::{
        ConnectInfo, Request, State, WebSocketUpgrade,
        ws::{CloseFrame, Message, WebSocket},
    },
    http::{HeaderMap, HeaderValue, Method, StatusCode, header::*},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use futures_util::SinkExt;
use serde_json::json;
use std::{
    net::SocketAddr,
    sync::{Arc, Mutex, MutexGuard},
    time::Duration,
};
use tokio::time::timeout;
use url::Url;

#[derive(Clone)]
pub struct App {
    hub: Arc<Mutex<Hub>>,
    origins: Arc<Vec<String>>,
}
impl App {
    pub fn new(hub: Hub, origins: &str) -> Result<Self> {
        let mut allowed = vec![];
        for origin in origins.split(',').map(str::trim) {
            let url = Url::parse(origin)?;
            ensure!(
                url.origin().ascii_serialization() == origin
                    && (url.scheme() == "https"
                        || (url.scheme() == "http"
                            && matches!(
                                url.host_str(),
                                Some("localhost" | "127.0.0.1" | "[::1]")
                            ))),
                "联机站必须是完整的 HTTPS 源，本地调试仅允许环回地址"
            );
            allowed.push(origin.to_owned());
        }
        ensure!(!allowed.is_empty());
        Ok(Self {
            hub: Arc::new(Mutex::new(hub)),
            origins: Arc::new(allowed),
        })
    }
    pub fn room(&self) -> MutexGuard<'_, Hub> {
        self.hub.lock().expect("game hub")
    }
    pub fn routes(self) -> Router {
        Router::new()
            .route("/api/login", post(login).head(probe))
            .route("/api/me", get(me))
            .route("/api/ticket", post(ticket))
            .route("/api/logout", post(logout))
            .route("/ws", get(upgrade))
            .fallback(|| async { StatusCode::NOT_FOUND })
            .layer(middleware::from_fn_with_state(self.clone(), guard))
            .with_state(self)
    }
}
impl IntoResponse for Fault {
    fn into_response(self) -> Response {
        let (status, error) = match self {
            Self::Invalid => (StatusCode::BAD_REQUEST, "请求格式错误"),
            Self::Unauthorized => (StatusCode::UNAUTHORIZED, "登录无效，请重新登录"),
            Self::Forbidden => (StatusCode::FORBIDDEN, "来源未获允许"),
            Self::Limited => (StatusCode::TOO_MANY_REQUESTS, "请求频繁，请稍后重试"),
            Self::Busy => (StatusCode::CONFLICT, "花园已满，请稍后再试"),
        };
        (status, Json(json!({"error":error}))).into_response()
    }
}
fn token(headers: &HeaderMap) -> Result<&str, Fault> {
    headers
        .get(AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "))
        .filter(|s| is_key(s))
        .ok_or(Fault::Unauthorized)
}
async fn guard(State(app): State<App>, req: Request, next: Next) -> Response {
    let endpoint = match req.uri().path() {
        "/api/login" => "login",
        "/api/logout" => "logout",
        "/api/me" => "me",
        "/api/ticket" => "ticket",
        "/ws" => "ws",
        _ => "other",
    };
    let Some(origin) = req
        .headers()
        .get(ORIGIN)
        .cloned()
        .filter(|v| app.origins.iter().any(|s| s.as_bytes() == v.as_bytes()))
    else {
        crate::diagnostics::limited("http.origin", || json!({"endpoint":endpoint}));
        return Fault::Forbidden.into_response();
    };
    let path = req.uri().path();
    let mut response = if req.uri().query().is_some() {
        Fault::Invalid.into_response()
    } else if req.method() == Method::OPTIONS {
        if !matches!(
            path,
            "/api/login" | "/api/ticket" | "/api/logout" | "/api/me"
        ) || !req.headers().contains_key(ACCESS_CONTROL_REQUEST_METHOD)
        {
            Fault::Forbidden.into_response()
        } else {
            let mut preflight = StatusCode::NO_CONTENT.into_response();
            let h = preflight.headers_mut();
            h.insert(
                ACCESS_CONTROL_ALLOW_METHODS,
                HeaderValue::from_static("GET, HEAD, POST"),
            );
            h.insert(
                ACCESS_CONTROL_ALLOW_HEADERS,
                HeaderValue::from_static("Authorization, Content-Type"),
            );
            h.insert(ACCESS_CONTROL_MAX_AGE, HeaderValue::from_static("600"));
            preflight
        }
    } else if path != "/api/login"
        && path != "/ws"
        && token(req.headers())
            .ok()
            .and_then(|s| app.room().auth.active(s, now()))
            .is_none()
    {
        Fault::Unauthorized.into_response()
    } else {
        match timeout(Duration::from_secs(6), next.run(req)).await {
            Ok(response) => response,
            Err(_) => StatusCode::REQUEST_TIMEOUT.into_response(),
        }
    };
    if response.status().as_u16() >= 400 {
        let status = response.status().as_u16();
        let name = match (endpoint, status) {
            (_, 429) => "http.rate_limit",
            ("login", _) => "login.failed",
            ("ws", _) => "ws.rejected",
            _ => "http.rejected",
        };
        crate::diagnostics::limited(name, || json!({"endpoint":endpoint,"status":status}))
    }
    let h = response.headers_mut();
    h.insert(ACCESS_CONTROL_ALLOW_ORIGIN, origin);
    h.insert(VARY, HeaderValue::from_static("Origin"));
    h.insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    h.insert(X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    h.insert(
        CONTENT_SECURITY_POLICY,
        HeaderValue::from_static("default-src 'none'; frame-ancestors 'none'"),
    );
    response
}
// The browser may check availability without starting a challenge or querying
// the account cache. No body, player count, session or server details.
async fn probe() -> impl IntoResponse {
    (
        StatusCode::NO_CONTENT,
        [
            ("x-fmm-protocol", PROTOCOL),
            ("access-control-expose-headers", "X-FMM-Protocol"),
        ],
    )
}
async fn login(
    State(app): State<App>,
    ConnectInfo(remote): ConnectInfo<SocketAddr>,
    req: Request,
) -> Result<Response, Fault> {
    if !req
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|h| h.to_str().ok())
        .is_some_and(|s| s.split(';').next() == Some("application/json"))
    {
        return Err(Fault::Invalid);
    }
    let data = to_bytes(req.into_body(), 2048)
        .await
        .map_err(|_| Fault::Invalid)?;
    let request = serde_json::from_slice(&data).map_err(|_| Fault::Invalid)?;
    let mut room = app.room();
    let at = now();
    let Hub { auth, db, .. } = &mut *room;
    let answer = auth.login(db, remote.ip(), request, at)?;
    if answer.get("token").is_some() {
        room.revoke(at);
    }
    Ok(Json(answer).into_response())
}
async fn me(State(app): State<App>, headers: HeaderMap) -> Result<Response, Fault> {
    let hub = app.room();
    let id = hub
        .auth
        .active(token(&headers)?, now())
        .ok_or(Fault::Unauthorized)?;
    Ok(Json(json!({"name":hub.auth.users.by_id[&id].name,"at":now()})).into_response())
}
async fn ticket(State(app): State<App>, headers: HeaderMap) -> Result<Response, Fault> {
    let session = token(&headers)?;
    let mut hub = app.room();
    hub.available(session, now())?;
    Ok(Json(hub.auth.ticket(session, now())?).into_response())
}
async fn logout(State(app): State<App>, headers: HeaderMap) -> Result<Response, Fault> {
    let session = token(&headers)?;
    let mut hub = app.room();
    let id = hub.auth.active(session, now()).ok_or(Fault::Unauthorized)?;
    crate::diagnostics::event("info", "auth.logout", json!({"player":id}));
    hub.auth.logout(session);
    hub.revoke(now());
    Ok(Json(json!({"ok":true})).into_response())
}
async fn upgrade(
    State(app): State<App>,
    headers: HeaderMap,
    ws: Result<WebSocketUpgrade, axum::extract::ws::rejection::WebSocketUpgradeRejection>,
) -> Result<Response, Fault> {
    let offered = headers
        .get(SEC_WEBSOCKET_PROTOCOL)
        .and_then(|v| v.to_str().ok())
        .ok_or(Fault::Unauthorized)?;
    let mut list = offered.split(',').map(str::trim);
    if list.next() != Some(PROTOCOL) {
        return Err(Fault::Unauthorized);
    }
    let key = list
        .next()
        .and_then(|s| s.strip_prefix("ticket."))
        .filter(|t| is_key(t))
        .ok_or(Fault::Unauthorized)?;
    if list.next().is_some() {
        return Err(Fault::Invalid);
    }
    let ws = ws.map_err(|_| Fault::Invalid)?;
    let session = {
        let mut hub = app.room();
        let session = hub.auth.redeem(key, now())?;
        hub.available(&session, now())?;
        session
    };
    Ok(ws
        .protocols([PROTOCOL])
        .read_buffer_size(8192)
        .write_buffer_size(16 * 1024)
        .max_write_buffer_size(2 * 1024 * 1024)
        .max_message_size(wire::MAX_INPUT)
        .max_frame_size(wire::MAX_INPUT)
        .on_upgrade(move |socket| play(app, socket, session)))
}

async fn send_ready(
    socket: &mut WebSocket,
    frames: &mut tokio::sync::mpsc::Receiver<crate::room::Queued>,
    mut frame: crate::room::Queued,
) -> Result<()> {
    // Drain only frames already ready. Never wait for a batch to fill.
    let mut size = 0;
    for n in 1..=24 {
        ensure!(frame.since.elapsed() < Duration::from_secs(3));
        size += frame.data.len();
        socket.feed(Message::Binary(frame.data)).await?;
        if n == 24 || size >= 16 * 1024 {
            break;
        }
        let Ok(next) = frames.try_recv() else { break };
        frame = next;
    }
    socket.flush().await?;
    Ok(())
}

async fn play(app: App, mut socket: WebSocket, token: String) {
    let since = std::time::Instant::now();
    let result = app.room().join(token, now());
    let code = match result {
        Err(code) => {
            crate::diagnostics::limited("ws.denied", || json!({"code":code}));
            code
        }
        Ok(mut link) => {
            let id = link.id;
            crate::diagnostics::event(
                "info",
                "ws.open",
                json!({"conn":link.generation,"player":id}),
            );
            let mut frames = 0u64;
            let mut bytes = 0u64;
            let mut rtt = 0u16;
            // Browsers answer transport pings without JS or a client-supplied
            // latency. Only accept the current socket's outstanding nonce.
            let mut probe = None;
            let mut next_probe = std::time::Instant::now();
            let code = loop {
                if std::time::Instant::now() >= next_probe {
                    let sent = std::time::Instant::now();
                    let nonce = rand::random::<[u8; 4]>();
                    probe = Some((nonce, sent));
                    next_probe = sent + Duration::from_secs(5);
                    if !matches!(
                        timeout(
                            Duration::from_secs(3),
                            socket.send(Message::Ping(nonce.to_vec().into()))
                        )
                        .await,
                        Ok(Ok(()))
                    ) {
                        break 4008;
                    }
                }
                // A revoke drops the output sender and signals the reason in
                // one critical section. Prioritize the reason even if both
                // channels wake at once. Reads and writes stay fair.
                let ready = tokio::select! {
                    biased;
                    code=&mut link.end=>break code.unwrap_or(1011),
                    ready=async {tokio::select!{
                        out=link.frames.recv()=>Ok(out),
                        incoming=socket.recv()=>Err(incoming),
                    }}=>ready,
                };
                let message = match ready {
                    Ok(Some(frame)) => {
                        let write = send_ready(&mut socket, &mut link.frames, frame);
                        if !matches!(timeout(Duration::from_secs(3), write).await, Ok(Ok(()))) {
                            break 4008;
                        }
                        continue;
                    }
                    Err(Some(Ok(message))) => message,
                    _ => break 1001,
                };
                let at = now();
                let waiting = {
                    let mut hub = app.room();
                    if let Err(code) = hub.check(id, link.generation, at) {
                        break code;
                    }
                    match message {
                        Message::Binary(data) => {
                            frames += 1;
                            bytes += data.len() as u64;
                            match hub.binary(id, &data, at) {
                                Ok(wait) => wait,
                                Err(code) => break code,
                            }
                        }
                        Message::Pong(value) => {
                            if let Some((nonce, sent)) = probe
                                && value.as_ref() == nonce
                            {
                                rtt = sent.elapsed().as_millis().clamp(1, 9999) as u16;
                                hub.latency(id, rtt);
                                probe = None;
                            }
                            false
                        }
                        Message::Ping(_) => false,
                        Message::Close(_) => break 1000,
                        Message::Text(_) => break INVALID,
                    }
                };
                if waiting {
                    // One pending save per socket. No lock or transaction
                    // across an await. Other players can join the same commit.
                    tokio::time::sleep(Duration::from_millis(1)).await;
                    app.room().flush_saves(now());
                }
            };
            crate::diagnostics::event(
                if matches!(code, 1000 | 4001 | 4004) {
                    "info"
                } else {
                    "warn"
                },
                "ws.close",
                json!({"conn":link.generation,"player":id,"code":code,"duration_ms":since.elapsed().as_millis() as u64,"frames_in":frames,"bytes_in":bytes,"last_rtt_ms":rtt}),
            );
            app.room().leave(id, link.generation);
            code
        }
    };
    let _ = timeout(
        Duration::from_millis(500),
        socket.send(Message::Close(Some(CloseFrame {
            code,
            reason: "".into(),
        }))),
    )
    .await;
}
