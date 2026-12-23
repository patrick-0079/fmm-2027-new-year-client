//! A bounded, transient match. Only movement keys and aim come from the wire.
//! The small static rink is shared with the browser. No world chunks, inventory
//! or account records are involved in simulating a throw.
use crate::wire;
use axum::body::Bytes;
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

pub const MIDNIGHT: i64 = 1798732800000;
pub fn intermission(now: i64) -> bool {
    (MIDNIGHT - 90_000..MIDNIGHT + 65_000).contains(&now)
}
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
    half_width: f64,
    half_depth: f64,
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
    blocks: Vec<[f64; 5]>,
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

#[derive(Default, Clone, Copy)]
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
#[derive(Default, Clone, Copy)]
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
#[derive(Default)]
pub struct Fighter {
    pub id: u16,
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
    ammo: u8,
    shield: i64,
    respawn: i64,
    cooldown: i64,
    refill: i64,
    kos: u8,
    hits: u16,
    lost: u8,
}
fn spawn(index: usize) -> (Position, f64) {
    let [x, z] = RINK.spawns[index];
    (Position { x, y: 0., z }, (-x).atan2(z))
}
fn bound(p: &mut Position) {
    let m = &*RINK;
    p.x = p.x.clamp(m.radius - m.half_width, m.half_width - m.radius);
    p.z = p.z.clamp(m.radius - m.half_depth, m.half_depth - m.radius);
    for &[x, z, w, d, _] in &m.blocks {
        let dx = p.x - x;
        let dz = p.z - z;
        let overlap_x = w * 0.5 + m.radius - dx.abs();
        let overlap_z = d * 0.5 + m.radius - dz.abs();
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
    fn new(id: u16, index: usize, mode: Mode) -> Self {
        let (p, yaw) = spawn(index);
        Self {
            id,
            p,
            team: if mode == Mode::Free {
                0
            } else {
                1 + (index % 2) as u8
            },
            ready: id == BOT,
            hp: HP,
            ammo: AMMO,
            input: Input {
                yaw,
                ..Default::default()
            },
            ..Default::default()
        }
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
    fn advance(&mut self, at: i64, dt: f64) {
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
        self.p.x += (mx * c + mz * s) * scale;
        self.p.z += (mx * s - mz * c) * scale;
        if f & 64 != 0 && self.p.y == 0. && !self.crouched {
            self.vy = RINK.jump;
        }
        self.input.flags &= !64;
        self.p.y = (self.p.y + self.vy * dt - RINK.gravity * dt * dt * 0.5).max(0.);
        self.vy = if self.p.y == 0. {
            0.
        } else {
            self.vy - RINK.gravity * dt
        };
        bound(&mut self.p);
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
    fn bot(&mut self, at: i64, target: Position) {
        let time = at as f64 / 1000.;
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
        if self.cooldown + 980 <= at {
            f |= 128
        }
        self.input = Input {
            seq: 0,
            yaw: dx.atan2(-dz) + 0.048 * (time * 4.31).cos(),
            pitch: rise.atan2(distance).clamp(-1.2, 1.2),
            flags: f,
        };
        self.last_input = at;
    }
}

#[derive(Clone, Copy)]
struct Ball {
    number: u16,
    owner: u16,
    team: u8,
    p: Position,
    v: Position,
    born: i64,
}
fn solid(p: Position) -> bool {
    let r = RINK.ball;
    p.y <= r
        || p.x.abs() >= RINK.half_width - r
        || p.z.abs() >= RINK.half_depth - r
        || RINK.blocks.iter().any(|&[x, z, w, d, h]| {
            p.y <= h + r && (p.x - x).abs() <= w * 0.5 + r && (p.z - z).abs() <= d * 0.5 + r
        })
}
impl Ball {
    // Swept substeps are shorter than the projectile radius. Test scenery
    // before actors so a shoulder next to a wall can't be hit through it.
    fn fly(&mut self, actors: &[Fighter], dt: f64) -> Option<Option<usize>> {
        let steps = ((RINK.throw_speed + self.v.y.abs()) * dt / 0.09)
            .ceil()
            .max(1.) as usize;
        let step = dt / steps as f64;
        for _ in 0..steps {
            self.p.x += self.v.x * step;
            self.p.z += self.v.z * step;
            self.p.y += self.v.y * step - RINK.fall * step * step * 0.5;
            self.v.y -= RINK.fall * step;
            if solid(self.p) {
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
struct Impact {
    ball: Ball,
    target: u16,
    kind: u8,
}
#[derive(Serialize)]
pub struct Outcome {
    pub winners: Vec<u16>,
    pub reason: &'static str,
}
pub struct Match {
    pub key: u32,
    pub mode: Mode,
    pub players: Vec<Fighter>,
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
    pub fn create(key: u32, mode: Mode, mut ids: Vec<u16>, now: i64) -> Self {
        if mode == Mode::Practice {
            ids.push(BOT)
        }
        let players = ids
            .into_iter()
            .enumerate()
            .map(|(i, id)| Fighter {
                deadline: now + 20_000,
                ..Fighter::new(id, i, mode)
            })
            .collect();
        Self {
            key,
            mode,
            players,
            announced: false,
            last_sent: 0,
            last_phase: 255,
            elapsed: 0,
            result: None,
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
        }
    }
    fn warmup(&self) -> bool {
        self.start.is_none()
            && matches!(self.mode, Mode::Free | Mode::Duel)
            && self.players.iter().any(|p| !p.gone && p.ready)
    }
    pub fn online(&self) -> usize {
        self.players.iter().filter(|p| !p.gone).count()
    }
    pub fn open(&self, mode: Mode, at: i64) -> bool {
        self.mode == mode
            && self.result.is_none()
            && self.paused.is_none()
            && match mode {
                Mode::Free => {
                    (1..FREE_LIMIT).contains(&self.online())
                        && (self.start.is_none() || self.end > at)
                }
                Mode::Duel => self.start.is_none() && self.players.len() == 1 && self.online() == 1,
                _ => false,
            }
    }
    pub fn add(&mut self, id: u16, at: i64) {
        // Reuse departed slots; a busy drop-in room must never grow beyond eight.
        let i = self
            .players
            .iter()
            .position(|p| p.id == id)
            .or_else(|| self.players.iter().position(|p| p.gone))
            .unwrap_or(self.players.len());
        let a = Fighter {
            deadline: at + 20_000,
            ..Fighter::new(id, i, self.mode)
        };
        if i == self.players.len() {
            self.players.push(a)
        } else {
            self.players[i] = a
        }
        self.until = at + 20_000;
    }
    pub fn elapsed(&self) -> i64 {
        self.elapsed
    }
    pub fn send_due(&self, at: i64, phase: u8) -> bool {
        matches!(phase, 1 | 2 | 5) || phase != self.last_phase || at - self.last_sent >= 250
    }
    pub fn sent(&mut self, at: i64, phase: u8) {
        self.last_sent = at;
        self.last_phase = phase;
        self.announced = self.result.is_some();
    }
    pub fn ids(&self) -> Vec<u16> {
        self.players
            .iter()
            .filter(|p| p.id != BOT && !p.gone)
            .map(|p| p.id)
            .collect()
    }
    pub fn playing(&self, id: u16) -> bool {
        self.players.iter().any(|p| p.id == id && !p.gone)
    }
    pub fn update_input(&mut self, id: u16, input: Input, at: i64) {
        if self.result.is_some() || self.paused.is_some() {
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
            let drop_in = self.mode == Mode::Free && self.start.is_some() && !p.offline;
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
        if ready < 2 || (self.mode != Mode::Free && ready != self.online()) {
            return;
        }
        if self.start.is_none() {
            // No warmup ammunition, projectiles or advantageous positions carry over.
            self.balls.clear();
            self.impacts.clear();
            for (i, p) in self.players.iter_mut().enumerate() {
                (p.p, p.input.yaw) = spawn(i);
                p.input.flags = 0;
                p.vy = 0.;
                p.crouched = false;
                p.ammo = AMMO;
                p.refill = 0;
                p.cooldown = 0;
            }
            let start = at + 3000;
            self.start = Some(start);
            self.end = start + self.mode.duration();
            self.last = at;
        }
    }
    pub fn missing(&mut self, id: u16, now: i64) {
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
        let alive: Vec<_> = self.players.iter().filter(|q| !q.gone).collect();
        let teams_empty = self.mode == Mode::Team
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
        self.players.iter().all(|p| p.id == BOT || p.again)
    }
    fn finish(&mut self, now: i64, winners: Vec<u16>, reason: &'static str) {
        if self.result.is_some() {
            return;
        }
        self.elapsed = self.start.map_or(0, |s| {
            (self.paused.unwrap_or(now) - s).clamp(0, self.mode.duration())
        });
        self.result = Some(Outcome { winners, reason });
        self.until = now + SCORE_MS;
        self.paused = None;
        self.balls.clear();
    }
    fn settle(&mut self, at: i64, reason: &'static str) {
        let points = |p: &Fighter| match self.mode {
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
        if winners.len() > 1 && (self.mode != Mode::Team || self.score[0] == self.score[1]) {
            winners.clear()
        }
        self.finish(at, winners, reason);
    }
    // Choose a clear spawn on the team's own half, favouring distance from
    // enemies. Always consider teammates for overlap prevention.
    fn revive(&mut self, i: usize, now: i64) {
        let team = self.players[i].team;
        let mut best = (-1., 0);
        let slots = if self.mode == Mode::Free {
            FREE_LIMIT
        } else {
            RINK.spawns.len()
        };
        for j in 0..slots {
            let (p, _) = spawn(j);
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
        (a.p, a.input.yaw) = spawn(best.1);
        a.vy = 0.;
        a.hp = HP;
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
                if d >= RINK.radius * 2. {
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
                bound(&mut a.p);
                bound(&mut b.p);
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
            if at >= a.shield {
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
                    if score >= self.mode.limit() {
                        self.settle(at, "score");
                    }
                }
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
            let target = self.players[0].p;
            let p = &mut self.players[i];
            if !p.alive() {
                continue;
            }
            if p.id == BOT && live {
                p.bot(now, target)
            }
            p.advance(now, dt);
        }
        self.separate();
        if !live {
            return;
        }
        let flights = std::mem::take(&mut self.balls);
        for mut b in flights {
            if let Some(target) = b.fly(&self.players, dt) {
                self.land(b, target, now);
                if self.result.is_some() {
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
        if (MIDNIGHT - 10_000..MIDNIGHT + 65_000).contains(&now) {
            self.finish(now, vec![], "show");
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
        if self.mode == Mode::Free {
            for i in 0..self.players.len() {
                let a = &self.players[i];
                if !a.gone && !a.ready && now >= a.deadline {
                    self.retire(a.id, now)
                }
            }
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
    pub fn frame(&self, at: i64) -> Bytes {
        let (phase, left) = self.phase(at);
        let clock = self.paused.unwrap_or(at);
        let mut out = Vec::with_capacity(
            24 + self.players.len() * 24 + self.balls.len() * 16 + self.impacts.len() * 13,
        );
        out.push(0x72);
        out.extend(self.key.to_le_bytes());
        out.extend(at.to_le_bytes());
        out.extend((left.max(0) as u32).to_le_bytes());
        out.extend([
            phase,
            self.score[0],
            self.score[1],
            self.players.len() as u8,
            self.balls.len() as u8,
            self.impacts.len() as u8,
        ]);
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
                | (p.again as u8) << 4;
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
        wire::seal(out)
    }
}

#[cfg(test)]
mod tests;
