//! Opaque browser-made texture blocks. Check structure and bounds without
//! reconstructing a single RGB pixel. The original bytes go to disk and WSS.
use crate::catalog::Dress;
use axum::body::Bytes;

pub const PARTS: [&str; 5] = ["top", "bottom", "shoes", "head", "back"];
pub type Versions = [u32; 5];
#[derive(Clone, Default, PartialEq)]
pub struct Art(pub [Bytes; 5]);

fn valid(bytes: &[u8]) -> bool {
    let Some((&mode, data)) = bytes.split_first() else {
        return true;
    };
    match mode {
        0 => {
            (4..=128).contains(&data.len())
                && data.len().is_multiple_of(4)
                && data
                    .chunks_exact(4)
                    .map(|p| p[0])
                    .is_sorted_by(|a, b| a < b)
        }
        1 if data.len() >= 32 => {
            let n = data[..32]
                .iter()
                .map(|v| v.count_ones() as usize)
                .sum::<usize>();
            (33..256).contains(&n) && data.len() == 32 + 3 * n
        }
        2 => data.len() == 768,
        _ => false,
    }
}

impl Art {
    pub fn empty(&self) -> bool {
        self.0.iter().all(Bytes::is_empty)
    }
    pub fn matches(&self, dress: &Dress) -> bool {
        self.0
            .iter()
            .zip(PARTS)
            .all(|(part, name)| part.is_empty() || dress.look["designs"][name].is_object())
    }
    // A length of 65535 reuses the corresponding block of the authenticated
    // sender's last committed outfit. This marker never goes to disk.
    pub fn read<'a>(mut input: &'a [u8], previous: Option<&Self>) -> Option<(Self, &'a [u8])> {
        let mut art = Self::default();
        for (i, part) in art.0.iter_mut().enumerate() {
            let n = u16::from_le_bytes(input.get(..2)?.try_into().ok()?);
            input = &input[2..];
            if n == u16::MAX {
                *part = previous?.0[i].clone();
                continue;
            }
            let (block, rest) = input.split_at_checked(usize::from(n))?;
            if !valid(block) {
                return None;
            }
            *part = Bytes::copy_from_slice(block);
            input = rest;
        }
        Some((art, input))
    }
    pub fn from_db(raw: &[u8]) -> Option<Self> {
        if raw.is_empty() {
            return Some(Self::default());
        }
        let (art, tail) = Self::read(raw, None)?;
        tail.is_empty().then_some(art)
    }
    pub fn append(&self, to: &mut Vec<u8>, mask: &Versions) {
        for (i, part) in self.0.iter().enumerate() {
            let block = if mask[i] == 0 { &[][..] } else { part.as_ref() };
            to.extend_from_slice(&(block.len() as u16).to_le_bytes());
            to.extend_from_slice(block);
        }
    }
    pub fn stored(&self) -> Vec<u8> {
        let mut data = vec![];
        if !self.empty() {
            self.append(&mut data, &[1; 5])
        }
        data
    }
    pub fn versions(&self, old: &Self, prev: Versions, next: u32) -> Versions {
        std::array::from_fn(|i| {
            if self.0[i].is_empty() {
                0
            } else if self.0[i] == old.0[i] {
                prev[i]
            } else {
                next
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn blocks_are_canonical_and_bounded() {
        assert!(valid(&[0, 0, 0, 0, 0, 255, 255, 255, 255]));
        assert!(!valid(&[0, 1, 0, 0, 0, 1, 1, 1, 1]));
        assert!(!valid(&[0, 1, 0, 0, 0, 0, 1, 1, 1]));
        assert!(!valid(&[0]));
        assert!(!valid(&[1; 32]));
        assert!(!valid(&[1; 33 + 32 * 3]));
        assert!(!valid(&[2; 770]));
        assert!(!valid(&[3; 769]));
        assert!(valid(&[2; 769]));
        assert!(Art::from_db(&[255; 10]).is_none());
        assert!(Art::from_db(&[0; 11]).is_none());
        let mut a = Art::default();
        a.0[0] = Bytes::from_static(&[0, 0, 0, 0, 0]);
        assert!(Art::from_db(&a.stored()).unwrap() == a);
        assert!(Art::read(&[255; 10], Some(&a)).unwrap().0 == a);
        assert_eq!(a.versions(&Art::default(), [0; 5], 10), [10, 0, 0, 0, 0]);
        assert_eq!(a.versions(&a, [10, 0, 0, 0, 0], 11), [10, 0, 0, 0, 0]);
    }
}
