//! Preludes: dealing, choosing and playing them, and the two small decks that they and the corporations are drawn from.

use crate::cards::{Asks, is_written};
use crate::data::PRELUDES_WITHOUT_MODULE;
use crate::data::card::HEAD_START;
use crate::def::*;
use crate::jobs::*;
use crate::rng::Rng;
use crate::rules::Budget;
use crate::state::*;

/// Everybody starts with so many of the preludes that they were dealt.
pub const PRELUDES_EACH: usize = 2;
/// The M€ for a prelude that can't be played.
const FIZZLED: i16 = 15;
/// What Merger costs.
pub const MERGER_COST: u16 = 42;

/// A small deck with its discard pile. The cards are known by their `Card::place`.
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
    pub(crate) fn of(cards: impl Iterator<Item = u8>, deck: u8) -> Pile<N> {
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

    /// Takes this card out, wherever it is.
    fn remove(&mut self, card: u8) -> bool {
        let gone = |cards: &[u8]| cards.iter().copied().filter(|&other| other != card).collect::<Vec<u8>>();
        let (deck, discards) = (gone(self.draw_pile()), gone(&self.discard_pile().collect::<Vec<u8>>()));
        let found = deck.len() + discards.len() < (self.left + self.discarded) as usize;
        if found {
            let left = deck.len() as u8;
            *self = Pile::of(deck.into_iter().chain(discards), left);
        }
        found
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

/// The card of this kind at this `Card::place`.
fn at(place: u8, is_kind: fn(Card) -> bool) -> Card {
    (0..NUMBERS as u16).map(Card).filter(|&card| is_kind(card)).nth(place as usize).unwrap_or(Card::NONE)
}

fn prelude(place: u8) -> Card {
    at(place, Card::is_prelude)
}

fn corporation(place: u8) -> Card {
    at(place, Card::is_corporation)
}

impl Game {
    // The decks

    /// Shuffles the preludes and deals each player theirs.
    pub(crate) fn shuffle_preludes(&mut self, banned: &CardSet) -> Done {
        let setup = self.setup;
        for card in Card::preludes().filter(|&card| setup.has(card) && !banned.has(card)) {
            self.preludes.put_on_top(card.place() as u8)?;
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

    /// How many can still be drawn.
    pub fn preludes_left(&self) -> usize {
        self.preludes.draw_pile().len() + self.preludes.discard_pile().len()
    }

    pub fn can_draw_prelude(&self) -> bool {
        self.preludes_left() > 0
    }

    pub fn draw_prelude(&mut self) -> Option<Card> {
        self.preludes.draw(&mut self.rng).map(prelude)
    }

    pub fn discard_prelude(&mut self, card: Card) -> Done {
        self.preludes.discard(card.place() as u8)
    }

    /// Puts this prelude or corporation on top of its deck, wherever it is hidden now from `p`. `drawn`: all that will be drawn.
    pub(crate) fn stack_small(&mut self, p: P, card: Card, drawn: &[Card]) {
        if card.is_corporation() {
            let number = card.place() as u8;
            self.corporation_pile.remove(number);
            let _ = self.corporation_pile.put_on_top(number);
            return;
        }
        let number = card.place() as u8;
        if !self.preludes.remove(number) {
            // Another player gets some other card for it
            let instead = self.preludes.draw_pile().iter().copied().chain(self.preludes.discard_pile()).find(|&other| !drawn.contains(&prelude(other)));
            if let Some(q) = self.others(p).find(|&q| self.holds(Zone::Preludes, q, card))
                && let Some(instead) = instead
            {
                self.preludes.remove(instead);
                self.take(Zone::Preludes, q, card);
                self.put(Zone::Preludes, q, prelude(instead));
            }
        }
        let _ = self.preludes.put_on_top(number);
    }

    /// Puts one that nobody was offered on top of its deck, if the game ever draws from it.
    pub(crate) fn stack_corporation(&mut self, card: Card) -> Done {
        if self.setup.draws_corporations() { self.corporation_pile.put_on_top(card.place() as u8) } else { Ok(()) }
    }

    /// Not in a tournament: there the players have chosen from the same corporations.
    pub(crate) fn discard_corporation(&mut self, card: Card) -> Done {
        if card == Card::NONE || !self.setup.draws_corporations() {
            return Ok(()); // Nobody knows which one it was, or needs it
        }
        self.corporation_pile.discard(card.place() as u8)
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
        self.preludes = Pile::of(cards.into_iter().map(|card| card.place() as u8), deck);
    }

    pub(crate) fn fill_corporations(&mut self, cards: Vec<Card>, deck: u8) {
        self.corporation_pile = Pile::of(cards.into_iter().map(|card| card.place() as u8), deck);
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
        self.play_or_fizzle(p, card, Which::Play)
    }

    fn play_or_fizzle(&mut self, p: P, card: Card, which: Which) -> Done {
        if self.can_play_prelude(p, card) { self.play_card(p, card, which) } else { self.fizzle(p, card) }
    }

    /// Asks which of the next preludes of the deck the player plays. The others are discarded.
    pub(crate) fn offer_preludes(&mut self, count: usize) -> Asks {
        let drawn = Drawn::of((0..count).map_while(|_| self.draw_prelude()))?;
        Ok(Some(Question::cards(drawn.iter().collect(), 1, 1, Reaction::Prelude(drawn, false))))
    }

    /// `again`: the preludes lie on the table, and Double Down plays this one a second time.
    pub(crate) fn chose_prelude(&mut self, p: P, drawn: &Drawn, card: Card, again: bool) -> Done {
        // One that lies on the table and can't be played any more is discarded all the same, as in the game
        self.play_or_fizzle(p, card, if again { Which::Again } else { Which::Play })?;
        if again { Ok(()) } else { drawn.iter().filter(|&other| other != card).try_for_each(|other| self.discard_prelude(other)) }
    }

    // Head Start. The actions that it still gives lie on it.

    pub fn has_head_start(&self, p: P) -> bool {
        self.has_preludes() && self.has(p, HEAD_START) && self.on_card[HEAD_START.0 as usize] > 0
    }

    /// Whether the player's turn in the phase of the preludes is over.
    pub(crate) fn is_done_with_preludes(&self, p: P) -> bool {
        self.phase == Phase::Preludes && self.len(Zone::Preludes, p) == 0 && !self.has_head_start(p)
    }

    /// Takes one of these actions away. How the game goes on then.
    pub(crate) fn use_head_start(&mut self, p: u8) -> Cont {
        let left = &mut self.on_card[HEAD_START.0 as usize];
        *left = left.saturating_sub(1);
        if self.is_done_with_preludes(p as P) { Cont::TurnDone } else { Cont::TakeAction(p) }
    }

    // Merger

    /// The next corporations of the deck.
    pub(crate) fn draw_corporations(&mut self, count: usize) -> Result<Drawn, Refused> {
        Drawn::of((0..count).map_while(|_| self.corporation_pile.draw(&mut self.rng).map(corporation)))
    }

    /// This corporation comes into play next to that of the player, and then it is paid for.
    pub(crate) fn merge(&mut self, p: P, drawn: &Drawn, card: Card) -> Done {
        self.start_effects(p, card)?;
        drawn.iter().filter(|&other| other != card).try_for_each(|other| self.discard_corporation(other))?;
        self.defer(p, Act::Pay { amount: MERGER_COST, steel: false, titanium: false, then: Then::Nothing })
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
