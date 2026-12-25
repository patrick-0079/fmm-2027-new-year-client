//! Lossless **downlink only** block coding. Ordered WS delivery allows one
//! predecessor. Never accept compressed user input or mix recipients' history.
//!
//! Tokens: 0xxxxxxx = 1..128 literals. 10xxxxxx = copy from this block
//! (absolute offset), 110xxxxx = same offset in previous, 111xxxxx =
//! another offset in previous. Copies have length 4+low bits; the maximum
//! code escapes to an absolute u16 length. Lengths and offsets are LE.
//! Both encoded and reconstructed bytes have a CRC, in addition to TLS.
use super::seal;
use crate::metrics::{Count, Time};
use axum::body::Bytes;

const SINGLE: u8 = 0x68;
const START: u8 = 0x69;
const PATCH: u8 = 0x6a;
const RAW_START: u8 = 0x6b;
const MASK: u8 = 0x6c;
const MIN: usize = 120;
const LIMIT: usize = u16::MAX as usize;
const HISTORY: usize = 16 * 1024;
const SLOTS: usize = 2048;
const EMPTY: u16 = u16::MAX;

#[inline]
fn slot(data: &[u8]) -> usize {
    let bytes: u32 = u32::from_le_bytes(data[..4].try_into().unwrap());
    (bytes.wrapping_mul(0x9e3779b1) >> (32 - SLOTS.ilog2())) as usize
}

fn literals(out: &mut Vec<u8>, data: &[u8]) {
    for part in data.chunks(128) {
        out.push((part.len() - 1) as u8);
        out.extend_from_slice(part)
    }
}

#[inline]
fn equal(a: &[u8], b: &[u8]) -> usize {
    let n = a.len().min(b.len());
    if n < 4 || a[..4] != b[..4] {
        return 0;
    }
    let mut i = 4;
    while i + 8 <= n && a[i..i + 8] == b[i..i + 8] {
        i += 8
    }
    while i < n && a[i] == b[i] {
        i += 1
    }
    i
}

// One candidate per slot. A different hash collision only reduces savings:
// every candidate is byte-compared, lengths and offsets never wrap.
fn encode(out: &mut Vec<u8>, input: &[u8], previous: &[u8]) {
    let mut now = [EMPTY; SLOTS];
    let mut old = [EMPTY; SLOTS];
    for (i, window) in previous.windows(4).enumerate() {
        old[slot(window)] = i as u16
    }
    let mut start = 0;
    let mut i = 0;
    while i + 4 <= input.len() {
        let tail = &input[i..];
        let index = slot(tail);
        let local = now[index];
        now[index] = i as u16;
        let mut n = if i < previous.len() {
            equal(tail, &previous[i..])
        } else {
            0
        };
        let mut kind = 0xc0;
        let mut offset = 0;
        if n == 0 {
            let moved = old[index];
            if moved != EMPTY {
                n = equal(tail, &previous[moved as usize..]);
                offset = moved;
                kind = 0xe0;
            }
            if n < 8 && local != EMPTY {
                let len = equal(tail, &input[local as usize..]);
                if len > n {
                    n = len;
                    offset = local;
                    kind = 0x80;
                }
            }
        }
        if n < 4 {
            i += 1;
            continue;
        }
        literals(out, &input[start..i]);
        let max = if kind == 0x80 { 63 } else { 31 };
        out.push(kind | ((n - 4).min(max) as u8));
        if n - 4 >= max {
            out.extend_from_slice(&(n as u16).to_le_bytes())
        }
        if kind != 0xc0 {
            out.extend_from_slice(&offset.to_le_bytes())
        }
        i += n;
        start = i;
    }
    literals(out, &input[start..])
}

fn block(input: &[u8], crc: u32, tag: u8, previous: &[u8], base: u32) -> Vec<u8> {
    let _time = Time::BlockEncode.span();
    let mut out = Vec::with_capacity(input.len() + 16);
    out.push(tag);
    out.extend_from_slice(&(input.len() as u16).to_le_bytes());
    out.extend_from_slice(&crc.to_le_bytes());
    if tag == PATCH {
        out.extend_from_slice(&base.to_le_bytes())
    }
    encode(&mut out, input, previous);
    out
}

// Snow has small, fixed-width, frequently changing records. A bitmap names
// the eight-byte lanes that changed; a second bitmap names changed bytes in
// each selected lane. No quantization or assumptions about roster, fields,
// ball ordering or physics. Added suffixes are copied verbatim. No hash table.
fn masked(raw: &[u8], crc: u32, old: &[u8], base: u32) -> Vec<u8> {
    let _time = Time::BlockEncode.span();
    let mut out = Vec::with_capacity(raw.len() + 12);
    out.push(MASK);
    out.extend_from_slice(&(raw.len() as u16).to_le_bytes());
    out.extend_from_slice(&crc.to_le_bytes());
    out.extend_from_slice(&base.to_le_bytes());
    let common = raw.len().min(old.len());
    for start in (0..common).step_by(64) {
        let stop = (start + 64).min(common);
        let group = out.len();
        out.push(0);
        for (bit, i) in (start..stop).step_by(8).enumerate() {
            let end = (i + 8).min(stop);
            if raw[i..end] == old[i..end] {
                continue;
            }
            out[group] |= 1 << bit;
            let index = out.len();
            out.push(0);
            let mut bits = 0u8;
            for j in i..end {
                if raw[j] != old[j] {
                    bits |= 1 << (j - i);
                    out.push(raw[j]);
                }
            }
            out[index] = bits;
        }
    }
    out.extend_from_slice(&raw[common..]);
    out
}

fn record(raw: usize, n: usize) {
    Count::PackedFrames.hit();
    Count::PackedInput.add(raw as u64);
    Count::PackedOutput.add(n as u64)
}

pub(super) fn single(raw: Vec<u8>) -> Bytes {
    if !(MIN..=LIMIT).contains(&raw.len()) {
        return seal(raw);
    }
    let encoded = block(&raw, crc32fast::hash(&raw), SINGLE, &[], 0);
    if encoded.len() + 4 >= raw.len() {
        return seal(raw);
    }
    record(raw.len(), encoded.len());
    seal(encoded)
}

// Cache the packed prefix only, with its running CRC and uncompressed size.
// Each fresh request is a single literal token. Never re-encode the room list.
pub(super) fn prefix(raw: Vec<u8>) -> Bytes {
    if !(MIN..=LIMIT - 5).contains(&raw.len()) {
        return raw.into();
    }
    let packed = block(&raw, crc32fast::hash(&raw), SINGLE, &[], 0);
    if packed.len() + 5 >= raw.len() {
        return raw.into();
    }
    packed.into()
}
pub(super) fn suffix(prefix: &Bytes, last: &[u8]) -> Bytes {
    let mut data = Vec::with_capacity(prefix.len() + 10);
    data.extend_from_slice(prefix);
    if prefix[0] == SINGLE {
        let n = u16::from_le_bytes(data[1..3].try_into().unwrap()) + last.len() as u16;
        let mut h =
            crc32fast::Hasher::new_with_initial(u32::from_le_bytes(data[3..7].try_into().unwrap()));
        h.update(last);
        data[1..3].copy_from_slice(&n.to_le_bytes());
        data[3..7].copy_from_slice(&h.finalize().to_le_bytes());
        literals(&mut data, last);
        record(n as usize, data.len())
    } else {
        data.extend_from_slice(last);
    }
    seal(data)
}

// Exactly one previous frame per active recipient stream, never global.
// Hand snapshots may move fields and differ from a private action ACK. Only
// ordered shared transitions participate, never personal notices or replies.
#[derive(Default)]
pub struct History {
    last: Box<[u8]>,
    crc: u32,
    anchor: i64,
    frames: u8,
}
impl History {
    pub fn clear(&mut self) {
        *self = Self::default()
    }
    pub fn send(&mut self, raw: Vec<u8>, at: i64) -> Bytes {
        if !(48..=HISTORY).contains(&raw.len()) {
            self.clear();
            return single(raw);
        }
        let reset = self.frames == 0
            || self.frames >= 32
            || !(0..2000).contains(&at.saturating_sub(self.anchor));
        let crc = crc32fast::hash(&raw);
        let mut frame = if reset {
            block(&raw, crc, START, &[], 0)
        } else if raw[0] == 0x72 && self.last[0] == 0x72 {
            masked(&raw, crc, &self.last, self.crc)
        } else {
            block(&raw, crc, PATCH, &self.last, self.crc)
        };
        if frame.len() > raw.len() {
            frame.clear();
            frame.push(RAW_START);
            frame.extend_from_slice(&raw);
        }
        if !matches!(frame[0], PATCH | MASK) {
            self.anchor = at;
            self.frames = 0;
            Count::PackedAnchors.hit()
        }
        self.frames += 1;
        record(raw.len(), frame.len());
        self.last = raw.into_boxed_slice();
        self.crc = crc;
        seal(frame)
    }
}

// Independent test decoder. The shipping server has no decompression path.
#[cfg(test)]
pub(super) fn unpack(frame: &Bytes, old: &[u8]) -> Vec<u8> {
    let b = &frame[..frame.len() - 4];
    assert_eq!(frame[b.len()..], crc32fast::hash(b).to_le_bytes());
    if b[0] == MASK {
        assert_eq!(b[7..11], crc32fast::hash(old).to_le_bytes());
        let len = u16::from_le_bytes([b[1], b[2]]) as usize;
        let mut out = old[..len.min(old.len())].to_vec();
        let mut codes = b[11..].iter().copied();
        for group in out.chunks_mut(64) {
            let lanes = codes.next().unwrap();
            for (i, lane) in group.chunks_mut(8).enumerate() {
                if lanes & (1 << i) == 0 {
                    continue;
                }
                let changes = codes.next().unwrap();
                for (j, value) in lane.iter_mut().enumerate() {
                    if changes & (1 << j) != 0 {
                        *value = codes.next().unwrap()
                    }
                }
            }
        }
        out.extend(codes);
        assert_eq!(out.len(), len);
        assert_eq!(b[3..7], crc32fast::hash(&out).to_le_bytes());
        return out;
    }
    match b[0] {
        RAW_START => return b[1..].to_vec(),
        SINGLE | START | PATCH => (),
        _ => return b.to_vec(),
    };
    let mut i = 7;
    if b[0] == PATCH {
        assert_eq!(b[7..11], crc32fast::hash(old).to_le_bytes());
        i += 4;
    }
    let mut v = vec![];
    while i < b.len() {
        let ctl = b[i];
        i += 1;
        if ctl < 128 {
            let n = 1 + ctl as usize;
            v.extend_from_slice(&b[i..i + n]);
            i += n;
            continue;
        }
        let bits = if ctl < 192 { 63 } else { 31 };
        let amount = if (ctl & bits) == bits {
            i += 2;
            u16::from_le_bytes(b[i - 2..i].try_into().unwrap()) as usize
        } else {
            4 + (ctl & bits) as usize
        };
        let offset = if (192..224).contains(&ctl) {
            v.len()
        } else {
            i += 2;
            u16::from_le_bytes(b[i - 2..i].try_into().unwrap()) as usize
        };
        for j in offset..offset + amount {
            if ctl >= 192 {
                assert_eq!(b[0], PATCH)
            }
            v.push(if ctl < 192 { v[j] } else { old[j] })
        }
    }
    assert_eq!(b[1..3], (v.len() as u16).to_le_bytes());
    assert_eq!(b[3..7], crc32fast::hash(&v).to_le_bytes());
    v
}
#[cfg(test)]
mod tests {
    use super::*;
    use rand::{RngCore, SeedableRng, rngs::StdRng};
    // Produces synthetic byte pairs for an independent check by the shipping
    // TypeScript decoder. Never uses an account, session or actual game data.
    #[test]
    #[ignore = "set FMM_TEST_VECTORS to an unused local test path"]
    fn browser_vectors() {
        use std::io::Write;
        let file =
            std::fs::File::create_new(std::env::var_os("FMM_TEST_VECTORS").unwrap()).unwrap();
        let mut output = std::io::BufWriter::new(file);
        let mut emit = |plain: &[u8], wire: &Bytes| {
            for block in [plain, wire.as_ref()] {
                output
                    .write_all(&(block.len() as u32).to_le_bytes())
                    .unwrap();
                output.write_all(block).unwrap();
            }
        };
        let mut rng = StdRng::seed_from_u64(20271224);
        for kind in [0x60, 0x72] {
            for len in [48, 63, 64, 65, 127, 128, 129, 256, 513, 804, 1935, HISTORY] {
                let mut history = History::default();
                let mut plain = vec![kind; len];
                for i in 0..100 {
                    if i % 31 == 2 {
                        rng.fill_bytes(&mut plain);
                    } else if i % 11 == 5 {
                        plain.rotate_left(5);
                    } else if i % 10 == 0 {
                        plain.truncate(len.saturating_sub(5).max(48));
                    } else if i % 3 == 0 {
                        plain.resize(len, kind);
                    }
                    for _ in 0..=i % 7 {
                        let offset = rng.next_u32() as usize % plain.len();
                        plain[offset] = rng.next_u32() as u8;
                    }
                    plain[0] = kind;
                    let frame = history.send(plain.clone(), i * 47);
                    emit(&plain, &frame);
                    if i % 15 == 0 {
                        // Interleaved stateless control packets must not
                        // overwrite an active room's compression history.
                        let msg = vec![0x60; 384];
                        emit(&msg, &single(msg.clone()));
                    }
                }
            }
        }
        for n in [16, 31, 120, HISTORY + 1, LIMIT - 1, LIMIT, LIMIT + 1] {
            let mut plain = vec![0x60; n];
            for _ in 0..10 {
                emit(&plain, &single(plain.clone()));
                rng.fill_bytes(&mut plain);
                plain[0] = 0x60;
            }
        }
        output.flush().unwrap();
    }
    #[test]
    fn random_boundaries_moved_runs_and_repeated_bytes() {
        let mut rng = StdRng::seed_from_u64(4321);
        for size in [
            1,
            7,
            23,
            31,
            32,
            35,
            48,
            49,
            64,
            120,
            127,
            128,
            129,
            130,
            201,
            512,
            4096,
            HISTORY,
            HISTORY + 1,
            LIMIT,
            LIMIT + 40,
        ] {
            let mut stream = History::default();
            let mut old = vec![];
            let mut raw = vec![0x60; size];
            for i in 0..8 {
                if i == 1 {
                    rng.fill_bytes(&mut raw)
                }
                if i == 2 {
                    raw.rotate_left(size / 2)
                }
                if i > 2 && size > 15 {
                    raw[5..12].fill(0x88);
                    raw[size / 2] = i;
                    raw.rotate_right(3);
                }
                raw[0] = 0x60;
                let one = single(raw.clone());
                assert!(one.len() <= raw.len() + 4);
                assert_eq!(unpack(&one, &[]), raw);
                let v = stream.send(raw.clone(), 100 * i as i64);
                assert!(v.len() <= raw.len() + 5);
                assert_eq!(unpack(&v, &old), raw);
                old = raw.clone();
            }
        }
    }
    #[test]
    fn bitmap_with_growing_and_shrinking_impacts() {
        let mut stream = History::default();
        let mut old = vec![];
        let mut rng = StdRng::seed_from_u64(99);
        for (i, n) in [
            385, 449, 412, 234, 201, 115, 64, 62, 512, 953, 796, 821, 913, HISTORY,
        ]
        .into_iter()
        .enumerate()
        {
            let mut raw = old.clone();
            raw.resize(n, 0);
            raw[0] = 0x72;
            for _ in 0..n / 7 {
                raw[1 + rng.next_u32() as usize % (n - 1)] = rng.next_u32() as u8
            }
            let frame = stream.send(raw.clone(), (i as i64) * 50);
            assert_eq!(unpack(&frame, &old), raw);
            old = raw;
        }
    }
    #[test]
    fn periodic_keyframes_and_new_streams() {
        let mut stream = History::default();
        for i in 0..65 {
            let p = stream.send(vec![0x72; 400], i * 20);
            assert_eq!(p[0], if i % 32 == 0 { START } else { MASK })
        }
        for at in [4000, 6200, -10] {
            assert_eq!(stream.send(vec![0x72; 400], at)[0], START)
        }
        stream.clear();
        assert_eq!(stream.send(vec![0x72; 400], 1)[0], START);
        let oversized = stream.send(vec![0x72; 20000], 2);
        assert_eq!(oversized[0], SINGLE);
        assert!(stream.last.is_empty());
        assert_eq!(stream.send(vec![0x72; 400], 3)[0], START)
    }
    #[test]
    fn cached_list_decodes_with_variable_suffix() {
        let rows = vec![
            super::super::summary(
                &serde_json::json!({"code":"332211","players":["小栗","布丁"]})
            );
            80
        ];
        let body = super::super::listing(crate::room::invites::Game::Mahjong, &rows);
        assert_eq!(body[0], SINGLE);
        for request in [0, 1, 255, 256, 65536, u32::MAX] {
            let bytes = unpack(&super::super::listed(&body, request), &[]);
            let listing: serde_json::Value = rmp_serde::from_slice(&bytes[1..]).unwrap();
            assert_eq!(listing["request"], request);
            assert_eq!(listing["rooms"].as_array().unwrap().len(), 80)
        }
    }
}
