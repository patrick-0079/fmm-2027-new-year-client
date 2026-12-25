//! Authentication on every request and frame. Account records are reloaded on
//! local admin changes only. Normal message processing never performs SQL here.
use crate::{
    archive::{self, Lease},
    auth,
    db::{Accounts, Identity},
    store::Fence,
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{collections::HashMap, net::IpAddr};

struct Pending {
    state: auth::Challenge,
    id: Option<Identity>,
    until: i64,
    ip: IpAddr,
}
use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};
struct Session {
    id: Identity,
    until: i64,
    priority_until: i64,
    valid: Arc<AtomicBool>,
}
impl Drop for Session {
    fn drop(&mut self) {
        self.valid.store(false, Ordering::Release);
    }
}
pub struct Permit {
    fence: Fence,
    id: Identity,
    until: i64,
    valid: Arc<AtomicBool>,
}
impl Permit {
    pub fn retained(&self) -> bool {
        self.valid.load(Ordering::Acquire)
            && self.until > crate::now()
            && self.fence.confirmed(self.id)
    }
    pub fn blocked(&self) -> bool {
        self.fence.uncertain()
    }
    pub fn can_send(&self) -> bool {
        self.retained() && !self.blocked()
    }
    pub fn expired(&self) -> bool {
        self.fence.blocked_ms() >= 10_000
    }
}
struct Ticket {
    token: String,
    until: i64,
}
#[derive(Default)]
pub struct Budget {
    at: i64,
    used: u32,
}
impl Budget {
    pub fn allow(&mut self, now: i64, ms: i64, limit: u32) -> bool {
        if now - self.at >= ms {
            self.at = now;
            self.used = 0
        }
        if self.used >= limit {
            return false;
        }
        self.used += 1;
        true
    }
}

#[derive(Deserialize)]
#[serde(untagged, deny_unknown_fields)]
pub enum Login {
    Start { user: String, request: String },
    Finish { challenge: String, proof: String },
    Resume { resume: String },
}
pub enum Fault {
    Temporary,
    Invalid,
    Limited,
    Unauthorized,
    Forbidden,
    Busy,
}
type Outcome<T> = Result<T, Fault>;

pub struct Begin {
    user: String,
    request: String,
    ip: IpAddr,
    account: Option<(Identity, String)>,
}
pub struct Proof {
    state: auth::Challenge,
    response: String,
    ip: IpAddr,
    id: Option<Identity>,
}
impl Begin {
    pub fn run(self, setup: &auth::Setup) -> Outcome<Proof> {
        let (state, response) = auth::begin(
            setup,
            &self.user,
            self.account.as_ref().map(|a| a.1.as_str()),
            &self.request,
        )
        .ok_or(Fault::Invalid)?;
        Ok(Proof {
            state,
            response,
            ip: self.ip,
            id: self.account.map(|a| a.0),
        })
    }
}
pub enum Step {
    Begin(Begin),
    Ready(Value, u64),
}
pub struct Access {
    fence: Fence,
    pub users: Accounts,
    pending: HashMap<String, Pending>,
    sessions: HashMap<String, Session>,
    tickets: HashMap<String, Ticket>,
    ip: HashMap<IpAddr, Budget>,
    per_user: HashMap<String, Budget>,
    global: Budget,
    recovering: HashMap<[u8; 32], (Identity, i64, i64)>,
    attempts: Budget,
}
pub fn is_key(s: &str) -> bool {
    s.len() == 64
        && s.bytes()
            .all(|v| v.is_ascii_hexdigit() && !v.is_ascii_uppercase())
}
impl Access {
    pub fn new(users: Accounts, fence: Fence) -> Self {
        Self {
            users,
            fence,
            pending: HashMap::new(),
            sessions: HashMap::new(),
            tickets: HashMap::new(),
            ip: HashMap::new(),
            per_user: HashMap::new(),
            global: Budget::default(),
            attempts: Budget::default(),
            recovering: HashMap::new(),
        }
    }
    pub fn restore_lease(&mut self, lease: Lease, until: i64) {
        if self.users.valid(lease.user) && self.fence.valid(lease.user) {
            self.recovering
                .insert(lease.digest, (lease.user, lease.expires, until));
        }
    }
    pub fn identity(&self, token: &str) -> Option<Identity> {
        self.sessions.get(token).map(|s| s.id)
    }
    fn issue(&mut self, id: Identity, until: i64, recovered: bool) -> Outcome<Step> {
        let token = auth::token();
        let secret = auth::token();
        let lease = Lease {
            user: id,
            expires: until,
            digest: Lease::digest(&secret),
        };
        let barrier =
            archive::put((archive::LEASE, id.id.into()), &lease).map_err(|_| Fault::Temporary)?;
        self.recovering.retain(|_, (owner, _, _)| owner.id != id.id);
        self.sessions.retain(|_, s| s.id.id != id.id);
        self.tickets
            .retain(|_, t| self.sessions.contains_key(&t.token));
        self.sessions.insert(
            token.clone(),
            Session {
                id,
                until,
                priority_until: 0,
                valid: Arc::new(AtomicBool::new(true)),
            },
        );
        if recovered {
            crate::metrics::Count::WsResume.hit()
        }
        crate::diagnostics::event(
            "info",
            "login.ok",
            json!({"player":id.id,"recovered":recovered}),
        );
        let mut reply = json!({"token":token});
        if archive::enabled() {
            reply["resume"] = json!(secret)
        }
        Ok(Step::Ready(reply, barrier))
    }
    pub fn disconnected(&mut self, token: &str, at: i64) {
        if let Some(s) = self.sessions.get_mut(token) {
            s.priority_until = at.saturating_add(90_000).min(s.until)
        }
    }
    pub fn returning(&self, token: &str, at: i64) -> bool {
        self.sessions
            .get(token)
            .is_some_and(|s| s.priority_until > at)
    }
    pub fn permit(&self, token: &str) -> Option<Permit> {
        self.sessions.get(token).map(|s| Permit {
            fence: self.fence.clone(),
            valid: s.valid.clone(),
            id: s.id,
            until: s.until,
        })
    }
    pub fn active(&self, token: &str, at: i64) -> Option<u16> {
        if self.fence.uncertain() {
            return None;
        }
        self.retained(token, at)
    }
    // Test whether the connection has been affirmatively revoked, without
    // letting an inconclusive audit authorize any action or data transfer.
    pub fn retained(&self, token: &str, at: i64) -> Option<u16> {
        self.sessions
            .get(token)
            .filter(|s| s.until > at && self.users.valid(s.id) && self.fence.confirmed(s.id))
            .map(|s| s.id.id)
    }
    pub fn challenge(&mut self, proof: Proof, at: i64) -> Outcome<Value> {
        let Proof {
            state,
            response,
            ip,
            id,
        } = proof;
        if self.pending.len() >= 256 {
            return Err(Fault::Limited);
        }
        // Finish the same exchange for absent and revoked identities.
        let id = id.filter(|&id| self.users.valid(id) && self.fence.valid(id));
        let key = auth::token();
        self.pending.insert(
            key.clone(),
            Pending {
                state,
                id,
                ip,
                until: at + 30_000,
            },
        );
        Ok(json!({"challenge":key,"response":response}))
    }
    pub fn login(&mut self, ip: IpAddr, input: Login, at: i64) -> Outcome<Step> {
        if self.fence.uncertain() {
            return Err(Fault::Temporary);
        }
        if archive::blocked() {
            return Err(Fault::Temporary);
        }
        match input {
            Login::Resume { resume } => {
                // Only loaded after an unclean transition, never for a clean
                // restart or a second device on a healthy running server.
                if !is_key(&resume) {
                    return Err(Fault::Unauthorized);
                }
                if !self.attempts.allow(at, 1000, 180) {
                    return Err(Fault::Limited);
                }
                let (id, expires, until) = self
                    .recovering
                    .get(&Lease::digest(&resume))
                    .copied()
                    .ok_or(Fault::Unauthorized)?;
                if expires <= at
                    || until <= at
                    || !self.users.valid(id)
                    || !self.fence.valid(id)
                    || self.sessions.values().any(|s| s.id.id == id.id)
                {
                    return Err(Fault::Unauthorized);
                }
                self.issue(id, expires, true)
            }
            Login::Start { user, request } => {
                if !is_key(&user) || request.len() > 512 {
                    return Err(Fault::Invalid);
                }
                if self.pending.len() >= 256
                    || !self.global.allow(at, 1000, 90)
                    || !self.ip.entry(ip).or_default().allow(at, 60_000, 90)
                    || !self
                        .per_user
                        .entry(user.clone())
                        .or_default()
                        .allow(at, 60_000, 8)
                {
                    return Err(Fault::Limited);
                }
                let account = self.users.user(&user).map(|a| (a.id, a.record.clone()));
                Ok(Step::Begin(Begin {
                    user,
                    request,
                    account,
                    ip,
                }))
            }
            Login::Finish { challenge, proof } => {
                let p = self.pending.remove(&challenge).ok_or(Fault::Unauthorized)?;
                if p.until <= at || ip != p.ip || !auth::finish(p.state, &proof) {
                    return Err(Fault::Unauthorized);
                }
                let id =
                    p.id.filter(|id| self.users.valid(*id) && self.fence.valid(*id))
                        .ok_or(Fault::Unauthorized)?;
                self.issue(id, at + 12 * 3_600_000, false)
            }
        }
    }
    pub fn ticket(&mut self, token: &str, at: i64) -> Outcome<Value> {
        self.active(token, at).ok_or(Fault::Unauthorized)?;
        self.tickets.retain(|_, t| t.token != token);
        let ticket = auth::token();
        self.tickets.insert(
            ticket.clone(),
            Ticket {
                token: token.into(),
                until: at + 10_000,
            },
        );
        Ok(json!({"ticket":ticket}))
    }
    pub fn redeem(&mut self, key: &str, at: i64) -> Outcome<String> {
        let t = self
            .tickets
            .remove(key)
            .filter(|t| t.until > at)
            .ok_or(Fault::Unauthorized)?;
        self.active(&t.token, at).ok_or(Fault::Unauthorized)?;
        Ok(t.token)
    }
    pub fn logout(&mut self, token: &str) -> Outcome<u64> {
        let id = self.sessions.get(token).ok_or(Fault::Unauthorized)?.id.id;
        let mark = archive::delete((archive::LEASE, id.into())).map_err(|_| Fault::Temporary)?;
        self.sessions.remove(token);
        self.tickets.retain(|_, t| t.token != token);
        Ok(mark)
    }
    pub fn sweep(&mut self, at: i64) {
        self.recovering.retain(|_, (user, expires, until)| {
            *expires > at && *until > at && self.users.valid(*user) && self.fence.confirmed(*user)
        });
        self.pending.retain(|_, p| {
            p.until > at
                && p.id
                    .is_none_or(|id| self.users.valid(id) && self.fence.confirmed(id))
        });
        self.sessions
            .retain(|_, s| s.until > at && self.users.valid(s.id) && self.fence.confirmed(s.id));
        self.tickets
            .retain(|_, t| t.until > at && self.sessions.contains_key(&t.token));
        self.ip.retain(|_, b| at - b.at < 60_000);
        self.per_user.retain(|_, b| at - b.at < 60_000);
    }
}
