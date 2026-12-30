//! What a player plays in a generation, by the number of generations that are left after it.

use super::learned::{COLLECTED, IN_DECK, KEEPS_COMING, USUAL};
use super::view::View;
use crate::def::*;
use crate::sizes::HAS_EXPANSIONS;

/// What is counted: tags by their number, events and cities by their tag, and these other things.
pub type Play = usize;
pub const EVENT: Play = tag::EVENT;
pub const CITY: Play = tag::CITY;
pub const CARD: Play = 12;
pub const SPACE_EVENT: Play = 13;
pub const DEAR: Play = 14;
pub const PROJECT: Play = 15;
pub const GREENERY: Play = 16;
pub const VENUS: Play = 17;
pub const PLAYS: usize = 18;

/// The plays of cards with this tag.
pub fn play_of(tag: usize) -> Play {
    if tag == tag::VENUS { VENUS } else { tag }
}

/// Usual plays in a generation with `left` more to come.
fn usual(what: Play, left: f64) -> f64 {
    let row = &USUAL[what];
    let at = left.min(11.0).max(0.0);
    let low = at.floor();
    let i = low as usize;
    row[i] + (at - low) * (row.get(i + 1).unwrap_or(&row[i]) - row[i])
}

impl View<'_> {
    /// How much more of a tag this player plays than usual. The table shows what somebody collects.
    fn leaning(&self, what: Play) -> f64 {
        self.notes.leaning[what].get().unwrap_or_else(|| {
            let mut lean = 1.0;
            let tag = if what == VENUS { tag::VENUS } else { what };
            if what < tag::EVENT || HAS_EXPANSIONS && what == VENUS {
                let mut had = 0.5;
                let mut past = 11.0;
                while past > self.remaining {
                    had += usual(what, past);
                    past -= 1.0;
                }
                let times = (self.me().tags[tag] as f64 / had).min(4.0);
                lean = 0.7 + 0.3 * times.max(1.0);
                if self.w.lean_tag > 0.0 {
                    let low = self.me().tags[tag] as f64 / had;
                    let more = times.max(1.0) - 1.0 - self.w.lean_low * (1.0 - low).max(0.0);
                    lean += self.w.lean_tag * (1.0 + KEEPS_COMING[tag] * more - lean);
                }
            }
            self.notes.leaning[what].set(Some(lean));
            lean
        })
    }

    /// A part of how many more cards of a kind the player holds than a hand of this size usually has.
    fn handful(&self, what: Play) -> f64 {
        let share = IN_DECK[what];
        if share == 0.0 {
            return 0.0;
        }
        self.notes.handful[what].get().unwrap_or_else(|| {
            let is_of_kind = |def: &Def| match what {
                EVENT => def.kind == Kind::Event,
                SPACE_EVENT => def.kind == Kind::Event && def.has(tag::SPACE),
                DEAR => def.cost >= 20,
                VENUS => HAS_EXPANSIONS && def.kind != Kind::Event && def.has(tag::VENUS),
                _ => def.kind != Kind::Event && def.has(what),
            };
            let found = self.hand().iter().filter(|&&card| is_of_kind(self.g.def(card))).count() as f64;
            let more = self.w.handful * (found - share * self.hand().len() as f64);
            self.notes.handful[what].set(Some(more));
            more
        })
    }

    /// How many of these the player will play in the generations between `from` and `to` generations before the end.
    pub fn coming(&self, what: Play, from: f64, to: f64) -> f64 {
        let mut sum = 0.0;
        let mut left = from;
        while left > to {
            sum += usual(what, left - 1.0) * (left - to).min(1.0);
            left -= 1.0;
        }
        if what == GREENERY {
            // Half of them as usual, and those that the plants of this player will make
            let me = self.me();
            let plants = (if from >= self.remaining - 0.3 { me.stock[PLANTS] as f64 } else { 0.0 }) + me.production[PLANTS] as f64 * (from - to);
            return (1.0 - self.w.own_plants) * sum + self.w.own_plants * (0.5 * sum + plants / me.greenery_cost as f64);
        }
        // Most of what is in the hand is played, in the time from now to the end
        let part = (from - to) / self.remaining.max(1.0);
        (sum * self.leaning(what) + self.handful(what) * part.min(1.0)).max(0.0)
    }

    /// Like `coming`, for the owner of a card that gives something for each of them.
    pub fn paying(&self, what: Play, from: f64, to: f64) -> f64 {
        self.coming(what, from, to) * COLLECTED[what]
    }

    /// What 1 M€ for each of them is worth to the owner of a card that pays it, with `from` generations left.
    pub fn count_flow(&self, what: Play, from: f64) -> f64 {
        let prod_mc = self.w.prod_mc;
        let mut sum = 0.0;
        let mut left = from;
        while left > 0.0 {
            sum += prod_mc * self.keep(from, (left - 1.0).max(0.0)) * usual(what, left - 1.0) * left.min(1.0);
            left -= 1.0;
        }
        let soon = prod_mc * self.keep(from, 0.67 * from) * (from / self.remaining.max(1.0)).min(1.0);
        (sum * self.leaning(what) * COLLECTED[what] + self.handful(what) * soon).max(0.0)
    }

    /// Generations until the player has played `count` of them, infinite if that won't happen before the end.
    pub fn until(&self, what: Play, count: f64) -> f64 {
        let lean = self.leaning(what);
        let mut missing = count;
        let mut delay = 0.0;
        let mut left = self.remaining;
        while left > 0.0 {
            let made = usual(what, left - 1.0) * lean;
            if made >= missing {
                return delay + missing / made;
            }
            missing -= made;
            delay += 1.0;
            left -= 1.0;
        }
        f64::INFINITY
    }
}
