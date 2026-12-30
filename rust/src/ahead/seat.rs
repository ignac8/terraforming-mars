//! What a player remembers of the cards.

use super::Taken;
use crate::data::card::{BOARD_OF_DIRECTORS, LAW_SUIT};
use crate::def::*;
use crate::jobs::*;
use crate::state::*;

/// What a player remembers of the cards. Everything else that the seat knows lies open on the table. With empty sets the player only
/// guesses a little worse.
#[derive(Clone, PartialEq, Debug)]
pub struct Seat {
    pub p: P,
    /// Printed corporations that these games have.
    pub corporations: CardSet,
    /// Cards that the player has seen going to the discard pile.
    pub discarded: CardSet,
    /// Cards of earlier drafts that the player has passed on. They are in a hand or were discarded unseen.
    pub passed: CardSet,
    /// The same of this draft. Other players have picked them, or they are in `packs`.
    pub fresh: CardSet,
    /// What the pack in front of each player held when this player passed it on.
    pub packs: [CardSet; PLAYERS],
    /// What others took in the drafts of this game, as far as something is left to know about it.
    pub taken: Vec<Taken>,
}

pub(super) fn cards_of(g: &Game, zone: Zone, p: P) -> CardSet {
    g.cards(zone, p).collect()
}

pub(crate) fn minus(a: CardSet, b: CardSet) -> CardSet {
    CardSet(std::array::from_fn(|i| a.0[i] & !b.0[i]))
}

pub(crate) fn plus(a: CardSet, b: CardSet) -> CardSet {
    CardSet(std::array::from_fn(|i| a.0[i] | b.0[i]))
}

pub(super) fn both(a: CardSet, b: CardSet) -> CardSet {
    CardSet(std::array::from_fn(|i| a.0[i] & b.0[i]))
}

pub(crate) fn is_draft(phase: Phase) -> bool {
    matches!(phase, Phase::Drafting | Phase::InitialDrafting)
}

/// The player that each question belongs to, for those that wait.
pub(super) fn owners(g: &Game) -> [Option<P>; QUESTIONS] {
    let mut owners = [None; QUESTIONS];
    for p in g.seats() {
        if let Waiting::Question(place) = g.waiting[p] {
            owners[place as usize] = Some(p);
        }
    }
    for job in &g.jobs[..g.jobs_count as usize] {
        if let Act::Ask(place) = job.act {
            owners[place as usize] = Some(job.player as P);
        }
    }
    owners
}

pub(crate) fn drawn_in(reaction: &mut Reaction) -> Option<&mut Drawn> {
    match reaction {
        Reaction::Choose(drawn, _) | Reaction::Research(drawn) | Reaction::Prelude(drawn, false) | Reaction::Merge(drawn) => Some(drawn),
        Reaction::Pay(Then::Keep(drawn, _)) => Some(drawn),
        _ => None,
    }
}

pub(super) fn drawn_for(act: &mut Act) -> Option<&mut Drawn> {
    match act {
        Act::Choose { drawn, .. } => Some(drawn),
        Act::Pay { then: Then::Keep(drawn, _), .. } => Some(drawn),
        _ => None,
    }
}

/// The prelude that Board of Directors has drawn and that isn't bought yet.
fn drawn_by_directors(step: &Step) -> Option<Card> {
    (step.card == BOARD_OF_DIRECTORS).then_some(Card(step.data))
}

/// All cards that somebody has to choose from or to pay for, with that player.
pub(crate) fn drawn_cards(g: &Game) -> Vec<(P, Card)> {
    let mut found = Vec::new();
    let owners = owners(g);
    for place in bits(g.questions_taken) {
        let mut question = g.questions[place as usize];
        if let (Some(owner), Some(drawn)) = (owners[place as usize], drawn_in(&mut question.reaction)) {
            found.extend(drawn.iter().map(|card| (owner, card)));
        }
        if let (Some(owner), Reaction::Go(step) | Reaction::Pay(Then::Go(step))) = (owners[place as usize], question.reaction) {
            found.extend(drawn_by_directors(&step).map(|card| (owner, card)));
        }
        // Until the player has chosen whom to sue, the card is nowhere else
        if let (Some(owner), Reaction::Go(Step { card: LAW_SUIT, .. })) = (owners[place as usize], question.reaction) {
            found.push((owner, LAW_SUIT));
        }
    }
    for job in &g.jobs[..g.jobs_count as usize] {
        if let Some(drawn) = drawn_for(&mut job.act.clone()) {
            found.extend(drawn.iter().map(|card| (job.player as P, card)));
        }
        if let Act::Pay { then: Then::Go(step), .. } = job.act {
            found.extend(drawn_by_directors(&step).map(|card| (job.player as P, card)));
        }
    }
    found.extend(g.seats().flat_map(|p| g.cards(Zone::Drawn, p).map(move |card| (p, card))));
    found
}

impl Seat {
    /// The seat at the start of a game. `banned` are the cards and corporations that these games don't have.
    pub fn new(g: &Game, p: P, banned: &CardSet) -> Seat {
        let corporations = g.setup.printed_corporations().filter(|&card| !banned.has(card)).collect();
        let mut seat = Seat {
            p,
            corporations,
            discarded: CardSet::EMPTY,
            passed: CardSet::EMPTY,
            fresh: CardSet::EMPTY,
            packs: [CardSet::EMPTY; PLAYERS],
            taken: Vec::new(),
        };
        seat.packs[p] = cards_of(g, Zone::Pack, p);
        seat.fresh = seat.packs[p];
        seat
    }

    /// for testing: whether all that the player remembers is true.
    pub fn is_right(&self, g: &Game) -> bool {
        let deck: CardSet = g.draw_pile().iter().copied().collect();
        let discards = g.discard_pile().iter().copied().collect();
        let packs = g.others(self.p).filter(|&other| !self.packs[other].is_empty());
        self.discarded.is_within(&discards)
            && both(plus(self.passed, self.fresh), deck).is_empty()
            && packs.into_iter().all(|other| cards_of(g, Zone::Pack, other).is_within(&self.packs[other]))
            && self.taken.iter().all(|taken| {
                let hand = cards_of(g, Zone::Hand, taken.by);
                taken.sure().is_within(&hand) && both(taken.never(), hand).is_empty()
            })
    }
}
