//! The cards and corporations of Turmoil.

use super::various::trigger;
use super::*;
use crate::data::card::*;
use crate::jobs::{Act, Ask, Priority, Question, Reaction, Then};
use crate::rules::around;
use crate::turmoil::{NEUTRAL, SIDES};

pub const CARDS: &[Entry] = &[
    (
        BANNED_DELEGATE,
        Code {
            play: Some(|g, _, this| {
                let delegates = removable_delegates(g);
                let question = Question { ask: Ask::Delegate, spaces: delegates, reaction: Reaction::Go(Step::new(this, 0)), ..Question::NONE };
                Ok((delegates != 0).then_some(question))
            }),
            go: Some(|g, _, _, reply| {
                g.remove_delegate(Party::ALL[reply.tag as usize / SIDES], reply.tag % SIDES as u8)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // The city is declared
    (
        CULTURAL_METROPOLIS,
        Code {
            can_play: Some(|g, p, _, _| g.turmoil().is_some_and(|government| government.reserve[p] >= 2) && g.spaces_for(p, Place::City, None) != 0),
            play: Some(|g, p, _| {
                g.defer(p, Act::Delegates { count: 2 })?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        GMO_CONTRACT,
        Code {
            on_card_played: Some(|g, p, _, card| {
                let tags = &g.def(card).tags;
                let count = tags[tag::ANIMAL] + tags[tag::PLANT] + tags[tag::MICROBE];
                if count > 0 {
                    g.later(p, Priority::Default, Act::Stock { unit: MONEY as u8, count: 2 * count as i8 })?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A neutral delegate goes home and one of the player comes for it
    (
        RECRUITMENT,
        Code {
            can_play: Some(|g, p, _, _| g.turmoil().is_some_and(|government| government.reserve[p] > 0) && !with_replaceable(g).is_empty()),
            play: Some(|g, p, this| {
                g.later(p, Priority::Default, Act::Go(Step::new(this, 0)))?;
                Ok(None)
            }),
            go: Some(recruitment),
            ..Code::NONE
        },
    ),
    (
        RED_TOURISM_WAVE,
        Code {
            play: Some(|g, p, _| {
                let board = g.board();
                let beside = around(board, g.owned[p] & g.tiles) & (board.land | board.ocean) & !g.tiles;
                g.add_stock(p, MONEY, beside.count_ones() as i16);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        VOTE_OF_NO_CONFIDENCE,
        Code {
            can_play: Some(|g, p, _, _| g.turmoil().is_some_and(|government| government.reserve[p] > 0 && government.chairman == NEUTRAL)),
            play: Some(|g, p, _| {
                g.become_chairman(p)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // `Game::ocean_bonus` has its other effect
    (
        LAKEFRONT_RESORTS,
        Code {
            on_tile_placed: Some(|g, owner, _, by, space| {
                if space < OFF_MARS && g.oceans >> space & 1 == 1 {
                    g.later(owner, trigger(owner, by), Act::Production { unit: MONEY as u8, count: 1, then: Then::Nothing })?;
                }
                Ok(())
            }),
            ..Code::NONE
        },
    ),
    // `Game::finish_production` pays
    (PRISTAR, Code::NONE),
    (
        SEPTEM_TRIBUS,
        Code {
            act: Some(|g, p, _| {
                let parties = g.turmoil().map_or(0, |government| government.delegates.iter().filter(|sides| sides[p] > 0).count());
                g.add_stock(p, MONEY, 2 * parties as i16);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
];

/// One bit for each side with a delegate that isn't the leader, for `SIDES` bits in each party.
fn removable_delegates(g: &Game) -> Spaces {
    let Some(government) = g.turmoil() else { return 0 };
    let mut found = 0;
    for (party, (sides, &leader)) in government.delegates.iter().zip(&government.leaders).enumerate() {
        for (side, &count) in sides.iter().enumerate() {
            if count > (leader == side as u8) as u8 {
                found |= 1 << (party * SIDES + side);
            }
        }
    }
    found
}

/// Parties with a neutral delegate that isn't the leader.
fn with_replaceable(g: &Game) -> Vec<Party> {
    let Some(government) = g.turmoil() else { return Vec::new() };
    let is_replaceable = |party: Party| government.delegates[party as usize][NEUTRAL as usize] > (government.leaders[party as usize] == NEUTRAL) as u8;
    Party::ALL.into_iter().filter(|&party| is_replaceable(party)).collect()
}

/// Step 0: the player chooses a party. 1: it is chosen.
fn recruitment(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    if step.step == 1 {
        g.replace_delegate(Party::ALL[reply.tag as usize], NEUTRAL, p as u8)?;
        return Ok(None);
    }
    let parties = with_replaceable(g);
    if parties.is_empty() || g.turmoil().is_none_or(|government| government.reserve[p] == 0) {
        return Ok(None);
    }
    let question = Question::options(Reaction::Go(Step::new(step.card, 1)));
    Ok(Some(parties.iter().fold(question, |question, &party| question.option(party as u8))))
}
