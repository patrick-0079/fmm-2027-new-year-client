//! Fixed-width hot-path uplinks. These decode into the same commands as
//! MessagePack, including the room/hand/step tokens. No permissions,
//! cooldowns, illegal moves or position checks are decided in this module.
use super::{Flight, GAME, Point, Request, seal};
use crate::room::{arcade, invites::Game, tables::Order};
use axum::body::Bytes;

fn u32_at(body: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_le_bytes(body.get(at..at + 4)?.try_into().ok()?))
}

const GAMES: [Game; 4] = [Game::Mahjong, Game::Doudizhu, Game::Property, Game::Snow];

// A conditional reply is scoped to a single, ordered WS connection.
pub fn list_unchanged(game: Game, previous: u32, request: u32) -> Bytes {
    let kind = GAMES
        .iter()
        .position(|g| *g == game)
        .expect("directory game");
    let mut data = Vec::with_capacity(14);
    data.extend_from_slice(&[0x79, kind as u8]);
    data.extend_from_slice(&previous.to_le_bytes());
    data.extend_from_slice(&request.to_le_bytes());
    seal(data)
}

pub(super) fn command(body: &[u8]) -> Option<Request> {
    match *body.first()? {
        0x73 if body.len() == 5 => Some(Request::Ping {
            ts: u32_at(body, 1)?,
        }),
        0x74 if body.len() == 1 => Some(Request::Players {}),
        0x75 if body.len() == 6 => {
            let game = *GAMES.get(body[1] as usize)?;
            Some(Request::Arcade {
                cmd: arcade::Order::List {
                    game,
                    request: u32_at(body, 2)?,
                },
            })
        }
        0x76 if (14..=34).contains(&body.len()) => {
            let key = u32_at(body, 2)?;
            let hand = u32_at(body, 6)?;
            let step = u32_at(body, 10)?;
            let more = &body[14..];
            Some(match (body[1], more) {
                (op @ (0 | 1), [lo, hi]) => {
                    let cmd = Order::Act {
                        key,
                        hand,
                        step,
                        choice: u16::from_le_bytes([*lo, *hi]) as usize,
                    };
                    if op == 0 {
                        Request::Mahjong { cmd }
                    } else {
                        Request::Property { cmd }
                    }
                }
                (2, [value]) => Request::Doudizhu {
                    cmd: Order::Bid {
                        key,
                        hand,
                        step,
                        value: *value,
                    },
                },
                (3, []) => Request::Doudizhu {
                    cmd: Order::Pass { key, hand, step },
                },
                (4, cards) if !cards.is_empty() => Request::Doudizhu {
                    cmd: Order::Play {
                        key,
                        hand,
                        step,
                        cards: cards.to_vec(),
                    },
                },
                _ => return None,
            })
        }
        0x77 => flight(body),
        _ => None,
    }
}

// Preserve IEEE f64 precision (in particular, on block boundaries).
// Placed fireworks have no initial velocity. Omit zero components only.
fn flight(body: &[u8]) -> Option<Request> {
    let seq = u32_at(body, 1)?;
    let item = match *body.get(5)? {
        255 => "snowball".into(),
        id => GAME.supplies.get(id as usize)?.clone(),
    };
    let flags = *body.get(6)?;
    if flags & !31 != 0 {
        return None;
    }
    let mount = match flags & 3 {
        0 => None,
        1 => Some("wall".into()),
        2 => Some("ceiling".into()),
        _ => return None,
    };
    let seed = u32_at(body, 7)?.into();
    let mut bytes = &body[11..];
    let mut number = || {
        let (num, tail) = bytes.split_at_checked(8)?;
        bytes = tail;
        let value = f64::from_le_bytes(num.try_into().ok()?);
        value.is_finite().then_some(value)
    };
    let pos = Point {
        x: number()?,
        y: number()?,
        z: number()?,
    };
    let yaw = number()?;
    let mut coord = |flag| {
        if flags & flag != 0 {
            number()
        } else {
            Some(0.)
        }
    };
    let velocity = Point {
        x: coord(4)?,
        y: coord(8)?,
        z: coord(16)?,
    };
    if !bytes.is_empty() {
        return None;
    }
    let data = Flight {
        item,
        pos,
        velocity,
        yaw,
        seed,
        mount,
    };
    Some(Request::Go {
        seq,
        command: serde_json::json!({"type":"launch","flight":data}),
    })
}

pub fn pong(ts: u32, at: i64) -> Bytes {
    let mut bytes = Vec::with_capacity(17);
    bytes.push(0x78);
    bytes.extend_from_slice(&ts.to_le_bytes());
    bytes.extend_from_slice(&at.to_le_bytes());
    seal(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn numbers_forms_and_extra_bytes() {
        let u = u32::MAX.to_le_bytes();
        let mut frame = vec![0x76, 0];
        for _ in 0..3 {
            frame.extend_from_slice(&u)
        }
        frame.extend_from_slice(&[0xf0, 0x0f]);
        assert!(matches!(
            command(&frame),
            Some(Request::Mahjong {
                cmd: Order::Act {
                    hand: u32::MAX,
                    step: u32::MAX,
                    key: u32::MAX,
                    choice: 4080
                }
            })
        ));
        for len in 0..frame.len() {
            assert!(command(&frame[..len]).is_none())
        }
        frame.push(0);
        assert!(command(&frame).is_none());
        frame[1] = 4;
        assert!(matches!(
            command(&frame),
            Some(Request::Doudizhu {
                cmd: Order::Play { .. }
            })
        ));
        frame.resize(35, 0);
        assert!(command(&frame).is_none());
        assert!(matches!(
            command(&[0x73, 255, 255, 255, 255]),
            Some(Request::Ping { ts: u32::MAX })
        ));
        assert!(command(&[0x75, 4, 0, 0, 0, 0]).is_none());
        assert!(command(&[0x74, 0]).is_none());
        for tag in 0x68..=0x6b {
            assert!(super::super::parse(&[tag, 0, 0, 0, 0]).is_none())
        }
    }
    #[test]
    fn exact_flight_and_strict_boundaries() {
        let mut bytes = vec![0x77, 3, 0, 0, 0, 255, 20, 4, 0, 0, 0];
        for n in [1e9 + 0.125, -2.0, 4.01, 0.777, 1.25, -3.] {
            bytes.extend_from_slice(&f64::to_le_bytes(n))
        }
        let Some(Request::Go {
            seq: 3,
            command: go,
        }) = command(&bytes)
        else {
            panic!()
        };
        assert_eq!(
            go,
            serde_json::json!({"type":"launch","flight":{"item":"snowball","seed":4,
            "pos":{"x":1e9+0.125,"y":-2.0,"z":4.01},"velocity":{"x":1.25,"y":0.0,"z":-3.0},"yaw":0.777}})
        );
        for len in 0..bytes.len() {
            assert!(command(&bytes[..len]).is_none())
        }
        for flag in [3, 4, 8, 31, 32, 128] {
            bytes[6] = flag;
            assert!(command(&bytes).is_none())
        }
        bytes[6] = 20;
        bytes[11..19].copy_from_slice(&f64::NAN.to_le_bytes());
        assert!(command(&bytes).is_none());
    }
}
