//! Shared switch, rhythm, focus and target state. Keep in sync with
//! src/core/scene-events.ts. Personal discoveries never enter this history.
use crate::catalog::GAME;
use serde::Serialize;
use serde_json::{Value, json};
use std::collections::BTreeMap;

#[derive(Clone, Serialize)]
struct Mark {
    key: String,
    count: u32,
    at: i64,
}
#[derive(Default, Clone)]
pub struct Scenes {
    zones: BTreeMap<String, BTreeMap<String, Mark>>,
}

impl Scenes {
    pub fn snapshot(&self) -> Value {
        let mut all = json!({});
        for zone in GAME.zones.keys() {
            all[zone] = json!(
                self.zones
                    .get(zone)
                    .into_iter()
                    .flat_map(|z| z.values())
                    .collect::<Vec<_>>()
            );
        }
        all
    }
    pub fn decide(&mut self, kind: &str, zone: &str, target: &str, at: i64) -> Value {
        let mut tx = Changes {
            marks: self.zones.entry(zone.into()).or_default(),
            rows: vec![],
            at,
        };
        let outcome = tx.decide(kind, target);
        json!({"type":kind,"target":target,"zone":zone,"at":at,"outcome":outcome,"changes":tx.rows})
    }
}
struct Changes<'a> {
    marks: &'a mut BTreeMap<String, Mark>,
    rows: Vec<Value>,
    at: i64,
}
impl Changes<'_> {
    fn count(&self, key: &str) -> u32 {
        self.marks.get(key).map_or(0, |m| m.count)
    }
    fn write(&mut self, key: &str, count: u32) {
        let m = Mark {
            key: key.into(),
            at: self.at,
            count,
        };
        self.rows.push(json!(m));
        self.marks.insert(key.into(), m);
    }
    fn tick(&mut self, key: &str) {
        self.write(key, self.count(key).saturating_add(1))
    }
    fn clear(&mut self, key: &str) {
        self.marks.remove(key);
        self.rows.push(json!({"key":key,"count":null}));
    }
    fn all_lit(&self) -> bool {
        GAME.buds.values().all(|k| self.count(k) != 0)
    }
    fn decide(&mut self, kind: &str, id: &str) -> &'static str {
        if id == "oven"
            && self
                .marks
                .get(id)
                .is_some_and(|m| m.count % 2 == 1 && self.at - m.at < 2650)
        {
            return "wait";
        }
        if kind == "align" {
            let Some(key) = GAME.buds.get(id) else {
                return "repeat";
            };
            if self.count(key) != 0 {
                return "repeat";
            }
            self.tick(key);
            if !self.all_lit() {
                return "hit";
            }
            self.tick("bloom");
            return "win";
        }
        self.tick(id);
        if id == "lotus" {
            self.write("lotusFlow", self.count("wheel") % 2)
        }
        if id == "range" {
            for k in &GAME.targets {
                self.clear(k)
            }
            self.clear("hoopsWin")
        }
        if GAME.targets.iter().any(|t| t == id) {
            if self.count(id) > 1 {
                return "repeat";
            }
            if GAME.targets.iter().all(|k| self.count(k) > 0) {
                self.tick("hoopsWin");
                return "win";
            }
            return "hit";
        }
        if GAME.buds.contains_key(id) && self.all_lit() {
            for k in GAME.buds.values() {
                self.clear(k)
            }
            self.clear("bloom")
        }
        if id == "constellation" && self.all_lit() {
            self.tick("bloom");
            return "win";
        }
        if id == "drum" && self.count(id).is_multiple_of(4) {
            self.tick("drumWin");
            return "win";
        }
        "ok"
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn scene_transitions() {
        let mut s = Scenes::default();
        for (t, result) in [(0, "ok"), (2649, "wait"), (2650, "ok")] {
            assert_eq!(s.decide("interact", "town", "oven", t)["outcome"], result);
        }
        for (i, id) in GAME.targets.iter().enumerate() {
            assert_eq!(
                s.decide("impact", "garden", id, 10)["outcome"],
                if i == 2 { "win" } else { "hit" }
            );
        }
        assert_eq!(
            s.decide("interact", "garden", "range", 11)["changes"]
                .as_array()
                .unwrap()
                .len(),
            5
        );
        for (i, id) in GAME.buds.keys().enumerate() {
            assert_eq!(
                s.decide("align", "courage", id, 12)["outcome"],
                if i == 2 { "win" } else { "hit" }
            );
        }
    }
}
