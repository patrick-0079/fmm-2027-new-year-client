//! Authoritative SQLite state. The server's one writer uses the same WAL/FULL
//! connection for administrative changes, character creation and game saves.
use crate::auth;
use crate::catalog::{self, BADGES, Collection, Dress, GAME, valid_account, valid_name};
use anyhow::{Context, Result, bail, ensure};
use rand::seq::IteratorRandom;
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde_json::{Value, json};
use std::{
    collections::{HashMap, HashSet},
    path::Path,
    time::Duration,
};

const FORMAT: i64 = 0x464d4d32;

pub struct Database {
    pub sql: Connection,
    pub setup: std::sync::Arc<auth::Setup>,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Copy, PartialEq, Eq)]
pub struct Identity {
    pub id: u16,
    pub revision: i64,
}
pub struct Account {
    pub id: Identity,
    pub enabled: bool,
    pub record: String,
    pub name: String,
}
#[derive(Default)]
pub struct Accounts {
    pub by_id: HashMap<u16, Account>,
    pub by_auth: HashMap<String, u16>,
}
impl Accounts {
    pub fn valid(&self, id: Identity) -> bool {
        self.by_id
            .get(&id.id)
            .is_some_and(|a| a.enabled && a.id == id)
    }
    pub fn user(&self, identifier: &str) -> Option<&Account> {
        self.by_id
            .get(self.by_auth.get(identifier)?)
            .filter(|a| a.enabled)
    }
}

#[derive(Clone)]
pub struct Character {
    pub epoch: i64,
    pub version: i64,
    pub first: bool,
    pub name: String,
    pub dress: Dress,
    pub suits: Vec<String>,
    pub starlight: bool,
    pub last_large: i64,
    pub collected: Collection,
    pub last_fire: i64,
    pub last_dress: i64,
}
impl Character {
    pub fn profile(&self) -> Value {
        json!({"dress":self.dress,"suits":self.suits,
               "collection":self.collected,"earnable":["tide","clip","crown"],
               "unlocks":[]})
    }
}

fn slot(db: &Connection) -> Result<u16> {
    let query = "SELECT badge FROM players";
    let used: HashSet<u16> = db
        .prepare_cached(query)?
        .query_map([], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    (0..BADGES)
        .filter(|i| !used.contains(i))
        .choose(&mut rand::thread_rng())
        .context("可用形象已分配完")
}

impl Database {
    pub fn open(path: &Path) -> Result<Self> {
        Self::initialize(Connection::open(path)?)
    }
    // Exercise the production upgrade and player loading paths on a private
    // SQLite snapshot. Never allocate a first character or alter a live save.
    pub fn check_profiles(source: &Connection) -> Result<(usize, usize)> {
        let mut copy = Connection::open_in_memory()?;
        let step = rusqlite::backup::Backup::new(source, &mut copy)?.step(-1)?;
        ensure!(
            matches!(step, rusqlite::backup::StepResult::Done),
            "无法取得存档快照，请重试"
        );
        let mut db = Self::initialize(copy)?;
        let accounts = db.accounts()?;
        ensure!(
            accounts
                .by_id
                .values()
                .all(|a| auth::valid_record(&a.record)),
            "账号记录损坏"
        );
        let players = db
            .sql
            .prepare("SELECT id FROM players ORDER BY id")?
            .query_map([], |r| r.get::<_, u16>(0))?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        // Disabled profiles also have to survive the migration.
        db.sql
            .execute("UPDATE accounts SET enabled=1 WHERE enabled=0", [])?;
        for id in &players {
            db.enter(*id)
                .with_context(|| format!("角色存档检查失败，内部编号 {id}"))?;
        }
        Ok((accounts.by_id.len(), players.len()))
    }
    fn initialize(mut sql: Connection) -> Result<Self> {
        sql.busy_timeout(Duration::from_secs(2))?;
        sql.execute_batch(
            "PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL;",
        )?;
        let tx = sql.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let format: i64 = tx.query_row("PRAGMA application_id", [], |r| r.get(0))?;
        let version: i64 = tx.query_row("PRAGMA user_version", [], |r| r.get(0))?;
        let fresh = format == 0
            && version == 0
            && !tx
                .prepare("SELECT 1 FROM sqlite_schema LIMIT 1")?
                .exists([])?;
        ensure!(
            fresh || (format == FORMAT && matches!(version, 3 | 4)),
            "不是受支持的游戏存档"
        );
        if fresh {
            tx.execute_batch(include_str!("schema.sql"))?;
            tx.pragma_update(None, "application_id", FORMAT)?;
            tx.execute(
                "INSERT INTO auth_state VALUES(1,?)",
                params![auth::fresh_setup()],
            )?;
        } else if !tx
            .prepare("SELECT 1 FROM pragma_table_info('players') WHERE name='last_dress'")?
            .exists([])?
        {
            // Additive v3 migration. Keep older saves and offline backups usable.
            tx.execute_batch(
                "ALTER TABLE players ADD COLUMN last_dress INTEGER NOT NULL DEFAULT 0;
                 ALTER TABLE players ADD COLUMN art BLOB NOT NULL DEFAULT X'';",
            )?;
        }
        if fresh || version == 3 {
            if !fresh
                && tx
                    .prepare(
                        "SELECT 1 FROM pragma_table_info('auth_state') WHERE name='host_account'",
                    )?
                    .exists([])?
            {
                tx.execute_batch("ALTER TABLE auth_state DROP COLUMN host_account;")?;
            }
            tx.execute_batch(include_str!("wardrobe.sql"))?;
        }
        let setup: String =
            tx.query_row("SELECT setup FROM auth_state WHERE id=1", [], |r| r.get(0))?;
        let setup = std::sync::Arc::new(auth::read_setup(&setup)?);
        tx.execute_batch(include_str!("progress.sql"))?;
        tx.commit()?;
        sql.execute_batch("PRAGMA journal_mode=WAL; PRAGMA journal_size_limit=16777216;")?;
        sql.set_prepared_statement_cache_capacity(32);
        Ok(Self { sql, setup })
    }
    pub fn accounts(&self) -> Result<Accounts> {
        let mut cache = Accounts::default();
        let mut q=self.sql.prepare_cached("SELECT a.id,a.revision,a.enabled,a.auth_id,a.registration,coalesce(d.nickname,a.nickname)
            FROM accounts a LEFT JOIN players d ON d.id=a.id")?;
        let mut rows = q.query([])?;
        while let Some(r) = rows.next()? {
            let id = Identity {
                id: r.get(0)?,
                revision: r.get(1)?,
            };
            let account = Account {
                id,
                enabled: r.get(2)?,
                record: r.get(4)?,
                name: r.get(5)?,
            };
            ensure!(
                id.id > 0 && id.id <= BADGES && account.record.len() == 256,
                "账号记录损坏"
            );
            cache.by_auth.insert(r.get(3)?, id.id);
            cache.by_id.insert(id.id, account);
        }
        Ok(cache)
    }
    pub fn admin(
        &mut self,
        action: &str,
        account: &str,
        nick: Option<&str>,
        record: Option<&str>,
    ) -> Result<()> {
        ensure!(
            valid_account(account) && account == account.to_ascii_lowercase(),
            "账号需为 3–24 位字母、数字或下划线"
        );
        let tx = self
            .sql
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let affected = match action {
            "grant" | "revoke" => {
                let perk = nick
                    .filter(|v| matches!(*v, "starlight" | "cow"))
                    .context("可配置 cow 或 starlight")?;
                let id: u16 = tx
                    .query_row("SELECT id FROM accounts WHERE account=?", [account], |r| {
                        r.get(0)
                    })
                    .optional()?
                    .context("账号不存在")?;
                let query = if action == "grant" {
                    "INSERT OR IGNORE INTO account_perks(player,perk) VALUES(?,?)"
                } else {
                    "DELETE FROM account_perks WHERE player=? AND perk=?"
                };
                if tx.execute(query, params![id, perk])? > 0 {
                    tx.execute("UPDATE accounts SET revision=revision+1 WHERE id=?", [id])?;
                }
                1
            }
            "enable" | "disable" => tx.execute(
                "UPDATE accounts SET enabled=?,revision=revision+1 WHERE account=?",
                params![action == "enable", account],
            )?,
            "clear-progress" => {
                let id: u16 = tx
                    .query_row("SELECT id FROM accounts WHERE account=?", [account], |r| {
                        r.get(0)
                    })
                    .context("账号不存在")?;
                if tx.execute("DELETE FROM players WHERE id=?", [id])? == 0 {
                    tx.execute("UPDATE accounts SET revision=revision+1 WHERE id=?", [id])?;
                }
                1
            }
            "add" | "reset" => {
                let record = record
                    .filter(|r| auth::valid_record(r))
                    .context("无效密码记录")?;
                let user = auth::identifier(account);
                if action == "reset" {
                    tx.execute("UPDATE accounts SET registration=?,auth_id=?,revision=revision+1 WHERE account=?",params![record,user,account])?
                } else {
                    let name = nick.unwrap_or_default();
                    ensure!(
                        valid_name(name),
                        "昵称不可用，限 1–12 个汉字、字母或数字，不能含连续 5 位数字"
                    );
                    ensure!(!tx.prepare("SELECT 1 FROM accounts WHERE account=? OR nickname=? UNION ALL SELECT 1 FROM players WHERE nickname=?")?.exists(params![account,name,name])?,"账号或昵称已存在");
                    tx.execute("INSERT INTO accounts(account,nickname,auth_id,registration) VALUES(?,?,?,?)",
                        params![account,name,user,record])?
                }
            }
            _ => bail!("不支持的账号操作"),
        };
        ensure!(affected == 1, "账号不存在");
        tx.commit()?;
        Ok(())
    }
    pub fn rename(&self, id: u16, name: &str) -> Result<()> {
        crate::metrics::Count::RenameUpdates.hit();
        ensure!(valid_name(name), "昵称格式不正确");
        let n = self
            .sql
            .prepare_cached(
                "UPDATE players SET nickname=?1 WHERE id=?2
            AND NOT EXISTS(SELECT 1 FROM accounts WHERE nickname=?1 AND id!=?2)
            AND NOT EXISTS(SELECT 1 FROM players WHERE nickname=?1 AND id!=?2)",
            )?
            .execute(params![name, id])?;
        ensure!(n == 1, "昵称已被使用");
        Ok(())
    }
    pub fn enter(&mut self, id: u16) -> Result<Character> {
        let tx = self
            .sql
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let default: String = tx
            .prepare_cached("SELECT nickname FROM accounts WHERE id=? AND enabled=1")?
            .query_row([id], |r| r.get(0))?;
        let perks: HashSet<String> = tx
            .prepare_cached("SELECT perk FROM account_perks WHERE player=?")?
            .query_map([id], |r| r.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        let row = tx
            .prepare_cached(
                "SELECT nickname,badge,initial_suit,dress,last_fire,last_dress,art,last_large,wardrobe FROM players WHERE id=?",
            )?
            .query_row([id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, u16>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, i64>(4)?,
                    r.get::<_, i64>(5)?,
                    r.get::<_, Vec<u8>>(6)?,
                    r.get::<_,i64>(7)?,
                    r.get::<_,String>(8)?,
                ))
            })
            .optional()?;
        let first = row.is_none();
        let (name, badge, initial, mut dress, last_fire, last_dress, last_large, raw_suits) =
            if let Some((
                name,
                badge,
                initial,
                raw,
                last_fire,
                last_dress,
                raw_art,
                last_large,
                raw_suits,
            )) = row
            {
                (
                    name,
                    badge,
                    initial,
                    {
                        let mut dress = serde_json::from_str::<Dress>(&raw)?;
                        dress.art = crate::art::Art::from_db(&raw_art).context("图案存档损坏")?;
                        ensure!(
                            dress.art.matches(&dress) && (dress.art.empty() || dress.base_only()),
                            "图案部位错误"
                        );
                        dress
                    },
                    last_fire,
                    last_dress,
                    last_large,
                    raw_suits,
                )
            } else {
                let badge = slot(&tx)?;
                let initial = catalog::guest_suit();
                let dress = Dress::new(badge, &initial);
                // Retain the v3 NOT NULL column without ever loading or updating old quantities.
                tx.execute("INSERT INTO players(id,nickname,badge,initial_suit,dress,stock) VALUES(?,?,?,?,?,'{}')",
                params![id,default,badge,initial,serde_json::to_string(&dress)?])?;
                (default, badge, initial, dress, 0, 0, 0, "[]".to_owned())
            };
        ensure!(
            GAME.suits.contains(&initial) && !matches!(initial.as_str(), "cow" | "tide"),
            "角色损坏"
        );
        let mut collected = Collection::new();
        {
            let mut q = tx.prepare_cached("SELECT category,item FROM finds WHERE player=?")?;
            let mut rows = q.query([id])?;
            while let Some(row) = rows.next()? {
                let (k, v): (String, String) = (row.get(0)?, row.get(1)?);
                ensure!(
                    GAME.collectibles
                        .get(&k)
                        .is_some_and(|ids| ids.contains(&v)),
                    "收集进度损坏"
                );
                collected.entry(k).or_default().insert(v);
            }
        }
        let mut suits: Vec<String> = serde_json::from_str(&raw_suits)?;
        if suits.is_empty() {
            suits = dress.wardrobe(&initial);
            tx.execute(
                "UPDATE players SET wardrobe=? WHERE id=?",
                params![serde_json::to_string(&suits)?, id],
            )?;
        }
        ensure!(
            (5..=6).contains(&suits.len())
                && suits.contains(&initial)
                && suits.iter().collect::<HashSet<_>>().len() == suits.len()
                && suits
                    .iter()
                    .all(|s| GAME.suits.contains(s) && !matches!(s.as_str(), "cow" | "tide")),
            "衣橱存档损坏"
        );
        suits.push("tide".to_owned());
        if perks.contains("cow") {
            suits.push("cow".to_owned())
        }
        if dress.reconcile(&initial, &suits, &collected) {
            tx.execute(
                "UPDATE players SET dress=?,art=? WHERE id=?",
                params![serde_json::to_string(&dress)?, dress.art.stored(), id],
            )?;
        }
        ensure!(dress.valid(badge, &suits, &collected), "外观权限错误");
        let (epoch, version) = match tx
            .prepare_cached("SELECT epoch,version FROM profile_revisions WHERE player=?")?
            .query_row([id], |r| Ok((r.get(0)?, r.get(1)?)))
            .optional()?
        {
            Some(pair) => pair,
            None => {
                tx.execute("INSERT INTO profile_revisions(player) VALUES(?)", [id])?;
                (tx.last_insert_rowid(), 0)
            }
        };
        tx.commit()?;
        Ok(Character {
            epoch,
            version,
            first,
            name,
            dress,
            suits,
            starlight: perks.contains("starlight"),
            last_large,
            collected,
            last_fire,
            last_dress,
        })
    }
    pub fn find(&self, id: u16, category: &str, item: &str) -> Result<()> {
        crate::metrics::Count::FindUpdates.hit();
        let inserted = self
            .sql
            .prepare_cached("INSERT OR IGNORE INTO finds VALUES(?,?,?)")?
            .execute(params![id, category, item])?;
        ensure!(
            inserted == 1
                || self
                    .sql
                    .prepare_cached("SELECT 1 FROM finds WHERE player=? AND category=? AND item=?")?
                    .exists(params![id, category, item])?,
            "授权记录未写入"
        );
        Ok(())
    }
    pub fn dress(&self, id: u16, dress: &Dress, at: i64) -> Result<()> {
        crate::metrics::Count::DressUpdates.hit();
        ensure!(
            self.sql
                .prepare_cached("UPDATE players SET dress=?,last_dress=?,art=? WHERE id=?")?
                .execute(params![
                    serde_json::to_string(dress)?,
                    at,
                    dress.art.stored(),
                    id
                ])?
                == 1
        );
        Ok(())
    }
}
