//! Cards that react to tags and cards, and corporations.
//!
//! `onNonCardTagAdded` needs an expansion that isn't here.

use super::*;
use crate::data::STANDARD_PROJECTS;
use crate::data::card::*;
use crate::jobs::{Act, Priority, Reaction};

pub const CARDS: &[Entry] = &[
    (
        DECOMPOSERS,
        Code {
            play: Some(|g, p, this| {
                if follows_ecology_experts(g, p) {
                    g.add_to_card(p, this, 2)?;
                }
                Ok(None)
            }),
            on_card_played: Some(|g, p, this, card| {
                g.add_to_card(p, this, living_tags(g, card))?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (VIRAL_ENHANCERS, Code { on_card_played: Some(viral_enhancers), go: Some(viral_choice), ..Code::NONE }),
    // The plants are taken directly, so they can go below zero until a reaction brings them back
    (
        MOSS,
        Code {
            can_play: Some(|g, p, _, _| g.players[p].stock[PLANTS] >= 1 || g.has(p, VIRAL_ENHANCERS) || g.has(p, MANUTECH_TOURNAMENT)),
            play: Some(|g, p, _| {
                g.players[p].stock[PLANTS] -= 1;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        NITROPHILIC_MOSS,
        Code {
            can_play: Some(|g, p, _, _| {
                let plants = g.players[p].stock[PLANTS];
                plants >= 2 || g.has(p, MANUTECH_TOURNAMENT) || plants >= 1 && g.has(p, VIRAL_ENHANCERS)
            }),
            play: Some(|g, p, _| {
                g.players[p].stock[PLANTS] -= 2;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (CREDICOR, CREDICOR_EFFECT),
    (CREDICOR_TOURNAMENT, CREDICOR_EFFECT),
    (INTERPLANETARY_CINEMATICS, CINEMATICS_EFFECT),
    (INTERPLANETARY_CINEMATICS_TOURNAMENT, CINEMATICS_EFFECT),
    (ECOTEC, ECOTEC_EFFECT),
    (ECOTEC_TOURNAMENT, ECOTEC_EFFECT),
    (SAGITTA_FRONTIER_SERVICES, SAGITTA_EFFECT),
    (SAGITTA_FRONTIER_SERVICES_TOURNAMENT, SAGITTA_EFFECT),
    (
        RECYCLON_TOURNAMENT,
        Code {
            on_card_played: Some(|g, p, this, card| {
                for _ in 0..g.def(card).tags[tag::BUILDING] {
                    g.defer(p, Act::Go(Step::new(this, 0)))?;
                }
                Ok(None)
            }),
            go: Some(remove_or_add_microbes),
            ..Code::NONE
        },
    ),
];

/// The animal, plant and microbe tags of a card.
fn living_tags(g: &Game, card: Card) -> u8 {
    let tags = &g.def(card).tags;
    tags[tag::ANIMAL] + tags[tag::PLANT] + tags[tag::MICROBE]
}

/// Gives a plant for each animal, plant and microbe tag, or a choice for a card that collects animals or microbes.
fn viral_enhancers(g: &mut Game, p: P, this: Card, card: Card) -> Asks {
    let count = living_tags(g, card);
    if !matches!(g.def(card).store, Some(Store::Animal | Store::Microbe)) {
        g.add_stock(p, PLANTS, count as i16);
        return Ok(None);
    }
    for _ in 0..count {
        g.defer(p, Act::Go(Step::with(this, 0, card.0)))?;
    }
    Ok(None)
}

/// Step 0: its turn comes. 1: a resource on the card (0) or a plant (1) is chosen. `data` is the played card.
fn viral_choice(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    if step.step == 0 {
        return Ok(Some(Question::options(Reaction::Go(Step::with(step.card, 1, step.data))).option(0).option(1)));
    }
    match reply.tag {
        0 => g.add_to_card(p, Card(step.data), 1)?,
        _ => g.add_stock(p, PLANTS, 1),
    }
    Ok(None)
}

const CREDICOR_EFFECT: Code = Code {
    on_card_played: Some(|g, p, _, card| {
        let def = g.def(card);
        if card.is_project() {
            // The game waits with every project card, also with a cheap one that gives nothing
            g.later(p, Priority::Default, Act::Stock { unit: MONEY as u8, count: if def.cost >= 20 { 4 } else { 0 } })?;
        }
        Ok(None)
    }),
    on_standard_project: Some(|g, p, _, project| {
        if STANDARD_PROJECTS.iter().any(|&(other, cost)| other == project && cost >= 20) {
            g.add_stock(p, MONEY, 4);
        }
        Ok(())
    }),
    ..Code::NONE
};

const CINEMATICS_EFFECT: Code = Code {
    on_card_played: Some(|g, p, _, card| {
        if g.def(card).kind == Kind::Event {
            g.later(p, Priority::Default, Act::Stock { unit: MONEY as u8, count: 2 })?;
        }
        Ok(None)
    }),
    ..Code::NONE
};

const SAGITTA_EFFECT: Code = Code {
    // Draws a card that has no tag and isn't an event
    play: Some(|g, p, _| {
        let without_tags = |g: &Game, card| g.def(card).kind != Kind::Event && g.def(card).tags.iter().all(|&count| count == 0);
        g.draw_where(1, without_tags, |g, card| g.put(Zone::Hand, p, card));
        Ok(None)
    }),
    on_card_played: Some(sagitta),
    ..Code::NONE
};

/// Gives M€ for a card with at most one tag, also for the printed corporation itself.
///
/// An event counts as a tag, a wild tag doesn't.
fn sagitta(g: &mut Game, p: P, _: Card, card: Card) -> Asks {
    if card == SAGITTA_FRONTIER_SERVICES_TOURNAMENT {
        return Ok(None);
    }
    let def = g.def(card);
    let printed: u8 = def.tags.iter().sum::<u8>() - def.tags[tag::WILD];
    let count = match printed + (def.kind == Kind::Event) as u8 {
        0 => 4,
        1 => 1,
        _ => return Ok(None),
    };
    g.defer(p, Act::Stock { unit: MONEY as u8, count })?;
    Ok(None)
}

/// Step 0: its turn comes. 1: removing 2 microbes (0) or adding one (1) is chosen.
pub(super) fn remove_or_add_microbes(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    if step.step == 0 && g.stored(p, step.card) >= 2 {
        return Ok(Some(Question::options(Reaction::Go(Step::new(step.card, 1))).option(0).option(1)));
    }
    if step.step == 1 && reply.tag == 0 {
        g.remove_from_card(p, step.card, 2);
        g.add_production(p, PLANTS, 1)?;
    } else {
        g.add_to_card(p, step.card, 1)?;
    }
    Ok(None)
}

const ECOTEC_EFFECT: Code = Code {
    on_card_played: Some(ecotec),
    go: Some(|g, p, _, reply| {
        match reply.tag {
            ECOTEC_MICROBE => g.add_to_card(p, reply.card, 1)?,
            _ => g.add_stock(p, PLANTS, 1),
        }
        Ok(None)
    }),
    ..Code::NONE
};

const ECOTEC_MICROBE: u8 = 0;
const ECOTEC_PLANT: u8 = 1;

/// Gives a plant or a microbe for each animal, plant and microbe tag, only plants without a card for microbes.
///
/// The cards to choose from are those of the moment when the card is played.
fn ecotec(g: &mut Game, p: P, this: Card, card: Card) -> Asks {
    let count = living_tags(g, card);
    let cards = g.cards_to_add(p, Some(Store::Microbe), 0);
    if cards.is_empty() {
        g.add_stock(p, PLANTS, count as i16);
        return Ok(None);
    }
    for _ in 0..count {
        let question = Question::options(Reaction::Go(Step::new(this, 0))).option_card(g, ECOTEC_MICROBE, Store::Microbe, cards).option(ECOTEC_PLANT);
        g.ask_later(p, Priority::Default, question)?;
    }
    Ok(None)
}
