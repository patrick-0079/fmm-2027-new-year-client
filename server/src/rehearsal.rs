//! Only linked into Rust test executables. No production clock override,
//! extra routes, global time changes, live accounts or game save access.
use super::*;
use std::{sync::OnceLock, time::Instant};
pub static CLOCK: OnceLock<(Instant, i64)> = OnceLock::new();

#[test]
#[ignore = "long-running local festival rehearsal, invoke separately with --exact"]
fn midnight_pair() -> Result<()> {
    ensure!(env::var("FMM_BIND")? == "127.0.0.1" && env::var("PORT")? == "15792");
    ensure!(env::var("FMM_CLIENT_ORIGINS")? == "http://127.0.0.1:4391");
    ensure!(env::var_os("FMM_CERT").is_none() && env::var_os("FMM_KEY").is_none());
    let dir = env::temp_dir().join(format!("winter-rehearsal-{}", rand::random::<u64>()));
    admin::private_dir(&dir)?;
    let path = dir.join("show.sqlite");
    {
        let mut db = admin::open_db(&path)?;
        for (name, nick) in [("rehearsal_a", "星河"), ("rehearsal_b", "岁岁")] {
            let record = auth::register(
                &db.setup,
                &auth::identifier(name),
                &env::var("FMM_REHEARSAL_PASSWORD")?,
            )?;
            db.admin("add", name, Some(nick), Some(&record))?;
        }
        for perk in ["cow", "starlight"] {
            db.admin("grant", "rehearsal_a", Some(perk), None)?;
        }
    }
    let _instance = admin::exclusive(&path)?.context("rehearsal already running")?;
    CLOCK
        .set((Instant::now(), 1_798_732_800_000 - 45_000))
        .unwrap();
    let result = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?
        .block_on(async {
            tokio::time::timeout(Duration::from_secs(125), serve(&path))
                .await
                .unwrap_or(Ok(()))
        });
    // The directory was freshly generated and never supplied by the caller.
    std::fs::remove_dir_all(&dir)?;
    result
}
