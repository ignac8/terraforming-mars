//! How much room a game has. Thinking copies the whole state all the time, so each table is only as large as the games of this program need.

use std::ops::Range;

use crate::data::{CITIES_OFF_MARS, CORPORATIONS, PRELUDES, PROJECTS, ROWS, TOURNAMENT_CORPORATIONS, USUAL, USUAL_PROJECTS};

/// Whether this program plays games with expansions.
///
/// One that doesn't is faster: its tables are smaller, and all that only expansions need falls out when it is compiled. `BotWords.program` chooses
/// between the two.
pub const HAS_EXPANSIONS: bool = cfg!(feature = "big");

pub const PLAYERS: usize = 5;
/// Numbers of cards of all kinds.
pub const NUMBERS: usize = if HAS_EXPANSIONS { ROWS[0].len() } else { USUAL };
/// Numbers of the cards that a player can hold or have on the table besides the first corporation. With Merger that can be any card.
pub const HELD: usize = if HAS_EXPANSIONS { NUMBERS } else { USUAL_PROJECTS };
/// Project cards in the largest deck.
pub const DECK: usize = if HAS_EXPANSIONS { count(&PROJECTS) } else { USUAL_PROJECTS };
/// Preludes in the largest deck.
pub const PRELUDE_DECK: usize = if HAS_EXPANSIONS { count(&PRELUDES) } else { 0 };
/// Printed corporations in the largest deck.
pub const PRINTED: usize = if HAS_EXPANSIONS { count(&CORPORATIONS) } else { USUAL - USUAL_PROJECTS - TOURNAMENT };
/// Corporations of a tournament.
pub const TOURNAMENT: usize = count(&TOURNAMENT_CORPORATIONS);
/// The deck of corporations is only needed when some can come later in the game.
pub const CORPORATION_DECK: usize = if HAS_EXPANSIONS { PRINTED } else { 0 };
/// Corporations that one player can have: Merger brings a second one, and Double Down a third.
pub const FIRST_ACTIONS: usize = if HAS_EXPANSIONS { 3 } else { 1 };
/// Words of a `CardSet`.
pub const WORDS: usize = NUMBERS.div_ceil(64);
/// Cities off Mars, see `data::CITIES_OFF_MARS`. The first two are of the base game.
pub const OFF_MARS_CITIES: usize = if HAS_EXPANSIONS { CITIES_OFF_MARS.len() } else { 2 };
pub const JOBS: usize = 40;
/// One for each player and two that wait among the jobs.
pub const QUESTIONS: usize = PLAYERS + 2;
/// Zones of cards, each for every player. The last three of `Zone` are only for expansions.
pub const ZONES: usize = if HAS_EXPANSIONS { 7 } else { 4 } * PLAYERS;

/// The government of Turmoil.
pub const GOVERNMENTS: usize = HAS_EXPANSIONS as usize;

/// How many numbers these are.
pub const fn count(ranges: &[Range<u16>]) -> usize {
    let (mut sum, mut i) = (0, 0);
    while i < ranges.len() {
        sum += (ranges[i].end - ranges[i].start) as usize;
        i += 1;
    }
    sum
}
