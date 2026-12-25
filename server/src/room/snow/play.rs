//! A bounded, transient match. Only movement keys and aim come from the wire.
//! The map definitions are shared with the browser. No world chunks, inventory
//! or account records are involved in simulating a throw.
use crate::wire;
use axum::body::Bytes;
use rand::Rng;
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

const FREE_LIMIT: usize = 8;
const HP: u8 = 5;
const AMMO: u8 = 3;
const REFILL: i64 = 1500;
const COOLDOWN: i64 = 600;
const MAX_PAUSE: i64 = 10_000;
const SCORE_MS: i64 = 20_000;
const TICK: f64 = 0.05;
const BOT: u16 = 0;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Rink {
    radius: f64,
    standing: f64,
    crouching: f64,
    speed: f64,
    run: f64,
    sneak: f64,
    jump: f64,
    gravity: f64,
    throw_speed: f64,
    fall: f64,
    ball: f64,
    maps: Vec<Layout>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Layout {
    name: String,
    half_width: f64,
    half_depth: f64,
    blocks: Vec<[f64; 5]>,
    // Each group is a broad landing and eight treads, from summit to foot.
    platforms: Vec<[f64; 5]>,
    // Ordered red/blue pairs mirrored across the centre of the rink.
    spawns: [[f64; 2]; 10],
}
static RINK: LazyLock<Rink> =
    LazyLock::new(|| serde_json::from_str(include_str!("rink.json")).expect("rink geometry"));

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Mode {
    Duel,
    Free,
    Team,
    Practice,
}
impl Mode {
    pub fn duel(self) -> bool {
        matches!(self, Self::Duel | Self::Practice)
    }
    pub fn limit(self) -> u8 {
        match self {
            Self::Team => 10,
            Self::Free => 5,
            _ => 1,
        }
    }
    pub fn duration(self) -> i64 {
        if self.duel() { 60_000 } else { 90_000 }
    }
}

/// Map choice and the victory threshold are resolved once per room, never per client.
#[derive(serde::Serialize, serde::Deserialize, Clone, Copy, Debug)]
pub struct Rules {
    #[serde(default)]
    pub difficulty: crate::room::Difficulty,
    pub mode: Mode,
    pub map: usize,
    pub rounds: u8,
    pub team_size: usize,
    pub fill: bool,
    pub private: bool,
}
impl Rules {
    pub fn select(
        mode: Mode,
        map: Option<usize>,
        rounds: u8,
        team_size: Option<usize>,
    ) -> Result<Self, &'static str> {
        if !matches!(rounds, 0 | 1 | 3 | 5 | 7) {
            return Err("不支持的回合模式");
        }
        let team_size = match (mode, team_size) {
            (Mode::Team, Some(n @ 2..=5)) => n,
            (Mode::Team, _) => return Err("每队可选 2 到 5 人"),
            (_, None) => 0,
            _ => return Err("只有团战可设置队伍人数"),
        };
        let map = map.unwrap_or_else(|| rand::thread_rng().gen_range(0..RINK.maps.len()));
        if map >= RINK.maps.len() {
            return Err("地图不存在");
        }
        Ok(Self {
            mode,
            map,
            rounds,
            team_size,
            fill: false,
            difficulty: Default::default(),
            private: false,
        })
    }
    pub fn duel() -> Self {
        Self::select(Mode::Duel, None, 1, None).expect("default rules")
    }
    fn layout(self) -> &'static Layout {
        &RINK.maps[self.map]
    }
    pub fn seats(self) -> usize {
        match self.mode {
            Mode::Duel => 2,
            Mode::Team => self.team_size * 2,
            Mode::Free => FREE_LIMIT,
            Mode::Practice => 3,
        }
    }
}
#[derive(serde::Serialize, serde::Deserialize, Default, Clone, Copy)]
pub struct Input {
    pub seq: u16,
    pub flags: u8,
    pub yaw: f64,
    pub pitch: f64,
}
impl Input {
    pub fn parse(b: &[u8]) -> Option<(u32, Self)> {
        if b.len() != 12 || b[0] != 0x71 {
            return None;
        }
        let key = u32::from_le_bytes(b[1..5].try_into().ok()?);
        let seq = u16::from_le_bytes([b[5], b[6]]);
        let yaw = i16::from_le_bytes([b[8], b[9]]) as f64 / 10000.;
        let pitch = i16::from_le_bytes([b[10], b[11]]) as f64 / 10000.;
        if seq == 0 || yaw.abs() > std::f64::consts::PI + 0.0001 || pitch.abs() > 1.24 {
            return None;
        }
        Some((
            key,
            Self {
                seq,
                flags: b[7],
                yaw,
                pitch,
            },
        ))
    }
}
#[derive(serde::Serialize, serde::Deserialize, Default, Clone, Copy)]
struct Position {
    x: f64,
    y: f64,
    z: f64,
}
impl Position {
    fn distance2(self, b: Self) -> f64 {
        (self.x - b.x).powi(2) + (self.z - b.z).powi(2)
    }
}
#[derive(serde::Serialize, serde::Deserialize, Default)]
pub struct Fighter {
    pub id: u16,
    pub robot: bool,
    pub team: u8,
    pub ready: bool,
    pub gone: bool,
    pub offline: bool,
    pub deadline: i64,
    rejoined: bool,
    pub again: bool,
    p: Position,
    vy: f64,
    crouched: bool,
    input: Input,
    shot_aim: Option<(f64, f64)>,
    last_input: i64,
    hp: u8,
    bonus: bool,
    wins: u16,
    won: bool,
    ammo: u8,
    shield: i64,
    respawn: i64,
    cooldown: i64,
    refill: i64,
    kos: u8,
    hits: u16,
    #[serde(default)]
    throws: u16,
    #[serde(default)]
    blocked: u16,
    #[serde(default)]
    previous: [u32; 5],
    lost: u8,
}
fn spawn(map: &Layout, index: usize) -> (Position, f64) {
    let [x, z] = map.spawns[index];
    (Position { x, y: 0., z }, (-x).atan2(z))
}
// Footprint overlap is open at the wall, so resting against a vertical
// face never accidentally grants its upper floor.
const CLIMB: f64 = 0.34;
fn floor(m: &Layout, p: Position, limit: f64) -> f64 {
    m.platforms.iter().fold(0., |top, &[x, z, w, d, h]| {
        if h <= limit
            && h > top
            && (p.x - x).abs() < w * 0.5 + RINK.radius - 1e-6
            && (p.z - z).abs() < d * 0.5 + RINK.radius - 1e-6
        {
            h
        } else {
            top
        }
    })
}
fn bound(m: &Layout, p: &mut Position) {
    let feet = p.y + 1e-6;
    resolve(m, p, feet)
}
fn resolve(m: &Layout, p: &mut Position, clearance: f64) {
    p.x =
        p.x.clamp(RINK.radius - m.half_width, m.half_width - RINK.radius);
    p.z =
        p.z.clamp(RINK.radius - m.half_depth, m.half_depth - RINK.radius);
    for &[x, z, w, d, _] in m
        .blocks
        .iter()
        .chain(m.platforms.iter().filter(|e| e[4] > clearance))
    {
        let dx = p.x - x;
        let dz = p.z - z;
        let overlap_x = w * 0.5 + RINK.radius - dx.abs();
        let overlap_z = d * 0.5 + RINK.radius - dz.abs();
        if overlap_x > 0. && overlap_z > 0. {
            if overlap_x < overlap_z {
                p.x += overlap_x * dx.signum()
            } else {
                p.z += overlap_z * dz.signum()
            }
        }
    }
}
impl Fighter {
    fn new(id: u16, index: usize, rules: Rules) -> Self {
        let (p, yaw) = spawn(rules.layout(), index);
        Self {
            id,
            p,
            team: if rules.mode == Mode::Free {
                0
            } else if rules.mode == Mode::Practice {
                if id == BOT { 2 } else { 1 }
            } else {
                1 + (index % 2) as u8
            },
            ready: id == BOT,
            robot: id == BOT,
            hp: HP,
            ammo: AMMO,
            input: Input {
                yaw,
                ..Default::default()
            },
            ..Default::default()
        }
    }
    fn totals(&self) -> [u32; 5] {
        let now = [
            self.kos as u32,
            self.lost as u32,
            self.throws as u32,
            self.hits as u32,
            self.blocked as u32,
        ];
        std::array::from_fn(|k| self.previous[k].saturating_add(now[k]))
    }
    fn alive(&self) -> bool {
        self.ready && !self.gone && !self.offline && self.hp > 0
    }
    fn height(&self) -> f64 {
        if self.crouched {
            RINK.crouching
        } else {
            RINK.standing
        }
    }
    fn muzzle(&self) -> Position {
        Position {
            y: self.p.y + self.height() - 0.46,
            ..self.p
        }
    }
    fn supply(&mut self, at: i64) {
        while self.ammo < AMMO && at >= self.refill {
            self.ammo += 1;
            self.refill += REFILL;
        }
        if self.ammo == AMMO {
            self.refill = 0
        }
    }
    fn advance(&mut self, map: &Layout, at: i64, dt: f64) {
        self.supply(at);
        if at - self.last_input > 350 {
            self.input.flags = 0;
        }
        let f = self.input.flags;
        self.crouched = f & 32 != 0;
        let mx = ((f & 8 != 0) as i32 - (f & 4 != 0) as i32) as f64;
        let mz = ((f & 1 != 0) as i32 - (f & 2 != 0) as i32) as f64;
        let speed = if self.crouched {
            RINK.sneak
        } else if f & 16 != 0 {
            RINK.run
        } else {
            RINK.speed
        };
        let scale = dt * speed / mx.hypot(mz).max(1.);
        let (s, c) = self.input.yaw.sin_cos();
        let old = self.p.y;
        let grounded = self.vy <= 0. && old <= floor(map, self.p, old + 1e-6) + 1e-6;
        self.p.x += (mx * c + mz * s) * scale;
        self.p.z += (mx * s - mz * c) * scale;
        let jumping = f & 64 != 0 && grounded && !self.crouched;
        if jumping {
            self.vy = RINK.jump;
        }
        self.input.flags &= !64;
        let y = old + self.vy * dt - 0.5 * RINK.gravity * dt * dt;
        // Take a single stair only while supported. Sweep down from the
        // previous height to catch landings without climbing sheer walls.
        let clearance = if grounded && !jumping {
            old + CLIMB
        } else {
            old.max(y)
        } + 1e-6;
        resolve(map, &mut self.p, clearance);
        let ground = floor(map, self.p, clearance);
        self.p.y = y.max(ground);
        self.vy = if y <= ground {
            0.
        } else {
            self.vy - RINK.gravity * dt
        };
    }
    fn shoot(&mut self, at: i64, number: u16) -> Option<Ball> {
        if self.input.flags & 128 == 0 {
            return None;
        }
        self.input.flags &= !128;
        let (yaw, pitch) = self
            .shot_aim
            .take()
            .unwrap_or((self.input.yaw, self.input.pitch));
        if self.ammo == 0 || at < self.cooldown {
            return None;
        }
        if self.ammo == AMMO {
            self.refill = at + REFILL;
        }
        self.ammo -= 1;
        self.throws = self.throws.saturating_add(1);
        self.cooldown = at + COOLDOWN;
        let (sin, cos) = pitch.sin_cos();
        let speed = cos * RINK.throw_speed;
        let (sx, sz) = yaw.sin_cos();
        Some(Ball {
            number,
            owner: self.id,
            team: self.team,
            p: self.muzzle(),
            v: Position {
                x: speed * sx,
                y: sin * RINK.throw_speed,
                z: -speed * sz,
            },
            born: at,
        })
    }
    // The practice snowman sidesteps and leads its throws imperfectly. It uses
    // the same motion, gravity, ammo, cover and hit checks as a human player.
    fn bot(&mut self, at: i64, target: Position, difficulty: crate::room::Difficulty) {
        use crate::room::Difficulty::*;
        let (delay, error) = match difficulty {
            Easy => (1520, 0.12),
            Normal => (980, 0.048),
            Hard => (695, 0.024),
        };
        let time = at as f64 / 1000. + (self.id % 17) as f64 * 1.79;
        let p = self.muzzle();
        let dx = target.x - p.x;
        let dz = target.z - p.z;
        let distance = dx.hypot(dz);
        let t = distance / RINK.throw_speed;
        let rise = target.y + 1.08 - p.y + 0.5 * RINK.fall * t * t;
        let side = 2.8 * (time * 0.83).sin() - p.z;
        let mut f = if side.abs() < 0.3 {
            0
        } else if (side > 0.) == (dx > 0.) {
            8
        } else {
            4
        };
        if distance > 15.0 {
            f |= 1
        }
        if distance < 5.0 {
            f |= 2
        }
        if self.cooldown + delay <= at {
            f |= 128
        }
        // Vary the route to cover and vault the occasional low obstacle.
        if self.id != BOT && (time * 2.4).sin() > 0.94 && distance > 6.0 {
            f |= 64
        }
        self.input = Input {
            seq: 0,
            yaw: dx.atan2(-dz) + error * (time * 4.31).cos(),
            pitch: rise.atan2(distance).clamp(-1.2, 1.2),
            flags: f,
        };
        self.last_input = at;
    }
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Copy)]
struct Ball {
    number: u16,
    owner: u16,
    team: u8,
    p: Position,
    v: Position,
    born: i64,
}
fn solid(map: &Layout, p: Position) -> bool {
    let r = RINK.ball;
    p.y <= r
        || p.x.abs() >= map.half_width - r
        || p.z.abs() >= map.half_depth - r
        || map
            .blocks
            .iter()
            .chain(&map.platforms)
            .any(|&[x, z, w, d, h]| {
                p.y <= h + r && (p.x - x).abs() <= w * 0.5 + r && (p.z - z).abs() <= d * 0.5 + r
            })
}
impl Ball {
    // Swept substeps are shorter than the projectile radius. Test scenery
    // before actors so a shoulder next to a wall can't be hit through it.
    fn fly(&mut self, map: &Layout, actors: &[Fighter], dt: f64) -> Option<Option<usize>> {
        let steps = ((RINK.throw_speed + self.v.y.abs()) * dt / 0.09)
            .ceil()
            .max(1.) as usize;
        let step = dt / steps as f64;
        for _ in 0..steps {
            self.p.x += self.v.x * step;
            self.p.z += self.v.z * step;
            self.p.y += self.v.y * step - RINK.fall * step * step * 0.5;
            self.v.y -= RINK.fall * step;
            if solid(map, self.p) {
                return Some(None);
            }
            if let Some(i) = actors.iter().position(|a| {
                a.alive()
                    && a.id != self.owner
                    && (self.team == 0 || self.team != a.team)
                    && self.p.y >= a.p.y - RINK.ball
                    && self.p.y <= a.p.y + a.height() + RINK.ball
                    && self.p.distance2(a.p) <= (RINK.radius + RINK.ball).powi(2)
            }) {
                return Some(Some(i));
            }
        }
        None
    }
}
#[derive(serde::Serialize, serde::Deserialize)]
struct Impact {
    ball: Ball,
    target: u16,
    kind: u8,
}
#[derive(serde::Deserialize, Serialize)]
pub struct Outcome {
    pub winners: Vec<u16>,
    pub reason: String,
}
#[derive(serde::Serialize, serde::Deserialize)]
pub struct Match {
    #[serde(skip)]
    pub stream: wire::History,
    #[serde(skip)]
    spectators: wire::History,
    #[serde(skip)]
    watch_rate: u32,
    #[serde(skip)]
    watch_due: i64,
    #[serde(skip)]
    pub recovering: bool,
    #[serde(skip)]
    pub frozen_at: Option<i64>,
    #[serde(skip)]
    pub last_checkpoint: i64,
    pub key: u32,
    pub code: u32,
    pub rules: Rules,
    round: u16,
    next_round: Option<i64>,
    played: i64,
    pub mode: Mode,
    pub players: Vec<Fighter>,
    #[serde(default)]
    pub rounds_log: Vec<serde_json::Value>,
    pub result: Option<Outcome>,
    pub until: i64,
    pub paused: Option<i64>,
    pub announced: bool,
    last_sent: i64,
    last_phase: u8,
    elapsed: i64,
    used_pause: bool,
    start: Option<i64>,
    end: i64,
    last: i64,
    balls: Vec<Ball>,
    impacts: Vec<Impact>,
    shot: u16,
    score: [u8; 2],
}

impl Match {
    #[cfg(test)]
    fn create(key: u32, mode: Mode, ids: Vec<u16>, now: i64) -> Self {
        let rules = Rules::select(
            mode,
            Some(0),
            1,
            (mode == Mode::Team).then_some(ids.len() / 2),
        )
        .unwrap();
        Self::room(key, 123456, rules, ids, now)
    }
    pub fn room(key: u32, code: u32, rules: Rules, mut ids: Vec<u16>, now: i64) -> Self {
        let mode = rules.mode;
        if mode == Mode::Practice {
            ids.insert(1, BOT)
        }
        let players = ids
            .into_iter()
            .enumerate()
            .map(|(i, id)| Fighter {
                deadline: now + 20_000,
                ..Fighter::new(id, i, rules)
            })
            .collect();
        let mut game = Self {
            stream: wire::History::default(),
            recovering: false,
            frozen_at: None,
            last_checkpoint: 0,
            spectators: Default::default(),
            watch_rate: 0,
            watch_due: 0,
            key,
            code,
            rules,
            round: 1,
            next_round: None,
            played: 0,
            mode,
            players,
            announced: false,
            last_sent: 0,
            last_phase: 255,
            elapsed: 0,
            result: None,
            rounds_log: vec![],
            until: now + 20_000,
            paused: None,
            used_pause: false,
            start: None,
            end: 0,
            last: now,
            balls: vec![],
            impacts: vec![],
            shot: 0,
            score: [0, 0],
        };
        if rules.fill {
            game.fill(now)
        }
        game
    }
    pub fn running(&self) -> bool {
        self.start.is_some() && self.result.is_none()
    }
    pub fn shift(&mut self, delta: i64, at: i64) {
        for time in [&mut self.start, &mut self.next_round, &mut self.paused]
            .into_iter()
            .flatten()
        {
            *time += delta
        }
        for time in [&mut self.until, &mut self.end] {
            if *time != 0 {
                *time += delta
            }
        }
        for p in &mut self.players {
            for time in [
                &mut p.shield,
                &mut p.respawn,
                &mut p.refill,
                &mut p.cooldown,
                &mut p.deadline,
                &mut p.last_input,
            ] {
                if *time != 0 {
                    *time += delta
                }
            }
            p.input.flags = 0;
            p.shot_aim = None;
        }
        for b in &mut self.balls {
            b.born += delta
        }
        self.impacts.clear();
        self.last = at;
        self.last_phase = 255;
    }
    // Non-account actors have local wire IDs. Never infer player rights
    // from a number range. Only the server can give an actor the robot flag.
    fn machine_id(&self) -> u16 {
        (1..u16::MAX)
            .rev()
            .find(|n| self.players.iter().all(|p| p.id != *n))
            .unwrap()
    }
    fn rekey(&mut self, i: usize) {
        let id = self.players[i].id;
        let new = self.machine_id();
        for b in &mut self.balls {
            if b.owner == id {
                b.owner = new
            }
        }
        self.players[i].id = new;
    }
    pub fn substitute(&mut self, id: u16, at: i64) {
        if self.result.is_some() {
            self.retire(id, at);
            return;
        }
        let Some(i) = self
            .players
            .iter()
            .position(|p| !p.gone && !p.robot && p.id == id)
        else {
            return;
        };
        self.rekey(i);
        let f = &mut self.players[i];
        f.offline = false;
        f.robot = true;
        f.ready = true;
        f.input.flags = 0;
        f.shot_aim = None;
        self.ready(u16::MAX, at);
    }
    pub fn fill(&mut self, at: i64) {
        if self.result.is_some() {
            return;
        }
        self.rules.fill = true;
        while self.online() < self.rules.seats() {
            let id = self.machine_id();
            self.add(id, at);
            let f = self.players.iter_mut().find(|p| p.id == id).unwrap();
            f.robot = true;
            f.ready = true;
        }
        self.ready(u16::MAX, at);
    }
    fn warmup(&self) -> bool {
        self.start.is_none()
            && self.mode != Mode::Practice
            && (self.mode != Mode::Team || self.online() < self.rules.seats())
            && self.players.iter().any(|p| !p.gone && p.ready)
    }
    pub fn listed(&self) -> bool {
        !self.recovering && !self.rules.private && self.result.is_none()
    }
    pub fn online(&self) -> usize {
        self.players.iter().filter(|p| !p.gone).count()
    }
    pub fn open(&self, mode: Mode, at: i64) -> bool {
        !self.recovering
            && self.mode == mode
            && self.result.is_none()
            && self.paused.is_none()
            && (1..self.rules.seats()).contains(&self.online())
            && (self.start.is_none()
                || (matches!(mode, Mode::Free | Mode::Practice)
                    && self.end > at
                    && self.next_round.is_none()))
    }
    pub fn add(&mut self, id: u16, at: i64) {
        if let Some(i) = self.players.iter().position(|p| p.id == id && p.robot) {
            self.rekey(i)
        }
        // Reuse departed slots; a busy drop-in room must never grow beyond eight.
        let i = self
            .players
            .iter()
            .position(|p| p.id == id)
            .or_else(|| self.players.iter().position(|p| p.gone))
            .unwrap_or(self.players.len());
        let a = Fighter {
            deadline: at + 20_000,
            ..Fighter::new(id, i, self.rules)
        };
        if i == self.players.len() {
            self.players.push(a)
        } else {
            self.players[i] = a
        }
        self.until = at + 20_000;
    }
    pub fn location(&self, at: i64) -> (&'static str, &'static str) {
        (
            self.rules.layout().name.as_str(),
            match self.phase(at).0 {
                0 => "加载中",
                1 => "倒计时",
                2 => "对战中",
                3 => "暂停",
                4 => "结算中",
                5 => "等待队友",
                _ => "局间休息",
            },
        )
    }
    pub fn elapsed(&self) -> i64 {
        self.elapsed
    }
    pub fn send_due(&self, at: i64, phase: u8) -> bool {
        matches!(phase, 1 | 2 | 5) || phase != self.last_phase || at - self.last_sent >= 250
    }
    pub fn phase_changed(&self, phase: u8) -> bool {
        self.last_phase != phase
    }
    pub fn sent(&mut self, at: i64, phase: u8) {
        self.last_sent = at;
        self.last_phase = phase;
        self.announced = self.result.is_some();
    }
    pub fn ids(&self) -> Vec<u16> {
        self.players
            .iter()
            .filter(|p| !p.robot && !p.gone)
            .map(|p| p.id)
            .collect()
    }
    pub fn playing(&self, id: u16) -> bool {
        self.players
            .iter()
            .any(|p| p.id == id && !p.gone && !p.robot)
    }
    pub fn prepare_restore(&mut self, clock: i64) {
        self.recovering = true;
        self.frozen_at = Some(clock);
        if let Some(pause) = self.paused.take() {
            self.shift(clock.saturating_sub(pause).max(0), clock)
        }
        self.last_phase = 255;
        self.announced = false;
        for f in &mut self.players {
            f.input.flags = 0;
            f.input.seq = 0;
            f.shot_aim = None;
            if !f.robot && !f.gone {
                f.offline = true;
                f.ready = false;
                f.again = false;
            }
        }
        self.impacts.clear();
    }
    pub fn serial(&self) -> u64 {
        (u64::from(self.round) << 32) | u64::from(self.shot)
    }
    pub fn update_input(&mut self, id: u16, input: Input, at: i64) {
        if self.recovering {
            return;
        }
        if self.result.is_some() || self.paused.is_some() || self.next_round.is_some() {
            return;
        }
        let start = match self.start {
            Some(s) => s,
            None if self.warmup() => 0,
            None => return,
        };
        let Some(a) = self.players.iter_mut().find(|p| p.id == id) else {
            return;
        };
        if input.seq == a.input.seq
            || (a.input.seq != 0 && input.seq.wrapping_sub(a.input.seq) > 32767)
            || !a.alive()
        {
            return;
        }
        a.last_input = at;
        // A later movement sample in the same tick can change the running
        // direction, but never the aim from the moment the player clicked.
        if at >= start && input.flags & 128 != 0 && a.input.flags & 128 == 0 {
            a.shot_aim = Some((input.yaw, input.pitch));
        }
        let flags = if at < start {
            input.flags & 0x7f
        } else {
            input.flags | (a.input.flags & 0xc0)
        };
        a.input = Input { flags, ..input };
    }
    pub fn ready(&mut self, id: u16, at: i64) {
        if self.recovering {
            if let Some(p) = self
                .players
                .iter_mut()
                .find(|p| p.id == id && !p.robot && !p.gone)
            {
                p.ready = true;
                p.offline = false
            }
            return;
        }
        if self.result.is_some()
            || self.paused.is_some_and(|pause| {
                at >= pause + MAX_PAUSE && self.players.iter().any(|p| p.id == id && p.offline)
            })
        {
            return;
        }
        if let Some(i) = self.players.iter().position(|p| p.id == id && !p.gone) {
            let p = &mut self.players[i];
            if p.ready || (p.offline && at >= p.deadline) {
                return;
            }
            let drop_in = matches!(self.mode, Mode::Free | Mode::Practice)
                && self.start.is_some()
                && !p.offline;
            p.ready = true;
            p.offline = false;
            p.input.seq = 0;
            if drop_in && self.start.is_some_and(|s| s <= at + 1500) {
                self.revive(i, at);
                self.players[i].shield = at.max(self.start.unwrap()) + 1500;
            }
        }
        // A reconnection can finish before the other players load, or while
        // alone in a warmup. Never tie the end of the pause to the start quorum.
        if self.paused.is_some() && self.players.iter().any(|p| p.offline) {
            return;
        }
        if let Some(since) = self.paused.take() {
            let delta = (at - since).max(0);
            if let Some(start) = &mut self.start {
                *start += delta;
            }
            self.end += delta;
            if let Some(next) = &mut self.next_round {
                *next += delta;
            }
            self.until += delta;
            self.last = at;
            for p in &mut self.players {
                for stamp in [
                    &mut p.shield,
                    &mut p.respawn,
                    &mut p.refill,
                    &mut p.cooldown,
                ] {
                    if *stamp > 0 {
                        *stamp += delta
                    }
                }
            }
            for b in &mut self.balls {
                b.born += delta
            }
        }
        let ready = self.players.iter().filter(|p| !p.gone && p.ready).count();
        if ready < 2
            || (self.mode != Mode::Free && ready != self.online())
            || (self.mode == Mode::Team && ready < self.rules.seats())
        {
            return;
        }
        if self.start.is_none() {
            self.begin_round(at);
        }
    }
    fn begin_round(&mut self, at: i64) {
        self.balls.clear();
        self.impacts.clear();
        self.score = [0, 0];
        self.next_round = None;
        // Start from clean input and ammunition, without losing the last ACK or
        // turning a disconnected or retired player into a participant again.
        for (i, p) in self.players.iter_mut().enumerate() {
            let old = std::mem::replace(p, Fighter::new(p.id, i, self.rules));
            p.ready = old.ready;
            p.robot = old.robot;
            p.gone = old.gone;
            p.offline = old.offline;
            p.deadline = old.deadline;
            p.rejoined = old.rejoined;
            p.wins = old.wins;
            // Warm-up shots never count towards accuracy.
            if self.round > 1 {
                p.previous = old.totals()
            }
            p.input.seq = old.input.seq;
        }
        self.balance();
        let start = at + 3000;
        self.start = Some(start);
        self.end = start + self.mode.duration();
        self.last = at;
    }
    fn balance(&mut self) {
        if self.mode != Mode::Team {
            return;
        }
        let mut sizes = [0usize; 3];
        for a in self.players.iter().filter(|a| !a.gone) {
            sizes[a.team as usize] += 1;
        }
        let small = if sizes[1] + 1 == sizes[2] {
            1
        } else if sizes[2] + 1 == sizes[1] {
            2
        } else {
            0
        };
        for p in &mut self.players {
            let bonus = p.team == small && !p.gone;
            if bonus && !p.bonus && p.hp > 0 {
                p.hp += 1;
            }
            p.bonus = bonus;
            p.hp = p.hp.min(HP + u8::from(bonus));
        }
    }
    pub fn missing(&mut self, id: u16, now: i64) {
        if self.recovering {
            if let Some(p) = self
                .players
                .iter_mut()
                .find(|p| p.id == id && !p.robot && !p.gone)
            {
                p.ready = false;
                p.offline = true
            }
            return;
        }
        let Some(a) = self.players.iter_mut().find(|p| p.id == id && !p.gone) else {
            return;
        };
        if self.result.is_some() || self.used_pause || a.rejoined {
            self.retire(id, now);
            return;
        }
        a.offline = true;
        a.rejoined = true;
        a.deadline = now + MAX_PAUSE;
        a.ready = false;
        a.input.flags = 0;
        if self.mode == Mode::Free {
            self.balls.retain(|b| b.owner != id);
            return;
        }
        self.paused = Some(now);
        self.used_pause = true;
        for p in &mut self.players {
            p.input.flags = 0
        }
    }
    pub fn retire(&mut self, id: u16, now: i64) {
        let Some(p) = self.players.iter_mut().find(|p| p.id == id && !p.gone) else {
            return;
        };
        p.gone = true;
        p.offline = false;
        p.input.flags = 0;
        self.balls.retain(|q| q.owner != id);
        if self.result.is_some() {
            return;
        }
        if self.mode == Mode::Free {
            return;
        }
        if self.start.is_none() && self.mode != Mode::Practice {
            if self.paused.is_some() {
                self.ready(u16::MAX, now);
            }
            return;
        }
        self.balance();
        let alive: Vec<_> = self.players.iter().filter(|q| !q.gone).collect();
        let teams_empty = matches!(self.mode, Mode::Team | Mode::Practice)
            && !(alive.iter().any(|p| p.team == 1) && alive.iter().any(|p| p.team == 2));
        if alive.len() < 2 || teams_empty || self.start.is_none() {
            let winners = if self.start.is_none() {
                vec![]
            } else {
                alive.iter().map(|p| p.id).collect()
            };
            self.finish(now, winners, "leave");
        } else if self.paused.is_some() {
            self.ready(u16::MAX, now);
        }
    }
    pub fn vote(&mut self, id: u16) -> bool {
        if self.result.is_none() || self.players.iter().any(|p| p.gone) {
            return false;
        }
        if let Some(p) = self.players.iter_mut().find(|p| p.id == id) {
            p.again = true
        }
        self.players.iter().all(|p| p.robot || p.again)
    }
    fn finish(&mut self, now: i64, winners: Vec<u16>, reason: &'static str) {
        if self.result.is_some() {
            return;
        }
        self.elapsed = self.played
            + self
                .start
                .filter(|_| self.next_round.is_none())
                .map_or(0, |s| {
                    (self.paused.unwrap_or(now) - s).clamp(0, self.mode.duration())
                });
        crate::diagnostics::event(
            "info",
            "pvp.result",
            serde_json::json!({"room":self.key,"mode":self.mode,"map":self.rules.map,"reason":reason,"winners":winners,"elapsed_ms":self.elapsed}),
        );
        if self.next_round.is_none() && self.start.is_some() {
            self.record_round(reason, &winners);
        }
        self.result = Some(Outcome {
            winners,
            reason: reason.to_owned(),
        });
        self.until = now + SCORE_MS;
        self.paused = None;
        self.balls.clear();
    }
    pub fn lines(&self) -> serde_json::Value {
        serde_json::Value::Array(
            self.players
                .iter()
                .map(|p| serde_json::json!([p.id, p.wins, p.totals(), p.team, p.robot, p.gone]))
                .collect(),
        )
    }
    fn record_round(&mut self, reason: &str, winners: &[u16]) {
        // Bounded even when an endless room is kept open all evening.
        if self.rounds_log.len() == 32 {
            self.rounds_log.remove(0);
        }
        let mut log = serde_json::json!({"round":self.round,"reason":reason,"winners":winners});
        log["score"] = match self.mode {
            Mode::Team => serde_json::json!(self.score),
            Mode::Practice => {
                let real: Vec<_> = self
                    .players
                    .iter()
                    .filter(|p| !p.gone && !p.robot)
                    .collect();
                serde_json::json!([
                    real.iter().map(|p| p.hp).sum::<u8>(),
                    real.len(),
                    self.players
                        .iter()
                        .find(|p| p.id == BOT)
                        .map_or(0, |p| p.hp)
                ])
            }
            Mode::Free => serde_json::json!([self
                .players
                .iter()
                .filter(|p| !p.gone)
                .map(|p| p.kos)
                .max()
                .unwrap_or(0)]),
            Mode::Duel => serde_json::json!(self.players.iter().map(|p| p.hp).collect::<Vec<_>>()),
        };
        self.rounds_log.push(log);
    }
    fn settle(&mut self, at: i64, reason: &'static str) {
        let humans = || self.players.iter().filter(|a| !a.gone && !a.robot);
        // In co-op practice the two friends share a victory. Compare the bot's
        // health with the average of the humans' remaining health on timeout.
        let team_hp = humans().map(|a| a.hp).sum::<u8>();
        let points = |p: &Fighter| match self.mode {
            Mode::Practice if p.id == BOT => p.hp * humans().count() as u8,
            Mode::Practice => team_hp,
            Mode::Free => p.kos,
            Mode::Team => self.score[(p.team - 1) as usize],
            _ => p.hp,
        };
        let high = self.players.iter().filter(|p| !p.gone).map(points).max();
        let mut winners: Vec<_> = self
            .players
            .iter()
            .filter(|p| !p.gone && Some(points(p)) == high)
            .map(|p| p.id)
            .collect();
        if winners.len() > 1
            && match self.mode {
                Mode::Team => self.score[0] == self.score[1],
                Mode::Practice => winners.contains(&BOT),
                _ => true,
            }
        {
            winners.clear();
        }
        let mut clinched = false;
        for p in &mut self.players {
            p.won = winners.contains(&p.id);
            if p.won {
                p.wins = p.wins.saturating_add(1);
                clinched |= p.wins > u16::from(self.rules.rounds / 2);
            }
        }
        // A draw awards no win. In a series, replay until a side reaches
        // the target. Endless play has round results but no final score screen.
        if self.rules.rounds == 1 || (self.rules.rounds != 0 && clinched) {
            self.finish(at, winners, reason);
        } else {
            self.record_round(reason, &winners);
            self.played += self
                .start
                .map_or(0, |s| (at - s).clamp(0, self.mode.duration()));
            self.next_round = Some(at + 4000);
            self.balls.clear();
            self.last_phase = 255;
        }
    }
    // Choose a clear spawn on the team's own half, favouring distance from
    // enemies. Always consider teammates for overlap prevention.
    fn revive(&mut self, i: usize, now: i64) {
        let team = self.players[i].team;
        let mut best = (-1., 0);
        let slots = if self.mode == Mode::Free {
            FREE_LIMIT
        } else {
            self.rules.layout().spawns.len()
        };
        for j in 0..slots {
            let (p, _) = spawn(self.rules.layout(), j);
            if team != 0 && (p.x < 0.) != (team == 1) {
                continue;
            }
            let mut free = 10000f64;
            for other in self.players.iter().filter(|p| p.alive()) {
                let d = p.distance2(other.p);
                if team == 0 || team != other.team || d < 1.0 {
                    free = free.min(d)
                }
            }
            if free > best.0 {
                best = (free, j)
            }
        }
        let a = &mut self.players[i];
        (a.p, a.input.yaw) = spawn(self.rules.layout(), best.1);
        a.vy = 0.;
        a.hp = HP + u8::from(a.bonus);
        a.ammo = AMMO;
        a.refill = 0;
        a.input.flags = 0;
        a.crouched = false;
        a.respawn = 0;
        a.shield = now + 1500;
    }
    fn separate(&mut self) {
        for i in 1..self.players.len() {
            let (earlier, rest) = self.players.split_at_mut(i);
            let b = &mut rest[0];
            if !b.alive() {
                continue;
            }
            for a in earlier.iter_mut().filter(|a| a.alive()) {
                let d = a.p.distance2(b.p).sqrt();
                if d >= RINK.radius * 2.
                    || a.p.y >= b.p.y + b.height()
                    || b.p.y >= a.p.y + a.height()
                {
                    continue;
                }
                let (nx, nz) = if d > 0.00001 {
                    ((a.p.x - b.p.x) / d, (a.p.z - b.p.z) / d)
                } else {
                    (1., 0.)
                };
                let amount = RINK.radius - d * 0.5;
                a.p.x += nx * amount;
                a.p.z += nz * amount;
                b.p.x -= nx * amount;
                b.p.z -= nz * amount;
                bound(self.rules.layout(), &mut a.p);
                bound(self.rules.layout(), &mut b.p);
            }
        }
    }
    fn land(&mut self, ball: Ball, target: Option<usize>, at: i64) {
        let mut event = Impact {
            ball,
            kind: 0,
            target: u16::MAX,
        };
        if let Some(i) = target {
            let a = &mut self.players[i];
            event.target = a.id;
            event.kind = 1;
            if self.start.is_some() && at >= a.shield {
                a.hp -= 1;
                let out = a.hp == 0;
                a.shield = at + 1000;
                event.kind = 2;
                if out {
                    event.kind = 3;
                    a.lost += 1;
                    a.input.flags = 0;
                    if !self.mode.duel() {
                        a.respawn = at + 3000;
                    }
                }
                let owner = self
                    .players
                    .iter_mut()
                    .find(|p| p.id == ball.owner)
                    .unwrap();
                owner.hits += 1;
                if out {
                    owner.kos += 1;
                    let score = if self.mode == Mode::Team {
                        let v = &mut self.score[(owner.team - 1) as usize];
                        *v += 1;
                        *v
                    } else {
                        owner.kos
                    };
                    let ended = if self.mode == Mode::Practice {
                        self.players.iter().any(|p| p.id == BOT && p.hp == 0)
                            || !self.players.iter().any(|p| !p.robot && !p.gone && p.hp > 0)
                    } else {
                        score >= self.mode.limit()
                    };
                    if ended {
                        self.settle(at, "score");
                    }
                }
            } else if self.start.is_some()
                && let Some(owner) = self.players.iter_mut().find(|p| p.id == ball.owner)
            {
                owner.blocked = owner.blocked.saturating_add(1)
            }
        }
        self.impacts.push(event);
    }
    fn advance(&mut self, now: i64, dt: f64, live: bool) {
        for i in 0..self.players.len() {
            if self.players[i].gone || !self.players[i].ready {
                continue;
            }
            if self.players[i].respawn != 0 && self.players[i].respawn <= now {
                self.revive(i, now)
            }
            let target = if self.players[i].robot {
                let bot = self.players[i].p;
                self.players
                    .iter()
                    .filter(|p| {
                        p.alive()
                            && p.id != self.players[i].id
                            && (p.team == 0 || p.team != self.players[i].team)
                    })
                    .min_by(|a, b| bot.distance2(a.p).total_cmp(&bot.distance2(b.p)))
                    .map(|a| a.p)
            } else {
                None
            };
            let p = &mut self.players[i];
            if !p.alive() {
                continue;
            }
            if let Some(target) = target
                && live
            {
                p.bot(now, target, self.rules.difficulty)
            }
            p.advance(self.rules.layout(), now, dt);
        }
        self.separate();
        if !live {
            return;
        }
        let flights = std::mem::take(&mut self.balls);
        for mut b in flights {
            if let Some(target) = b.fly(self.rules.layout(), &self.players, dt) {
                self.land(b, target, now);
                if self.result.is_some() || self.next_round.is_some() {
                    return;
                }
            } else if now - b.born < 3000 {
                self.balls.push(b)
            }
        }
        for a in &mut self.players {
            if !a.alive() {
                continue;
            }
            if let Some(b) = a.shoot(now, self.shot.wrapping_add(1)) {
                self.shot = b.number;
                self.balls.push(b);
            }
        }
    }
    pub fn tick(&mut self, now: i64) {
        self.impacts.clear();
        if self.result.is_some() {
            return;
        }
        if let Some(pause) = self.paused {
            if now >= pause + MAX_PAUSE {
                let drop: Vec<_> = self
                    .players
                    .iter()
                    .filter(|p| p.offline)
                    .map(|p| p.id)
                    .collect();
                for id in drop {
                    self.retire(id, now);
                }
            }
            return;
        }
        if let Some(until) = self.next_round {
            if now >= until {
                self.round = self.round.saturating_add(1);
                self.begin_round(now);
            }
            return;
        }
        if self.mode == Mode::Free || self.start.is_some() || self.warmup() {
            for i in 0..self.players.len() {
                let a = &self.players[i];
                if !a.gone && !a.ready && now >= a.deadline {
                    self.retire(a.id, now)
                }
            }
        }
        if self.result.is_some() {
            return;
        }
        let dt = ((now - self.last) as f64 / 1000.).clamp(0., TICK * 2.);
        self.last = now;
        let Some(start) = self.start else {
            if self.warmup() {
                if self.mode == Mode::Duel && self.online() == 2 && now >= self.until {
                    self.finish(now, vec![], "load")
                } else {
                    self.advance(now, dt, true)
                }
            } else if now >= self.until {
                self.finish(now, vec![], "load")
            }
            return;
        };
        if now >= self.end {
            self.settle(now, "time");
            return;
        }
        self.advance(now, dt, now >= start);
    }
    pub fn phase(&self, at: i64) -> (u8, i64) {
        if self.result.is_some() {
            (4, self.until - at)
        } else if let Some(t) = self.paused {
            (3, t + MAX_PAUSE - at)
        } else if let Some(next) = self.next_round {
            (6, next - at)
        } else if let Some(s) = self.start {
            if at < s {
                (1, s - at)
            } else {
                (2, self.end - at)
            }
        } else if self.warmup() {
            (5, 0)
        } else {
            (0, self.until - at)
        }
    }
    #[cfg(test)]
    pub fn frame(&self, at: i64) -> Bytes {
        wire::seal(self.raw_frame(at))
    }
    pub fn reset_streams(&mut self) {
        self.stream.clear();
        self.spectators.clear();
        self.watch_due = 0;
        crate::metrics::Count::WsRebaseline.hit();
    }
    // Schedule before touching history. Gaps between 20 Hz ticks are
    // accumulated so a 15 Hz policy sends 3 of 4 frames instead of 10 Hz.
    pub fn stream_frames(
        &mut self,
        at: i64,
        phase: u8,
        watching: bool,
        hz: u32,
    ) -> (Bytes, Option<Bytes>) {
        if self.watch_rate != hz {
            self.spectators.clear();
            self.watch_due = 0;
            self.watch_rate = hz;
            crate::metrics::Count::WsRebaseline.hit();
        }
        let raw = self.raw_frame(at);
        let due = at.saturating_mul(hz as i64);
        let viewer = if watching
            && (phase != self.last_phase
                || self.result.is_some() && !self.announced
                || hz > 0 && (due >= self.watch_due || hz == 20))
        {
            self.watch_due = if self.watch_due == 0 || due - self.watch_due > 1000 {
                due + 1000
            } else {
                self.watch_due + 1000
            };
            Some(self.spectators.send(raw.clone(), at))
        } else {
            None
        };
        (self.stream.send(raw, at), viewer)
    }
    fn raw_frame(&self, at: i64) -> Vec<u8> {
        let (phase, left) = self.phase(at);
        let clock = self.paused.unwrap_or(at);
        let mut out = Vec::with_capacity(
            29 + self.players.len() * 26 + self.balls.len() * 16 + self.impacts.len() * 13,
        );
        out.push(0x72);
        out.extend(self.key.to_le_bytes());
        out.extend(at.to_le_bytes());
        out.extend((left.max(0) as u32).to_le_bytes());
        // The high bit is meaningful only during an intermission. Carry the
        // actual ruling across reconnects without adding a per-frame field.
        let timed = phase == 6
            && self
                .rounds_log
                .last()
                .is_some_and(|row| row["reason"] == "time");
        out.extend([
            phase | (u8::from(timed) << 7),
            self.score[0],
            self.score[1],
            self.players.len() as u8,
            self.balls.len() as u8,
            self.impacts.len() as u8,
        ]);
        out.extend(self.round.to_le_bytes());
        let put = |out: &mut Vec<u8>, v: f64| out.extend(((v * 100.).round() as i16).to_le_bytes());
        let vec3 = |out: &mut Vec<u8>, p: Position| {
            put(out, p.x);
            put(out, p.y);
            put(out, p.z);
        };
        let ticks = |t: i64| ((t - clock + 19).max(0) / 20).min(255) as u8;
        for p in &self.players {
            out.extend(p.id.to_le_bytes());
            out.extend(p.input.seq.to_le_bytes());
            vec3(&mut out, p.p);
            out.extend(((p.input.yaw * 10000.) as i16).to_le_bytes());
            let flags = p.crouched as u8
                | (p.offline as u8) << 1
                | (p.gone as u8) << 2
                | (p.ready as u8) << 3
                | (p.again as u8) << 4
                | (p.bonus as u8) << 5
                | (p.won as u8) << 6;
            out.extend([
                p.hp,
                p.ammo,
                flags,
                p.kos,
                p.lost,
                ticks(p.shield),
                ticks(p.respawn),
                ticks(p.refill),
                ticks(p.cooldown),
            ]);
            out.extend(p.hits.to_le_bytes());
            out.push((p.vy * 12.).round() as i8 as u8);
            out.extend(p.wins.to_le_bytes());
        }
        for b in &self.balls {
            out.extend(b.number.to_le_bytes());
            out.extend(b.owner.to_le_bytes());
            vec3(&mut out, b.p);
            vec3(&mut out, b.v);
        }
        for v in &self.impacts {
            out.extend(v.ball.number.to_le_bytes());
            out.extend(v.ball.owner.to_le_bytes());
            out.extend(v.target.to_le_bytes());
            vec3(&mut out, v.ball.p);
            out.push(v.kind);
        }
        out
    }
}

#[cfg(test)]
mod tests;
