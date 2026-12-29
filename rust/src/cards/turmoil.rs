//! The cards and corporations of Turmoil, and those of Prelude 2 that only games with Turmoil have.

use super::various::trigger;
use super::*;
use crate::data::card::*;
use crate::jobs::{Act, Ask, On, Priority, Question, Reaction, Then};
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
    // Prelude 2: a city, and what is printed there three times
    (
        FRONTIER_TOWN,
        Code {
            can_play: Some(|g, p, _, budget| g.players[p].production[ENERGY] > 0 && frontier_spaces(g, p, budget.cost) != 0),
            play: Some(|g, p, this| {
                g.defer(p, Act::City { on: On::these(frontier_spaces(g, p, 0)), bonuses: true, then: Then::Go(Step::new(this, 0)) })?;
                Ok(None)
            }),
            go: Some(|g, p, _, reply| {
                g.later(p, Priority::Lose, Act::Production { unit: ENERGY as u8, count: -1, then: Then::Nothing })?;
                if reply.space != Reply::NONE.space {
                    g.gain_space(p, reply.space)?;
                    g.gain_space(p, reply.space)?;
                }
                Ok(None)
            }),
            production_box: Some(|_, _, _| [0, 0, 0, 0, -1, 0]),
            ..Code::NONE
        },
    ),
    // The player passes with it. The production is declared.
    (
        RED_APPEASEMENT,
        Code {
            can_play: Some(|g, _, _, _| g.passed == 0),
            play: Some(|g, p, _| {
                g.passed |= 1 << p;
                g.players[p].last_played = Card::NONE;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Plants of somebody who has enough of them
    (
        SPECIAL_PERMIT,
        Code {
            can_play: Some(|g, p, _, _| plant_owners(g, p).next().is_some()),
            play: Some(|g, p, this| {
                g.later(p, Priority::AttackOpponent, Act::Go(Step::new(this, 0)))?;
                Ok(None)
            }),
            go: Some(|g, p, step, reply| {
                if step.step == 1 {
                    g.attack(p, reply.tag as P, PLANTS, STOLEN_PLANTS, true);
                    return Ok(None);
                }
                let question = Question::options(Reaction::Go(Step::new(step.card, 1)));
                let question = plant_owners(g, p).fold(question, |question, owner| question.option(owner as u8));
                Ok((question.choices_count > 0).then_some(question))
            }),
            ..Code::NONE
        },
    ),
    // One of three preludes
    (WG_PROJECT, Code { can_play: Some(|g, _, _, _| g.preludes_left() >= 3), play: Some(|g, _, _| g.offer_preludes(3)), ..Code::NONE }),
    // `Game::greet_leader` has its effect
    (CORRIDORS_OF_POWER, Code::NONE),
    // A card with a party among its requirements
    (
        HIGH_CIRCLES,
        Code {
            play: Some(|g, p, _| {
                let asks_for_party = |g: &Game, card: Card| g.def(card).requirements.iter().any(|r| matches!(r.kind, Needs::Party(_)));
                g.draw_where(1, asks_for_party, |g, card| g.put(Zone::Hand, p, card));
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
];

/// Where Frontier Town can go. The player pays three times for what costs something there, but not with steel. `price`: what the card itself costs.
fn frontier_spaces(g: &Game, p: P, price: i16) -> Spaces {
    let spaces = g.spaces_for(p, Place::City, None) & !g.too_many_delegates(p, 3);
    g.payable(p, spaces, Some(&Budget { cost: price, ..Budget::default() }), 3)
}

const STOLEN_PLANTS: i16 = 4;

fn plant_owners(g: &Game, p: P) -> impl Iterator<Item = P> + '_ {
    g.others(p).filter(|&other| g.players[other].stock[PLANTS] >= STOLEN_PLANTS && !g.is_protected(other, PLANTS))
}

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
