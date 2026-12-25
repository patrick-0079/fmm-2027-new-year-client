//! Real transactions and process-level interruption. Test-only hooks are
//! compiled out of the game executable.
use super::*;
use crate::auth;
use std::{
    fs,
    path::Path,
    process::{Command, Stdio},
    sync::OnceLock,
};

fn setup(path: &Path) -> Result<(Database, Stamp)> {
    let mut db = Database::open(path)?;
    let name = "local_fixture";
    let record = auth::register(&db.setup, &auth::identifier(name), &auth::new_password())?;
    db.admin("add", name, Some("星辰"), Some(&record))?;
    let identity = db.accounts()?.by_id[&1].id;
    let ch = db.enter(1)?;
    Ok((
        db,
        Stamp {
            user: identity,
            epoch: ch.epoch,
            version: ch.version,
            boot: 91,
            connection: 5,
            seq: 1,
        },
    ))
}
fn keys(s: Stamp) -> Vec<Discovery> {
    ["fox", "bell", "apple"]
        .iter()
        .map(|k| Discovery {
            id: s.user.id,
            epoch: s.epoch,
            category: "stamps".into(),
            item: (*k).into(),
        })
        .collect()
}
async fn verify(w: &Writer) -> Result<()> {
    w.call(|s| {
        ensure!(s.db.sql.is_autocommit());
        ensure!(
            s.db.sql
                .query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))?
                == "ok"
        );
        ensure!(!s.db.sql.prepare("PRAGMA foreign_key_check")?.exists([])?);
        Ok(())
    })?
    .await?
}

#[tokio::test]
async fn lost_reply_reconciles_once_and_old_generation_cannot_publish_twice() -> Result<()> {
    let (db, stamp) = setup(Path::new(":memory:"))?;
    let (w, _, _) = Writer::start(db)?;
    let mut operation = w.save(stamp, Change::Name("小镇".into()))?;
    operation.done.close();
    assert_eq!(operation.resolve().await.1, Receipt::Committed);
    let again = w.save(stamp, Change::Name("小镇".into()))?;
    let stale = w.save(
        Stamp {
            connection: 9,
            ..stamp
        },
        Change::Name("旧操作".into()),
    )?;
    assert_eq!(again.resolve().await.1, Receipt::Committed);
    assert_eq!(stale.resolve().await.1, Receipt::Stale);
    let loaded = w.load(stamp.user)?.await??;
    assert_eq!(loaded.version, 1);
    assert_eq!(loaded.name, "小镇");
    let second = Stamp {
        connection: 9,
        seq: 2,
        version: 1,
        ..stamp
    };
    let auth = w.save(second, Change::Unlock("pieces".into(), "ribbon".into()))?;
    // A fresh session may finish before the old socket polls its receipt.
    let data = w.load(stamp.user)?.await??;
    assert_eq!(data.version, 2);
    assert!(data.collected["pieces"].contains("ribbon"));
    assert_eq!(auth.resolve().await.1, Receipt::Committed);
    verify(&w).await?;
    w.stop().await
}

#[tokio::test]
async fn reset_fences_late_batches_and_old_authority() -> Result<()> {
    let (db, s) = setup(Path::new(":memory:"))?;
    let (w, _, fence) = Writer::start(db)?;
    assert_eq!(w.persist(keys(s))?.await??, 3);
    assert_eq!(w.persist(keys(s))?.await??, 0);
    let clear = serde_json::from_value(
        serde_json::json!({"action":"clear-progress","account":"local_fixture"}),
    )?;
    w.admin(clear)?.await??;
    assert!(!fence.valid(s.user));
    let fresh = w.refresh().unwrap().by_id[&1].id;
    assert!(fence.valid(fresh));
    assert!(w.load(s.user)?.await?.is_err());
    let ch = w.load(fresh)?.await??;
    assert_ne!(ch.epoch, s.epoch);
    assert_eq!(w.persist(keys(s))?.await??, 0);
    assert_eq!(
        w.save(s, Change::Name("旧角色".into()))?.resolve().await.1,
        Receipt::Stale
    );
    let new = w.load(fresh)?.await??;
    assert_eq!(new.name, "星辰");
    assert!(new.collected.values().all(|c| c.is_empty()));
    assert_eq!(
        w.persist(keys(Stamp {
            user: fresh,
            epoch: new.epoch,
            ..s
        }))?
        .await??,
        3
    );
    verify(&w).await?;
    w.stop().await
}

#[tokio::test]
async fn rollback_batch_does_not_publish_success_or_skip_retries() -> Result<()> {
    let (db, s) = setup(Path::new(":memory:"))?;
    db.sql.execute_batch("CREATE TRIGGER block_one AFTER INSERT ON finds WHEN NEW.item='bell' BEGIN SELECT RAISE(ROLLBACK,'test'); END;")?;
    let (w, _, _) = Writer::start(db)?;
    assert!(w.persist(keys(s))?.await?.is_err());
    let ch = w.load(s.user)?.await??;
    assert!(ch.collected.values().all(|c| c.is_empty()));
    w.call(|s|{s.db.sql.execute_batch("DROP TRIGGER block_one; CREATE TRIGGER missed BEFORE INSERT ON finds BEGIN SELECT RAISE(IGNORE); END;")?;Ok(())})?.await??;
    assert!(w.persist(keys(s))?.await?.is_err());
    assert_eq!(
        w.save(s, Change::Unlock("pieces".into(), "stone".into()))?
            .resolve()
            .await
            .1,
        Receipt::Failed
    );
    w.call(|s| {
        s.db.sql.execute_batch("DROP TRIGGER missed")?;
        Ok(())
    })?
    .await??;
    assert_eq!(w.persist(keys(s))?.await??, 3);
    assert_eq!(
        w.save(s, Change::Unlock("pieces".into(), "stone".into()))?
            .resolve()
            .await
            .1,
        Receipt::Committed
    );
    verify(&w).await?;
    w.stop().await
}

#[tokio::test]
async fn saturated_queue_refuses_new_work_and_never_bypasses_auth() -> Result<()> {
    let (db, s) = setup(Path::new(":memory:"))?;
    let (w, _, fence) = Writer::start(db)?;
    let (ready, blocked) = oneshot::channel();
    let (free, hold) = mpsc::channel();
    let barrier = w.call(move |_| {
        let _ = ready.send(());
        hold.recv_timeout(Duration::from_secs(4))?;
        Ok(())
    })?;
    blocked.await?;
    let queue: Vec<_> = (0..CAPACITY)
        .map(|i| w.call(move |_| Ok(i)))
        .collect::<Result<_>>()?;
    assert_eq!(w.depth(), CAPACITY);
    assert_eq!(CAPACITY, 1024);
    assert!(w.save(s, Change::Name("繁忙".into())).is_err());
    w.audit();
    assert!(!fence.valid(s.user));
    assert!(
        fence.uncertain() && fence.confirmed(s.user),
        "transport survives an unknown audit"
    );
    free.send(())?;
    barrier.await??;
    for (i, p) in queue.into_iter().enumerate() {
        assert_eq!(p.await??, i)
    }
    w.audit();
    verify(&w).await?;
    assert!(fence.valid(s.user));
    assert_eq!(w.load(s.user)?.await??.name, "星辰");
    w.stop().await
}

static POINT: OnceLock<(String, Instant)> = OnceLock::new();
pub(super) fn checkpoint(stage: &str) {
    if let Some((stop, first)) = POINT.get()
        && stage == stop
    {
        let dir = std::env::var_os("FMM_TEST_WORK").unwrap();
        fs::write(
            Path::new(&dir).join("marker"),
            format!("{}\n", first.elapsed().as_millis()),
        )
        .unwrap();
        loop {
            thread::park()
        }
    }
}
fn drive_child(dir: &Path, stage: String) -> Result<()> {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?
        .block_on(async {
            let (db, s) = setup(&dir.join("game.sqlite"))?;
            let (w, _, _) = Writer::start(db)?;
            let data = w.load(s.user)?.await??;
            let changes = [
                Change::Name("清风".into()),
                Change::Unlock("pieces".into(), "silver".into()),
                Change::Dress(Box::new(data.dress), 123456),
            ];
            for (i, change) in changes.into_iter().enumerate() {
                let stamp = Stamp {
                    version: i as i64,
                    seq: i as u32 + 1,
                    ..s
                };
                assert_eq!(w.save(stamp, change)?.resolve().await.1, Receipt::Committed);
            }
            let mut earlier = keys(s).swap_remove(0);
            earlier.item = "baker".into();
            assert_eq!(w.persist(vec![earlier])?.await??, 1);
            let batch = keys(s);
            POINT.set((stage, Instant::now())).unwrap();
            tokio::time::sleep(Duration::from_secs(5)).await;
            let _ = w.persist(batch)?.await??;
            anyhow::bail!("missed interruption point")
        })
}

#[test]
#[ignore = "three real process interruptions and 5s writeback intervals"]
fn forced_restart() -> Result<()> {
    if let Ok(stage) = std::env::var("FMM_TEST_INTERRUPT") {
        let dir = std::env::var_os("FMM_TEST_WORK").unwrap();
        return drive_child(Path::new(&dir), stage);
    }
    for stage in ["before", "during", "after"] {
        let dir = std::env::temp_dir().join(format!(
            "fmm-crash-{}-{}",
            std::process::id(),
            rand::random::<u64>()
        ));
        fs::create_dir(&dir)?;
        let mut process = Command::new(std::env::current_exe()?)
            .args(["--exact", "store::tests::forced_restart", "--ignored"])
            .env("FMM_TEST_INTERRUPT", stage)
            .env("FMM_TEST_WORK", &dir)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .spawn()?;
        let deadline = Instant::now() + Duration::from_secs(35);
        let marker = dir.join("marker");
        let age = loop {
            if let Ok(age) = fs::read_to_string(&marker)
                && let Ok(age) = age.trim().parse::<u64>()
            {
                break age;
            }
            ensure!(
                process.try_wait()?.is_none(),
                "child stopped before {stage}"
            );
            if Instant::now() > deadline {
                process.kill()?;
                process.wait()?;
                anyhow::bail!("fault hook not reached")
            }
            thread::sleep(Duration::from_millis(5));
        };
        process.kill()?;
        let status = process.wait()?;
        assert!(!status.success());
        let mut db = Database::open(&dir.join("game.sqlite"))?;
        assert_eq!(
            db.sql
                .query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))?,
            "ok"
        );
        assert!(!db.sql.prepare("PRAGMA foreign_key_check")?.exists([])?);
        let restored = db.enter(1)?;
        assert_eq!(restored.version, 3);
        assert_eq!(restored.name, "清风");
        assert_eq!(restored.last_dress, 123456);
        assert!(restored.collected["pieces"].contains("silver"));
        let stamps = &restored.collected["stamps"];
        assert!(stamps.contains("baker"));
        let missing = 4 - stamps.len();
        assert_eq!(missing, if stage == "after" { 0 } else { 3 });
        eprintln!(
            "restart={stage} window_ms={age} missing={missing} critical_lost=0 prior_saved_lost=0 integrity=ok"
        );
        drop(db);
        fs::remove_dir_all(dir)?;
    }
    Ok(())
}
