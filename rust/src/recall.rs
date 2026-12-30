//! What a seat remembers of the cards from one question to the next, in words that the site keeps for it.
//!
//! Only cards that were in front of the player go in: the own ones, those of a pack or to choose from, and those that the player drew openly.
//! `Seat` in `ahead/` is what thinking needs of it.

use crate::ahead::seat::{is_draft, minus, plus};
use crate::ahead::{Seat, Taken};
use crate::data::card::LAW_SUIT;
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
    deck: u16,
    discards: u16,
    /// How often the discard pile had become the deck.
    shuffles: u16,
    /// Cards that the player held or could keep then, without the pack.
    own: CardSet,
    // As in `Seat`
    discarded: CardSet,
    passed: CardSet,
    fresh: CardSet,
    packs: [CardSet; PLAYERS],
    /// What others took in drafts. How many of the cards they bought comes with `Heard`.
    taken: Vec<Taken>,
    /// What the other of two players has taken in the draft that goes on.
    picks: CardSet,
    /// `Heard::thrown` then.
    thrown: [u8; PLAYERS],
}

/// What everybody at the table hears of the cards of others, for each player.
#[derive(Clone, Copy, PartialEq, Debug, Default)]
pub struct Heard {
    /// Cards bought after the draft of this generation, if that is over.
    pub bought: [Option<u8>; PLAYERS],
    /// Cards discarded from the hand in this game.
    pub thrown: [u8; PLAYERS],
}

/// Cards that left the hand of a player for the table. Robots host some, and Law Suit lies with the one who was sued.
fn laid_down(g: &Game, p: P) -> CardSet {
    let cards = g.players[p].played;
    if !g.has_promo() {
        return cards;
    }
    let law_suit = g.seats().any(|seat| g.has(seat, LAW_SUIT)).then_some(LAW_SUIT);
    plus(cards, g.cards(Zone::Hosted, p).chain(law_suit).collect())
}

impl Recall {
    /// Reads the words of `describe`. Anything else is an empty memory: that only makes a player a little weaker.
    pub fn parse(text: &str) -> Recall {
        let cards = |text: &str| numbers::<u16>(text).into_iter().map(Card).filter(|card| card.is_project()).collect::<CardSet>();
        let parts: Vec<&str> = text.split('|').collect();
        let &[times, own, discarded, passed, fresh, ref others @ ..] = &parts[..] else { return Recall::default() };
        // Those of older saves don't count the shuffles
        let &[generation, iteration, round, deck, discards, ref shuffles @ ..] = &numbers::<u16>(times)[..] else { return Recall::default() };
        let thrown: Vec<u8> = others.get(PLAYERS + 1).map_or(Vec::new(), |thrown| numbers(thrown));
        Recall {
            generation: generation as u8,
            iteration: iteration as u8,
            round: round as u8,
            deck,
            discards,
            shuffles: shuffles.first().copied().unwrap_or(0),
            own: cards(own),
            discarded: cards(discarded),
            passed: cards(passed),
            fresh: cards(fresh),
            packs: std::array::from_fn(|p| others.get(p).map_or(CardSet::EMPTY, |pack| cards(pack))),
            picks: others.get(PLAYERS).map_or(CardSet::EMPTY, |picks| cards(picks)),
            thrown: std::array::from_fn(|p| thrown.get(p).copied().unwrap_or(0)),
            taken: others.iter().skip(PLAYERS + 2).filter_map(|text| Taken::parse(text)).collect(),
        }
    }

    pub fn describe(&self) -> String {
        let times = join([self.generation as u16, self.iteration as u16, self.round as u16, self.deck, self.discards, self.shuffles], ",");
        let sets = [self.own, self.discarded, self.passed, self.fresh].into_iter().chain(self.packs).chain([self.picks]);
        let thrown = join(self.thrown, ",");
        std::iter::once(times)
            .chain(sets.map(|cards| ids(cards.iter())))
            .chain([thrown])
            .chain(self.taken.iter().map(Taken::describe))
            .collect::<Vec<_>>()
            .join("|")
    }

    /// Looks at the table when `p` is asked something. `waiting`: cards to choose or to pay for. `opened`: cards that the player has drawn
    /// since the last question and that went to the discard pile. `shuffles`: how often the discard pile has become the deck in this game.
    pub fn look(&mut self, g: &Game, p: P, waiting: CardSet, opened: CardSet, shuffles: u16, heard: &Heard) {
        // Nobody remembers preludes: they are played before anything else
        let cards = |zone: Zone| g.cards(zone, p).filter(|card| card.is_project()).collect::<CardSet>();
        let (drafted, pack) = (cards(Zone::Drafted), cards(Zone::Pack));
        let own = plus(plus(cards(Zone::Hand), drafted), waiting.iter().filter(|card| card.is_project()).collect());
        let played = g.seats().fold(g.hosted(), |all, seat| plus(all, g.players[seat].played));
        let (deck, discards) = (g.draw_pile().len() as u16, g.discard_pile().len() as u16);

        let table = plus(plus(own, pack), played);
        let gone = minus(plus(self.own, opened), table);
        let is_back = minus(self.discarded, table) != self.discarded;
        let shuffled = shuffles != self.shuffles || deck > self.deck || discards < self.discards || is_back;
        if shuffled {
            // The discarded cards were shuffled. From now on these cards can be anywhere.
            (self.discarded, self.passed) = (CardSet::EMPTY, CardSet::EMPTY);
        } else {
            self.discarded = plus(self.discarded, gone);
        }

        let (iteration, round) = if is_draft(g.phase) { (g.initial_draft, g.draft_round) } else { (0, 0) };
        if self.round > 0 && (self.generation, self.iteration) != (g.generation, iteration) {
            self.draft_ends(g, p, iteration, plus(table, self.discarded), waiting.len().max(drafted.len()) as u8);
        }
        if (self.generation, self.iteration) != (g.generation, iteration) || round == 0 {
            self.passed = plus(self.passed, self.fresh);
            (self.fresh, self.packs) = (CardSet::EMPTY, [CardSet::EMPTY; PLAYERS]);
            if shuffled {
                self.passed = CardSet::EMPTY;
            }
        } else if round == self.round + 1 {
            self.packs[p] = minus(self.packs[p], drafted);
            let packs = &mut self.packs[..g.count()];
            if g.passes_up() {
                packs.rotate_right(1)
            } else {
                packs.rotate_left(1)
            }
            if g.count() == 2 {
                self.picks = plus(self.picks, minus(self.packs[p], pack));
            }
        } else if round != self.round {
            self.packs = [CardSet::EMPTY; PLAYERS];
        }
        if round > 0 {
            self.packs[p] = pack;
            self.fresh = plus(self.fresh, pack);
        }

        let seen = plus(own, played);
        self.discarded = minus(self.discarded, plus(seen, pack));
        self.passed = minus(self.passed, plus(plus(seen, pack), self.discarded));
        self.fresh = minus(self.fresh, seen);
        let open = plus(plus(seen, pack), self.discarded);
        for taken in &mut self.taken {
            if let Some(count) = heard.bought[taken.by] {
                taken.bought(count);
            }
            if heard.thrown[taken.by] > self.thrown[taken.by] {
                taken.lost();
            }
            taken.saw(open, laid_down(g, taken.by));
        }
        // After a shuffle everybody can draw the cards that were thrown away, also who threw them away. Without word of a purchase nothing is known
        let is_choosing = g.phase == Phase::Research;
        self.taken.retain(|taken| {
            let is_known = if taken.held.is_none() { is_choosing } else { !shuffled || !taken.sure().is_empty() };
            is_known && !taken.cards.is_empty()
        });
        self.thrown = heard.thrown;
        (self.generation, self.iteration, self.round) = (g.generation, iteration, round);
        (self.deck, self.discards, self.shuffles, self.own) = (deck, discards, shuffles, own);
    }

    /// A draft is over that went on when the player was asked last. `known`: cards that lie open or that the player has. `count`: how many each has taken.
    fn draft_ends(&mut self, g: &Game, p: P, iteration: u8, known: CardSet, count: u8) {
        // The last card of a pack goes to the next player without a choice
        let last = minus(self.packs[p], known);
        if g.count() == 2 {
            self.picks = plus(self.picks, minus(self.fresh, known));
        }
        // The first cards can come in two drafts that are bought together
        if iteration > 0 {
            return;
        }
        if g.count() == 2 {
            self.taken.push(Taken::new(g.after(p), std::mem::take(&mut self.picks), count));
        } else if last.len() == 1 {
            let mut draft = *g;
            draft.phase = if self.generation == 1 { Phase::InitialDrafting } else { Phase::Drafting };
            (draft.generation, draft.initial_draft) = (self.generation, self.iteration);
            self.taken.push(Taken::new(if draft.passes_up() { g.after(p) } else { g.before(p) }, last, count));
        }
    }

    /// The memory for thinking ahead.
    pub fn seat(&self, g: &Game, p: P, banned: &CardSet) -> Seat {
        Seat { discarded: self.discarded, passed: self.passed, fresh: self.fresh, packs: self.packs, taken: self.taken.clone(), ..Seat::new(g, p, banned) }
    }
}
