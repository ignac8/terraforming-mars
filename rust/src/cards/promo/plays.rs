//! Cards that do something once, and effects that aren't actions.

use super::*;
use crate::cards::various::{buildings_to_copy, copy_production};
use crate::data::card::*;
use crate::jobs::{Act, Priority, Reaction};
use crate::rules::around;

pub const CARDS: &[Entry] = &[
    // The game looks for these cards wherever they matter: at the price of a card, a payment and the temperature
    (CUTTING_EDGE_TECHNOLOGY, Code::NONE),
    (MARTIAN_LUMBER_CORP, Code::NONE),
    (HOMEOSTASIS_BUREAU, Code::NONE),
    (
        INTERPLANETARY_TRADE,
        Code {
            play: Some(|g, p, _| {
                g.add_production(p, MONEY, g.different_tags_with(p, tag::SPACE))?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        CRASH_SITE_CLEANUP,
        Code {
            play: Some(|_, _, this| Ok(Some(Question::options(Reaction::Go(Step::new(this, 0))).option(TITANIUM as u8).option(STEEL as u8)))),
            go: Some(|g, p, _, reply| {
                g.add_stock(p, reply.tag as usize, if reply.tag as usize == STEEL { 2 } else { 1 });
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Lies before the one who is sued, who loses a point. Until the choice it is with nobody.
    (
        LAW_SUIT,
        Code {
            can_play: Some(|g, p, _, _| g.players[p].attackers != 0),
            play: Some(|g, p, this| Ok(Some(Question::player(g.players[p].attackers, Reaction::Go(Step::new(this, 0)))))),
            go: Some(|g, p, step, reply| {
                let sued = reply.player as P;
                g.put(Zone::Table, sued, step.card);
                g.count_card(sued, step.card);
                g.attack(p, sued, MONEY, 3, true);
                Ok(None)
            }),
            points: Some(|_, _, _| -1),
            ..Code::NONE
        },
    ),
    // The game counts each time again what the card gives when it gets resources
    (
        TOPSOIL_CONTRACT,
        Code {
            on_resource_added: Some(|g, p, card, count| {
                if g.def(card).store == Some(Store::Microbe) {
                    g.later(p, Priority::Default, Act::Stock { unit: MONEY as u8, count: count as i8 })
                } else {
                    Ok(())
                }
            }),
            ..Code::NONE
        },
    ),
    (
        MEAT_INDUSTRY,
        Code {
            on_resource_added: Some(|g, p, card, count| {
                if g.def(card).store == Some(Store::Animal) {
                    g.later(p, Priority::Default, Act::Stock { unit: MONEY as u8, count: count as i8 * 2 })
                } else {
                    Ok(())
                }
            }),
            ..Code::NONE
        },
    ),
    // The plants are taken directly, so they can go below zero
    (
        POTATOES,
        Code {
            can_play: Some(|g, p, _, _| {
                let plants = g.players[p].stock[PLANTS];
                plants >= 2 || plants >= 1 && g.has(p, VIRAL_ENHANCERS)
            }),
            play: Some(|g, p, _| {
                g.players[p].stock[PLANTS] -= 2;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        ADVERTISING,
        Code {
            on_card_played: Some(|g, p, _, card| {
                let def = g.def(card);
                if def.kind != Kind::Corporation && def.cost >= 20 {
                    g.add_production(p, MONEY, 1)?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // The requirements only count cities and oceans
    (OUTDOOR_SPORTS, Code { can_play: Some(|g, _, _, _| g.cities & around(g.board(), g.oceans) != 0), ..Code::NONE }),
    (AQUEDUCT_SYSTEMS, Code { can_play: Some(|g, p, _, _| g.cities & g.owned[p] & around(g.board(), g.oceans) != 0), ..Code::NONE }),
    // Two events go back into the hand, in the order in which they lie
    (
        ASTRA_MECHANICA,
        Code {
            can_play: Some(|g, p, _, _| events_to_take_back(g, p).len() >= 2),
            play: Some(|g, p, this| Ok(Some(Question::cards(events_to_take_back(g, p), 2, 2, Reaction::Go(Step::new(this, 0)))))),
            go: Some(|g, p, _, reply| {
                let mut at = g.table(p).next();
                let next = |g: &Game, card: Card| g.table(p).skip_while(|&other| other != card).nth(1);
                while let Some(card) = at {
                    at = next(g, card);
                    if reply.cards.has(card) {
                        g.take(Zone::Table, p, card);
                        g.put(Zone::Hand, p, card);
                        g.players[p].played.remove(card);
                        g.players[p].events -= 1;
                    }
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        CARBON_NANOSYSTEMS,
        Code {
            on_card_played: Some(|g, p, this, card| {
                g.add_to_card(p, this, g.def(card).tags[tag::SCIENCE])?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // The two cards are copied one after the other. The game only makes sure that there are two and that one of them can be copied now.
    (
        CYBERIA_SYSTEMS,
        Code {
            can_play: Some(|g, p, this, _| others_to_copy(g, p, this, false).len() >= 2 && !others_to_copy(g, p, this, true).is_empty()),
            play: Some(|g, p, this| ask_to_copy(g, p, others_to_copy(g, p, this, true), Step::new(this, 0))),
            go: Some(|g, p, step, reply| {
                copy_production(g, p, reply.card)?;
                if step.step == 1 {
                    return Ok(None);
                }
                let mut left = others_to_copy(g, p, step.card, true);
                left.remove(reply.card);
                ask_to_copy(g, p, left, Step::new(step.card, 1))
            }),
            ..Code::NONE
        },
    ),
    // M€ for each empty space next to an own tile
    (
        HERMETIC_ORDER_OF_MARS,
        Code {
            play: Some(|g, p, _| {
                let board = g.board();
                let empty = around(board, g.owned[p] & g.tiles) & !g.tiles;
                g.add_stock(p, MONEY, empty.count_ones() as i16);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A card for each space event of anybody
    (
        SOLAR_LOGISTICS,
        Code {
            on_card_played_by_any: Some(|g, owner, _, card, _| {
                let def = g.def(card);
                if def.kind == Kind::Event && def.has(tag::SPACE) {
                    g.draw_cards(owner, 1);
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        SOIL_ENRICHMENT,
        Code {
            // A microbe that it takes can't pay for it too
            can_play: Some(|g, p, _, budget| {
                let cards = g.cards_to_add(p, Some(Store::Microbe), 1);
                let is_kept = budget.takes(source::MICROBES) && cards.len() == 1 && cards.has(PSYCHROPHILES);
                !cards.is_empty() && (!is_kept || g.can_afford(p, &Budget { cost: budget.cost + source::MICROBE_VALUE, ..*budget }))
            }),
            play: Some(|g, p, this| {
                let cards = g.cards_to_add(p, Some(Store::Microbe), 1);
                match (cards.len(), cards.first()) {
                    (1, Some(card)) => enrich(g, p, card),
                    _ => Ok(Some(Question::cards(cards, 1, 1, Reaction::Go(Step::new(this, 0))))),
                }
            }),
            go: Some(|g, p, _, reply| enrich(g, p, reply.card)),
            ..Code::NONE
        },
    ),
    // M€ for any number of cards that the player shows
    (
        PUBLIC_PLANS,
        Code {
            play: Some(|g, p, this| {
                let mut cards: CardSet = g.cards(Zone::Hand, p).collect();
                cards.remove(this);
                Ok((!cards.is_empty()).then(|| Question::cards(cards, 0, cards.len(), Reaction::Go(Step::new(this, 0)))))
            }),
            go: Some(|g, p, _, reply| {
                g.add_stock(p, MONEY, reply.cards.len() as i16);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        SHIPMENT_TO_EARTH,
        Code {
            can_play: Some(|g, p, _, _| g.players[p].stock[PLANTS] >= 3 && g.players[p].stock[STEEL] >= 3),
            play: Some(|g, p, _| {
                g.add_stock(p, STEEL, -3);
                g.add_stock(p, PLANTS, -3);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
];

/// Played events of the player that placed no special tile.
fn events_to_take_back(g: &Game, p: P) -> CardSet {
    let is_back = |def: &Def| def.kind == Kind::Event && def.behavior.is_none_or(|b| b.tile.is_none());
    g.table(p).filter(|&card| is_back(g.def(card))).collect()
}

/// Building cards with a production box, without `this`. `now`: only those that can be carried out now.
fn others_to_copy(g: &Game, p: P, this: Card, now: bool) -> CardSet {
    let mut cards = buildings_to_copy(g, p, now);
    cards.remove(this);
    cards
}

fn ask_to_copy(g: &mut Game, p: P, cards: CardSet, step: Step) -> Asks {
    if !cards.is_empty() {
        g.ask_later(p, Priority::RoboticWorkforce, Question::cards(cards, 1, 1, Reaction::Go(step)))?;
    }
    Ok(None)
}

fn enrich(g: &mut Game, p: P, card: Card) -> Asks {
    g.remove_from_card(p, card, 1);
    g.add_stock(p, PLANTS, 5);
    Ok(None)
}
