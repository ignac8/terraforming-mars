//! Actions and choices.

use super::*;
use crate::data::card::*;
use crate::jobs::{Act, Pick, Priority, Reaction, Then};

pub const CARDS: &[Entry] = &[
    // A plant, or microbes on another card
    (
        EXTREME_COLD_FUNGUS,
        Code {
            act: Some(|g, p, this| {
                let microbes = g.cards_to_add(p, Some(Store::Microbe), 0);
                if microbes.is_empty() {
                    g.add_stock(p, PLANTS, 1);
                    return Ok(None);
                }
                let question = Question::options(Reaction::Go(Step::new(this, 0))).option_card(g, ON_A_CARD, Store::Microbe, microbes);
                Ok(Some(question.option(FOR_THE_PLAYER)))
            }),
            go: Some(|g, p, _, reply| {
                match reply.tag {
                    ON_A_CARD => g.add_to_card(p, reply.card, 2)?,
                    _ => g.add_stock(p, PLANTS, 1),
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Plants or animals. The heat is taken like the reserved heat of every card, but floaters of Stormcraft can pay for it: step 1 comes after that.
    (
        LOCAL_HEAT_TRAPPING,
        Code {
            // The game takes a whole floater of Stormcraft for a price of 1 M€ if there is nothing else, although it is worth 2 heat
            can_play: Some(|g, p, _, budget| {
                let stock = &g.players[p].stock;
                stock[MONEY] > 0 || stock[HEAT] > 0 || budget.cost != 1 || 2 * (g.floaters_for_heat(p) - 1) >= budget.reserved[HEAT]
            }),
            play: Some(|g, p, this| {
                if g.floaters_for_heat(p) == 0 {
                    return plants_or_animals(g, p, this, 4);
                }
                g.spend_heat(p, g.def(this).reserved_heat as i16, Then::Go(Step::new(this, 1)))?;
                Ok(None)
            }),
            go: Some(|g, p, step, reply| {
                if step.step == 1 {
                    return plants_or_animals(g, p, step.card, 4);
                }
                match reply.tag {
                    ON_A_CARD => g.add_to_card(p, reply.card, 2)?,
                    _ => g.add_stock(p, PLANTS, 4),
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Plants or animals, besides what is declared
    (
        LARGE_CONVOY,
        Code {
            play: Some(|g, p, this| plants_or_animals(g, p, this, 5)),
            go: Some(|g, p, _, reply| {
                match reply.tag {
                    ON_A_CARD => g.add_to_card(p, reply.card, 4)?,
                    _ => g.add_stock(p, PLANTS, 5),
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // An amount of energy for money, and the changed copy gives 1 more
    (
        POWER_INFRASTRUCTURE,
        Code {
            can_act: Some(|g, p, _| g.players[p].stock[ENERGY] > 0),
            act: Some(|g, p, this| Ok(Some(Question::amount(1, g.players[p].stock[ENERGY], Reaction::Go(Step::new(this, 0)))))),
            go: Some(|g, p, step, reply| {
                let more = if g.is_changed(step.card) { 1 } else { 0 };
                g.add_stock(p, ENERGY, -(reply.amount as i16));
                g.add_stock(p, MONEY, reply.amount as i16 + more);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // The action is declared. The game also asks whether nothing can be paid, which matters with Reds.
    (
        WATER_SPLITTING_PLANT,
        Code { can_act: Some(|g, p, _| g.can_afford(p, &Budget { reds: g.reds_cost(p, &Raises::one(Parameter::Oxygen)), ..Budget::default() })), ..Code::NONE },
    ),
    // A card for a card after each science tag, when its turn comes
    (
        MARS_UNIVERSITY,
        Code {
            on_card_played: Some(|g, p, this, card| {
                for _ in 0..g.def(card).tags[tag::SCIENCE] {
                    g.later(p, Priority::DiscardAndDraw, Act::Go(Step::new(this, 0)))?;
                }
                Ok(None)
            }),
            go: Some(mars_university),
            ..Code::NONE
        },
    ),
    // Money for events, later
    (
        MEDIA_GROUP,
        Code {
            on_card_played: Some(|g, p, this, card| {
                if g.def(card).kind == Kind::Event {
                    let count = if g.is_changed(this) { 2 } else { 3 };
                    g.defer(p, Act::Stock { unit: MONEY as u8, count })?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Money and heat for space events, at once
    (
        OPTIMAL_AEROBRAKING,
        Code {
            on_card_played: Some(|g, p, this, card| {
                if is_space_event(g, card) {
                    g.add_stock(p, MONEY, if g.is_changed(this) { 2 } else { 3 });
                    g.add_stock(p, HEAT, 3);
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Energy production without energy, or a building card for money
    (FACTORUM_TOURNAMENT, FACTORUM_EFFECT),
    (PALLADIN_SHIPPING, PALLADIN_EFFECT),
    (PALLADIN_SHIPPING_TOURNAMENT, PALLADIN_EFFECT),
];

/// Titanium for space events. The action is declared, and so is the wild tag of the tournament corporation.
const PALLADIN_EFFECT: Code = Code {
    on_card_played: Some(|g, p, _, card| {
        if is_space_event(g, card) {
            g.add_stock(p, TITANIUM, 1);
        }
        Ok(None)
    }),
    ..Code::NONE
};

/// Tags of the options that give something to the player or to a card.
const FOR_THE_PLAYER: u8 = 0;
const ON_A_CARD: u8 = 1;

fn is_space_event(g: &Game, card: Card) -> bool {
    let def = g.def(card);
    def.kind == Kind::Event && def.has(tag::SPACE)
}

/// Gains the plants if no card collects animals, and asks which of the two if one does.
fn plants_or_animals(g: &mut Game, p: P, this: Card, plants: i16) -> Asks {
    let animals = g.cards_to_add(p, Some(Store::Animal), 0);
    if animals.is_empty() {
        g.add_stock(p, PLANTS, plants);
        return Ok(None);
    }
    let question = Question::options(Reaction::Go(Step::new(this, 0))).option(FOR_THE_PLAYER);
    Ok(Some(question.option_card(g, ON_A_CARD, Store::Animal, animals)))
}

/// Step 0: its turn comes. 1: a card to discard (tag 0) or nothing (1) is chosen.
fn mars_university(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    if step.step == 0 {
        let hand: CardSet = g.cards(Zone::Hand, p).collect();
        if hand.is_empty() {
            return Ok(None);
        }
        let question = Question { cards: hand, ..Question::options(Reaction::Go(Step::new(step.card, 1))) };
        return Ok(Some(question.option_with(0, Pick::Card).option(1)));
    }
    if reply.tag == 0 {
        g.take(Zone::Hand, p, reply.card);
        g.discard(reply.card);
        g.draw_cards(p, 1);
    }
    Ok(None)
}

pub(super) const FACTORUM_EFFECT: Code =
    Code { can_act: Some(|g, p, _| g.players[p].stock[ENERGY] == 0 || g.can_pay(p, 3)), act: Some(factorum_act), go: Some(factorum), ..Code::NONE };

const FACTORUM_ENERGY: u8 = 0;
const FACTORUM_DRAW: u8 = 1;

/// The game asks even when there is only one thing to do.
fn factorum_act(g: &mut Game, p: P, this: Card) -> Asks {
    let has_energy = g.players[p].stock[ENERGY] > 0;
    let mut question = Question::options(Reaction::Go(Step::new(this, 0)));
    if !has_energy {
        question = question.option(FACTORUM_ENERGY);
    }
    if has_energy || g.can_pay(p, 3) {
        question = question.option(FACTORUM_DRAW);
    }
    Ok(Some(question))
}

/// Step 0: energy production or a card is chosen. 1: the card is paid.
fn factorum(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    if step.step == 1 {
        g.draw_where(1, |g, card| g.def(card).has(tag::BUILDING), |g, card| g.put(Zone::Hand, p, card));
    } else if reply.tag == FACTORUM_ENERGY {
        g.add_production(p, ENERGY, 1)?;
    } else {
        g.defer(p, Act::Pay { amount: 3, steel: false, titanium: false, then: Then::Go(Step::new(step.card, 1)) })?;
    }
    Ok(None)
}
