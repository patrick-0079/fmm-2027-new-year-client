//! Validate against current authority. The writer receives only a narrow
//! change, never a copy of the world or a whole player to install later.
use super::{Hub, INVALID, Pending, REVOKED, SLOW};
use crate::{
    game::{Command, Decision},
    store::{Change, Discovery, Operation, Receipt, Stamp},
    wire::{Request, control},
};
use serde_json::{Value, json};
const SAVE_ERROR: &str = "存档失败，请稍后重试";

fn recoverable(category: &str, item: &str) -> bool {
    // Explicit allowlist: new collectible types default to durable.
    category == "stamps"
        || (category == "secrets"
            && matches!(
                item,
                "echo" | "flock" | "aurora" | "foxnote" | "calendar" | "midbell"
            ))
}

impl Hub {
    pub(super) fn request_save(
        &mut self,
        id: u16,
        request: Request,
        parsed: Option<Command>,
        at: i64,
        mut result: Value,
    ) -> Result<Pending, u16> {
        let m = self.members.get_mut(&id).ok_or(REVOKED)?;
        let stamp = Stamp {
            user: self.auth.users.by_id[&id].id,
            epoch: m.avatar.data.epoch,
            version: m.avatar.data.version,
            boot: self.boot,
            connection: m.generation,
            seq: m.last_seq,
        };
        let change: Decision<Option<Change>> = match request {
            Request::Go { .. } => {
                let Some(Command::Dress { dress }) = parsed else {
                    return Err(INVALID);
                };
                result["dressReady"] = json!(m.avatar.dress_ready());
                m.avatar
                    .check_dress(&dress, at)
                    .map(|_| Some(Change::Dress(Box::new(dress), at)))
            }
            Request::Rename { name, .. } => {
                if m.rename.allow(at, 5000, 3) {
                    Ok(Some(Change::Name(name.trim().to_owned())))
                } else {
                    Err("改名太频繁，请稍后再试")
                }
            }
            Request::Find {
                category, id: item, ..
            } => {
                let key = Discovery {
                    id,
                    epoch: stamp.epoch,
                    category: category.clone(),
                    item: item.clone(),
                };
                match m.avatar.can_collect(&category, &item) {
                    Err(e) => Err(e),
                    Ok(false) => {
                        if self.progress.pending(&key) {
                            result["pending"] = json!(true);
                        }
                        Ok(None)
                    }
                    Ok(true) if recoverable(&category, &item) => {
                        if self.store.pressure() < 3
                            && crate::reliability::disk() < 3
                            && self.progress.add(key, at)
                        {
                            m.avatar
                                .data
                                .collected
                                .entry(category)
                                .or_default()
                                .insert(item);
                            result["pending"] = json!(true);
                            Ok(None)
                        } else {
                            Err("存档暂时积压，请稍后再试")
                        }
                    }
                    Ok(true) => Ok(Some(Change::Unlock(category, item))),
                }
            }
            _ => return Err(INVALID),
        };
        let response = match change {
            Ok(Some(change)) => match self.store.save(stamp, change) {
                Ok(op) => return Ok(Pending::Write(op)),
                Err(_) => {
                    result["retryMs"] = json!(crate::reliability::retry_ms());
                    Err("存档繁忙，请稍后再试")
                }
            },
            Err(error) => Err(error),
            Ok(None) => Ok(None),
        };
        self.reply(id, result, response).map(|()| Pending::Done)
    }
    pub fn complete(&mut self, op: Operation, status: Receipt, at: i64) {
        self.refresh(at);
        let s = op.stamp;
        let id = s.user.id;
        let Some(m) = self.members.get_mut(&id).filter(|m| {
            m.generation == s.connection && self.auth.retained(&m.token, at) == Some(id)
        }) else {
            // A replacement session reloaded via the same writer FIFO.
            return;
        };
        if m.avatar.data.epoch != s.epoch
            || m.avatar.data.version != s.version
            || m.last_seq != s.seq
        {
            return;
        }
        let mut result = json!({"type":"result","seq":s.seq,"at":at});
        if matches!(&*op.change, Change::Dress(..)) {
            result["dressReady"] = json!(m.avatar.dress_ready());
        }
        let response = match status {
            Receipt::Failed => Err(SAVE_ERROR),
            Receipt::InvalidName => Err("昵称不可用，请换一个"),
            Receipt::Stale | Receipt::Unknown => {
                // Do not guess success and do not let a stale in-memory version
                // perform another write. Reconnect loads the committed version.
                crate::diagnostics::event(
                    "error",
                    "store.reconcile",
                    json!({"conn":s.connection,"seq":s.seq}),
                );
                self.remove(id, 1011);
                return;
            }
            Receipt::Committed => {
                m.avatar.data.version += 1;
                match &*op.change {
                    Change::Name(name) => {
                        m.avatar.data.name = name.clone();
                        if let Some(a) = self.auth.users.by_id.get_mut(&id) {
                            a.name = name.clone();
                        }
                        self.directory = None;
                        result["name"] = json!(name);
                        Ok(Some(control(
                            &json!({"type":"renamed","id":id,"name":name}),
                        )))
                    }
                    Change::Unlock(category, item) => {
                        m.avatar
                            .data
                            .collected
                            .entry(category.clone())
                            .or_default()
                            .insert(item.clone());
                        Ok(None)
                    }
                    Change::Dress(dress, when) => {
                        let old = &m.avatar.data.dress;
                        let paint = old.badge == dress.badge
                            && old.form == dress.form
                            && old.look == dress.look;
                        let Some(revision) = self.revision.checked_add(1) else {
                            self.remove(id, SLOW);
                            return;
                        };
                        self.revision = revision;
                        self.delivery.forget(id);
                        m.avatar.versions =
                            dress.art.versions(&old.art, m.avatar.versions, revision);
                        m.avatar.data.dress = (**dress).clone();
                        m.avatar.data.last_dress = *when;
                        result["at"] = json!(when);
                        result["dressReady"] = json!(m.avatar.dress_ready());
                        result["event"] = json!({"type":"dress","dress":dress});
                        let update = if paint {
                            json!({"type":"pattern","id":id,"at":when,"art":m.avatar.versions})
                        } else {
                            json!({"type":"event","id":id,"at":when,"event":result["event"],"art":m.avatar.versions})
                        };
                        Ok(Some(control(&update)))
                    }
                }
            }
        };
        if self.reply(id, result, response).is_err() {
            self.remove(id, SLOW)
        }
    }
}
