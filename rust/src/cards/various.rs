//! One card of each kind: a good place to look for an example.

use super::*;
use crate::data::card::*;
use crate::jobs::{Act, Part, Pick, Priority, Reaction, Then, Which, any_order};
use crate::rules::around;

pub const CARDS: &[Entry] = &[
    // Something else counts as money
    (
        HELION,
        Code {
            play: Some(|g, p, _| {
                g.players[p].heat_is_money = true;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Cheaper standard projects
    (THORGATE, Code { standard_project_discount: Some(|_, _, _, project| if project == Project::PowerPlant { 3 } else { 0 }), ..Code::NONE }),
    // Cheaper cards under a condition
    (INDENTURED_WORKERS, Code { discount: Some(|g, p, this| if g.players[p].last_played == this { 8 } else { 0 }), ..Code::NONE }),
    // A reaction to cards of anybody
    (
        SATURN_SYSTEMS,
        Code {
            on_card_played_by_any: Some(|g, owner, _, card, _| {
                g.add_production(owner, MONEY, g.def(card).tags[tag::JOVIAN] as i16)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A reaction to standard projects
    (
        STANDARD_TECHNOLOGY,
        Code {
            on_standard_project: Some(|g, p, _, _| {
                g.add_stock(p, MONEY, 3);
                Ok(())
            }),
            ..Code::NONE
        },
    ),
    // Reactions to tiles, later
    (THARSIS_REPUBLIC, Code { on_tile_placed: Some(tharsis_republic), ..Code::NONE }),
    (
        PETS,
        Code {
            on_tile_placed: Some(|g, owner, this, by, space| {
                if g.is_city(space) {
                    g.later(owner, trigger(owner, by), Act::AddHere { card: this, count: 1 })?;
                }
                Ok(())
            }),
            ..Code::NONE
        },
    ),
    // A reaction to production
    (
        MANUTECH_TOURNAMENT,
        Code {
            on_production: Some(|g, p, _, unit, amount| {
                if amount > 0 {
                    g.add_stock(p, unit, amount);
                }
                Ok(())
            }),
            ..Code::NONE
        },
    ),
    // Several steps one after another, and an action
    (
        UNITED_NATIONS_MARS_INITIATIVE_TOURNAMENT,
        Code {
            play: Some(|g, p, this| {
                g.defer(p, Act::Tiles { left: any_order::OCEAN | any_order::CITY | any_order::GREENERY, then: Step::new(this, 0) })?;
                Ok(None)
            }),
            go: Some(unmi),
            can_act: Some(unmi_can_act),
            act: Some(unmi_act),
            ..Code::NONE
        },
    ),
    (UNITED_NATIONS_MARS_INITIATIVE, Code { can_act: Some(unmi_can_act), act: Some(unmi_act), go: Some(unmi), ..Code::NONE }),
    // An amount
    (
        INSULATION,
        Code {
            can_play: Some(|g, p, _, _| g.players[p].production[HEAT] >= 1),
            play: Some(|g, p, this| Ok(Some(Question::amount(1, g.players[p].production[HEAT], Reaction::Go(Step::new(this, 0)))))),
            go: Some(|g, p, _, reply| {
                g.add_production(p, HEAT, -(reply.amount as i16))?;
                g.add_production(p, MONEY, reply.amount as i16)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A space without a tile
    (
        LAND_CLAIM,
        Code {
            can_play: Some(|g, _, _, _| free_land(g) != 0),
            play: Some(|g, _, this| Question::space(free_land(g), Reaction::Go(Step::new(this, 0))).map(Some)),
            go: Some(|g, p, _, reply| {
                g.owned[p] |= 1 << reply.space;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A tile, with something to remember for Robotic Workforce
    (MINING_RIGHTS, MINING),
    (MINING_AREA, MINING),
    // An action that is paid for, and points of its own
    (
        SEARCH_FOR_LIFE,
        Code {
            can_act: Some(|g, p, _| g.can_pay(p, 1) && g.can_draw(1)),
            act: Some(|g, p, this| {
                g.defer(p, Act::Pay { amount: 1, steel: false, titanium: false, then: Then::Go(Step::new(this, 0)) })?;
                Ok(None)
            }),
            go: Some(|g, p, step, _| {
                let card = g.draw_top().ok_or(Refused::Broken("an empty deck"))?;
                if g.def(card).has(tag::MICROBE) {
                    g.add_to_card(p, step.card, 1);
                }
                g.discard(card);
                Ok(None)
            }),
            points: Some(|g, p, this| if g.stored(p, this) > 0 { 3 } else { 0 }),
            ..Code::NONE
        },
    ),
    // A question that is worked out only when its turn comes
    (
        OLYMPUS_CONFERENCE,
        Code {
            on_card_played: Some(|g, p, this, card| {
                for _ in 0..g.def(card).tags[tag::SCIENCE] {
                    g.later(p, Priority::OlympusConference, Act::Go(Step::new(this, 0)))?;
                }
                Ok(None)
            }),
            go: Some(olympus_conference),
            ..Code::NONE
        },
    ),
    // Options with cards to pick inside
    (
        IMPORTED_HYDROGEN,
        Code {
            play: Some(imported_hydrogen),
            go: Some(|g, p, _, reply| {
                match reply.tag {
                    0 => g.add_stock(p, PLANTS, 3),
                    amount => g.add_to_card(p, reply.card, amount),
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // An attack with options for each opponent
    (
        VIRUS,
        Code {
            play: Some(virus),
            go: Some(|g, _, _, reply| {
                match reply.tag {
                    VIRUS_ANIMALS => {
                        let owner = g.seats().find(|&p| g.has(p, reply.card)).ok_or(Refused::Broken("a card of nobody"))?;
                        g.remove_from_card(owner, reply.card, 2);
                    }
                    VIRUS_SKIP => {}
                    plants => g.attack(plants as usize % PLAYERS, PLANTS, (plants as usize / PLAYERS) as i16, None),
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A copy of what other cards declare
    (
        ROBOTIC_WORKFORCE,
        Code {
            can_play: Some(|g, p, _, _| !buildings_to_copy(g, p).is_empty()),
            play: Some(|g, p, this| {
                let cards = buildings_to_copy(g, p);
                if !cards.is_empty() {
                    g.ask_later(p, Priority::RoboticWorkforce, Question::cards(cards, 1, 1, Reaction::Go(Step::new(this, 0))))?;
                }
                Ok(None)
            }),
            go: Some(|g, p, _, reply| {
                match code(reply.card).production_box {
                    Some(production_box) => g.add_production_units(p, &production_box(g, p, reply.card))?,
                    None => g.execute(p, Part { only_production: true, ..Part::of(reply.card, Which::Play) })?,
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
];

fn unmi_can_act(g: &Game, p: P, _: Card) -> bool {
    g.players[p].raised_rating && g.can_afford(p, &Budget { cost: 3, ..Budget::default() })
}

fn unmi_act(g: &mut Game, p: P, this: Card) -> Asks {
    g.defer(p, Act::Pay { amount: 3, steel: false, titanium: false, then: Then::Go(Step::new(this, 1)) })?;
    Ok(None)
}

/// Step 0: the tiles at the start are placed. 1: the action is paid.
fn unmi(g: &mut Game, p: P, step: Step, _: &Reply) -> Asks {
    if step.step == 0 {
        g.defer(p, Act::DiscardCards { count: 3 })?;
    } else {
        g.raise_rating(p, 1);
    }
    Ok(None)
}

/// When a gain from something that `by` did takes place.
fn trigger(owner: P, by: P) -> Priority {
    if owner == by { Priority::Gain } else { Priority::OpponentTrigger }
}

fn tharsis_republic(g: &mut Game, owner: P, _: Card, by: P, space: u8) -> Done {
    if !g.is_city(space) {
        return Ok(());
    }
    if owner == by {
        g.defer(owner, Act::Stock { unit: MONEY as u8, count: 3 })?;
    }
    if space < OFF_MARS {
        g.later(owner, trigger(owner, by), Act::Production { unit: MONEY as u8, count: 1, then: Then::Nothing })?;
    }
    Ok(())
}

/// Land without a tile or a marker, also of the player's own.
fn free_land(g: &Game) -> Spaces {
    let taken = g.owned.iter().fold(g.tiles, |sum, spaces| sum | spaces);
    g.board().land & !taken & !g.board().noctis.map_or(0, |space| 1 << space)
}

const MINING: Code = Code {
    can_play: Some(|g, p, this, budget| mining_spaces(g, p, this, Some(budget)) != 0),
    play: Some(|g, p, this| Question::space(mining_spaces(g, p, this, None), Reaction::Go(Step::new(this, 0))).map(Some)),
    go: Some(mining),
    production_box: Some(|g, p, this| {
        let mut units = [0; 6];
        if g.stored(p, this) > 0 {
            units[g.stored(p, this) as usize] = 1;
        }
        units
    }),
    ..Code::NONE
};

fn mining_spaces(g: &Game, p: P, this: Card, budget: Option<&Budget>) -> Spaces {
    let bonus = &g.board().bonus;
    let has_metal = |bonus: &[u8; bonus::COUNT]| bonus[bonus::STEEL] + bonus[bonus::TITANIUM] + bonus[bonus::ANY] > 0;
    let metal = bits(g.land_for(p, budget)).filter(|&space| has_metal(&bonus[space as usize]));
    let spaces = metal.fold(0, |sum, space| sum | 1 << space);
    if this == MINING_AREA { spaces & around(g.board(), g.owned[p] & g.tiles) } else { spaces }
}

/// Step 0: the space is chosen. 1: its turn comes. 2: STEEL or TITANIUM is chosen, and the card remembers it.
fn mining(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    let this = step.card;
    if step.step == 0 {
        g.defer(p, Act::Go(Step::with(this, 1, reply.space as u16)))?;
        return Ok(None);
    }
    let space = step.data as u8;
    let bonus = &g.board().bonus[space as usize];
    // Any resource can be steel or titanium
    let unit = match (step.step, bonus[bonus::STEEL] + bonus[bonus::ANY], bonus[bonus::TITANIUM] + bonus[bonus::ANY]) {
        (2, ..) => reply.tag as usize,
        (_, 0, _) => TITANIUM,
        (_, _, 0) => STEEL,
        _ => return Ok(Some(Question::options(Reaction::Go(Step::with(this, 2, space as u16))).option(STEEL as u8).option(TITANIUM as u8))),
    };
    g.add_production(p, unit, 1)?;
    *g.stored_mut(p, this) = unit as u8;
    // The game doesn't note on the tile which card it comes from
    g.add_tile(p, space, if this == MINING_AREA { tile::MINING_AREA } else { tile::MINING_RIGHTS }, Card::NONE, true)?;
    Ok(None)
}

/// Step 0: its turn comes. 1: remove (0) or add (1) is chosen.
fn olympus_conference(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    if step.step == 0 && g.stored(p, step.card) > 0 {
        return Ok(Some(Question::options(Reaction::Go(Step::new(step.card, 1))).option(0).option(1)));
    }
    if step.step == 1 && reply.tag == 0 {
        g.remove_from_card(p, step.card, 1);
        g.draw_cards(p, 1);
    } else {
        g.add_to_card(p, step.card, 1);
    }
    Ok(None)
}

fn imported_hydrogen(g: &mut Game, p: P, this: Card) -> Asks {
    let microbes = g.cards_to_add(p, Some(Store::Microbe), 0);
    let animals = g.cards_to_add(p, Some(Store::Animal), 0);
    if microbes.is_empty() && animals.is_empty() {
        g.add_stock(p, PLANTS, 3);
        return Ok(None);
    }
    let mut question = Question::options(Reaction::Go(Step::new(this, 0))).option(0);
    if !microbes.is_empty() {
        question = question.option_card(g, 3, Store::Microbe, microbes);
    }
    if !animals.is_empty() {
        question = question.option_card(g, 2, Store::Animal, animals);
    }
    Ok(Some(question))
}

const VIRUS_ANIMALS: u8 = 100;
const VIRUS_SKIP: u8 = 101;

fn virus(g: &mut Game, p: P, this: Card) -> Asks {
    let animals: CardSet = g.cards_to_take_from(p, Store::Animal, Whose::All, 1).map(|(_, card)| card).collect();
    let victims = g.others(p).filter(|&other| g.players[other].stock[PLANTS] > 0 && !g.is_protected(other, PLANTS));
    let mut question = Question { cards: animals, ..Question::options(Reaction::Go(Step::new(this, 0))) };
    if !animals.is_empty() {
        question = question.option_with(VIRUS_ANIMALS, Pick::Card);
    }
    let before = question.choices_count;
    for victim in victims {
        question = question.option(virus_plants(g, victim));
    }
    if question.choices_count > before && g.players[p].stock[PLANTS] > 0 {
        question = question.option(virus_plants(g, p));
    }
    Ok((question.choices_count > 0).then(|| question.option(VIRUS_SKIP)))
}

/// The tag of an option that removes plants: the seat and, in steps of `PLAYERS`, how many.
///
/// The number is fixed when the card is played: a plant that comes before the answer stays.
fn virus_plants(g: &Game, victim: P) -> u8 {
    (victim + PLAYERS * g.players[victim].stock[PLANTS].min(5) as usize) as u8
}

/// Building cards with a production box that the player can carry out once more.
fn buildings_to_copy(g: &Game, p: P) -> CardSet {
    let can_copy = |&card: &Card| {
        let def = g.def(card);
        if def.kind == Kind::Event || def.kind == Kind::Corporation && g.setup.tournament || !def.has(tag::BUILDING) && !def.has(tag::WILD) {
            return false;
        }
        if let Some(production_box) = code(card).production_box {
            let units = production_box(g, p, card);
            return (0..6).all(|unit| g.players[p].production[unit] + units[unit] >= Game::lowest_production(unit));
        }
        def.behavior.is_some_and(|b| {
            let only = Behavior { production: b.production, decrease_any: b.decrease_any, ..Behavior::NONE };
            (only.production.is_some() || only.decrease_any.is_some()) && g.can_execute(p, card, &only, None)
        })
    };
    g.table(p).filter(can_copy).collect()
}
