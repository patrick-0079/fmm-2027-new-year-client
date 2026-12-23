//! SQLite owns durable data. One writer updates each online character's
//! in-memory mirror after commit. No per-frame reads or periodic save loop.
use crate::auth;
use crate::catalog::{
    self, BADGES, Collection, Dress, FUFU, GAME, Stock, valid_account, valid_name,
};
use anyhow::{Context, Result, bail, ensure};
use rand::seq::IteratorRandom;
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde_json::{Value, json};
use std::{
    collections::{HashMap, HashSet},
    env,
    path::Path,
    time::Duration,
};

const FORMAT: i64 = 0x464d4d32;

pub struct Database {
    pub sql: Connection,
    pub setup: auth::Setup,
    host: String,
}

#[derive(Clone, Copy, PartialEq, Eq)]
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
    pub first: bool,
    pub name: String,
    pub dress: Dress,
    pub initial: String,
    pub stock: Stock,
    pub collected: Collection,
    pub last_fire: i64,
    pub last_dress: i64,
}
impl Character {
    pub fn profile(&self) -> Value {
        let host = self.dress.badge == FUFU;
        json!({"dress":self.dress,"stock":self.stock,"suits":self.dress.suits(&self.initial),
               "collection":self.collected,"earnable":["tide","clip","crown"],
               "unlocks":if host{vec!["tide","clip","crown"]}else{vec![]}})
    }
}

fn slot(db: &Connection) -> Result<u16> {
    let query = "SELECT badge FROM players";
    let used: HashSet<u16> = db
        .prepare_cached(query)?
        .query_map([], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    (0..BADGES)
        .filter(|i| *i != FUFU && !used.contains(i))
        .choose(&mut rand::thread_rng())
        .context("可用形象已分配完")
}

impl Database {
    pub fn open(path: &Path) -> Result<Self> {
        let mut sql = Connection::open(path)?;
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
            fresh || (format == FORMAT && version == 3),
            "不是受支持的游戏存档"
        );
        if fresh {
            let host = env::var("FMM_HOST_ACCOUNT")
                .unwrap_or_else(|_| "host_fufu".into())
                .to_ascii_lowercase();
            ensure!(valid_account(&host), "FMM_HOST_ACCOUNT 格式错误");
            tx.execute_batch(include_str!("schema.sql"))?;
            tx.pragma_update(None, "application_id", FORMAT)?;
            tx.execute(
                "INSERT INTO auth_state VALUES(1,?,?)",
                params![auth::fresh_setup(), host],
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
        let (setup, host): (String, String) = tx.query_row(
            "SELECT setup,host_account FROM auth_state WHERE id=1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        let setup = auth::read_setup(&setup)?;
        ensure!(valid_account(&host), "角色绑定损坏");
        tx.commit()?;
        sql.execute_batch("PRAGMA journal_mode=WAL; PRAGMA journal_size_limit=16777216;")?;
        sql.set_prepared_statement_cache_capacity(32);
        Ok(Self { sql, setup, host })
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
        let host = account == self.host;
        let tx = self
            .sql
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let affected = match action {
            "enable" | "disable" => tx.execute(
                "UPDATE accounts SET enabled=?,revision=revision+1 WHERE account=?",
                params![action == "enable", account],
            )?,
            "add" | "reset" => {
                let record = record
                    .filter(|r| auth::valid_record(r))
                    .context("无效密码记录")?;
                let user = auth::identifier(account);
                if action == "reset" {
                    tx.execute("UPDATE accounts SET registration=?,auth_id=?,revision=revision+1 WHERE account=?",params![record,user,account])?
                } else {
                    let name = nick.unwrap_or(if host { "芙芙" } else { "" });
                    ensure!(
                        valid_name(name) && host == (name == "芙芙"),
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
        let (host, default): (bool, String) = tx
            .prepare_cached("SELECT account=?,nickname FROM accounts WHERE id=? AND enabled=1")?
            .query_row(params![self.host, id], |r| Ok((r.get(0)?, r.get(1)?)))?;
        let row = tx
            .prepare_cached(
                "SELECT nickname,badge,initial_suit,dress,stock,last_fire,last_dress,art FROM players WHERE id=?",
            )?
            .query_row([id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, u16>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, String>(4)?,
                    r.get::<_, i64>(5)?,
                    r.get::<_, i64>(6)?,
                    r.get::<_, Vec<u8>>(7)?,
                ))
            })
            .optional()?;
        let first = row.is_none();
        let grant = catalog::gift(host);
        let (name, badge, initial, dress, stock, last_fire, last_dress) = if let Some((
            name,
            badge,
            initial,
            raw,
            saved,
            last_fire,
            last_dress,
            raw_art,
        )) = row
        {
            let stock: Stock = serde_json::from_str(&saved)?;
            ensure!(
                stock.len() == grant.len()
                    && stock
                        .iter()
                        .all(|(k, n)| grant.get(k).is_some_and(|max| n <= max)),
                "库存损坏"
            );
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
                stock,
                last_fire,
                last_dress,
            )
        } else {
            let badge = if host { FUFU } else { slot(&tx)? };
            let initial = if host {
                "berry".to_owned()
            } else {
                catalog::guest_suit()
            };
            let dress = Dress::new(badge, &initial);
            tx.execute("INSERT INTO players(id,nickname,badge,initial_suit,dress,stock) VALUES(?,?,?,?,?,?)",
                params![id,default,badge,initial,serde_json::to_string(&dress)?,serde_json::to_string(&grant)?])?;
            (default, badge, initial, dress, grant, 0, 0)
        };
        ensure!(
            host == (badge == FUFU) && GAME.suits.contains(&initial),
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
        ensure!(dress.valid(badge, &initial, &collected), "外观权限错误");
        tx.commit()?;
        Ok(Character {
            first,
            name,
            dress,
            initial,
            stock,
            collected,
            last_fire,
            last_dress,
        })
    }
    pub fn find(&self, id: u16, category: &str, item: &str) -> Result<()> {
        self.sql
            .prepare_cached("INSERT OR IGNORE INTO finds VALUES(?,?,?)")?
            .execute(params![id, category, item])?;
        Ok(())
    }
    pub fn dress(&self, id: u16, dress: &Dress, at: i64) -> Result<()> {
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
    pub fn spend(&self, id: u16, stock: &Stock, at: i64) -> Result<()> {
        ensure!(
            self.sql
                .prepare_cached("UPDATE players SET stock=?,last_fire=? WHERE id=?")?
                .execute(params![serde_json::to_string(stock)?, at, id])?
                == 1
        );
        Ok(())
    }
}
