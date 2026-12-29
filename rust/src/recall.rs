//! What a seat remembers of the cards from one question to the next, in words that the site keeps for it.
//!
//! Only cards that were in front of the player go in: the own ones, those of a pack or to choose from, and those that the player drew openly.
//! `Seat` in `ahead/` is what thinking needs of it.

use crate::ahead::Seat;
use crate::ahead::seat::{is_draft, minus, plus};
use crate::data::PROJECTS;
use crate::def::*;
use crate::state::*;
use crate::words::{ids, join, numbers};

#[derive(Clone, PartialEq, Debug, Default)]
pub struct Recall {
    /// When the player was asked last.
    generation: u8,
    /// Of the draft then, both 0 outside of one.
    iteration: u8,
    round: u8,
    deck: u8,
    discards: u8,
    /// How often the discard pile had become the deck.
    shuffles: u8,
    /// Cards that the player held or could keep then, without the pack.
    own: CardSet,
    // As in `Seat`
    discarded: CardSet,
    passed: CardSet,
    fresh: CardSet,
    packs: [CardSet; PLAYERS],
}

impl Recall {
    /// Reads the words of `describe`. Anything else is an empty memory: that only makes a player a little weaker.
    pub fn parse(text: &str) -> Recall {
        let cards = |text: &str| numbers::<u8>(text).into_iter().filter(|&id| (id as usize) < PROJECTS).map(Card).collect::<CardSet>();
        let parts: Vec<&str> = text.split('|').collect();
        let &[times, own, discarded, passed, fresh, ref packs @ ..] = &parts[..] else { return Recall::default() };
        // Those of older saves don't count the shuffles
        let &[generation, iteration, round, deck, discards, ref shuffles @ ..] = &numbers::<u8>(times)[..] else { return Recall::default() };
        Recall {
            generation,
            iteration,
            round,
            deck,
            discards,
            shuffles: shuffles.first().copied().unwrap_or(0),
            own: cards(own),
            discarded: cards(discarded),
            passed: cards(passed),
            fresh: cards(fresh),
            packs: std::array::from_fn(|p| packs.get(p).map_or(CardSet::EMPTY, |pack| cards(pack))),
        }
    }

    pub fn describe(&self) -> String {
        let times = join([self.generation, self.iteration, self.round, self.deck, self.discards, self.shuffles], ",");
        let sets = [self.own, self.discarded, self.passed, self.fresh].into_iter().chain(self.packs);
        std::iter::once(times).chain(sets.map(|cards| ids(cards.iter()))).collect::<Vec<_>>().join("|")
    }

    /// Looks at the table when `p` is asked something. `waiting`: cards to choose or to pay for. `opened`: cards that the player has drawn
    /// since the last question and that went to the discard pile. `shuffles`: how often the discard pile has become the deck in this game.
    pub fn look(&mut self, g: &Game, p: P, waiting: CardSet, opened: CardSet, shuffles: u8) {
        let cards = |zone: Zone| g.cards(zone, p).collect::<CardSet>();
        let (drafted, pack) = (cards(Zone::Drafted), cards(Zone::Pack));
        let own = plus(plus(cards(Zone::Hand), drafted), waiting);
        let played = g.seats().fold(CardSet::EMPTY, |all, seat| plus(all, g.players[seat].played));
        let (deck, discards) = (g.draw_pile().len() as u8, g.discard_pile().len() as u8);

        let table = plus(plus(own, pack), played);
        let gone = minus(plus(self.own, opened), table);

        let (iteration, round) = if is_draft(g.phase) { (g.initial_draft, g.draft_round) } else { (0, 0) };
        if (self.generation, self.iteration) != (g.generation, iteration) || round == 0 {
            self.passed = plus(self.passed, self.fresh);
            (self.fresh, self.packs) = (CardSet::EMPTY, [CardSet::EMPTY; PLAYERS]);
        } else if round == self.round + 1 {
            self.packs[p] = minus(self.packs[p], drafted);
            let packs = &mut self.packs[..g.count()];
            if g.passes_up() { packs.rotate_right(1) } else { packs.rotate_left(1) }
        } else if round != self.round {
            self.packs = [CardSet::EMPTY; PLAYERS];
        }
        if round > 0 {
            self.packs[p] = pack;
            self.fresh = plus(self.fresh, pack);
        }

        let is_back = minus(self.discarded, table) != self.discarded;
        if shuffles != self.shuffles || deck > self.deck || discards < self.discards || is_back {
            // The discarded cards were shuffled. From now on these cards can be anywhere.
            (self.discarded, self.passed) = (CardSet::EMPTY, CardSet::EMPTY);
        } else {
            self.discarded = plus(self.discarded, gone);
        }

        let seen = plus(own, played);
        self.discarded = minus(self.discarded, plus(seen, pack));
        self.passed = minus(self.passed, plus(plus(seen, pack), self.discarded));
        self.fresh = minus(self.fresh, seen);
        (self.generation, self.iteration, self.round) = (g.generation, iteration, round);
        (self.deck, self.discards, self.shuffles, self.own) = (deck, discards, shuffles, own);
    }

    /// The memory for thinking ahead.
    pub fn seat(&self, g: &Game, p: P, banned: &CardSet) -> Seat {
        Seat { discarded: self.discarded, passed: self.passed, fresh: self.fresh, packs: self.packs, ..Seat::new(g, p, banned) }
    }
}
