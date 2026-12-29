//! What a pick leaves to the players who get the pack after it.
//!
//! Only from what lies open: their corporation, cards and tiles, their production and stock, the number of cards in their hand. The cards in
//! their hand are never looked at.

use super::notes::Notes;
use super::view::View;
use crate::def::Card;
use crate::state::*;

/// How much each card left in a pack would bring those who get it.
pub struct Handover {
    /// By the place in the pack: for the next player and for the one after.
    next: Vec<f64>,
    other: Vec<f64>,
}

impl Handover {
    /// `notes`: those of each seat without its hand, from the pick before.
    pub fn new(view: &View, pack: &[Card], notes: &mut [Option<Box<Notes>>; PLAYERS]) -> Handover {
        let (g, p) = (view.g, view.p);
        let up = g.passes_up();
        let step = |p: P| if up { g.after(p) } else { g.before(p) };
        let (next, other) = (step(p), step(step(p)));
        let mut worths = |of: P| {
            if of == p {
                return vec![0.0; pack.len()]; // with two players the pack is back
            }
            let mut known = notes[of].take().unwrap_or_else(Notes::new);
            known.go_on(g, of, true);
            let theirs = View::with(g, of, view.mind, view.powers, known);
            let price = g.card_price(of) as f64;
            let found = pack.iter().map(|&card| (theirs.potential(card) - view.w.dear_buy * price).max(0.0)).collect();
            notes[of] = Some(theirs.notes);
            found
        };
        let next = worths(next);
        Handover { next, other: worths(other) }
    }

    /// What the others get if the card at this place is picked, in M€ of the picker.
    pub fn given(&self, view: &View, picked: usize) -> f64 {
        let mut taken = (picked, 0.0);
        for (i, &worth) in self.next.iter().enumerate() {
            if i != picked && worth > taken.1 {
                taken = (i, worth);
            }
        }
        let rest = self.other.iter().enumerate().filter(|&(i, _)| i != picked && i != taken.0).map(|(_, &worth)| worth).fold(0.0, f64::max);
        // What one of two opponents gets counts half as much as with a single one
        (view.w.deny * taken.1 + view.w.deny_other * rest) * 2.0 / view.opponents
    }
}
