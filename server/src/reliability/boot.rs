//! Durable process generations. A clean stop explicitly retires every
//! reconnect ticket. A journal session survives failed boot attempts and
//! rotates on clean stops, independently of the per-process generation.
use super::*;
use serde::{Deserialize, Serialize};
use std::{
    fs::{File, OpenOptions},
    io::Write,
    os::unix::fs::OpenOptionsExt,
};

pub fn atomic(path: &Path, bytes: &[u8]) -> Result<()> {
    let tmp = path.with_added_extension(format!("{}.tmp", rand::random::<u64>()));
    let result = (|| {
        let mut f = OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
        fs::rename(&tmp, path)?;
        if let Some(dir) = path.parent() {
            File::open(dir)?.sync_all()?
        }
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(tmp);
    }
    result
}
#[derive(Serialize, Deserialize, Clone, Default, Debug)]
#[serde(default, rename_all = "camelCase")]
struct Marker {
    clean: bool,
    generation: u64,
    journal: u64,
    last: i64,
    crashes: u16,
    stable: bool,
}
#[derive(Clone)]
pub struct Boot {
    path: PathBuf,
    marker: Marker,
    pub previous: Option<u64>,
    pub generation: u64,
    pub penalty: u8,
}
impl Boot {
    pub fn begin(db: &Path) -> Result<Self> {
        let path = db.with_added_extension("generation");
        ensure!(!path.is_symlink(), "不支持启动记录链接");
        let old = if path.exists() {
            ensure!(path.metadata()?.len() < 4096, "启动记录异常");
            serde_json::from_slice::<Marker>(&fs::read(&path)?)
                .context("无法校验启动记录，已保留原始文件")?
        } else {
            Marker::default()
        };
        let at = crate::now();
        let unclean = !old.clean && old.generation != 0;
        let previous =
            (unclean && old.journal != 0 && settings().checkpoint).then_some(old.journal);
        let crashes = if !unclean {
            0
        } else if old.stable || at.saturating_sub(old.last) > 600_000 {
            1
        } else {
            old.crashes.saturating_add(1)
        };
        let generation = rand::random::<u64>() & i64::MAX as u64;
        let marker = Marker {
            generation: generation.max(1),
            journal: if settings().checkpoint {
                previous.unwrap_or(generation.max(1))
            } else {
                0
            },
            clean: false,
            last: at,
            crashes,
            stable: false,
        };
        let penalty = match crashes {
            0 | 1 => 0,
            2 => 4,
            _ => 5,
        };
        let boot = Self {
            generation: marker.generation,
            marker,
            path,
            previous,
            penalty,
        };
        boot.save(false, false)?;
        event(
            if penalty > 0 { "warn" } else { "info" },
            "safety.startup",
            json!({"unclean":unclean,"failures":crashes,"safe":penalty}),
        );
        Ok(boot)
    }
    pub fn delay(&self) -> Duration {
        Duration::from_secs(match self.marker.crashes {
            0..=3 => 0,
            4 => 5,
            5 => 10,
            _ => 20,
        })
    }
    pub fn save(&self, clean: bool, stable: bool) -> Result<()> {
        let mut marker = self.marker.clone();
        marker.clean = clean;
        marker.stable = stable;
        atomic(&self.path, &serde_json::to_vec(&marker)?)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn crash_ladder_respects_operator_stop() -> Result<()> {
        let path = std::env::temp_dir().join(format!("test-boot-{}", rand::random::<u64>()));
        let a = Boot::begin(&path)?;
        let b = Boot::begin(&path)?;
        assert_eq!(b.previous, Some(a.generation));
        let third = Boot::begin(&path)?;
        assert_eq!(third.penalty, 4);
        assert_eq!(third.previous, Some(a.generation));
        assert_ne!(third.generation, b.generation);
        assert_eq!(Boot::begin(&path)?.penalty, 5);
        let safe = Boot::begin(&path)?;
        assert!(!safe.delay().is_zero());
        safe.save(false, true)?;
        let reset = Boot::begin(&path)?;
        assert_eq!(reset.penalty, 0);
        reset.save(true, true)?;
        let next = Boot::begin(&path)?;
        assert_eq!(next.previous, None);
        fs::remove_file(next.path)?;
        Ok(())
    }
}
