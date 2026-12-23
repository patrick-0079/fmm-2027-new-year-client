//! Authentication on every request and frame. Account records are reloaded on
//! local admin changes only. Normal message processing never performs SQL here.
use crate::{
    auth,
    db::{Accounts, Database, Identity},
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
struct Session {
    id: Identity,
    until: i64,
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
}
pub enum Fault {
    Invalid,
    Limited,
    Unauthorized,
    Forbidden,
    Busy,
}
type Outcome<T> = Result<T, Fault>;

pub struct Access {
    pub users: Accounts,
    pending: HashMap<String, Pending>,
    sessions: HashMap<String, Session>,
    tickets: HashMap<String, Ticket>,
    ip: HashMap<IpAddr, Budget>,
    per_user: HashMap<String, Budget>,
    global: Budget,
}
pub fn is_key(s: &str) -> bool {
    s.len() == 64
        && s.bytes()
            .all(|v| v.is_ascii_hexdigit() && !v.is_ascii_uppercase())
}
impl Access {
    pub fn new(users: Accounts) -> Self {
        Self {
            users,
            pending: HashMap::new(),
            sessions: HashMap::new(),
            tickets: HashMap::new(),
            ip: HashMap::new(),
            per_user: HashMap::new(),
            global: Budget::default(),
        }
    }
    pub fn active(&self, token: &str, at: i64) -> Option<u16> {
        self.sessions
            .get(token)
            .filter(|s| s.until > at && self.users.valid(s.id))
            .map(|s| s.id.id)
    }
    pub fn login(&mut self, db: &Database, ip: IpAddr, input: Login, at: i64) -> Outcome<Value> {
        match input {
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
                let account = self.users.user(&user);
                let (state, response) = auth::begin(
                    &db.setup,
                    &user,
                    account.map(|a| a.record.as_str()),
                    &request,
                )
                .ok_or(Fault::Invalid)?;
                let key = auth::token();
                self.pending.insert(
                    key.clone(),
                    Pending {
                        state,
                        id: account.map(|a| a.id),
                        ip,
                        until: at + 30_000,
                    },
                );
                Ok(json!({"challenge":key,"response":response}))
            }
            Login::Finish { challenge, proof } => {
                let p = self.pending.remove(&challenge).ok_or(Fault::Unauthorized)?;
                if p.until <= at || ip != p.ip || !auth::finish(p.state, &proof) {
                    return Err(Fault::Unauthorized);
                }
                let id =
                    p.id.filter(|id| self.users.valid(*id))
                        .ok_or(Fault::Unauthorized)?;
                // Only one valid session for a given character. Invalidate pending
                // upgrades and the previous socket before responding to login.
                self.sessions.retain(|_, s| s.id.id != id.id);
                self.tickets
                    .retain(|_, t| self.sessions.contains_key(&t.token));
                let token = auth::token();
                self.sessions.insert(
                    token.clone(),
                    Session {
                        id,
                        until: at + 12 * 3_600_000,
                    },
                );
                crate::diagnostics::event("info", "login.ok", json!({"player":id.id}));
                Ok(json!({"token":token}))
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
    pub fn logout(&mut self, token: &str) {
        self.sessions.remove(token);
        self.tickets.retain(|_, t| t.token != token);
    }
    pub fn sweep(&mut self, at: i64) {
        self.pending
            .retain(|_, p| p.until > at && p.id.is_none_or(|id| self.users.valid(id)));
        self.sessions
            .retain(|_, s| s.until > at && self.users.valid(s.id));
        self.tickets
            .retain(|_, t| t.until > at && self.sessions.contains_key(&t.token));
        self.ip.retain(|_, b| at - b.at < 60_000);
        self.per_user.retain(|_, b| at - b.at < 60_000);
    }
}
