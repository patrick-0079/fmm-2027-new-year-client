//! Local CLI. Only a 0600 Unix socket can commit admin operations online.
//! Password stretching runs in the CLI process, never on the game thread.
use crate::{auth, db::Database};
use anyhow::{Context, Result, bail, ensure};
use rusqlite::{Connection, MAIN_DB, OpenFlags};
use serde::{Deserialize, Serialize};
use std::{
    env,
    fs::{self, File, OpenOptions, TryLockError},
    io::{self, IsTerminal, Read, Write},
    os::unix::{
        fs::{DirBuilderExt, FileTypeExt, OpenOptionsExt, PermissionsExt},
        net::UnixStream,
    },
    path::{Path, PathBuf},
    time::Duration,
};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::UnixListener;
use zeroize::Zeroizing;

const HELP: &str = "fmm-game serve | backup | check
fmm-game guard status|live|threads|rooms|db|network|events|timeline|backup|recover|protect auto|observe|0..5
fmm-game account add 账号 昵称 [--password-stdin]
fmm-game account reset 账号 [--password-stdin]
fmm-game account clear-progress 账号
fmm-game account disable 账号
fmm-game account enable 账号
fmm-game account grant 账号 cow|starlight
fmm-game account revoke 账号 cow|starlight
fmm-game account id 账号
fmm-game account perks 账号
fmm-game account list
不传密码时会生成随机密码。请勿在命令行书写密码。";

pub fn private_dir(path: &Path) -> Result<()> {
    if !path.as_os_str().is_empty() {
        fs::DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(path)?;
    }
    Ok(())
}
pub fn database_path() -> Result<PathBuf> {
    let path = PathBuf::from(env::var_os("FMM_DB").unwrap_or_else(|| "data/game.sqlite".into()));
    let parent = path.parent().context("缺失数据库目录")?;
    private_dir(parent)?;
    let base = if parent.as_os_str().is_empty() {
        env::current_dir()?
    } else {
        parent.canonicalize()?
    };
    ensure!(
        fs::metadata(&base)?.permissions().mode() & 0o022 == 0,
        "存档目录不能由组或其他用户写入"
    );
    let file = base.join(path.file_name().context("缺少文件名")?);
    ensure!(!file.is_symlink(), "不能使用数据库符号链接");
    Ok(file)
}
pub fn exclusive(path: &Path) -> Result<Option<File>> {
    let file = OpenOptions::new()
        .create(true)
        .truncate(false)
        .write(true)
        .mode(0o600)
        .open(path.with_added_extension("lock"))?;
    match file.try_lock() {
        Ok(()) => Ok(Some(file)),
        Err(TryLockError::WouldBlock) => Ok(None),
        Err(TryLockError::Error(e)) => Err(e.into()),
    }
}
pub fn open_db(path: &Path) -> Result<Database> {
    if !path.exists() {
        OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(path)?;
    }
    fs::set_permissions(path, fs::Permissions::from_mode(0o600))?;
    Database::open(path)
}

fn socket(path: &Path) -> PathBuf {
    path.with_added_extension("sock")
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Operation {
    action: String,
    account: String,
    nickname: Option<String>,
    record: Option<String>,
}
impl Operation {
    pub fn target(&self, db: &Database) -> Result<Option<u16>> {
        use rusqlite::OptionalExtension;
        Ok(db
            .sql
            .query_row(
                "SELECT id FROM accounts WHERE account=?",
                [&self.account],
                |r| r.get(0),
            )
            .optional()?)
    }
    pub fn apply(self, db: &mut Database) -> Result<()> {
        let result = db.admin(
            &self.action,
            &self.account,
            self.nickname.as_deref(),
            self.record.as_deref(),
        );
        let operation = match self.action.as_str() {
            known @ ("reset" | "clear-progress" | "add" | "grant" | "revoke" | "enable"
            | "disable") => known,
            _ => "unknown",
        };
        let perk = if matches!(operation, "grant" | "revoke") {
            self.nickname
                .as_deref()
                .filter(|v| matches!(*v, "cow" | "starlight"))
        } else {
            None
        };
        let id = self.target(db).ok().flatten();
        crate::diagnostics::event(
            if result.is_ok() { "info" } else { "warn" },
            "account.change",
            serde_json::json!({"op":operation,"perk":perk,"player":id,"ok":result.is_ok()}),
        );
        result
    }
}

pub fn listen(path: &Path) -> Result<UnixListener> {
    let file = socket(path);
    if let Ok(info) = fs::symlink_metadata(&file) {
        ensure!(info.file_type().is_socket(), "本地管理套接字路径已占用");
        fs::remove_file(&file)?;
    }
    let listener = UnixListener::bind(&file)?;
    fs::set_permissions(file, fs::Permissions::from_mode(0o600))?;
    Ok(listener)
}

pub async fn receive<F: Future<Output = Result<()>>>(
    listener: UnixListener,
    apply: impl Fn(Operation) -> F,
) {
    loop {
        let Ok((mut stream, _)) = listener.accept().await else {
            tokio::time::sleep(Duration::from_millis(100)).await;
            continue;
        };
        let task = async {
            let mut input = Vec::new();
            (&mut stream).take(2049).read_to_end(&mut input).await?;
            ensure!(input.len() <= 2048);
            let op = serde_json::from_slice(&input)?;
            let answer = match apply(op).await {
                Ok(()) => "ok".into(),
                Err(e) => e.to_string(),
            };
            stream.write_all(answer.as_bytes()).await?;
            Ok::<(), anyhow::Error>(())
        };
        let _ = tokio::time::timeout(Duration::from_secs(3), task).await;
    }
}

fn reader(path: &Path) -> Result<Connection> {
    let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    db.busy_timeout(Duration::from_secs(5))?;
    db.execute_batch("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;")?;
    Ok(db)
}
fn verify(db: &Connection) -> Result<()> {
    ensure!(db.query_row("PRAGMA application_id", [], |r| r.get::<_, u32>(0))? == 0x464d4d32);
    ensure!(matches!(
        db.query_row("PRAGMA user_version", [], |r| r.get::<_, u32>(0))?,
        3 | 4
    ));
    ensure!(db.query_row("PRAGMA quick_check", [], |r| r.get::<_, String>(0))? == "ok");
    ensure!(!db.prepare("PRAGMA foreign_key_check")?.exists([])?);
    auth::read_setup(
        &db.query_row("SELECT setup FROM auth_state WHERE id=1", [], |r| {
            r.get::<_, String>(0)
        })?,
    )?;
    Ok(())
}
pub fn check_before_open(path: &Path) -> Result<()> {
    if path.exists() {
        ensure!(
            path.metadata()?.len() != 0,
            "原库存档为空，保留现场，未自动初始化"
        );
        verify(&reader(path)?)?;
    }
    Ok(())
}
fn backup(path: &Path) -> Result<()> {
    let directory = PathBuf::from(env::var_os("FMM_BACKUPS").unwrap_or_else(|| "backups".into()));
    let dest = verified_backup(path, &directory)?;
    println!("{}", dest.display());
    Ok(())
}
pub fn verified_backup(path: &Path, directory: &Path) -> Result<PathBuf> {
    let db = reader(path)?;
    verify(&db)?;
    ensure!(!directory.is_symlink(), "备份路径不能是符号链接");
    private_dir(directory)?;
    let dest = directory.join(format!(
        "garden-{}-{}.sqlite",
        crate::now(),
        &auth::token()[..8]
    ));
    let temp = dest.with_added_extension("partial");
    OpenOptions::new()
        .create_new(true)
        .write(true)
        .mode(0o600)
        .open(&temp)?;
    let result = (|| {
        db.backup(MAIN_DB, &temp, None::<fn(rusqlite::backup::Progress)>)?;
        let copy = Connection::open(&temp)?;
        copy.execute_batch("PRAGMA journal_mode=DELETE;")?;
        verify(&copy)?;
        drop(copy);
        fs::rename(&temp, &dest)?;
        Ok::<(), anyhow::Error>(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result?;
    Ok(dest)
}

pub fn cli(args: &[String], path: &Path) -> Result<()> {
    match args.first().map(String::as_str) {
        Some("guard") => return crate::reliability::cli(path, &args[1..]),
        Some("backup") if args.len() == 1 => return backup(path),
        Some("check") if args.len() == 1 => {
            let original = reader(path)?;
            verify(&original)?;
            let (accounts, players) = Database::check_profiles(&original)?;
            println!("存档完整性检查通过，账号 {accounts}，角色 {players}");
            return Ok(());
        }
        Some("--help" | "help") => {
            println!("{HELP}");
            return Ok(());
        }
        Some("account") => {}
        _ => bail!(HELP),
    }
    let stdin = args.last().is_some_and(|s| s == "--password-stdin");
    let words = &args[1..args.len() - usize::from(stdin)];
    let action = words.first().map(String::as_str).unwrap_or_default();
    let generate = matches!(action, "add" | "reset");
    ensure!(!stdin || generate, HELP);
    match (action, words.len()) {
        ("list", 1) => {
            let db = reader(path)?;
            let mut q = db.prepare(
                "SELECT a.account,coalesce(d.nickname,a.nickname),a.enabled
              FROM accounts a LEFT JOIN players d ON d.id=a.id ORDER BY a.id",
            )?;
            let mut rows = q.query([])?;
            while let Some(r) = rows.next()? {
                println!(
                    "{} {} {}",
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    if r.get::<_, bool>(2)? {
                        "启用"
                    } else {
                        "停用"
                    }
                );
            }
            return Ok(());
        }
        ("id", 2) => {
            let id: u16 = reader(path)?
                .query_row(
                    "SELECT id FROM accounts WHERE account=?",
                    [words[1].to_ascii_lowercase()],
                    |r| r.get(0),
                )
                .context("账号不存在")?;
            println!("{id}");
            return Ok(());
        }
        ("perks", 2) => {
            let db = reader(path)?;
            let perks: String = db
                .query_row(
                    "SELECT coalesce(group_concat(perk, ', '), '无') FROM accounts a
                LEFT JOIN account_perks p ON p.player=a.id WHERE a.account=? GROUP BY a.id",
                    [words[1].to_ascii_lowercase()],
                    |row| row.get(0),
                )
                .context("请检查账号和存档版本")?;
            println!("{perks}");
            return Ok(());
        }
        ("add" | "grant" | "revoke", 3)
        | ("clear-progress" | "reset" | "disable" | "enable", 2) => {}
        _ => bail!(HELP),
    }
    let account = words[1].to_ascii_lowercase();
    let mut password = Zeroizing::new(String::new());
    if generate {
        if stdin {
            ensure!(!io::stdin().is_terminal(), "请从管道读取密码");
            io::stdin().take(515).read_to_string(&mut password)?;
            if password.ends_with('\n') {
                password.pop();
                if password.ends_with('\r') {
                    password.pop();
                }
            }
        } else {
            *password = auth::new_password();
        }
    }
    let lock = exclusive(path)?;
    let mut db = if lock.is_some() {
        Some(open_db(path)?)
    } else {
        None
    };
    let record = if generate {
        let remote;
        let setup = if let Some(local) = &db {
            local.setup.as_ref()
        } else {
            let setup: String =
                reader(path)?
                    .query_row("SELECT setup FROM auth_state WHERE id=1", [], |r| r.get(0))?;
            remote = auth::read_setup(&setup)?;
            &remote
        };
        Some(auth::register(
            setup,
            &auth::identifier(&account),
            &password,
        )?)
    } else {
        None
    };
    let op = Operation {
        action: action.into(),
        account: account.clone(),
        nickname: words.get(2).cloned(),
        record,
    };
    if let Some(local) = &mut db {
        let _log = crate::diagnostics::start(path)?;
        op.apply(local)?;
    } else {
        let mut stream = UnixStream::connect(socket(path)).context("服务正在切换，请稍后重试")?;
        stream.set_read_timeout(Some(Duration::from_secs(5)))?;
        stream.write_all(&serde_json::to_vec(&op)?)?;
        stream.shutdown(std::net::Shutdown::Write)?;
        let mut answer = String::new();
        stream.read_to_string(&mut answer)?;
        ensure!(answer == "ok", "操作未确认 {answer}");
    }
    println!("账号 {account} {action} 成功");
    if generate && !stdin {
        println!("登录密码 {}", password.as_str());
    }
    Ok(())
}
