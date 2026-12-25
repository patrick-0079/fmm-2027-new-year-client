//! Road graph shared with the renderer via a compact map frame. Reverse travel
//! follows the directed graph backwards, including the reverse fork.
use super::Map;
use serde::Serialize;

pub const PRICES: [i32; 4] = [800, 1200, 1800, 2500];
#[derive(Debug, Copy, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Site {
    Clock,
    Plot,
    Red,
    Shop,
    Wish,
    Slide,
    Station,
    Bank,
    Lodge,
    News,
    Wheel,
    Card,
}
use Site::*;
#[derive(Debug, Clone, Serialize)]
pub struct Tile {
    // tenths of a board cell, in the X/Z plane
    pub x: i32,
    pub z: i32,
    pub site: Site,
    pub grade: usize,
    pub block: usize,
    pub next: usize,
    pub alt: Option<usize>,
    #[serde(skip)]
    pub prev: usize,
    #[serde(skip)]
    pub back: Option<usize>,
}

impl Tile {
    pub fn price(&self) -> i32 {
        PRICES[self.grade]
    }
    pub fn road(&self, reverse: bool) -> (usize, Option<usize>) {
        if reverse {
            (self.prev, self.back)
        } else {
            (self.next, self.alt)
        }
    }
}
pub fn build(map: Map) -> Vec<Tile> {
    // The corners and winding detours all sit within the same modest footprint.
    // Secondary roads cost two extra steps and offer a different mix of sites.
    let (w, h, starts): (i32, i32, &[usize]) = match map {
        Map::Town => (10, 8, &[7, 16, 26]),
        Map::Meadow => (11, 7, &[6, 14, 19, 26, 33]),
        Map::Ice => (9, 9, &[7, 25]),
        Map::Random => unreachable!("resolve the map when dealing"),
    };
    let mut coords: Vec<(i32, i32)> = Vec::new();
    for x in (1..=w / 2).rev() {
        coords.push((x, h))
    }
    for z in (1..=h).rev() {
        coords.push((0, z))
    }
    for x in 0..w {
        coords.push((x, 0))
    }
    for z in 0..h {
        coords.push((w, z))
    }
    for x in (w / 2 + 1..=w).rev() {
        coords.push((x, h))
    }
    let main = coords.len();
    let mut tiles = vec![];
    let specials = [
        Clock, Red, Card, Shop, Station, Bank, Slide, Wish, Wheel, Red, Lodge, News, Shop, Card,
        Station, Wheel, Bank, Wish,
    ];
    let mut plot = 0usize;
    let mut add = |x, z, site, next, prev| {
        let block = plot / 2;
        let grade = match block % 6 {
            0 | 4 => 0,
            1 | 3 => 1,
            2 => 2,
            _ => 3,
        };
        if site == Plot {
            plot += 1;
        }
        Tile {
            x: x * 10 - w * 5,
            z: z * 10 - h * 5,
            site,
            grade,
            block,
            next,
            alt: None,
            prev,
            back: None,
        }
    };
    for (i, &(x, z)) in coords.iter().enumerate() {
        let site = if i % 2 == 1 { Plot } else { specials[i / 2] };
        tiles.push(add(x, z, site, (i + 1) % main, (i + main - 1) % main))
    }
    for (j, &fork) in starts.iter().enumerate() {
        let (x, z) = coords[fork];
        let (dx, dz) = (coords[fork + 1].0 - x, coords[fork + 1].1 - z);
        let join = (fork + 3) % main;
        debug_assert_eq!(coords[join], (x + 3 * dx, z + 3 * dz));
        let first = tiles.len();
        tiles[fork].alt = Some(first);
        tiles[join].back = Some(first + 3);
        let sites = match map {
            Map::Town => [Plot, [Red, Shop, Card][j], Plot, [Wheel, Bank, Wish][j]],
            Map::Meadow => [
                Plot,
                if j % 2 == 0 { Station } else { Wish },
                Plot,
                if j == 3 { News } else { Red },
            ],
            _ => [Slide, Plot, if j == 0 { Card } else { Wheel }, Slide],
        };
        for (i, &site) in sites.iter().enumerate() {
            let mut t = add(
                x + dx * i as i32,
                z + dz * i as i32,
                site,
                if i == 3 { join } else { first + i + 1 },
                if i == 0 { fork } else { first + i - 1 },
            );
            let inside = if i == 0 || i == 3 { 11 } else { 16 };
            t.x -= dz * inside;
            t.z += dx * inside;
            tiles.push(t)
        }
    }
    tiles
}

#[derive(serde::Deserialize, Debug, Copy, Clone, Serialize)]
pub struct Deed {
    pub owner: usize,
    pub level: usize,
    pub lien: bool,
}
impl Deed {
    pub fn value(&self, t: &Tile) -> i32 {
        t.price() + self.level as i32 * (t.price() / 2)
    }
    pub fn loan(&self, t: &Tile) -> i32 {
        self.value(t) / 2
    }
    pub fn repay(&self, t: &Tile) -> i32 {
        self.loan(t) * 11 / 10
    }
}
