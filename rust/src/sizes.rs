//! How much room a game has. Thinking copies the whole state all the time, so each table is only as large as the games of this program need.

use std::ops::Range;

use crate::data::{CITIES_OFF_MARS, CORPORATIONS, EXPANSIONS, PROJECTS, ROWS, TOURNAMENT_CORPORATIONS, USUAL, USUAL_PROJECTS};

/// Whether this program plays games with expansions.
///
/// One that doesn't is faster: its tables are smaller, and all that only expansions need falls out when it is compiled. `BotWords.program` chooses
/// between the two.
pub const HAS_EXPANSIONS: bool = cfg!(feature = "big");

pub const PLAYERS: usize = 5;
/// Numbers of cards of all kinds.
pub const NUMBERS: usize = if HAS_EXPANSIONS { ROWS[0].len() } else { USUAL };
/// Numbers up to the last project card. Corporations are never in a hand or a deck, but some have numbers between those of the projects.
pub const CARDS: usize = if HAS_EXPANSIONS { end(&PROJECTS) } else { USUAL_PROJECTS };
/// Project cards in the largest deck.
pub const DECK: usize = if HAS_EXPANSIONS { count(&PROJECTS) } else { USUAL_PROJECTS };
/// Printed corporations in the largest deck.
pub const PRINTED: usize = if HAS_EXPANSIONS { count(&CORPORATIONS) } else { USUAL - USUAL_PROJECTS - TOURNAMENT };
/// Corporations of a tournament.
pub const TOURNAMENT: usize = count(&TOURNAMENT_CORPORATIONS);
/// Sets of expansions, see `Setup::expansions`.
pub const SETS: usize = if HAS_EXPANSIONS { 1 << EXPANSIONS.len() } else { 1 };
/// Words of a `CardSet`.
pub const WORDS: usize = NUMBERS.div_ceil(64);
/// Cities off Mars, see `data::CITIES_OFF_MARS`. The first two are of the base game.
pub const OFF_MARS_CITIES: usize = if HAS_EXPANSIONS { CITIES_OFF_MARS.len() } else { 2 };
pub const JOBS: usize = 40;
/// One for each player and two that wait among the jobs.
pub const QUESTIONS: usize = PLAYERS + 2;
/// Zones of cards, each for every player. The last two of `Zone` are only for promo cards.
pub const ZONES: usize = if HAS_EXPANSIONS { 6 } else { 4 } * PLAYERS;

/// How many numbers these are.
pub const fn count(ranges: &[Range<u16>]) -> usize {
    let (mut sum, mut i) = (0, 0);
    while i < ranges.len() {
        sum += (ranges[i].end - ranges[i].start) as usize;
        i += 1;
    }
    sum
}

/// The first number after all of these.
const fn end(ranges: &[Range<u16>]) -> usize {
    let (mut last, mut i) = (0, 0);
    while i < ranges.len() {
        if ranges[i].end > last {
            last = ranges[i].end;
        }
        i += 1;
    }
    last as usize
}
