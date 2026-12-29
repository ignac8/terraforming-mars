//! The promo corporations. Tycho Magnetics is with the actions.

use super::*;
use crate::cards::actions::FACTORUM_EFFECT;
use crate::cards::tags::remove_or_add_microbes;
use crate::data::card::*;
use crate::jobs::{Act, Ask, Priority, Reaction};
use crate::rules::around;

pub const CARDS: &[Entry] = &[
    // Markers on free land. The M€ for building there are in `Game::add_tile`.
    (
        ARCADIAN_COMMUNITIES,
        Code {
            first: Some(|g, _, this| Question::space(g.free_land(), Reaction::Go(Step::new(this, 0))).map(Some)),
            can_act: Some(|g, p, _| land_for_a_marker(g, p) != 0),
            act: Some(|g, p, this| Question::space(land_for_a_marker(g, p), Reaction::Go(Step::new(this, 0))).map(Some)),
            go: Some(|g, p, _, reply| {
                g.owned[p] |= 1 << reply.space;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        ASTRODRILL,
        Code {
            can_act: Some(|_, _, _| true),
            act: Some(|g, p, this| {
                let mut question = Question::options(Reaction::Go(Step::new(this, 0)));
                if g.stored(p, this) > 0 {
                    question = question.option(DRILL_SPEND);
                }
                question = question.option_card(g, DRILL_ADD, Store::Asteroid, g.cards_to_add(p, Some(Store::Asteroid), 0));
                Ok(Some(question.option(DRILL_GAIN)))
            }),
            go: Some(astrodrill),
            ..Code::NONE
        },
    ),
    (FACTORUM, FACTORUM_EFFECT),
    (PHARMACY_UNION, Code { on_card_played_by_any: Some(pharmacy_union), go: Some(pharmacy_union_later), ..Code::NONE }),
    // Resources for own tiles beside those of others, whoever places them
    (
        PHILARES,
        Code {
            on_tile_placed: Some(|g, owner, this, by, space| {
                let owned = g.owned.iter().fold(0, |sum, spaces| sum | spaces);
                if !has(owned, space) {
                    return Ok(());
                }
                let others = if owner == by { owned & !g.owned[owner] } else { g.owned[owner] };
                let count = (g.board().next[space as usize] & g.tiles & others).count_ones() as u16;
                if count > 0 {
                    let priority = if owner == by { Priority::Gain } else { Priority::OpponentTrigger };
                    g.later(owner, priority, Act::Go(Step::with(this, 0, count)))?;
                }
                Ok(())
            }),
            go: Some(|g, p, step, reply| {
                if step.step == 0 {
                    return Ok(Some(philares_question(step.data)));
                }
                (0..6).for_each(|unit| g.add_stock(p, unit, reply.units[unit] as i16));
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // What it pays is in `Game::attack`
    (
        MONS_INSURANCE,
        Code {
            play: Some(|g, p, _| {
                for other in g.others(p) {
                    g.add_production(other, MONEY, -2)?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        RECYCLON,
        Code {
            on_card_played: Some(|g, p, this, card| {
                if !g.def(card).has(tag::BUILDING) {
                    return Ok(None);
                }
                if g.stored(p, this) < 2 {
                    g.add_to_card(p, this, 1)?;
                    return Ok(None);
                }
                Ok(Some(Question::options(Reaction::Go(Step::new(this, 1))).option(0).option(1)))
            }),
            go: Some(remove_or_add_microbes),
            ..Code::NONE
        },
    ),
    // M€ for microbe tags of anybody, for the owner and for who has played the card
    (
        SPLICE,
        Code {
            on_card_played_by_any: Some(|g, owner, this, card, by| {
                let def = g.def(card);
                let count = 2 * def.tags[tag::MICROBE] as i8;
                if count == 0 {
                    return Ok(None);
                }
                g.defer(owner, Act::Stock { unit: MONEY as u8, count })?;
                if def.store == Some(Store::Microbe) {
                    return Ok(Some(Question::options(Reaction::Go(Step::with(this, 0, card.0))).option(SPLICE_MICROBE).option(SPLICE_MONEY)));
                }
                g.defer(by, Act::Stock { unit: MONEY as u8, count })?;
                Ok(None)
            }),
            // Here the player is the one who has played the card
            go: Some(|g, p, step, reply| {
                let card = Card(step.data);
                if reply.tag == SPLICE_MICROBE {
                    g.add_to_card(p, card, 1)?;
                } else {
                    g.defer(p, Act::Stock { unit: MONEY as u8, count: 2 * g.def(card).tags[tag::MICROBE] as i8 })?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
];

/// Free land beside a tile or marker of the player.
fn land_for_a_marker(g: &Game, p: P) -> Spaces {
    g.free_land() & around(g.board(), g.owned[p])
}

const DRILL_SPEND: u8 = 0;
const DRILL_ADD: u8 = 1;
const DRILL_GAIN: u8 = 2;

/// Step 0: what to do is chosen. 1: the resource is chosen.
fn astrodrill(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    match (step.step, reply.tag) {
        (1, unit) => g.add_stock(p, unit as usize, 1),
        (_, DRILL_SPEND) => {
            g.remove_from_card(p, step.card, 1);
            g.add_stock(p, TITANIUM, 3);
        }
        (_, DRILL_ADD) => g.add_to_card(p, reply.card, 1)?,
        _ => {
            let question = Question::options(Reaction::Go(Step::new(step.card, 1)));
            return Ok(Some([TITANIUM, STEEL, PLANTS, ENERGY, HEAT, MONEY].iter().fold(question, |question, &unit| question.option(unit as u8))));
        }
    }
    Ok(None)
}

/// Steps of Pharmacy Union: microbe tags bring diseases, a science tag comes and something may be asked, its answer, and the same for a card with
/// both kinds of tags.
const UNION_DISEASES: u8 = 0;
const UNION_SCIENCE: u8 = 1;
const UNION_FACE_DOWN: u8 = 2;
const UNION_ORDER: u8 = 3;
const UNION_ORDERED: u8 = 4;

fn pharmacy_union(g: &mut Game, owner: P, this: Card, card: Card, by: P) -> Asks {
    if g.players[owner].is_disabled {
        return Ok(None);
    }
    let [science, microbes] = [tag::SCIENCE, tag::MICROBE].map(|tag| g.def(card).tags[tag]);
    if owner == by && science > 0 {
        if microbes > 0 && g.stored(owner, this) == 0 {
            if can_raise(g, owner, FACE_DOWN) {
                g.later(owner, Priority::PharmacyUnion, Act::Go(Step::new(this, UNION_ORDER)))?;
                return Ok(None);
            }
        } else {
            for _ in 0..science {
                g.later(owner, Priority::Superpower, Act::Go(Step::new(this, UNION_SCIENCE)))?;
            }
        }
    }
    if microbes > 0 {
        g.later(owner, Priority::PharmacyUnion, Act::Go(Step::with(this, UNION_DISEASES, microbes as u16)))?;
    }
    Ok(None)
}

fn pharmacy_union_later(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    let two_options = |next: u8| Ok(Some(Question::options(Reaction::Go(Step::new(step.card, next))).option(0).option(1)));
    match step.step {
        // Also on a card that lies face down by now
        UNION_DISEASES => {
            let lost = g.players[p].stock[MONEY].min(4 * step.data as i16);
            g.add_to_card(p, step.card, step.data as u8)?;
            g.add_stock(p, MONEY, -lost);
        }
        UNION_SCIENCE if g.players[p].is_disabled => {}
        UNION_SCIENCE if g.stored(p, step.card) > 0 => {
            if can_raise(g, p, 1) {
                g.remove_from_card(p, step.card, 1);
                g.raise_rating(p, 1)?;
            }
        }
        UNION_SCIENCE if !can_raise(g, p, FACE_DOWN) => {}
        UNION_SCIENCE => return two_options(UNION_FACE_DOWN),
        UNION_FACE_DOWN => {
            if reply.tag == 0 {
                turn_face_down(g, p)?;
            }
        }
        UNION_ORDER => return two_options(UNION_ORDERED),
        _ => {
            if reply.tag == 0 {
                turn_face_down(g, p)?;
            } else {
                g.raise_rating(p, 1)?;
            }
            g.add_stock(p, MONEY, -4);
        }
    }
    Ok(None)
}

/// How much the rating rises when the card is turned face down.
const FACE_DOWN: i16 = 3;

/// Whether the player can pay the Reds for so much more rating.
fn can_raise(g: &Game, p: P, steps: i16) -> bool {
    g.can_afford(p, &Budget { reds: g.reds_cost(p, &Raises::rating(steps)), ..Budget::default() })
}

/// The tags of the corporation don't count any more.
fn turn_face_down(g: &mut Game, p: P) -> Done {
    let tags = g.def(PHARMACY_UNION).tags;
    let player = &mut g.players[p];
    player.is_disabled = true;
    for (count, less) in player.tags.iter_mut().zip(tags) {
        *count = count.saturating_sub(less);
    }
    g.raise_rating(p, FACE_DOWN)
}

/// `count` resources of the player's choice.
pub(crate) fn philares_question(count: u16) -> Question {
    Question { ask: Ask::Resources, most: count, reaction: Reaction::Go(Step::new(PHILARES, 1)), ..Question::NONE }
}

const SPLICE_MICROBE: u8 = 0;
const SPLICE_MONEY: u8 = 1;
