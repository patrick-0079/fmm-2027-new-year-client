use rand::{Rng, seq::SliceRandom};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::collections::{BTreeMap as Map, BTreeSet as Set};
use std::sync::LazyLock;

pub type Collection = Map<String, Set<String>>;
pub const BADGES: u16 = 768;

#[derive(Deserialize)]
pub struct Spot {
    pub x: f64,
    pub y: f64,
    pub z: f64,
    pub range: f64,
}
#[derive(Deserialize)]
pub struct District {
    pub actions: Map<String, Spot>,
    pub impacts: Set<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    pub zones: Map<String, District>,
    pub seats: Map<String, Spot>,
    pub meadow_seats: Map<String, Spot>,
    pub hands: Set<String>,
    pub emotes: Set<String>,
    pub large_fireworks: Set<String>,
    pub lanterns: Set<String>,
    pub trinkets: Set<String>,
    pub tendables: Set<String>,
    pub hangable: Set<String>,
    pub launchers: Set<String>,
    pub supplies: Vec<String>,
    pub targets: Vec<String>,
    pub buds: Map<String, String>,
    pub suits: Vec<String>,
    pub collectibles: Collection,
    forms: Map<String, Value>,
    bounds: Map<String, [i64; 2]>,
    outfits: Map<String, Value>,
    parts: Map<String, Vec<String>>,
    patterns: Set<String>,
    surfaces: Set<String>,
    pixels: usize,
    badge_count: u16,
}

pub static GAME: LazyLock<Catalog> = LazyLock::new(|| {
    let catalog: Catalog =
        serde_json::from_str(include_str!("../catalog.json")).expect("game catalog");
    assert_eq!(catalog.badge_count, BADGES);
    assert!(catalog.supplies.len() <= 255);
    assert_eq!(
        catalog.surfaces,
        crate::art::PARTS.map(str::to_owned).into()
    );
    assert_eq!(catalog.pixels, 256);
    catalog
});

#[derive(Serialize, Deserialize, Clone, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Dress {
    #[serde(skip)]
    pub art: crate::art::Art,
    pub badge: u16,
    pub form: Value,
    pub look: Value,
}

fn rgb(c: &Value) -> bool {
    c.as_u64().is_some_and(|n| n <= 0xffffff)
}

impl Dress {
    pub fn new(badge: u16, suit: &str) -> Self {
        let mut look = GAME.outfits[suit].clone();
        let mut rng = rand::thread_rng();
        let model = *["mugi", "lumi", "fufu"].choose(&mut rng).unwrap();
        for part in ["hair", "style", "eyes", "face"] {
            look[part] = json!(GAME.parts[part].choose(&mut rng).unwrap());
        }
        Self {
            art: Default::default(),
            badge,
            form: GAME.forms[model].clone(),
            look,
        }
    }
    pub fn base_only(&self) -> bool {
        self.look["designs"].as_object().is_some_and(|designs| {
            designs
                .values()
                .all(|f| f["pixels"].as_object().is_some_and(|p| p.is_empty()))
        })
    }
    // Keep the initial outfit and old mixed pieces. Five complete sets provide
    // a minimum of five back accessories even when one outfit is backless.
    pub fn wardrobe(&self, initial: &str) -> Vec<String> {
        let mut owned = vec![initial.to_owned()];
        let mut pool = GAME.suits.clone();
        pool.shuffle(&mut rand::thread_rng());
        for key in crate::art::PARTS
            .iter()
            .filter_map(|p| self.look[*p].as_str())
            .chain(pool.iter().map(String::as_str))
        {
            if matches!(key, "tide" | "cow" | "none")
                || !GAME.outfits.contains_key(key)
                || owned.iter().any(|k| k == key)
            {
                continue;
            }
            if owned.iter().filter(|k| *k != "berry").count() >= 5
                && !crate::art::PARTS.iter().any(|p| self.look[*p] == key)
            {
                break;
            }
            owned.push(key.to_owned());
        }
        owned
    }
    // An expired grant only affects its own parts. Preserve unrelated custom art.
    pub fn reconcile(&mut self, initial: &str, suits: &[String], collected: &Collection) -> bool {
        let has = |group: &str, item: &str| collected.get(group).is_some_and(|s| s.contains(item));
        let mut changed = false;
        for (i, part) in crate::art::PARTS.iter().enumerate() {
            if (self.look[*part] == "cow" && !suits.iter().any(|s| s == "cow"))
                || (self.look[*part] == "tide" && !has("secrets", "choir"))
            {
                self.look[*part] = GAME.outfits[initial][*part].clone();
                if let Some(designs) = self.look["designs"].as_object_mut() {
                    designs.remove(*part);
                }
                self.art.0[i] = Default::default();
                changed = true;
            }
        }
        if self.look["pin"] == "clip" && !has("rewards", "clip") {
            self.look["pin"] = json!("none");
            changed = true
        }
        if self.look["crown"] == true && !has("rewards", "crown") {
            self.look["crown"] = json!(false);
            changed = true
        }
        changed
    }
    // Reject unknown fields, non-canonical pixels, locked parts and forged badges.
    pub fn valid(&self, badge: u16, suits: &[String], collected: &Collection) -> bool {
        let has = |kind: &str, id: &str| collected.get(kind).is_some_and(|c| c.contains(id));
        let Some(form) = self.form.as_object() else {
            return false;
        };
        let Some(look) = self.look.as_object() else {
            return false;
        };
        if self.badge != badge
            || form.len() != GAME.bounds.len() + 1
            || look.len() != GAME.parts.len() + 2
            || !self.form["model"]
                .as_str()
                .is_some_and(|k| GAME.forms.contains_key(k))
            || !GAME.bounds.iter().all(|(k, [min, max])| {
                self.form[k]
                    .as_i64()
                    .is_some_and(|v| (*min..=*max).contains(&v))
            })
            || !self.look["crown"]
                .as_bool()
                .is_some_and(|v| !v || has("rewards", "crown"))
            || (self.look["pin"] == "clip" && !has("rewards", "clip"))
        {
            return false;
        }
        for (k, choices) in &GAME.parts {
            let Some(id) = self.look[k].as_str() else {
                return false;
            };
            if !choices.iter().any(|x| x == id) {
                return false;
            }
            if GAME.surfaces.contains(k)
                && id != "none"
                && (!suits.iter().any(|s| s == id)
                    || (id == "tide" && !has("secrets", "choir"))
                    || (k == "back" && id == "berry"))
            {
                return false;
            }
        }
        let Some(designs) = self.look["designs"].as_object() else {
            return false;
        };
        designs.iter().all(|(part, fabric)| {
            GAME.surfaces.contains(part)
                && fabric.as_object().is_some_and(|m| m.len() == 4)
                && rgb(&fabric["base"])
                && rgb(&fabric["thread"])
                && fabric["pattern"]
                    .as_str()
                    .is_some_and(|k| GAME.patterns.contains(k))
                && fabric["pixels"].as_object().is_some_and(|pixels| {
                    pixels.len() <= GAME.pixels
                        && pixels.iter().all(|(k, v)| {
                            k.parse::<usize>()
                                .is_ok_and(|n| n < GAME.pixels && n.to_string() == *k)
                                && rgb(v)
                        })
                })
        })
    }
}

pub fn guest_suit() -> String {
    let mut random = rand::thread_rng();
    let pool: Vec<_> = GAME
        .suits
        .iter()
        .filter(|s| !matches!(s.as_str(), "tide" | "cow"))
        .collect();
    pool[random.gen_range(0..pool.len())].clone()
}

pub fn valid_name(name: &str) -> bool {
    let mut digits = 0;
    (1..=12).contains(&name.chars().count()) && name.chars().all(|c|{
        digits=if c.is_ascii_digit(){digits+1}else{0};
        digits<5 && (c.is_ascii_alphanumeric() || matches!(c,'\u{3400}'..='\u{4dbf}'|'\u{4e00}'..='\u{9fff}'|'\u{20000}'..='\u{2ee5f}'|'\u{30000}'..='\u{323af}'))
    })
}
pub fn valid_account(name: &str) -> bool {
    (3..=24).contains(&name.len()) && name.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_')
}
