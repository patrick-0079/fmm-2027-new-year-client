//! WSS subprotocol fmm-v5. All application frames end in CRC32/IEEE, LE.
//! Pose samples have their own fixed layout. Controls are bounded MessagePack.
use crate::{
    art::{Art, Versions},
    catalog::GAME,
    game::Flight,
};
use axum::body::Bytes;
use serde::{Deserialize, Serialize};
mod packed;
mod short;
pub use packed::History;
use serde_json::Value;
pub use short::{list_unchanged, pong};
use std::{f64::consts::PI, io::Cursor};
pub const MAX_INPUT: usize = 24 * 1024;
pub const PROTOCOL: &str = "fmm-v5";

pub(crate) fn seal(mut data: Vec<u8>) -> Bytes {
    data.extend_from_slice(&crc32fast::hash(&data).to_le_bytes());
    data.into()
}

pub fn payload(data: &[u8]) -> Option<&[u8]> {
    if !(5..=MAX_INPUT).contains(&data.len()) {
        return None;
    }
    let (body, crc) = data.split_at(data.len() - 4);
    (crc32fast::hash(body).to_le_bytes() == crc).then_some(body)
}

pub fn control(value: &Value) -> Bytes {
    packed::single(raw(value))
}

pub fn raw(value: &Value) -> Vec<u8> {
    let mut frame = vec![0x60];
    rmp_serde::encode::write_named(&mut frame, value).expect("serialize server control");
    frame
}

pub fn picture(id: u16, art: &Art, versions: &Versions) -> Bytes {
    let mut data = vec![0x63];
    data.extend_from_slice(&id.to_le_bytes());
    for version in versions {
        data.extend_from_slice(&version.to_le_bytes());
    }
    art.append(&mut data, versions);
    seal(data)
}

pub fn welcome(value: &Value, art: &Art) -> Bytes {
    let mut frame = Vec::new();
    if art.empty() {
        return control(value);
    }
    frame.push(0x62);
    art.append(&mut frame, &[1; 5]);
    frame.push(0x60);
    rmp_serde::encode::write_named(&mut frame, value).expect("serialize server control");
    seal(frame)
}

// A single packed public frame per volley. Retain f64 coordinates so a
// firework placed flush against a surface stays on the same side on every client.
pub fn volley(at: i64, shots: &[(u16, Flight)]) -> Bytes {
    let mut data = Vec::with_capacity(13 + 64 * shots.len());
    data.push(0x55);
    data.extend_from_slice(&at.to_le_bytes());
    for (id, f) in shots {
        let index = if f.item == "snowball" {
            255
        } else {
            GAME.supplies
                .iter()
                .position(|item| item == &f.item)
                .expect("validated firework")
        };
        data.extend_from_slice(&id.to_le_bytes());
        data.push(index as u8);
        data.push(match f.mount.as_deref() {
            Some("wall") => 1,
            Some("ceiling") => 2,
            _ => 0,
        });
        for n in [
            f.pos.x,
            f.pos.y,
            f.pos.z,
            f.velocity.x,
            f.velocity.y,
            f.velocity.z,
            f.yaw,
        ] {
            data.extend_from_slice(&n.to_le_bytes());
        }
        data.extend_from_slice(&(f.seed as u32).to_le_bytes());
    }
    packed::single(data)
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase", deny_unknown_fields)]
pub enum Request {
    Arcade {
        cmd: crate::room::arcade::Order,
    },
    RoomInvite {
        cmd: crate::room::invites::Order,
    },
    Mahjong {
        cmd: crate::room::tables::Order,
    },
    Property {
        cmd: crate::room::tables::Order,
    },
    Doudizhu {
        cmd: crate::room::tables::Order,
    },
    Snow {
        cmd: crate::room::snow::Order,
    },
    Players {},
    Ping {
        ts: u32,
    },
    Art {
        wants: Vec<(u16, Versions)>,
    },
    Go {
        seq: u32,
        command: Value,
    },
    Rename {
        seq: u32,
        name: String,
    },
    Find {
        seq: u32,
        category: String,
        id: String,
    },
}

// A compound frame is exactly one pose followed by one ordinary go
// command. Parse both before committing the pose. No recursive envelopes.
type BundledPose = Option<(Pose, bool)>;
pub fn unbundle(input: &[u8]) -> Option<(BundledPose, &[u8])> {
    let Some(rest) = input.strip_prefix(&[0x61]) else {
        return Some((None, input));
    };
    let meadow = rest.first()? & 4 != 0;
    let (pose, command) = rest.split_at_checked(if meadow { 23 } else { 13 })?;
    Some((Some((Pose::read(pose)?, meadow)), command))
}
pub fn parse(body: &[u8]) -> Option<Request> {
    if body.first() == Some(&0x60) {
        map(body)
    } else {
        short::command(body)
    }
}
pub fn map<T: serde::de::DeserializeOwned>(body: &[u8]) -> Option<T> {
    let input = body.strip_prefix(&[0x60])?;
    if !matches!(input.first(), Some(0x80..=0x8f | 0xde | 0xdf)) {
        return None;
    }
    let mut de = rmp_serde::Deserializer::new(Cursor::new(input));
    de.set_max_depth(14);
    let value = T::deserialize(&mut de).ok()?;
    (de.position() == input.len() as u64).then_some(value)
}

#[derive(Debug, Default, Clone, Copy, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Point {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}
impl Point {
    pub fn distance(self, other: Self) -> f64 {
        (self.x - other.x)
            .hypot(self.z - other.z)
            .hypot(self.y - other.y)
    }
    pub fn valid_in(self, meadow: bool) -> bool {
        let (mx, mz) = if meadow {
            (FIELD_LIMIT, FIELD_LIMIT)
        } else {
            (100.0, 120.0)
        };
        self.x.abs() <= mx && self.z.abs() <= mz && self.y.abs() <= 40.0
    }
    pub fn range2(self, other: Self) -> f64 {
        (self.x - other.x).powi(2) + (self.z - other.z).powi(2)
    }
}

#[derive(serde::Deserialize, Debug, Copy, Clone, Serialize)]
pub struct Pose {
    #[serde(flatten)]
    pub pos: Point,
    pub yaw: f64,
    pub crouching: bool,
    pub grounded: bool,
}
// At this limit f64 keeps sub-millimetre precision and cm values are JS-safe.
pub const FIELD_LIMIT: f64 = (1_u64 << 40) as f64;
pub type State = (u16, [i64; 4]);

fn read24(data: &[u8], offset: usize) -> f64 {
    f64::from(i32::from_le_bytes([0, data[offset], data[offset + 1], data[offset + 2]]) >> 8)
}
impl Pose {
    pub fn read(body: &[u8]) -> Option<Self> {
        let (x, z, offset, meadow) = match body.first()? & 0xfc {
            0x40 if body.len() == 13 => {
                (read24(body, 1) / 1000.0, read24(body, 4) / 1000.0, 7, false)
            }
            0x44 if body.len() == 23 => (
                f64::from_le_bytes(body[1..9].try_into().ok()?),
                f64::from_le_bytes(body[9..17].try_into().ok()?),
                17,
                true,
            ),
            _ => return None,
        };
        let pos = Point {
            x,
            z,
            y: read24(body, offset) / 1000.0,
        };
        let yaw = read24(body, offset + 3) / 100000.0;
        (pos.valid_in(meadow) && yaw.abs() <= PI + 0.00001).then_some(Self {
            pos,
            yaw,
            crouching: body[0] & 1 != 0,
            grounded: body[0] & 2 != 0,
        })
    }
    pub fn quantize(self, id: u16) -> State {
        // Same rounding at negative ties as Math.round in the browser.
        let round = |x: f64| (x + 0.5).floor() as i64;
        let flags = id | u16::from(self.crouching) << 10 | u16::from(self.grounded) << 11;
        (
            flags,
            [
                round(self.pos.x * 100.0),
                round(self.pos.z * 100.0),
                round(self.pos.y * 100.0),
                round(self.yaw * 32767.0 / PI),
            ],
        )
    }
}

pub struct Snapshot {
    last: Option<u16>,
    data: Vec<u8>,
    full: bool,
    meadow: bool,
}
impl Snapshot {
    pub fn new(at: i64, full: bool, players: usize) -> Self {
        let mut data = Vec::with_capacity(13 + players * 10);
        data.push(if players >= 2 {
            if full { 0x58 } else { 0x5a }
        } else if full {
            0x51
        } else {
            0x54
        });
        data.extend_from_slice(&at.to_le_bytes());
        Self {
            last: (players >= 2).then_some(0),
            data,
            full,
            meadow: false,
        }
    }
    pub fn meadow(at: i64, full: bool, players: usize) -> Self {
        let mut data = Vec::with_capacity(13 + players * if full { 22 } else { 9 });
        data.push(if players >= 2 {
            if full { 0x59 } else { 0x5b }
        } else if full {
            0x52
        } else {
            0x56
        });
        data.extend_from_slice(&at.to_le_bytes());
        Self {
            last: (players >= 2).then_some(0),
            data,
            full,
            meadow: true,
        }
    }
    fn absolute(&mut self, j: usize, v: i64) {
        if self.meadow && j < 2 {
            self.data.extend_from_slice(&v.to_le_bytes());
        } else {
            self.data.extend_from_slice(&(v as i16).to_le_bytes());
        }
    }
    // Both the town and the meadow iterate the same BTreeMap order. The
    // upper six bits remain identical. IDs 1..3 after the last sent ID fit in
    // the two remaining bits; a gap has a one/two-byte absolute ID escape.
    fn flags(&mut self, bits: u16) {
        if let Some(last) = self.last.as_mut() {
            let id = bits & 1023;
            let step = id.saturating_sub(*last);
            *last = id;
            let hi = (bits >> 10) as u8;
            if (1..=3).contains(&step) {
                self.data.push(hi | ((step as u8) << 6));
            } else {
                self.data.push(hi);
                if id < 128 {
                    self.data.push(id as u8)
                } else {
                    self.data
                        .extend_from_slice(&[(id as u8) | 128, (id >> 7) as u8])
                }
            }
        } else {
            self.data.extend_from_slice(&bits.to_le_bytes())
        }
    }
    pub fn write(&mut self, state: State, old: Option<State>) {
        let (mut bits, values) = state;
        if self.full {
            self.flags(bits);
            for (j, x) in values.into_iter().enumerate() {
                self.absolute(j, x)
            }
            return;
        }
        if old == Some(state) {
            return;
        }
        let at = self.data.len();
        self.flags(bits);
        for (j, v) in values.iter().copied().enumerate() {
            if old.is_some_and(|prev| prev.1[j] == v) {
                continue;
            }
            bits |= 1 << (12 + j);
            if j < 3 {
                if let Some(previous) = old {
                    let n = v - previous.1[j];
                    if (-127..=127).contains(&n) {
                        self.data.push(n as u8);
                        continue;
                    }
                }
                self.data.push(128);
            }
            self.absolute(j, v);
        }
        if self.last.is_some() {
            self.data[at] |= (bits >> 10) as u8
        } else {
            self.data[at..at + 2].copy_from_slice(&bits.to_le_bytes())
        }
    }
    pub fn finish(self) -> Option<Bytes> {
        if !self.full && self.data.len() == 9 {
            return None;
        }
        Some(if self.full || !self.meadow {
            packed::single(self.data)
        } else {
            seal(self.data)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn crc_rejects_every_corrupt_bit() {
        let msg = control(&serde_json::json!({"type":"ping","ts":7}));
        assert!(matches!(
            parse(payload(&msg).unwrap()),
            Some(Request::Ping { ts: 7 })
        ));
        for i in 0..msg.len() * 8 {
            let mut copy = msg.to_vec();
            copy[i / 8] ^= 1 << (i % 8);
            assert!(payload(&copy).is_none());
        }
        assert!(parse(&[0x60, 0x81, 0xa4, 116, 121, 112, 101, 0x90]).is_none());
        let mut trailing = payload(&msg).unwrap().to_vec();
        trailing.push(0);
        assert!(parse(&trailing).is_none());
    }
    #[test]
    fn deltas_are_signed_and_skip_unchanged_fields() {
        let mut snap = Snapshot::new(100, false, 1);
        snap.write((9, [-130, 8, 5, -32767]), Some((9, [0, 10, 5, 32767])));
        assert_eq!(
            &payload(&snap.finish().unwrap()).unwrap()[9..],
            &[9, 0xb0, 128, 126, 255, 254, 1, 128]
        );
        let mut snap = Snapshot::new(100, false, 1);
        snap.write((9, [0; 4]), Some((9, [0; 4])));
        assert!(snap.finish().is_none());
    }
}

// Store encoded map prefixes, not a whole request/response. Dynamic fields
// and the CRC belong to a single response. Maps use MsgPack's map16 form,
// arrays use array16. Both bounds are far above the server's room limit.
pub fn summary(row: &Value) -> Bytes {
    rmp_serde::to_vec_named(row).expect("room summary").into()
}
fn pack(out: &mut Vec<u8>, value: impl Serialize) {
    rmp_serde::encode::write_named(out, &value).expect("server frame");
}
pub fn listing(game: crate::room::invites::Game, rows: &[Bytes]) -> Bytes {
    let mut frame = vec![0x60, 0xde, 0, 5];
    for v in ["type", "arcade", "op", "list", "game"] {
        pack(&mut frame, v)
    }
    pack(&mut frame, game);
    pack(&mut frame, "rooms");
    frame.push(0xdc);
    frame.extend_from_slice(&u16::try_from(rows.len()).expect("room count").to_be_bytes());
    for row in rows {
        frame.extend_from_slice(row);
    }
    pack(&mut frame, "request");
    packed::prefix(frame)
}
pub fn listed(body: &Bytes, request: u32) -> Bytes {
    let mut tail = Vec::with_capacity(5);
    pack(&mut tail, request);
    packed::suffix(body, &tail)
}
pub fn spectator(mut value: Value) -> Bytes {
    let fields = value.as_object_mut().expect("public table");
    assert_eq!(fields.get("watch").and_then(Value::as_bool), Some(true));
    assert!(fields.get("self").is_some_and(Value::is_null));
    fields.remove("at");
    fields.remove("initial");
    let len = u16::try_from(fields.len() + 2).expect("public fields");
    let mut frame = vec![0x60, 0xde];
    frame.extend_from_slice(&len.to_be_bytes());
    for (key, value) in fields {
        pack(&mut frame, key);
        pack(&mut frame, &*value);
    }
    pack(&mut frame, "initial");
    frame.into()
}
pub fn observing(body: &Bytes, at: i64, initial: bool) -> Bytes {
    packed::single(observation(body, at, initial))
}
pub fn observation(body: &Bytes, at: i64, initial: bool) -> Vec<u8> {
    let mut frame = Vec::with_capacity(body.len() + 17);
    frame.extend_from_slice(body);
    pack(&mut frame, initial);
    pack(&mut frame, "at");
    pack(&mut frame, at);
    frame
}
#[cfg(test)]
mod cached_controls {
    use super::*;
    use serde_json::json;
    fn decode(b: Bytes) -> Value {
        let p = packed::unpack(&b, &[]);
        assert_eq!(p[0], 0x60);
        rmp_serde::from_slice(&p[1..]).unwrap()
    }
    #[test]
    fn per_recipient_fields_are_not_cached() {
        let row = json!({"code":123456,"players":[{"name":"小栗","bot":false}]});
        let body = listing(crate::room::invites::Game::Property, &[summary(&row)]);
        for request in [1, 255, 256, u32::MAX] {
            assert_eq!(
                decode(listed(&body, request)),
                json!({"type":"arcade","op":"list","game":"property","rooms":[row],"request":request})
            );
        }
        let mut tab =
            json!({"watch":true,"self":null,"at":0,"broadcast":8,"play":{"visibleHands":[[],[]]}});
        let body = spectator(tab.clone());
        for (at, initial) in [(0, true), (1800000000000, false)] {
            tab["at"] = json!(at);
            tab["initial"] = json!(initial);
            assert_eq!(decode(observing(&body, at, initial)), tab);
        }
    }
}
