//! Local crash journal, never a diagnostic log. Separate encrypted SQLite
//! records, an installation-specific 0600 key, authenticated metadata and
//! one durable sequence watermark per transaction. The account DB remains
//! the authority for identity, permissions and all permanent assets.
use super::*;
use rand::{RngCore, rngs::OsRng};
use ring::aead::{AES_256_GCM, Aad, LessSafeKey, Nonce, UnboundKey};
use rusqlite::{Connection, OptionalExtension, params};
use std::{
    fs::{self, OpenOptions},
    io::{Read, Write},
    os::unix::fs::{OpenOptionsExt, PermissionsExt},
};
use zeroize::Zeroizing;
const FORMAT: u32 = 1;
pub struct Journal {
    db: Connection,
    generation: u64,
    cipher: LessSafeKey,
}
fn read_key(db: &Path, new: bool) -> Result<LessSafeKey> {
    let path = db.with_added_extension("recovery.key");
    let mut bytes = Zeroizing::new([0u8; 32]);
    if new && !path.exists() {
        OsRng
            .try_fill_bytes(&mut *bytes)
            .map_err(|_| anyhow::anyhow!("恢复密钥初始化失败"))?;
        let mut f = OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(&path)?;
        f.write_all(&*bytes)?;
        f.sync_all()?;
    } else {
        let mut f = OpenOptions::new()
            .read(true)
            .custom_flags(libc::O_NOFOLLOW)
            .open(&path)?;
        let meta = f.metadata()?;
        ensure!(
            meta.is_file() && meta.len() == 32 && meta.permissions().mode() & 0o077 == 0,
            "恢复密钥权限或格式异常"
        );
        f.read_exact(&mut *bytes)?;
    }
    Ok(LessSafeKey::new(
        UnboundKey::new(&AES_256_GCM, &*bytes).map_err(|_| anyhow::anyhow!("恢复密钥不可用"))?,
    ))
}
fn scope(k: Slot, generation: u64, at: i64, seq: u64) -> Vec<u8> {
    let mut data = Vec::with_capacity(40);
    data.extend(b"FMMR");
    data.extend(FORMAT.to_be_bytes());
    data.push(k.0);
    data.extend(k.1.to_be_bytes());
    data.extend(generation.to_be_bytes());
    data.extend(at.to_be_bytes());
    data.extend(seq.to_be_bytes());
    data
}
fn seal(key: &LessSafeKey, meta: &[u8], data: &[u8]) -> Result<Vec<u8>> {
    let mut nonce = [0; 12];
    OsRng
        .try_fill_bytes(&mut nonce)
        .map_err(|_| anyhow::anyhow!("恢复存储随机源不可用"))?;
    let mut out = data.to_vec();
    key.seal_in_place_append_tag(
        Nonce::assume_unique_for_key(nonce),
        Aad::from(meta),
        &mut out,
    )
    .map_err(|_| anyhow::anyhow!("无法保护恢复存储"))?;
    out.extend(nonce);
    Ok(out)
}
fn unseal(key: &LessSafeKey, meta: &[u8], mut buf: Vec<u8>) -> Result<Vec<u8>> {
    ensure!((28..=MAX_RECORD + 28).contains(&buf.len()));
    let nonce = Nonce::try_assume_unique_for_key(&buf[buf.len() - 12..])
        .map_err(|_| anyhow::anyhow!("恢复存储格式错误"))?;
    buf.truncate(buf.len() - 12);
    let len = key
        .open_in_place(nonce, Aad::from(meta), &mut buf)
        .map_err(|_| anyhow::anyhow!("恢复记录无法验证"))?
        .len();
    buf.truncate(len);
    Ok(buf)
}
impl Journal {
    pub fn open(path: &Path, generation: u64, previous: Option<u64>) -> Result<(Self, Recovered)> {
        let file = path.with_added_extension("recovery.sqlite");
        let new = !file.exists();
        ensure!(!file.is_symlink(), "恢复存储路径不正确");
        let cipher = read_key(path, new)?;
        if new {
            OpenOptions::new()
                .create_new(true)
                .write(true)
                .mode(0o600)
                .open(&file)?;
        }
        fs::set_permissions(&file, fs::Permissions::from_mode(0o600))?;
        let mut db = Connection::open(&file)?;
        db.busy_timeout(Duration::from_millis(350))?;
        db.execute_batch(
            "PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON;",
        )?;
        if !new {
            ensure!(
                db.query_row("PRAGMA quick_check", [], |r| r.get::<_, String>(0))? == "ok",
                "恢复存储校验失败，原文件已保留"
            );
            ensure!(
                db.query_row("PRAGMA application_id", [], |r| r.get::<_, u32>(0))? == 0x464d4d52,
                "不是游戏恢复存储"
            );
            ensure!(
                db.query_row("PRAGMA user_version", [], |r| r.get::<_, u32>(0))? == FORMAT,
                "恢复存储格式不匹配"
            );
        } else {
            let tx = db.transaction()?;
            tx.execute_batch("CREATE TABLE journal(kind INTEGER NOT NULL,id INTEGER NOT NULL,epoch INTEGER NOT NULL,
        stamp INTEGER NOT NULL,seq INTEGER NOT NULL,body BLOB NOT NULL,PRIMARY KEY(kind,id)) WITHOUT ROWID;
        CREATE TABLE barrier(epoch INTEGER PRIMARY KEY,seq INTEGER NOT NULL);")?;
            tx.pragma_update(None, "application_id", 0x464d4d52u32)?;
            tx.pragma_update(None, "user_version", FORMAT)?;
            tx.commit()?;
        }
        db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=256; PRAGMA journal_size_limit=4194304;")?;
        let mut rows = BTreeMap::new();
        let mut continuing = false;
        if let Some(epoch) = previous {
            let watermark = db
                .query_row(
                    "SELECT seq FROM barrier WHERE epoch=?",
                    [i64::try_from(epoch)?],
                    |r| r.get::<_, i64>(0),
                )
                .optional()?;
            continuing = watermark.is_some() && epoch == generation;
            let watermark = watermark.unwrap_or_default();
            ensure!(watermark >= 0, "检查点提交游标损坏");
            let mut get=db.prepare("SELECT j.kind,j.id,j.stamp,j.seq,j.body FROM journal j WHERE j.epoch=? AND j.seq<=? AND length(j.body)<=?
         AND (j.kind!=0 OR EXISTS(SELECT 1 FROM journal w WHERE w.kind=1 AND w.id=j.id AND w.epoch=j.epoch)) LIMIT 1025")?;
            let mut q = get.query(params![
                i64::try_from(epoch)?,
                watermark,
                MAX_RECORD as i64 + 28
            ])?;
            let mut budget = 32 << 20;
            while let Some(row) = q.next()? {
                let slot = (row.get::<_, u8>(0)?, row.get::<_, u32>(1)?);
                let at = row.get(2)?;
                let seq = u64::try_from(row.get::<_, i64>(3)?)?;
                let body = unseal(&cipher, &scope(slot, epoch, at, seq), row.get(4)?)?;
                ensure!(
                    body.len() <= budget && rows.len() < MAX_ROWS && seq > 0,
                    "恢复记录超出限制"
                );
                budget -= body.len();
                rows.insert(slot, (at, body));
            }
        }
        // Keep the authenticated journal and its monotonic commit watermark
        // across a failed boot, or a second crash during seat recovery. Leases
        // are replaced transactionally *before* redemption is acknowledged.
        // No old row is copied back after a delete, logout or credential change.
        if !continuing {
            let tx = db.transaction()?;
            tx.execute("DELETE FROM journal", [])?;
            tx.execute("DELETE FROM barrier", [])?;
            tx.execute(
                "INSERT INTO barrier VALUES(?,0)",
                [i64::try_from(generation)?],
            )?;
            tx.commit()?;
        }
        Ok((
            Self {
                db,
                cipher,
                generation,
            },
            rows,
        ))
    }
    pub(super) fn watermark(&self) -> Result<u64> {
        Ok(u64::try_from(self.db.query_row(
            "SELECT seq FROM barrier WHERE epoch=?",
            [i64::try_from(self.generation)?],
            |r| r.get::<_, i64>(0),
        )?)?)
    }
    pub fn store(&mut self, batch: &BTreeMap<Slot, Update>, prior: u64, seq: u64) -> Result<()> {
        let previous = self.watermark()?;
        if previous == seq {
            return Ok(());
        }
        ensure!(previous == prior && seq > prior, "恢复写入顺序冲突");
        let tx = self
            .db
            .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        {
            let mut put=tx.prepare_cached("INSERT INTO journal(kind,id,epoch,stamp,seq,body) VALUES(?,?,?,?,?,?)
       ON CONFLICT(kind,id) DO UPDATE SET epoch=excluded.epoch,stamp=excluded.stamp,seq=excluded.seq,body=excluded.body
       WHERE excluded.epoch=journal.epoch AND excluded.seq>journal.seq")?;
            let mut del = tx.prepare_cached(
                "DELETE FROM journal WHERE kind=? AND id=? AND epoch=? AND seq<?",
            )?;
            for (&slot, u) in batch {
                if let Some(bytes) = &u.body {
                    let value = seal(
                        &self.cipher,
                        &scope(slot, self.generation, u.at, u.seq),
                        bytes,
                    )?;
                    ensure!(
                        put.execute(params![
                            slot.0,
                            slot.1,
                            i64::try_from(self.generation)?,
                            u.at,
                            i64::try_from(u.seq)?,
                            value
                        ])? == 1
                    );
                } else {
                    del.execute(params![
                        slot.0,
                        slot.1,
                        i64::try_from(self.generation)?,
                        i64::try_from(u.seq)?
                    ])?;
                }
            }
        }
        ensure!(
            tx.execute(
                "UPDATE barrier SET seq=? WHERE epoch=? AND seq=?",
                params![
                    i64::try_from(seq)?,
                    i64::try_from(self.generation)?,
                    i64::try_from(prior)?
                ]
            )? == 1
        );
        tx.commit()?;
        Ok(())
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn journal_authenticates_epoch_and_instance() -> Result<()> {
        let root = std::env::temp_dir().join(format!("journal-{}", rand::random::<u64>()));
        fs::create_dir(&root)?;
        let path = root.join("test");
        let (mut j, _) = Journal::open(&path, 8, None)?;
        let meta = scope((3, 81), 8, 42, 1);
        let sealed = seal(&j.cipher, &meta, b"test-only")?;
        assert!(unseal(&j.cipher, &scope((3, 82), 8, 42, 1), sealed.clone()).is_err());
        assert_eq!(unseal(&j.cipher, &meta, sealed)?, b"test-only");
        let batch = BTreeMap::from([(
            (3, 81),
            Update {
                seq: 1,
                at: 42,
                body: Some(vec![12, 34, 56]),
            },
        )]);
        j.store(&batch, 0, 1)?;
        j.store(&batch, 0, 1)?;
        assert!(j.store(&batch, 0, 2).is_err());
        drop(j);
        let (j, rows) = Journal::open(&path, 8, Some(8))?;
        assert_eq!(j.watermark()?, 1);
        assert_eq!(rows[&(3, 81)].1, vec![12, 34, 56]);
        drop(j);
        let (j, rows) = Journal::open(&path, 9, Some(8))?;
        assert_eq!(rows[&(3, 81)].1, vec![12, 34, 56]);
        drop(j);
        let (j, rows) = Journal::open(&path, 10, Some(8))?;
        assert!(rows.is_empty());
        drop(j);
        fs::remove_dir_all(&root)?;
        Ok(())
    }
}
