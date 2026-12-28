//! What delegates are worth.
//!
//! This is only a first estimate, so that the bot plays Turmoil at all. Its numbers are guesses and not learned from games.

use super::view::View;
use crate::def::*;
use crate::state::*;
use crate::turmoil::{SIDES, Turmoil};

/// A party leader who may still lose the place before the end, in points.
const LEADER: f64 = 0.4;
/// The leader of the dominant party becomes chairman and gains a step of the rating, but others can still get ahead.
const NEXT_CHAIRMAN: f64 = 0.6;
/// One influence for the next global event, in M€.
const INFLUENCE: f64 = 2.5;

impl View<'_> {
    /// The party that gains the player the most by a delegate now, and how much that is worth.
    pub(super) fn best_party(&self) -> Option<(f64, Party)> {
        let government = self.g.turmoil()?;
        let before = self.standing(government);
        let gains = Party::ALL.iter().map(|&party| (self.party(government, party) - before, party));
        gains.reduce(|best, other| if other.0 > best.0 { other } else { best })
    }

    /// What a government with one more delegate of the player in this party is worth.
    pub(super) fn party(&self, government: &Turmoil, party: Party) -> f64 {
        self.standing(&government.with_delegate(self.p as u8, party, self.g.active, self.g.setup.players))
    }

    /// Whose delegate the player likes best to see gone, as a bit of `Ask::Delegate`.
    pub(super) fn best_delegate_to_remove(&self, offered: Spaces) -> Option<u8> {
        let government = self.g.turmoil()?;
        let worth = |bit: u8| {
            let party = Party::ALL[bit as usize / SIDES];
            self.standing(&government.without_delegate(bit % SIDES as u8, party, self.g.active, self.g.setup.players))
        };
        bits(offered).max_by(|&a, &b| worth(a).total_cmp(&worth(b)))
    }

    fn standing(&self, government: &Turmoil) -> f64 {
        let (now, p) = (self.now(), self.p);
        let leads = government.leaders.iter().filter(|&&leader| leader == p as u8).count() as f64;
        let next = (government.leaders[government.dominant as usize] == p as u8) as u8 as f64;
        // A small part for any delegate, as the second one in a party helps to lead it later
        let others: f64 = government.delegates.iter().map(|sides| (sides[p] as f64).sqrt()).sum();
        LEADER * leads * now.vp + NEXT_CHAIRMAN * next * now.tr + (INFLUENCE * government.influence(p) as f64 + 0.3 * others) * now.stock[MONEY]
    }
}
