//! Preludes: dealing, choosing and playing them, and the two small decks that they and the corporations are drawn from.

use crate::cards::is_written;
use crate::data::{CORPORATIONS, PRELUDES, PRELUDES_WITHOUT_MODULE, PROJECTS};
use crate::def::*;
use crate::jobs::*;
use crate::rng::Rng;
use crate::rules::Budget;
use crate::state::*;

/// Everybody starts with so many of the preludes that they were dealt.
pub const PRELUDES_EACH: usize = 2;
/// The M€ for a prelude that can't be played.
const FIZZLED: i16 = 15;

/// A small deck with its discard pile. The cards are numbers that count from the first card of their kind.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Pile<const N: usize> {
    /// First the cards to draw, with the top at their end. The discarded cards fill the array from its other end.
    cards: [u8; N],
    left: u8,
    discarded: u8,
}

impl<const N: usize> Pile<N> {
    pub const fn new() -> Pile<N> {
        Pile { cards: [0; N], left: 0, discarded: 0 }
    }

    /// The first so many of the cards to draw, the others discarded. What has no room is left out.
    fn of(cards: impl Iterator<Item = u8>, deck: u8) -> Pile<N> {
        let mut pile = Pile::new();
        for card in cards {
            let _ = if pile.left < deck { pile.put_on_top(card) } else { pile.discard(card) };
        }
        pile
    }

    /// The cards to draw, the top last.
    pub fn draw_pile(&self) -> &[u8] {
        &self.cards[..self.left as usize]
    }

    /// The discarded cards, the last one last.
    pub fn discard_pile(&self) -> impl ExactSizeIterator<Item = u8> + DoubleEndedIterator {
        self.cards[N - self.discarded as usize..].iter().rev().copied()
    }

    /// Whether there is a place for one more card.
    fn has_room(&self) -> bool {
        self.left as usize + (self.discarded as usize) < N
    }

    pub fn put_on_top(&mut self, card: u8) -> Done {
        if !self.has_room() {
            return Err(Refused::Full);
        }
        self.cards[self.left as usize] = card;
        self.left += 1;
        Ok(())
    }

    pub fn discard(&mut self, card: u8) -> Done {
        if !self.has_room() {
            return Err(Refused::Full);
        }
        self.discarded += 1;
        self.cards[N - self.discarded as usize] = card;
        Ok(())
    }

    pub fn shuffle(&mut self, rng: &mut Rng) {
        rng.shuffle(&mut self.cards[..self.left as usize]);
    }

    /// The top card. Without any left the discarded ones are shuffled first.
    pub fn draw(&mut self, rng: &mut Rng) -> Option<u8> {
        if self.left == 0 {
            let count = self.discarded as usize;
            let mut cards = [0; N];
            cards.iter_mut().zip(self.discard_pile()).for_each(|(place, card)| *place = card);
            (self.cards, self.left, self.discarded) = (cards, count as u8, 0);
            if count > 0 {
                self.shuffle(rng);
            }
        }
        self.left = self.left.checked_sub(1)?;
        Some(std::mem::take(&mut self.cards[self.left as usize]))
    }
}

fn prelude(number: u8) -> Card {
    Card(PROJECTS as u16 + number as u16)
}

fn corporation(number: u8) -> Card {
    Card(CORPORATIONS as u16 + number as u16)
}

impl Game {
    // The decks

    /// Shuffles the preludes and deals each player theirs.
    pub(crate) fn shuffle_preludes(&mut self, banned: &CardSet) -> Done {
        for number in (0..PRELUDES as u8).filter(|&number| self.setup.has(prelude(number)) && !banned.has(prelude(number))) {
            self.preludes.put_on_top(number)?;
        }
        if self.preludes.draw_pile().is_empty() {
            (0..PRELUDES_WITHOUT_MODULE).for_each(|_| {
                self.rng.word();
            });
        }
        self.preludes.shuffle(&mut self.rng);
        if self.preludes.draw_pile().len() < self.setup.preludes as usize * self.count() {
            return Err(Refused::Broken("not enough preludes"));
        }
        Ok(())
    }

    pub(crate) fn deal_preludes(&mut self, p: P) {
        for _ in 0..self.setup.preludes {
            if let Some(card) = self.draw_prelude() {
                self.put(Zone::Preludes, p, card);
            }
        }
    }

    pub fn draw_prelude(&mut self) -> Option<Card> {
        self.preludes.draw(&mut self.rng).map(prelude)
    }

    pub fn discard_prelude(&mut self, card: Card) -> Done {
        self.preludes.discard((card.0 as usize - PROJECTS) as u8)
    }

    /// Not in a tournament: there the players have chosen from the same corporations.
    pub(crate) fn discard_corporation(&mut self, card: Card) -> Done {
        if card == Card::NONE {
            return Ok(()); // Nobody knows which one it was
        }
        self.corporation_pile.discard((card.0 as usize - CORPORATIONS) as u8)
    }

    /// The draw pile and the discard pile of the preludes, the last cards last.
    pub fn prelude_piles(&self) -> [Vec<Card>; 2] {
        [self.preludes.draw_pile().iter().copied().map(prelude).collect(), self.preludes.discard_pile().map(prelude).collect()]
    }

    /// The same of the corporations.
    pub fn corporation_piles(&self) -> [Vec<Card>; 2] {
        [self.corporation_pile.draw_pile().iter().copied().map(corporation).collect(), self.corporation_pile.discard_pile().map(corporation).collect()]
    }

    /// Puts so many of the cards into the empty deck and the others onto the discard pile.
    pub(crate) fn fill_preludes(&mut self, cards: Vec<Card>, deck: u8) {
        self.preludes = Pile::of(cards.into_iter().map(|card| (card.0 as usize - PROJECTS) as u8), deck);
    }

    pub(crate) fn fill_corporations(&mut self, cards: Vec<Card>, deck: u8) {
        self.corporation_pile = Pile::of(cards.into_iter().map(|card| (card.0 as usize - CORPORATIONS) as u8), deck);
    }

    // The draft

    /// Whether the packs of this draft hold preludes.
    pub fn drafts_preludes(&self) -> bool {
        self.phase == Phase::InitialDrafting && self.setup.preludes > 0 && self.initial_draft == 3
    }

    /// Where the picks of this draft lie.
    pub fn picks(&self) -> Zone {
        if self.drafts_preludes() { Zone::Preludes } else { Zone::Drafted }
    }

    /// The preludes that everybody was dealt become the first packs.
    pub(crate) fn pack_preludes(&mut self) {
        for p in self.seats() {
            let cards: Vec<Card> = self.cards(Zone::Preludes, p).collect();
            self.clear(Zone::Preludes, p);
            cards.into_iter().for_each(|card| self.put(Zone::Pack, p, card));
        }
    }

    // Playing them

    /// The player keeps two of the dealt preludes, those in `cards`.
    pub(crate) fn keep_preludes(&mut self, p: P, cards: &CardSet) -> Done {
        let mut at = self.cards(Zone::Preludes, p).next();
        while let Some(card) = at {
            at = self.after_card(card);
            if !cards.has(card) {
                self.take(Zone::Preludes, p, card);
                self.discard_prelude(card)?;
            }
        }
        Ok(())
    }

    /// Whether the prelude has an effect. Any can be chosen: one without an effect fizzles.
    pub fn can_play_prelude(&self, p: P, card: Card) -> bool {
        self.meets_requirements(p, card) && self.has_effects(p, card, &Budget::default())
    }

    pub(crate) fn play_prelude(&mut self, p: P, card: Card) -> Done {
        if !is_written(card) {
            return Err(Refused::NotWritten(card));
        }
        if self.can_play_prelude(p, card) { self.play_card(p, card) } else { self.fizzle(p, card) }
    }

    /// The player gets M€ instead of the effect.
    pub(crate) fn fizzle(&mut self, p: P, card: Card) -> Done {
        self.add_stock(p, MONEY, FIZZLED);
        self.defer(p, Act::Fizzled(card))
    }

    /// A prelude that fizzled goes to the discard pile, even if it lies on the table already.
    pub(crate) fn remove_prelude(&mut self, p: P, card: Card) -> Done {
        self.take(Zone::Preludes, p, card);
        if self.take(Zone::Table, p, card) {
            let def = self.def(card);
            let player = &mut self.players[p];
            player.played.remove(card);
            player.tags.iter_mut().zip(def.tags).for_each(|(count, less)| *count -= less);
        }
        self.discard_prelude(card)
    }
}
