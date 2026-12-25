//! Game API only. There is deliberately no static file service, SPA fallback,
//! URL bearer token, cookie or account registration endpoint.
use crate::{
    now,
    room::{Connection, Hub, INVALID, Pending},
    session::{Fault, Step, is_key},
    wire::{self, PROTOCOL},
};
use anyhow::{Result, ensure};
use axum::{
    Router,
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

use crate::metrics::{Count, Span, Time};
use tokio::sync::{OwnedRwLockReadGuard, OwnedRwLockWriteGuard, RwLock};
pub struct RoomGuard<'a> {
    lock: MutexGuard<'a, Hub>,
    _time: Span,
    permit: Option<OwnedRwLockWriteGuard<()>>,
}
impl RoomGuard<'_> {
    pub(crate) fn take_permit(&mut self) -> OwnedRwLockWriteGuard<()> {
        self.permit.take().expect("actor gate")
    }
}
impl std::ops::Deref for RoomGuard<'_> {
    type Target = Hub;
    fn deref(&self) -> &Hub {
        &self.lock
    }
}
impl std::ops::DerefMut for RoomGuard<'_> {
    fn deref_mut(&mut self) -> &mut Hub {
        &mut self.lock
    }
}
#[derive(Clone)]
pub struct App {
    hub: Arc<Mutex<Hub>>,
    gate: Option<Arc<RwLock<()>>>,
    origins: Arc<Vec<String>>,
    logins: Arc<tokio::sync::Semaphore>,
    compute: Arc<tokio::sync::Semaphore>,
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
            gate: hub.actors_enabled().then(|| Arc::new(RwLock::new(()))),
            hub: Arc::new(Mutex::new(hub)),
            origins: Arc::new(allowed),
            logins: Arc::new(tokio::sync::Semaphore::new(90)),
            compute: Arc::new(tokio::sync::Semaphore::new(1)),
        })
    }
    pub async fn admin(&self, op: crate::admin::Operation) -> Result<()> {
        let reply = {
            let hub = self.room().await;
            ensure!(!hub.stopping, "正在关服");
            hub.store.admin(op)?
        };
        let saved = reply.await?;
        self.room().await.refresh(now());
        saved
    }
    async fn connect(&self, token: String) -> Result<Connection, u16> {
        let (id, serial, reply) = self.room().await.begin_join(&token, now())?;
        let loaded = reply
            .await
            .unwrap_or_else(|_| Err(anyhow::anyhow!("存档线程未响应")));
        self.room()
            .await
            .finish_join(token, id, serial, loaded, now())
    }
    pub async fn shutdown(&self) -> Result<()> {
        let writer = {
            let mut hub = self.room().await;
            hub.stopping = true;
            hub.store.clone()
        };
        let drained = timeout(Duration::from_secs(25), async {
            while !self.room().await.drain_progress(now()) {
                tokio::time::sleep(Duration::from_millis(25)).await;
            }
        })
        .await;
        // FIFO shutdown is also a barrier for already accepted reliable saves.
        writer.stop().await?;
        ensure!(drained.is_ok(), "待存进度写回超时，关服前未能全部确认");
        Ok(())
    }
    pub async fn room(&self) -> RoomGuard<'_> {
        self.lock(Time::SessionWait, Time::SessionHeld).await
    }
    pub async fn lock(&self, wait: Time, held: Time) -> RoomGuard<'_> {
        let requested = std::time::Instant::now();
        let permit = match &self.gate {
            Some(gate) => Some(gate.clone().write_owned().await),
            None => None,
        };
        let lock = self.hub.lock().expect("game hub");
        wait.record(requested.elapsed());
        let mut room = RoomGuard {
            lock,
            _time: held.span(),
            permit,
        };
        if room.actors_enabled() {
            room.finish_rooms()
        }
        room
    }
    pub(crate) async fn shared_permit(&self) -> Option<OwnedRwLockReadGuard<()>> {
        let gate = self.gate.as_ref()?;
        let _time = Time::ActorBarrier.span();
        Some(gate.clone().read_owned().await)
    }
    // Only the session read and a job with its own gate permit may use this
    // path. Cross-room operations always go through lock().
    pub(crate) fn concurrent<T>(&self, f: impl FnOnce(&mut Hub) -> T) -> T {
        let requested = std::time::Instant::now();
        let mut hub = self.hub.lock().expect("game hub");
        Time::ActorWait.record(requested.elapsed());
        let _time = Time::ActorHeld.span();
        f(&mut hub)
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
const MEDIA: &str = "application/octet-stream";

fn binary(payload: serde_json::Value) -> Response {
    ([(CONTENT_TYPE, MEDIA)], wire::seal(wire::raw(&payload))).into_response()
}

#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields)]
struct Empty {}

async fn read_api<T: serde::de::DeserializeOwned>(req: Request) -> Result<T, Fault> {
    if req
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|h| h.to_str().ok())
        != Some(MEDIA)
    {
        return Err(Fault::Invalid);
    }
    let data = to_bytes(req.into_body(), 2048)
        .await
        .map_err(|_| Fault::Invalid)?;
    wire::payload(&data)
        .and_then(wire::map)
        .ok_or(Fault::Invalid)
}
impl IntoResponse for Fault {
    fn into_response(self) -> Response {
        let (status, error) = match self {
            Self::Invalid => (StatusCode::BAD_REQUEST, "请求格式错误"),
            Self::Unauthorized => (StatusCode::UNAUTHORIZED, "登录无效，请重新登录"),
            Self::Forbidden => (StatusCode::FORBIDDEN, "来源未获允许"),
            Self::Limited => (StatusCode::TOO_MANY_REQUESTS, "请求频繁，请稍后重试"),
            Self::Temporary => (StatusCode::SERVICE_UNAVAILABLE, "服务暂忙，请稍后重试"),
            Self::Busy => (StatusCode::CONFLICT, "花园已满，请稍后再试"),
        };
        let retry = match self {
            Self::Temporary => Some(crate::reliability::retry_ms().div_ceil(1000)),
            Self::Limited => Some(2),
            Self::Busy => Some(5),
            _ => None,
        };
        let mut response =
            (status, binary(json!({"error":error,"retryAfter":retry}))).into_response();
        if let Some(n) = retry {
            response
                .headers_mut()
                .insert("retry-after", HeaderValue::from(n));
        }
        response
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
    } else if app.concurrent(|hub| hub.store.uncertain() || hub.stopping) {
        Fault::Temporary.into_response()
    } else if path != "/api/login"
        && path != "/ws"
        && token(req.headers())
            .ok()
            .and_then(|s| app.concurrent(|hub| hub.auth.active(s, now())))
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
        // Framework rejections can have a plain text body. Keep the HTTP
        // status and negotiation headers but never echo text to a client.
        if response
            .headers()
            .get(CONTENT_TYPE)
            .is_some_and(|v| v != MEDIA)
        {
            response.headers_mut().remove(CONTENT_TYPE);
            response.headers_mut().remove(CONTENT_LENGTH);
            *response.body_mut() = axum::body::Body::empty();
        }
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
    let request = read_api(req).await?;
    Count::Logins.hit();
    let _login = Time::LoginRun.span();
    let phase = {
        let mut room = app.lock(Time::LoginWait, Time::LoginHeld).await;
        if room.stopping {
            return Err(Fault::Temporary);
        }
        let at = now();
        if matches!(&request, crate::session::Login::Start { .. }) && !room.login_allowed(at) {
            return Err(Fault::Temporary);
        }
        room.refresh(at);
        match room.auth.login(remote.ip(), request, at)? {
            Step::Ready(answer, barrier) => {
                room.revoke(at);
                Err((answer, barrier))
            }
            Step::Begin(begin) => Ok((begin, room.setup.clone())),
        }
    };
    let (begin, setup) = match phase {
        Ok(v) => v,
        Err((answer, barrier)) => {
            crate::archive::committed(barrier)
                .await
                .map_err(|_| Fault::Temporary)?;
            let hub = app.room().await;
            if hub.store.uncertain() || hub.stopping {
                return Err(Fault::Temporary);
            }
            hub.auth
                .active(answer["token"].as_str().unwrap_or_default(), now())
                .ok_or(Fault::Unauthorized)?;
            return Ok(binary(answer));
        }
    };
    // No hub guard during the expensive part of the handshake. Keep the
    // permit inside the task so HTTP cancellation cannot defeat the limit.
    let slot = app
        .logins
        .clone()
        .try_acquire_owned()
        .map_err(|_| Fault::Temporary)?;
    let wait = Time::LoginQueue.span();
    let permit = app
        .compute
        .clone()
        .acquire_owned()
        .await
        .map_err(|_| Fault::Temporary)?;
    drop(wait);
    let proof = tokio::task::spawn_blocking(move || {
        let _permits = (slot, permit);
        let _time = Time::LoginCompute.span();
        begin.run(&setup)
    })
    .await
    .map_err(|_| Fault::Temporary)??;
    let mut hub = app.lock(Time::LoginWait, Time::LoginHeld).await;
    if hub.stopping || hub.store.uncertain() {
        return Err(Fault::Temporary);
    }
    hub.refresh(now());
    Ok(binary(hub.auth.challenge(proof, now())?))
}
async fn me(State(app): State<App>, headers: HeaderMap) -> Result<Response, Fault> {
    let hub = app.room().await;
    if hub.store.uncertain() {
        return Err(Fault::Temporary);
    }
    let id = hub
        .auth
        .active(token(&headers)?, now())
        .ok_or(Fault::Unauthorized)?;
    Ok(binary(
        json!({"name":hub.auth.users.by_id[&id].name,"at":now()}),
    ))
}
async fn ticket(
    State(app): State<App>,
    headers: HeaderMap,
    req: Request,
) -> Result<Response, Fault> {
    let session = token(&headers)?;
    let _: Empty = read_api(req).await?;
    let mut hub = app.room().await;
    hub.available(session, now())?;
    Ok(binary(hub.auth.ticket(session, now())?))
}
async fn logout(
    State(app): State<App>,
    headers: HeaderMap,
    req: Request,
) -> Result<Response, Fault> {
    let session = token(&headers)?;
    let _: Empty = read_api(req).await?;
    let (id, barrier) = {
        let mut hub = app.room().await;
        if hub.store.uncertain() {
            return Err(Fault::Temporary);
        }
        let id = hub.auth.active(session, now()).ok_or(Fault::Unauthorized)?;
        let barrier = hub.auth.logout(session)?;
        hub.revoke(now());
        (id, barrier)
    };
    crate::archive::committed(barrier)
        .await
        .map_err(|_| Fault::Temporary)?;
    crate::diagnostics::event("info", "auth.logout", json!({"player":id}));
    Ok(binary(json!({"ok":true})))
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
        let mut hub = app.room().await;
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

fn stage_batch(
    frames: &mut tokio::sync::mpsc::Receiver<crate::room::Queued>,
    batch: &mut std::collections::VecDeque<crate::room::Queued>,
) -> u64 {
    // Never move a frame to the socket until its checkpoint is committed.
    let mut size: usize = batch.iter().map(|f| f.data.len()).sum();
    while batch.len() < 24 && size < 16 * 1024 {
        let Ok(frame) = frames.try_recv() else { break };
        size += frame.data.len();
        batch.push_back(frame);
    }
    batch.iter().map(|f| f.checkpoint).max().unwrap_or_default()
}
async fn send_ready(
    socket: &mut WebSocket,
    batch: &mut std::collections::VecDeque<crate::room::Queued>,
    permit: &crate::session::Permit,
    resumed: Option<std::time::Instant>,
) -> Result<()> {
    let mut fed = 0;
    while let Some(frame) = batch.front() {
        if !permit.can_send() {
            return Ok(());
        }
        let since = resumed.map_or(frame.since, |at| at.max(frame.since));
        ensure!(since.elapsed() < Duration::from_secs(3));
        Time::SendWait.record(frame.since.elapsed());
        let data = batch.pop_front().unwrap().data;
        fed += data.len();
        socket.feed(Message::Binary(data)).await?;
    }
    if fed > 0 && permit.can_send() {
        socket.flush().await?;
        Count::Outbound.add(fed as u64);
    }
    Ok(())
}

async fn play(app: App, mut socket: WebSocket, token: String) {
    let since = std::time::Instant::now();
    let result = app.connect(token).await;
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
            let mut held = std::collections::VecDeque::with_capacity(24);
            let mut paused = false;
            let mut ignored = 0;
            let mut resumed = None;
            let mut saving = None;
            let mut publishing: Option<(u64, std::time::Instant)> = None;
            let mut deferred = None;
            let mut next_notice = std::time::Instant::now();
            let mut welcomed = false;
            let code = loop {
                if !link.permit.retained() {
                    break crate::room::REVOKED;
                }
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
                        Count::SlowWrites.hit();
                        break 4008;
                    }
                }
                // During an inconclusive audit, consume transport controls only.
                // Never replay moves made while permissions were unknown. Hold
                // complete outgoing frames in order, including durable receipts.
                let waiting = saving.is_some_and(|(mark, _)| !crate::archive::durable(mark));
                let audit = link.permit.blocked();
                if audit || waiting {
                    // A prefetched action must not cross an authorization gap.
                    if deferred.take().is_some() {
                        ignored += 1;
                    }
                    if link.permit.expired()
                        || saving.is_some_and(|(_, start): (u64, std::time::Instant)| {
                            start.elapsed() >= Duration::from_secs(30)
                        })
                    {
                        break 1013;
                    }
                    // Only a generic keepalive may bypass the journal. This
                    // carries neither game state nor an operation receipt.
                    if !audit
                        && waiting
                        && welcomed
                        && std::time::Instant::now() >= next_notice
                        && link.permit.can_send()
                    {
                        let frame =
                            wire::control(&json!({"type":"service","saving":true,"at":now()}));
                        let len = frame.len();
                        if !matches!(
                            timeout(Duration::from_secs(3), socket.send(Message::Binary(frame)))
                                .await,
                            Ok(Ok(()))
                        ) {
                            Count::SlowWrites.hit();
                            break 4008;
                        }
                        Count::Outbound.add(len as u64);
                        next_notice = std::time::Instant::now() + Duration::from_secs(3);
                    }
                    paused = true;
                    tokio::select! {
                        biased;
                        code=&mut link.end=>break code.unwrap_or(1011),
                        input=socket.recv()=>match input {
                          Some(Ok(Message::Ping(_) | Message::Pong(_)))=>{},
                          Some(Ok(Message::Binary(data)))=>{Count::Inbound.add(data.len() as u64);ignored+=1;if ignored>720{break 4008}},
                          Some(Ok(Message::Text(_)))=>break INVALID,
                          _=>break 1001,
                        },
                        _=tokio::time::sleep(Duration::from_millis(60))=>{}
                    }
                    continue;
                }
                if paused {
                    if !app.room().await.resume_transport(
                        id,
                        link.generation,
                        ignored > 0 || saving.is_some(),
                    ) {
                        break 1013;
                    }
                    paused = false;
                    saving = None;
                    ignored = 0;
                    resumed = Some(std::time::Instant::now());
                    next_probe = std::time::Instant::now();
                }
                // A revoke drops the output sender and signals the reason in
                // one critical section. Prioritize the reason even if both
                // channels wake at once. Reads and writes stay fair.
                let ready = tokio::select! {
                    biased;
                    code=&mut link.end=>break code.unwrap_or(1011),
                    ready=async {
                        if let Some((mark, start)) = publishing {
                            let until = start + Duration::from_millis(450);
                            // Clock exchange stays responsive during group commit.
                            // Preserve the very first pending action and stop reading
                            // beyond it, retaining bounded transport backpressure.
                            return tokio::select! {
                                biased;
                                _ = tokio::time::timeout_at(until.into(), crate::archive::committed(mark)) => Ok(held.pop_front()),
                                incoming = socket.recv(), if welcomed && deferred.is_none() => Err(incoming),
                            }
                        }
                        if !held.is_empty() { return Ok(held.pop_front()) }
                        if let Some(m) = deferred.take() { return Err(Some(Ok(m))) }
                        tokio::select!{
                            out=link.frames.recv()=>Ok(out),
                            incoming=socket.recv()=>Err(incoming),
                        }
                    }=>ready,
                    _=tokio::time::sleep_until(next_probe.into())=>continue
                };
                let message = match ready {
                    Ok(Some(frame)) => {
                        held.push_front(frame);
                        if link.permit.blocked() {
                            continue;
                        }
                        if let Some((mark, since)) = publishing.take() {
                            if !crate::archive::durable(mark) {
                                saving = Some((mark, since));
                                // Keep the entire batch and start the independent
                                // storage deadline, never the slow socket deadline.
                                paused = true;
                                continue;
                            }
                        } else {
                            let mark = stage_batch(&mut link.frames, &mut held);
                            if !crate::archive::durable(mark) {
                                publishing = Some((mark, std::time::Instant::now()));
                                continue;
                            }
                        }
                        let write = send_ready(&mut socket, &mut held, &link.permit, resumed);
                        if !matches!(timeout(Duration::from_secs(3), write).await, Ok(Ok(()))) {
                            if !link.permit.retained() {
                                break crate::room::REVOKED;
                            }
                            if link.permit.blocked() {
                                break 1013;
                            }
                            Count::SlowWrites.hit();
                            break 4008;
                        }
                        welcomed |= held.is_empty();
                        continue;
                    }
                    Err(Some(Ok(message))) => message,
                    _ => break 1001,
                };
                if link.permit.blocked() {
                    paused = true;
                    ignored += 1;
                    continue;
                }
                if publishing.is_some()
                    && let Message::Binary(data) = &message
                    && !(data.len() == 9 && data[0] == 0x73)
                {
                    deferred = Some(message);
                    continue;
                }
                if let Message::Binary(data) = &message {
                    Count::Inbound.add(data.len() as u64);
                    Count::Messages.hit();
                    frames += 1;
                    bytes += data.len() as u64;
                    if app.gate.is_some() {
                        match app.direct(id, link.generation, data).await {
                            Ok(true) => continue,
                            Err(code) => break code,
                            Ok(false) => {}
                        }
                    }
                }
                let waiting = {
                    let mut hub = app.lock(Time::MessageWait, Time::MessageHeld).await;
                    let at = now();
                    if let Err(code) = hub.check(id, link.generation, at) {
                        if code == 1013 && link.permit.retained() {
                            paused = true;
                            ignored += 1;
                            continue;
                        }
                        break code;
                    }
                    match message {
                        Message::Binary(data) => match hub.binary(id, &data, at, welcomed) {
                            Ok(wait) => wait,
                            Err(code) => break code,
                        },
                        Message::Pong(value) => {
                            if let Some((nonce, sent)) = probe
                                && value.as_ref() == nonce
                            {
                                rtt = sent.elapsed().as_millis().clamp(1, 9999) as u16;
                                Time::RoundTrip.record(sent.elapsed());
                                hub.latency(id, rtt);
                                probe = None;
                            }
                            Pending::Done
                        }
                        Message::Ping(_) => Pending::Done,
                        Message::Close(_) => break 1000,
                        Message::Text(_) => break INVALID,
                    }
                };
                match waiting {
                    Pending::Done => {}
                    Pending::Clock(frame) => {
                        // Only an authenticated, validated Pong can bypass a
                        // room checkpoint. Never bypass a session fence.
                        if link.permit.can_send() {
                            let size = frame.len();
                            if !matches!(
                                timeout(
                                    Duration::from_secs(3),
                                    socket.send(Message::Binary(frame))
                                )
                                .await,
                                Ok(Ok(()))
                            ) {
                                Count::SlowWrites.hit();
                                break 4008;
                            }
                            Count::Frames.hit();
                            Count::Outbound.add(size as u64);
                        }
                    }
                    Pending::Volley | Pending::TownSnow => {
                        if matches!(waiting, Pending::TownSnow) {
                            // No timer or artificial delay for a dodge-sensitive
                            // projectile. Give other ready sockets a single turn.
                            tokio::task::yield_now().await;
                        } else {
                            tokio::time::sleep(Duration::from_millis(1)).await;
                        }
                        app.lock(Time::SaveWait, Time::SaveHeld)
                            .await
                            .flush_shots(now());
                    }
                    Pending::Write(op) => {
                        let (op, status) = op.resolve().await;
                        app.lock(Time::SaveWait, Time::SaveHeld)
                            .await
                            .complete(op, status, now());
                    }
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
            if matches!(code, 1000 | 4001 | 4004) {
                Count::OrderlyClose.hit()
            } else {
                Count::UnexpectedClose.hit()
            }
            app.room().await.leave(id, link.generation);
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
