//! Cards that place or react to tiles.

use super::*;
use crate::data::card::*;
use crate::jobs::{Act, On, Priority, Then};
use crate::rules::around;

pub const CARDS: &[Entry] = &[
    // Plants for every ocean, also one on land
    (
        ARCTIC_ALGAE,
        Code {
            on_tile_placed: Some(|g, owner, _, by, space| {
                if has(g.oceans, space) {
                    g.later(owner, trigger(owner, by), Act::Stock { unit: PLANTS as u8, count: 2 })?;
                }
                Ok(())
            }),
            ..Code::NONE
        },
    ),
    // An animal for every own greenery
    (
        HERBIVORES,
        Code {
            on_tile_placed: Some(|g, owner, this, by, space| {
                if owner == by && has(g.greeneries, space) {
                    g.later(owner, Priority::Gain, Act::AddHere { card: this, count: 1 })?;
                }
                Ok(())
            }),
            ..Code::NONE
        },
    ),
    // M€ for every city, also off Mars
    (
        ROVER_CONSTRUCTION,
        Code {
            on_tile_placed: Some(|g, owner, _, by, space| {
                if g.is_city(space) {
                    g.later(owner, trigger(owner, by), Act::Stock { unit: MONEY as u8, count: 2 })?;
                }
                Ok(())
            }),
            ..Code::NONE
        },
    ),
    // Steel production for every own tile where steel or titanium is printed
    (
        MINING_GUILD,
        Code {
            on_tile_placed: Some(|g, owner, _, by, space| {
                let has_metal = g.board().bonus.get(space as usize).is_some_and(|bonus| bonus[bonus::STEEL] > 0 || bonus[bonus::TITANIUM] > 0);
                if owner == by && g.phase != Phase::Solar && has(g.tiles, space) && has_metal {
                    g.defer(owner, Act::Production { unit: STEEL as u8, count: 1, then: Then::Nothing })?;
                }
                Ok(())
            }),
            ..Code::NONE
        },
    ),
    (
        IMMIGRANT_CITY,
        Code {
            can_play: Some(|g, p, _, budget| {
                let production = &g.players[p].production;
                let can_lose = production[ENERGY] >= 1 && (production[MONEY] >= -4 || g.has(p, THARSIS_REPUBLIC));
                can_lose && g.spaces_for(p, Place::City, Some(budget)) != 0
            }),
            play: Some(|g, p, this| city_then_step(g, p, this, g.spaces_for(p, Place::City, None))),
            go: Some(|g, p, _, _| {
                g.defer(p, Act::Production { unit: ENERGY as u8, count: -1, then: Then::Nothing })?;
                g.defer(p, Act::Production { unit: MONEY as u8, count: -2, then: Then::Nothing })?;
                Ok(None)
            }),
            on_tile_placed: Some(|g, owner, _, by, space| {
                if g.is_city(space) {
                    g.later(owner, trigger(owner, by), Act::Production { unit: MONEY as u8, count: 1, then: Then::Nothing })?;
                }
                Ok(())
            }),
            production_box: Some(|_, _, _| [-2, 0, 0, 0, -1, 0]),
            ..Code::NONE
        },
    ),
    // A city on the space that the map keeps for it, or as usual on a map without one
    (
        NOCTIS_CITY,
        Code {
            can_play: Some(|g, p, _, budget| {
                g.players[p].production[ENERGY] >= 1 && (g.board().noctis.is_some() || g.spaces_for(p, Place::City, Some(budget)) != 0)
            }),
            play: Some(|g, p, this| match g.board().noctis {
                Some(space) => {
                    g.add_tile(p, space, tile::CITY, Card::NONE, true)?;
                    g.add_production(p, ENERGY, -1)?;
                    Ok(None)
                }
                None => city_then_step(g, p, this, g.spaces_for(p, Place::City, None)),
            }),
            go: Some(lose_energy_production),
            production_box: Some(|_, _, _| [3, 0, 0, 0, -1, 0]),
            ..Code::NONE
        },
    ),
    (
        URBANIZED_AREA,
        Code {
            can_play: Some(|g, p, _, budget| g.players[p].production[ENERGY] >= 1 && beside_two_cities(g, p, Some(budget)) != 0),
            play: Some(|g, p, this| city_then_step(g, p, this, beside_two_cities(g, p, None))),
            go: Some(lose_energy_production),
            production_box: Some(|_, _, _| [2, 0, 0, 0, -1, 0]),
            ..Code::NONE
        },
    ),
    // A tile beside any greenery, and animals for tags
    (
        ECOLOGICAL_ZONE,
        Code {
            can_play: Some(|g, p, _, budget| beside(g, p, g.greeneries, Some(budget)) != 0),
            play: Some(|g, p, this| {
                if follows_ecology_experts(g, p) {
                    g.add_to_card(p, this, 1)?;
                }
                g.defer(p, Act::Tile { tile: tile::ECOLOGICAL_ZONE, card: this, on: On::Own(this), then: Then::Nothing })?;
                Ok(None)
            }),
            spaces: Some(|g, p, _| beside(g, p, g.greeneries, None)),
            on_card_played: Some(|g, p, this, card| {
                let tags = &g.def(card).tags;
                g.add_to_card(p, this, tags[tag::ANIMAL] + tags[tag::PLANT])?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A tile beside a city. Its action is declared.
    (
        INDUSTRIAL_CENTER,
        Code {
            can_play: Some(|g, p, _, budget| beside(g, p, g.cities, Some(budget)) != 0),
            play: Some(|g, p, this| {
                g.defer(p, Act::Tile { tile: tile::INDUSTRIAL_CENTER, card: this, on: On::Own(this), then: Then::Nothing })?;
                Ok(None)
            }),
            spaces: Some(|g, p, _| beside(g, p, g.cities, None)),
            ..Code::NONE
        },
    ),
    // The ocean on land is declared. With all oceans placed the card puts none and needs no space.
    (ARTIFICIAL_LAKE, Code { can_play: Some(|g, p, _, budget| !g.can_add_ocean() || g.spaces_for(p, Place::Land, Some(budget)) != 0), ..Code::NONE }),
];

/// When a gain from something that `by` did takes place.
fn trigger(owner: P, by: P) -> Priority {
    if owner == by { Priority::Gain } else { Priority::OpponentTrigger }
}

/// Land for the player's tile next to one of `of`.
fn beside(g: &Game, p: P, of: Spaces, budget: Option<&Budget>) -> Spaces {
    g.land_for(p, budget) & around(g.board(), of)
}

fn beside_two_cities(g: &Game, p: P, budget: Option<&Budget>) -> Spaces {
    let two = |&space: &u8| (g.board().next[space as usize] & g.cities).count_ones() >= 2;
    bits(g.land_for(p, budget)).filter(two).fold(0, |sum, space| sum | 1 << space)
}

/// A city on one of `spaces`, as they are now, and then step 0 of the card. Without any space the step comes all the same.
fn city_then_step(g: &mut Game, p: P, this: Card, spaces: Spaces) -> Asks {
    g.defer(p, Act::City { on: On::these(spaces), bonuses: true, then: Then::Go(Step::new(this, 0)) })?;
    Ok(None)
}

fn lose_energy_production(g: &mut Game, p: P, _: Step, _: &Reply) -> Asks {
    g.defer(p, Act::Production { unit: ENERGY as u8, count: -1, then: Then::Nothing })?;
    Ok(None)
}
