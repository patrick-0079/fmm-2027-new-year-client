use crate::{
    catalog::{Dress, GAME, Spot},
    db::Character,
    scene::Scenes,
    wire::{Point, Pose, State},
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

const FIRE_MS: i64 = 1000;
const LARGE_MS: i64 = 2000;
const SNOW_MS: i64 = 240;
use crate::reliability::{self, settings};
const THROTTLED: &str = "服务器忙，请稍候再试";
fn intervals() -> [i64; 3] {
    let i = reliability::level();
    let cfg = settings();
    [
        cfg.common_fire_ms[i] as i64,
        cfg.heavy_fire_ms[i] as i64,
        cfg.snow_ms[i] as i64,
    ]
}
fn dress_deadline(last: i64) -> i64 {
    if last == 0 {
        0
    } else {
        last.saturating_add(settings().dress_ms[reliability::level()] as i64)
    }
}

#[cfg(test)]
#[test]
fn dress_deadline_is_per_success() {
    let last = 17_000;
    assert_eq!(dress_deadline(0), 0);
    assert!(last + 4999 < dress_deadline(last));
    assert_eq!(last + 5000, dress_deadline(last));
    assert_eq!(dress_deadline(i64::MAX), i64::MAX);
}
pub type Decision<T> = Result<T, &'static str>;
const DENIED: &str = "无法执行这个动作";
const BUSY: &str = "普通烟花每秒可放一次";
const GONE: &str = "道具已失效";

#[derive(Deserialize, Serialize, Clone)]
#[serde(deny_unknown_fields)]
pub struct Flight {
    pub item: String,
    pub pos: Point,
    pub velocity: Point,
    pub yaw: f64,
    pub seed: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mount: Option<String>,
}
#[derive(Deserialize, Serialize, Clone)]
#[serde(deny_unknown_fields)]
pub struct Stand {
    x: f64,
    y: f64,
    z: f64,
    yaw: f64,
}
#[derive(Deserialize, Serialize)]
#[serde(tag = "type", rename_all = "camelCase", deny_unknown_fields)]
pub enum Command {
    Held { item: Option<String> },
    Tripod { stand: Option<Stand> },
    Rise,
    Sit { key: String },
    Gesture { kind: String },
    Dress { dress: Dress },
    Launch { flight: Flight },
    Tend { item: String, pos: Point, seed: u64 },
    Use { item: String },
    Interact { zone: String, target: String },
    Impact { zone: String, target: String },
    Align { zone: String, target: String },
}
#[derive(Clone)]
pub struct Prop {
    owner: u16,
    at: i64,
    flight: Flight,
    taps: u8,
    last: i64,
}
impl Prop {
    fn alive(&self, at: i64) -> bool {
        let f = &self.flight;
        let (max, ms) = match f.item.as_str() {
            "milkfrog" => (1, 4690),
            "lion" => (2, 6720),
            _ if f.mount.is_some() => return self.taps == 0,
            _ => (3, 8370),
        };
        self.taps < max && at - self.at < ms
    }
}
#[derive(Default, Clone)]
pub struct World {
    pub scenes: Scenes,
    props: Vec<Prop>,
}
impl World {
    pub fn hanging(&self, at: Option<Point>) -> Vec<Value> {
        self.props
            .iter()
            .filter(|p| {
                p.flight.mount.is_some()
                    && p.taps == 0
                    && at.is_none_or(|pos| p.flight.pos.range2(pos) <= crate::room::FIRE_RANGE2)
            })
            .map(|p| json!({"actor":p.owner,"at":p.at,"event":{"type":"launch","flight":p.flight}}))
            .collect()
    }
}
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Carry {
    lamp: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    lamp_style: Option<String>,
    balloon: i8,
    bouquet: bool,
    spark_until: i64,
}
impl Carry {
    fn toggle(&mut self, item: &str, at: i64) {
        match item {
            "helium" => {
                self.balloon = if self.balloon == 3 {
                    -1
                } else {
                    self.balloon + 1
                }
            }
            "flowers" => self.bouquet = !self.bouquet,
            "sparkler" => self.spark_until = at + 16000,
            _ if GAME.lanterns.contains(item) => {
                self.lamp = !(self.lamp && self.lamp_style.as_deref().unwrap_or("lantern") == item);
                self.lamp_style = (self.lamp && item != "lantern").then(|| item.to_owned());
            }
            _ => {}
        }
    }
}

#[derive(Clone)]
pub struct Avatar {
    pub id: u16,
    pub data: Character,
    pub versions: crate::art::Versions,
    pub meadow: bool,
    pub seat: Option<String>,
    pub pose: Option<Pose>,
    pub sent: Option<State>,
    hand: Option<String>,
    carry: Carry,
    pub stand: Option<Stand>,
    pub snow: i64,
    shot: i64,
}
pub struct Applied {
    pub event: Value,
}
impl Avatar {
    pub fn new(id: u16, data: Character) -> Self {
        Self {
            id,
            data,
            versions: [0; 5],
            meadow: false,
            seat: None,
            pose: None,
            sent: None,
            hand: None,
            carry: Carry {
                lamp: false,
                lamp_style: None,
                balloon: -1,
                bouquet: false,
                spark_until: 0,
            },
            stand: None,
            snow: 0,
            shot: 0,
        }
    }
    pub fn dress_ready(&self) -> i64 {
        dress_deadline(self.data.last_dress)
    }
    pub fn has_bell(&self) -> bool {
        self.data
            .collected
            .get("pieces")
            .is_some_and(|held| GAME.collectibles["pieces"].is_subset(held))
    }
    pub fn public(&self) -> Value {
        let mut state = json!({"id":self.id,"name":self.data.name,"dress":self.data.dress,"art":self.versions,
            "visible":true,"starlight":self.data.starlight,"seat":self.seat,"hand":self.hand,"carry":self.carry,"tripod":self.stand});
        if let Some(pose) = self.pose {
            state["pose"] = json!(pose)
        }
        state
    }
    pub fn can_collect(&self, category: &str, id: &str) -> Decision<bool> {
        if !GAME
            .collectibles
            .get(category)
            .is_some_and(|list| list.contains(id))
        {
            return Err(DENIED);
        }
        Ok(!self
            .data
            .collected
            .get(category)
            .is_some_and(|set| set.contains(id)))
    }
    pub fn check_dress(&self, dress: &Dress, at: i64) -> Decision<()> {
        let level = reliability::level();
        if settings().dress_ms[level] == 0 || reliability::disk() >= 3 {
            return Err(THROTTLED);
        }
        if at < self.dress_ready() {
            if level >= 2 {
                return Err(THROTTLED);
            }
            return Err("每 5 秒只能换装一次");
        }
        if *dress == self.data.dress {
            return Err("已穿戴这套装扮");
        }
        if !dress.base_only()
            || !dress.art.matches(dress)
            || !dress.valid(
                self.data.dress.badge,
                &self.data.suits,
                &self.data.collected,
            )
        {
            return Err("暂不能穿戴这套服饰");
        }
        Ok(())
    }
    fn position(&self) -> Decision<Point> {
        self.pose.map(|sample| sample.pos).ok_or(DENIED)
    }
    fn close(&self, spot: &Spot) -> Decision<()> {
        let pos = self.position()?;
        // Network tolerance for the previous 20 Hz movement sample.
        if (pos.x - spot.x).hypot(pos.z - spot.z) > spot.range + 1.4 || (pos.y - spot.y).abs() > 3.8
        {
            return Err(DENIED);
        }
        Ok(())
    }
    // Remaining deadlines survive socket replacement. A short conservative
    // startup window also covers crashes during the immediately preceding shot.
    pub fn restore_cooldowns(&mut self, started: i64, ready: [i64; 3]) {
        self.data.last_fire = self
            .data
            .last_fire
            .max(started)
            .max(ready[0].saturating_sub(FIRE_MS));
        self.data.last_large = self
            .data
            .last_large
            .max(started)
            .max(ready[1].saturating_sub(LARGE_MS));
        self.snow = started.max(ready[2].saturating_sub(SNOW_MS));
    }
    pub fn fire_ready(&self) -> [i64; 3] {
        let [normal, heavy, snow] = intervals();
        [
            self.data.last_fire.saturating_add(normal),
            self.data.last_large.saturating_add(heavy),
            self.snow.saturating_add(snow),
        ]
    }
    // Persist the actual shot instant independently of the transient policy.
    pub fn base_deadlines(&self) -> [i64; 3] {
        [
            self.data.last_fire.saturating_add(FIRE_MS),
            self.data.last_large.saturating_add(LARGE_MS),
            self.snow.saturating_add(SNOW_MS),
        ]
    }
    fn fire(&mut self, at: i64, large: bool) -> Decision<()> {
        if reliability::safe() || intervals()[usize::from(large)] == 0 {
            return Err(THROTTLED);
        }
        if at < self.fire_ready()[usize::from(large)] {
            if reliability::level() >= 2 {
                return Err(THROTTLED);
            }
            return Err(if large {
                "大型烟花每 2 秒可放一次"
            } else {
                BUSY
            });
        }
        if large {
            self.data.last_large = at
        } else {
            self.data.last_fire = at
        }
        Ok(())
    }
    pub fn act(&mut self, world: &mut World, cmd: &mut Command, at: i64) -> Decision<Applied> {
        use Command::*;
        if self.meadow
            && matches!(
                cmd,
                Interact { .. } | Impact { .. } | Align { .. } | Tripod { .. }
            )
        {
            return Err(DENIED);
        }
        let mut with_carry = false;
        let mut scene = None;
        let kind = match cmd {
            Impact { .. } => "impact",
            Align { .. } => "align",
            _ => "interact",
        };
        match cmd {
            Held { item } => {
                if item.as_ref().is_some_and(|k| !GAME.hands.contains(k)) {
                    return Err(DENIED);
                }
                if self.hand != *item {
                    self.carry.spark_until = 0;
                }
                self.hand = item.clone();
            }
            Tripod { stand } => {
                if let Some(s) = stand {
                    let p = self.position()?;
                    let to = Point {
                        x: s.x,
                        y: s.y,
                        z: s.z,
                    };
                    if !to.valid_in(false)
                        || to.distance(p) > 14.0
                        || (to.y - p.y).abs() > 2.1
                        || !s.yaw.is_finite()
                    {
                        return Err(DENIED);
                    }
                }
                self.stand = stand.clone();
            }
            Sit { key } => {
                if self.seat.is_some() {
                    return Err(DENIED);
                }
                let seats = if self.meadow {
                    &GAME.meadow_seats
                } else {
                    &GAME.seats
                };
                self.close(seats.get(key).ok_or(DENIED)?)?;
                self.seat = Some(key.clone());
            }
            Rise => {
                self.seat = None;
            }
            Gesture { kind } => {
                if kind != "swing" && !GAME.emotes.contains(kind.as_str()) {
                    return Err(DENIED);
                }
            }
            // A wardrobe change is applied by the persistence receipt alone.
            Dress { .. } => return Err(DENIED),
            Launch { flight: f } => {
                let moving = f.item == "snowball" || GAME.launchers.contains(&f.item);
                let speed = f.velocity.distance(Point::default());
                if self.seat.is_some()
                    || !f.pos.valid_in(self.meadow)
                    || !f.yaw.is_finite()
                    || f.pos.distance(self.position()?) > if f.mount.is_some() { 8.2 } else { 6.5 }
                    || speed >= 64.0
                    || (!moving && speed != 0.0)
                    || f.item == "sparkler"
                    || f.mount.as_ref().is_some_and(|m| {
                        !matches!(m.as_str(), "wall" | "ceiling")
                            || !GAME.hangable.contains(&f.item)
                    })
                {
                    return Err(DENIED);
                }
                world.props.retain(|p| p.alive(at));
                if f.mount.is_some()
                    && world
                        .props
                        .iter()
                        .filter(|p| p.flight.mount.is_some())
                        .count()
                        >= 12
                {
                    return Err("场内挂鞭已满，先去点燃一挂吧");
                }
                if f.item == "snowball" {
                    let wait = intervals()[2];
                    if wait == 0 {
                        return Err(THROTTLED);
                    }
                    if at - self.snow < wait {
                        return Err("请稍等再扔雪球");
                    }
                    self.snow = at;
                } else {
                    if !GAME.supplies.contains(&f.item) {
                        return Err(DENIED);
                    }
                    self.fire(at, GAME.large_fireworks.contains(&f.item))?;
                }
                if moving {
                    self.shot = at;
                }
                f.seed = rand::random::<u32>().into();
                if f.mount.is_some()
                    || (GAME.tendables.contains(&f.item) && !GAME.hangable.contains(&f.item))
                {
                    world.props.push(Prop {
                        owner: self.id,
                        at,
                        flight: f.clone(),
                        taps: 0,
                        last: 0,
                    });
                }
            }
            Tend { item, pos, seed } => {
                let p = world
                    .props
                    .iter_mut()
                    .find(|p| {
                        p.flight.seed == *seed
                            && p.flight.item == *item
                            && p.flight.pos.distance(*pos) < 0.09
                    })
                    .ok_or(GONE)?;
                if !p.alive(at) || at - p.last < 245 || self.position()?.distance(*pos) > 8.5 {
                    return Err(GONE);
                }
                if p.flight.mount.is_some() {
                    self.fire(at, false)?;
                }
                p.taps += 1;
                p.last = at;
                *pos = p.flight.pos;
            }
            Use { item } => {
                if item == "sparkler" {
                    self.fire(at, false)?
                } else if !GAME.lanterns.contains(item)
                    && !GAME.trinkets.contains(item)
                    && !matches!(item.as_str(), "helium" | "flowers")
                {
                    return Err(DENIED);
                }
                self.carry.toggle(item, at);
                with_carry = true;
            }
            Interact { zone, target } | Impact { zone, target } | Align { zone, target } => {
                let district = GAME.zones.get(zone).ok_or(DENIED)?;
                match kind {
                    "impact" => {
                        if !district.impacts.contains(target) || at - self.shot > 5500 {
                            return Err(DENIED);
                        }
                    }
                    "align" => {
                        let spot = district.actions.get(target).ok_or(DENIED)?;
                        let p = self.position()?;
                        if !GAME.buds.contains_key(target)
                            || (p.x - spot.x).hypot(p.z - spot.z) > 13.0
                        {
                            return Err(DENIED);
                        }
                    }
                    _ => self.close(district.actions.get(target).ok_or(DENIED)?)?,
                }
                let item = match target.as_str() {
                    "sparks" => Some("sparkler"),
                    "balloons" => Some("helium"),
                    "florist" => Some("flowers"),
                    _ => None,
                };
                if let Some(item) = item {
                    if item == "sparkler" {
                        self.fire(at, false)?;
                    }
                    self.carry.toggle(item, at);
                    with_carry = true;
                }
                scene = Some(world.scenes.decide(kind, zone, target, at));
            }
        }
        let mut event = scene.unwrap_or_else(|| json!(cmd));
        if with_carry {
            event["carry"] = json!(self.carry)
        }
        Ok(Applied { event })
    }
}
