//! What follows for sure about the cards that others took in a draft, from what everybody at the table can see.
//!
//! With 2 players every pack comes back, so all that the other drafts but the first pick is known. With more players only the last card of a pack is. How many cards
//! were bought is seen too, and which of them are played. So it is known how many of each draft are left in the hand, and between which cards.

use super::seat::minus;
use crate::data::PROJECTS;
use crate::def::*;
use crate::state::*;
use crate::words::{ids, join, numbers};

/// The cards that a player took in one draft.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Taken {
    pub by: P,
    /// Those that are known and haven't shown up anywhere since.
    pub cards: CardSet,
    /// How many others there were. Nobody can tell whether they were bought or played.
    unknown: u8,
    /// How many of all of them were bought and not played as known ones. `None`: the player is still choosing.
    pub held: Option<u8>,
    /// Whether nothing was discarded face down from the hand since they were bought.
    is_whole: bool,
}

/// Cards that somebody can take in one draft: in a tournament before the start.
const MOST: usize = 10;

impl Taken {
    /// `count`: how many cards the player took, with the known ones.
    pub fn new(by: P, cards: CardSet, count: u8) -> Taken {
        Taken { by, cards, unknown: count.saturating_sub(cards.len() as u8), held: None, is_whole: true }
    }

    /// Reads the words of `describe`.
    pub fn parse(text: &str) -> Option<Taken> {
        let (counts, known) = text.split_once(';')?;
        let &[by, unknown, held, is_whole] = &numbers::<u8>(counts)[..] else { return None };
        let cards: CardSet = numbers::<u8>(known).into_iter().filter(|&id| (id as usize) < PROJECTS).map(Card).collect();
        let fits = (by as usize) < PLAYERS && cards.len() + unknown as usize <= MOST;
        fits.then(|| Taken { by: by as P, cards, unknown, held: (held as usize <= MOST).then_some(held), is_whole: is_whole == 1 })
    }

    pub fn describe(&self) -> String {
        join([self.by as u8, self.unknown, self.held.unwrap_or(u8::MAX), self.is_whole as u8], ",") + ";" + &ids(self.cards.iter())
    }

    /// The player has bought so many of them.
    pub fn bought(&mut self, count: u8) {
        self.held.get_or_insert(count);
    }

    /// Cards were discarded from the hand face down.
    pub fn lost(&mut self) {
        self.is_whole &= self.held.is_none();
    }

    /// These cards lie open now, or the player who remembers has them. `played`: those that `by` has played.
    pub fn saw(&mut self, open: CardSet, played: CardSet) {
        let left = minus(self.cards, played);
        let count = (self.cards.len() - left.len()) as u8;
        self.held = self.held.map(|held| held.saturating_sub(count));
        self.cards = minus(left, open);
    }

    /// Cards that the hand has for sure.
    pub fn sure(&self) -> CardSet {
        let has_all = self.held.is_some_and(|held| held as usize >= self.cards.len() + self.unknown as usize);
        if has_all && self.is_whole { self.cards } else { CardSet::EMPTY }
    }

    /// Cards that the hand surely doesn't have.
    pub fn never(&self) -> CardSet {
        if self.held == Some(0) { self.cards } else { CardSet::EMPTY }
    }
}
