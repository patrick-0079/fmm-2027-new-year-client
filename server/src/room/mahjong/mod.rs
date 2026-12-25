//! Four-player riichi rules. Seating and reconnects are in room::tables.
mod hand;
mod score;
#[cfg(test)]
mod tests;

pub(super) use hand::{Bank, Hand};

const ENDLESS_POINTS: i32 = 50_000;
const HANCHAN_POINTS: i32 = 25_000;
