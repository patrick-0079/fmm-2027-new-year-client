//! Resource-specific hysteresis. A slow client is handled by its own bounded
//! writer. Only aggregate pressure can reduce service to other users.
use anyhow::{Result, ensure};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{env, fs, path::PathBuf};
#[derive(Debug, Default, Clone, Copy, Eq, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Off,
    Observe,
    #[default]
    Auto,
}
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(default, deny_unknown_fields, rename_all = "camelCase")]
pub struct Settings {
    pub mode: Mode,
    pub release: [u8; 5],
    pub hold: [u16; 5],
    pub high: [u8; 5],
    pub sustain: [u16; 5],
    pub host_memory_mib: [u64; 3],
    pub limit_pct: [u8; 3],
    pub disk_gib: [u64; 3],
    pub fd_pct: [u8; 3],
    pub late_ms: [u64; 3],
    pub bandwidth_mbps: u32,
    pub reservation_secs: u64,
    pub max_incident_mib: u32,
    pub max_logs_mib: u32,
    pub checkpoint: bool,
    pub notify: bool,
    pub health_secs: u64,
    pub common_fire_ms: [u32; 6],
    pub heavy_fire_ms: [u32; 6],
    pub snow_ms: [u32; 6],
    pub dress_ms: [u32; 6],
    pub hall_ms: [u32; 6],
    pub spectator_hz: [u32; 6],
    pub budget: [u8; 6],
}
impl Default for Settings {
    fn default() -> Self {
        Self {
            mode: Mode::Auto,
            high: [75, 85, 90, 95, 98],
            sustain: [15, 8, 5, 3, 2],
            release: [65, 75, 80, 85, 88],
            hold: [90, 60, 60, 45, 30],
            host_memory_mib: [800, 500, 250],
            limit_pct: [70, 85, 95],
            disk_gib: [5, 2, 1],
            fd_pct: [70, 85, 95],
            late_ms: [15, 8, 5],
            bandwidth_mbps: 200,
            reservation_secs: 90,
            max_incident_mib: 16,
            max_logs_mib: 1024,
            checkpoint: true,
            notify: false,
            health_secs: 300,
            common_fire_ms: [1000, 1000, 2000, 4000, 0, 0],
            heavy_fire_ms: [2000, 2000, 4000, 8000, 0, 0],
            snow_ms: [240, 240, 350, 500, 1000, 0],
            dress_ms: [5000, 5000, 10000, 20000, 0, 0],
            hall_ms: [1000, 2000, 3000, 5000, 10000, 0],
            spectator_hz: [20, 15, 10, 5, 5, 0],
            budget: [100, 100, 80, 50, 0, 0],
        }
    }
}
impl Settings {
    pub fn load() -> Result<Self> {
        let mut s = if let Some(path) = env::var_os("FMM_GUARD_CONFIG") {
            let path = PathBuf::from(path);
            ensure!(
                path.is_file() && path.metadata()?.len() <= 65536,
                "运行保障配置过大或不可读"
            );
            serde_json::from_slice(&fs::read(path)?)?
        } else {
            Self::default()
        };
        if let Ok(mode) = env::var("FMM_RELIABILITY") {
            s.mode = serde_json::from_value(json!(mode))?
        }
        s.validate()?;
        Ok(s)
    }
    pub fn validate(&self) -> Result<()> {
        ensure!(
            self.high.windows(2).all(|w| w[0] < w[1])
                && self.high[4] <= 100
                && self.release.windows(2).all(|v| v[0] < v[1])
                && self
                    .release
                    .iter()
                    .zip(&self.high)
                    .all(|(low, high)| low < high)
                && !self.hold.contains(&0)
                && !self.sustain.contains(&0),
            "保护级别阈值无效"
        );
        for arr in [self.fd_pct, self.limit_pct] {
            ensure!(
                arr[0] > 0 && arr[2] <= 100 && arr.windows(2).all(|v| v[0] < v[1]),
                "资源占用阈值无效"
            )
        }
        for arr in [self.disk_gib, self.host_memory_mib] {
            ensure!(
                arr[2] > 0 && arr[0] <= 1048576 && arr.windows(2).all(|v| v[0] > v[1]),
                "剩余空间阈值无效"
            )
        }
        ensure!(
            self.late_ms.iter().all(|n| (1..=1000).contains(n))
                && self.bandwidth_mbps > 0
                && (10..=180).contains(&self.reservation_secs)
                && (1..=3600).contains(&self.health_secs)
                && (2..=64).contains(&self.max_incident_mib)
                && (64..=4096).contains(&self.max_logs_mib),
            "采样设置无效"
        );
        for a in [
            self.common_fire_ms,
            self.heavy_fire_ms,
            self.snow_ms,
            self.dress_ms,
            self.hall_ms,
        ] {
            ensure!(
                a[0] >= 50
                    && a.iter().all(|v| *v <= 120000)
                    && a.windows(2).all(|v| v[1] == 0 || v[0] > 0 && v[1] >= v[0]),
                "限流配置无效"
            );
        }
        ensure!(
            self.spectator_hz[0] == 20
                && self.spectator_hz[5] == 0
                && self.spectator_hz.windows(2).all(|v| v[0] >= v[1])
                && self.spectator_hz[..5].iter().all(|v| (1..=20).contains(v))
                && self.budget[0] == 100
                && self.budget.windows(2).all(|p| p[0] >= p[1]),
            "观战或开房预算配置无效"
        );
        Ok(())
    }
}
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Levels {
    pub cpu: u8,
    pub network: u8,
    pub memory: u8,
    pub fd: u8,
    pub disk: u8,
    pub database: u8,
    pub safe: u8,
}
impl Levels {
    pub fn world(self) -> u8 {
        self.cpu.max(self.network).max(self.memory)
    }
    pub fn admission(self) -> u8 {
        self.world().max(self.fd).max(self.safe)
    }
    pub fn highest(self) -> u8 {
        self.admission().max(self.database).max(self.disk)
    }
}
#[derive(Clone, Copy, Default)]
struct Track {
    level: u8,
    above: [u16; 5],
    below: u16,
}
impl Track {
    fn next(&mut self, cfg: &Settings, sample: Option<f64>, floor: u8) -> u8 {
        let Some(p) = sample.filter(|p| p.is_finite()) else {
            self.above = [0; 5];
            self.below = 0;
            self.level = self.level.max(floor);
            return self.level;
        };
        let mut next = floor;
        for i in 0..5 {
            self.above[i] = if p >= cfg.high[i] as f64 {
                self.above[i].saturating_add(1)
            } else {
                0
            };
            if self.above[i] >= cfg.sustain[i] {
                next = next.max(1 + i as u8)
            }
        }
        if self.level < next {
            self.level = next;
            self.below = 0
        } else if self.level > next && p < (cfg.release[self.level as usize - 1] as f64) {
            self.below += 1;
            if self.below >= cfg.hold[self.level as usize - 1] {
                self.level -= 1;
                self.below = 0
            }
        } else {
            self.below = 0
        }
        self.level
    }
}
#[derive(Default)]
pub struct Controller {
    cpu: Track,
    network: Track,
    mem: Track,
    fd: Track,
    disk: Track,
}
fn stress(p: f64, thresholds: [u8; 3]) -> f64 {
    if p >= thresholds[2] as f64 {
        99.
    } else if p >= thresholds[1] as f64 {
        93.
    } else if p >= thresholds[0] as f64 {
        76.
    } else {
        p.min(60.)
    }
}
fn left(val: f64, bounds: [u64; 3]) -> f64 {
    if val < bounds[2] as f64 {
        99.
    } else if val < bounds[1] as f64 {
        93.
    } else if val < bounds[0] as f64 {
        76.
    } else {
        0.
    }
}
fn hard(s: Option<f64>) -> u8 {
    if s.unwrap_or_default() >= 99. { 5 } else { 0 }
}
fn peak(values: impl IntoIterator<Item = Option<f64>>) -> Option<f64> {
    values.into_iter().flatten().reduce(f64::max)
}
/// Cooling down at L5 must not by itself justify terminating a match.
/// Require a fresh severe reading in the same resource that escalated.
pub fn saturated(levels: Levels, p: &Value, threshold: u8) -> bool {
    [
        (levels.cpu, "cpu"),
        (levels.network, "network"),
        (levels.memory, "memory"),
    ]
    .into_iter()
    .any(|(level, axis)| level == 5 && p[axis].as_f64().is_some_and(|n| n >= f64::from(threshold)))
}
impl Controller {
    pub fn measure(
        &mut self,
        cfg: &Settings,
        host: &Value,
        sample: &Value,
        db: &Value,
    ) -> (Levels, Vec<&'static str>, Value) {
        let mut missing = vec![];
        let ms = sample["ms"].as_u64().unwrap_or_default().max(1) as f64;
        let cpu = &host["cpu"];
        let mut late = 0.;
        for (idx, key) in ["WorldLate", "SnowLate", "ArtLate"].iter().enumerate() {
            if let Some(n) = sample["us"][*key]["p99"].as_f64() {
                let ratio = n / 1000. / cfg.late_ms[idx] as f64;
                if ratio > 1. {
                    let score: f64 = if ratio >= 5. {
                        99.
                    } else if ratio >= 3. {
                        92.
                    } else if ratio >= 2. {
                        86.
                    } else {
                        76.
                    };
                    late = f64::max(late, score)
                }
            } else {
                missing.push(*key)
            }
        }
        let hot = cpu["threads"].as_array().and_then(|ts| {
            peak(
                ts.iter()
                    .filter(|t| matches!(t["role"].as_str(), Some("fmm-game" | "fmm-worker")))
                    .map(|t| t["cpuPct"].as_f64()),
            )
        });
        let busy = peak([
            hot,
            cpu["limitPct"].as_f64(),
            cpu["hostPct"].as_f64(),
            Some(late),
        ]);
        let memory = &host["memory"];
        let mem = peak([
            memory["usedPct"].as_f64().map(|v| stress(v, cfg.limit_pct)),
            memory["availableKiB"]
                .as_f64()
                .map(|v| left(v / 1024., cfg.host_memory_mib)),
        ]);
        let disk = host["io"]["free"]
            .as_f64()
            .map(|b| left(b / (1024. * 1024. * 1024.), cfg.disk_gib));
        let fd = host["fd"]["usedPct"]
            .as_f64()
            .map(|v| stress(v, cfg.fd_pct));
        let ext = &host["network"][if host["network"]["localOnly"] == true {
            "loopback"
        } else {
            "external"
        }];
        let dir = peak([
            ext["txBytes"].as_f64(),
            ext["rxBytes"].as_f64(),
            sample["count"]["Outbound"].as_f64(),
            sample["count"]["Inbound"].as_f64(),
        ]);
        let net = dir.map(|bytes| bytes * 8. / ms / 10. / cfg.bandwidth_mbps as f64);
        for (key, val) in [
            ("cpu", cpu["hostPct"].as_f64()),
            ("memory", memory["availableKiB"].as_f64()),
            ("disk", disk),
            ("fd", fd),
            ("network", ext["txBytes"].as_f64()),
        ] {
            if val.is_none() {
                missing.push(key)
            }
        }
        if ms > 2000. {
            missing.push("sampleGap")
        }
        if cpu["processPct"].as_f64().is_none() || hot.is_none() {
            missing.push("threads")
        }
        if memory["limit"].is_number() && !memory["usedPct"].is_number() {
            missing.push("memory")
        }
        if !host["io"]["dbWal"].is_number() {
            missing.push("dbWal")
        }
        if !host["io"]["writtenBytes"].is_number() {
            missing.push("diskIo")
        }
        let tracked = |v: Option<f64>, ok: bool| v.filter(|p| ok || *p >= cfg.high[0] as f64);
        let stats = Levels {
            cpu: self.cpu.next(
                cfg,
                tracked(
                    busy,
                    !missing.iter().any(|n| {
                        n.ends_with("Late") || *n == "cpu" || *n == "sampleGap" || *n == "threads"
                    }),
                ),
                0,
            ),
            memory: self
                .mem
                .next(cfg, tracked(mem, !missing.contains(&"memory")), hard(mem)),
            fd: self.fd.next(cfg, fd, hard(fd)),
            disk: self.disk.next(cfg, disk, hard(disk)),
            network: self
                .network
                .next(cfg, tracked(net, !missing.contains(&"network")), 0),
            database: db["tier"].as_u64().unwrap_or_default() as u8,
            safe: 0,
        };
        (
            stats,
            missing,
            json!({"cpu":busy,"network":net,"memory":mem,"fd":fd,"disk":disk,"lateness":late}),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sustained_thresholds_and_one_step_recovery() {
        let cfg = Settings::default();
        cfg.validate().unwrap();
        for step in 0..5 {
            let mut t = Track::default();
            for _ in 1..cfg.sustain[step] {
                assert_eq!(t.next(&cfg, Some(cfg.high[step] as f64), 0), 0)
            }
            assert_eq!(t.next(&cfg, Some(cfg.high[step] as f64), 0), step as u8 + 1);
            for _ in 0..130 {
                assert_eq!(t.next(&cfg, None, 0), step as u8 + 1)
            }
            for j in (0..=step).rev() {
                for _ in 1..cfg.hold[j] {
                    assert_eq!(t.next(&cfg, Some(22.), 0), j as u8 + 1)
                }
                assert_eq!(t.next(&cfg, Some(22.), 0), j as u8)
            }
        }
    }
    #[test]
    fn local_storage_and_one_bad_user_do_not_silence_the_world() {
        let cfg = Settings::default();
        let mut c = Controller::default();
        let (status, missing, _) = c.measure(
            &cfg,
            &json!({"io":{"free":400},"cpu":{"hostPct":20}}),
            &json!({"ms":1000,"count":{"SendOverflow":15,"SlowWrites":200}}),
            &json!({"tier":4}),
        );
        assert_eq!(status.disk, 5);
        assert_eq!(status.database, 4);
        assert_eq!(status.world(), 0);
        assert_eq!(status.admission(), 0);
        assert!(missing.contains(&"network"));
    }
    #[test]
    fn do_not_close_rooms_during_l5_cooldown() {
        let l = Levels {
            cpu: 5,
            ..Default::default()
        };
        assert!(saturated(l, &json!({"cpu":98}), 98));
        assert!(!saturated(l, &json!({"cpu":81,"memory":99}), 98));
        assert!(!saturated(l, &json!({}), 98));
    }
    #[test]
    fn compute_memory_network_and_storage_are_independent() {
        let cfg = Settings::default();
        let mut base = json!({"cpu":{"hostPct":17,"processPct":9,"threads":[{"role":"fmm-game","cpuPct":6}]},
     "memory":{"availableKiB":8000*1024,"usedPct":31},"io":{"free":40_u64<<30,"dbWal":3000,"writtenBytes":0},
     "network":{"external":{"txBytes":250_000,"rxBytes":200}},"fd":{"usedPct":1}});
        let normal = json!({"ms":1000,"us":{"WorldLate":{"p99":1500},"SnowLate":{"p99":1200},"ArtLate":{"p99":900}}});
        let mut c = Controller::default();
        let (clean, missing, _) = c.measure(&cfg, &base, &normal, &json!({"tier":0}));
        assert_eq!(clean.highest(), 0);
        assert!(missing.is_empty());
        base["network"]["external"]["txBytes"] = json!(25_000_000);
        for _ in 0..3 {
            c.measure(&cfg, &base, &normal, &json!({}));
        }
        let (net, _, _) = c.measure(&cfg, &base, &normal, &json!({}));
        assert_eq!(net.network, 5);
        assert_eq!(net.cpu, 0);
        base["memory"]["usedPct"] = json!(96);
        base["fd"]["usedPct"] = json!(95);
        let (critical, _, _) = c.measure(&cfg, &base, &normal, &json!({}));
        assert_eq!(critical.memory, 5);
        assert_eq!(critical.fd, 5);
        assert_eq!(critical.disk, 0);
        base["cpu"]["threads"][0]["cpuPct"] = json!(91);
        for _ in 1..5 {
            c.measure(&cfg, &base, &normal, &json!({}));
        }
        let (cpu, _, _) = c.measure(&cfg, &base, &normal, &json!({}));
        assert_eq!(cpu.cpu, 3);
    }
    #[test]
    fn reject_bad_config() {
        for bad in [
            json!({"sustain":[1,2,0,2,4]}),
            json!({"spectatorHz":[20,0,0,0,0,0]}),
            json!({"mode":"unknown"}),
            json!({"bogus":5}),
        ] {
            assert!(
                serde_json::from_value::<Settings>(bad)
                    .ok()
                    .and_then(|v| v.validate().ok())
                    .is_none()
            );
        }
    }
}
