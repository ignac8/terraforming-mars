//! Cards that take something from others, and production.

use super::*;
use crate::data::card::*;
use crate::jobs::{Act, On, Pick, Priority, Reaction, Then};
use crate::rules::Tags;

pub const CARDS: &[Entry] = &[
    // Production taken from somebody and gained
    (ASTEROID_MINING_CONSORTIUM, CONSORTIUM),
    (GREAT_ESCARPMENT_CONSORTIUM, CONSORTIUM),
    (ENERGY_TAPPING, TAPPING),
    (POWER_SUPPLY_CONSORTIUM, TAPPING),
    // Its own production is declared
    (
        HACKERS,
        Code {
            play: Some(|g, p, _| {
                g.defer(p, Act::Decrease { unit: MONEY as u8, count: 2, then: Then::Nothing })?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Resources taken from somebody. Nothing in this game protects steel, titanium or M€
    (HIRED_RAIDERS, LOSS),
    (SABOTAGE, LOSS),
    // An ocean, and then an attack on somebody next to it
    (
        FLOODING,
        Code {
            play: Some(|g, p, this| {
                g.defer(p, Act::Ocean { on: On::OCEAN, bonuses: true, then: Then::Go(Step::new(this, 0)) })?;
                Ok(None)
            }),
            go: Some(flooding),
            ..Code::NONE
        },
    ),
    (
        NITROGEN_RICH_ASTEROID,
        Code {
            play: Some(|g, p, _| {
                let plants = if g.tag_count(p, tag::PLANT, Tags::WithWild) < 3 { 1 } else { 4 };
                g.add_production(p, PLANTS, plants)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        TERRAFORMING_GANYMEDE,
        Code {
            // The card isn't on the table yet, so its own tag is the 1
            raises: Some(|g, p| Raises::rating(1 + g.tag_count(p, tag::JOVIAN, Tags::WithWild))),
            play: Some(|g, p, _| {
                g.raise_rating(p, 1 + g.tag_count(p, tag::JOVIAN, Tags::WithWild))?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
];

/// Anybody's production of a metal goes down a step, then the player's goes up.
const CONSORTIUM: Code = Code {
    play: Some(|g, p, this| {
        let unit = if this == ASTEROID_MINING_CONSORTIUM { TITANIUM } else { STEEL } as u8;
        g.defer(p, Act::Decrease { unit, count: 1, then: Then::Nothing })?;
        g.defer(p, Act::Production { unit, count: 1, then: Then::Nothing })?;
        Ok(None)
    }),
    ..Code::NONE
};

/// Anybody's energy production goes down a step and the player's goes up.
///
/// The player gains first if nobody has any.
const TAPPING: Code = Code { play: Some(tap_energy), go: Some(energy_tapped), ..Code::NONE };

/// The steps of `energy_tapped`: what is still to come.
const THEN_GAIN: u8 = 0;
const THEN_DECREASE: u8 = 1;

fn tap_energy(g: &mut Game, p: P, this: Card) -> Asks {
    let unit = ENERGY as u8;
    if g.seats().all(|other| g.players[other].production[ENERGY] == 0) {
        g.defer(p, Act::Production { unit, count: 1, then: Then::Go(Step::new(this, THEN_DECREASE)) })?;
    } else {
        g.defer(p, Act::Decrease { unit, count: 1, then: Then::Go(Step::new(this, THEN_GAIN)) })?;
    }
    Ok(None)
}

fn energy_tapped(g: &mut Game, p: P, step: Step, _: &Reply) -> Asks {
    let unit = ENERGY as u8;
    let next = match step.step {
        THEN_GAIN => Act::Production { unit, count: 1, then: Then::Nothing },
        _ => Act::Decrease { unit, count: 1, then: Then::Nothing },
    };
    g.defer(p, next)?;
    Ok(None)
}

/// An option for each resource of each opponent that the card can take from, and one to leave them alone.
const LOSS: Code = Code { play: Some(choose_loss), go: Some(lose), ..Code::NONE };

/// The tag of an option is the victim times this plus the resource.
const UNITS: u8 = 6;
const NO_LOSS: u8 = 100;

/// What Hired Raiders steals or Sabotage removes: the resource and how much of it, in the order of the options.
fn losses(card: Card) -> &'static [(usize, i16)] {
    if card == HIRED_RAIDERS { &[(STEEL, 2), (MONEY, 3)] } else { &[(TITANIUM, 3), (STEEL, 4), (MONEY, 7)] }
}

fn choose_loss(g: &mut Game, p: P, this: Card) -> Asks {
    let mut question = Question::options(Reaction::Go(Step::new(this, 0)));
    for victim in g.others(p) {
        for &(unit, _) in losses(this) {
            if g.players[victim].stock[unit] > 0 {
                question = question.option(victim as u8 * UNITS + unit as u8);
            }
        }
    }
    Ok((question.choices_count > 0).then(|| question.option(NO_LOSS)))
}

fn lose(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    if reply.tag != NO_LOSS {
        let (victim, unit) = ((reply.tag / UNITS) as P, (reply.tag % UNITS) as usize);
        let &(_, count) = losses(step.card).iter().find(|loss| loss.0 == unit).ok_or(Refused::Broken("no such loss"))?;
        g.attack(victim, unit, count, (step.card == HIRED_RAIDERS).then_some(p));
    }
    Ok(None)
}

const REMOVE_MONEY: u8 = 0;
const KEEP_MONEY: u8 = 1;

/// Step 0: the ocean is placed, or there was none left. 1: the question about its neighbours is answered.
fn flooding(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    if step.step == 1 {
        if reply.tag == REMOVE_MONEY {
            g.attack(reply.player as P, MONEY, 4, None);
        }
    } else if reply.space != Reply::NONE.space {
        let beside = g.tiles & g.board().next[reply.space as usize];
        let neighbours = g.others(p).filter(|&other| g.owned[other] & beside != 0).fold(0, |sum, other| sum | 1 << other);
        if neighbours != 0 {
            let question = Question { players: neighbours, ..Question::options(Reaction::Go(Step::new(step.card, 1))) };
            // Before the opponents' cards react to the ocean
            g.ask_later(p, Priority::BeforeOpponentTrigger, question.option_with(REMOVE_MONEY, Pick::Player).option(KEEP_MONEY))?;
        }
    }
    Ok(None)
}
