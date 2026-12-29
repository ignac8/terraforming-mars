//! Cards about spaces and tiles.

use super::*;
use crate::data::card::*;
use crate::jobs::{Act, Ask, On, Pick, Priority, Reaction, Then};
use crate::rules::around;

pub const CARDS: &[Entry] = &[
    // A tile beside an ocean
    (
        GREAT_DAM_PROMO,
        Code {
            can_play: Some(|g, p, _, budget| g.land_for(p, Some(budget)) & around(g.board(), g.oceans) != 0),
            play: Some(|g, p, this| {
                g.defer(p, Act::Tile { tile: tile::GREAT_DAM, card: this, on: On::Own(this), then: Then::Nothing })?;
                Ok(None)
            }),
            spaces: Some(|g, p, _| g.land_for(p, None) & around(g.board(), g.oceans)),
            ..Code::NONE
        },
    ),
    // A cathedral in any city, and its owner can buy a card
    (
        ST_JOSEPH_OF_CUPERTINO_MISSION,
        Code {
            can_act: Some(|g, p, _| {
                without_cathedral(g) != (0, 0) && g.can_afford(p, &Budget { cost: 5, with: source::metals(true, false), ..Budget::default() })
            }),
            act: Some(|g, p, this| {
                g.defer(p, Act::Pay { amount: 5, steel: true, titanium: false, then: Then::Go(Step::new(this, MISSION_PAID)) })?;
                Ok(None)
            }),
            go: Some(st_joseph),
            points: Some(|g, _, _| (g.cathedrals.0.count_ones() + g.cathedrals.1.count_ones()) as i16),
            ..Code::NONE
        },
    ),
    // A greenery becomes a city: its space gives everything once more
    (
        KAGUYA_TECH,
        Code {
            can_play: Some(|g, p, _, budget| own_greeneries(g, p, Some(budget)) != 0),
            play: Some(|g, p, this| Question::space(own_greeneries(g, p, None), Reaction::Go(Step::new(this, 0))).map(Some)),
            go: Some(|g, p, step, reply| {
                g.remove_tile(reply.space);
                g.add_tile(p, reply.space, tile::CITY, step.card, true)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Nomads gain what a tile would gain, but they aren't one
    (
        MARS_NOMADS,
        Code {
            can_play: Some(|g, _, _, _| g.free_land() != 0),
            play: Some(|g, _, this| Question::space(g.free_land(), Reaction::Go(Step::new(this, NOMADS_COME))).map(Some)),
            can_act: Some(|g, p, _| ways_of_nomads(g, p) != 0),
            act: Some(|g, p, this| Question::space(ways_of_nomads(g, p), Reaction::Go(Step::new(this, NOMADS_MOVE))).map(Some)),
            go: Some(|g, p, step, reply| {
                g.nomads = 1 << reply.space;
                if step.step == NOMADS_MOVE {
                    g.gain_from_place(p, reply.space, true)?;
                    g.tell_tile_placed(p, reply.space)?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Energy production for M€ whenever anybody places an ocean
    (
        NEPTUNIAN_POWER_CONSULTANTS,
        Code {
            on_tile_placed: Some(|g, owner, this, by, space| {
                if has(g.oceans, space) {
                    let priority = if owner == by { Priority::Lose } else { Priority::OpponentTrigger };
                    g.later(owner, priority, Act::Go(Step::new(this, 0)))?;
                }
                Ok(())
            }),
            go: Some(|g, p, step, reply| {
                if step.step == 0 {
                    return Ok(g.can_afford(p, &g.bill(&consulting())).then(consulting));
                }
                if reply.tag == PAID {
                    g.add_production(p, ENERGY, 1)?;
                    g.add_to_card(p, step.card, 1)?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // M€ for all cities and special tiles beside an ocean
    (
        RED_SHIPS,
        Code {
            can_act: Some(|_, _, _| true),
            act: Some(|g, p, _| {
                let tiles = g.tiles & !g.oceans & !g.greeneries & around(g.board(), g.oceans);
                g.add_stock(p, MONEY, tiles.count_ones() as i16);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (HOSPITALS, ONE_FOR_EACH_CITY),
    // The points that it costs are in `Game::points_by_kind`
    (VERMIN, ONE_FOR_EACH_CITY),
];

/// A resource here for each city of anybody, at once.
const ONE_FOR_EACH_CITY: Code =
    Code { on_tile_placed: Some(|g, owner, this, _, space| if g.is_city(space) { g.add_to_card(owner, this, 1) } else { Ok(()) }), ..Code::NONE };

/// The option to pay in the two questions below.
const PAID: u8 = 0;
const NOT_PAID: u8 = 1;
/// The M€ of St. Joseph for the owner of the city, and those of Neptunian Power Consultants.
pub(crate) const DONATION: u16 = 2;
pub(crate) const CONSULTING: u16 = 5;

const MISSION_PAID: u8 = 0;
const MISSION_CITY: u8 = 1;
const MISSION_DONATION: u8 = 2;

/// Cities where a cathedral can be built, on Mars and off Mars.
fn without_cathedral(g: &Game) -> (Spaces, u8) {
    let off_mars = (0..OFF_MARS_CITIES).filter(|&place| g.off_mars[place].is_some()).fold(0, |sum, place| sum | 1 << place);
    (g.cities & !g.cathedrals.0, off_mars & !g.cathedrals.1)
}

fn st_joseph(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    match step.step {
        MISSION_PAID => {
            let ((spaces, off_mars), reaction) = (without_cathedral(g), Reaction::Go(Step::new(step.card, MISSION_CITY)));
            if off_mars == 0 {
                return Question::space(spaces, reaction).map(Some);
            }
            return Ok(Some(Question { ask: Ask::Space, spaces, off_mars, reaction, ..Question::NONE }));
        }
        MISSION_CITY => {
            g.add_cathedral(reply.space).ok_or(Refused::NoSpace)?;
            let owner = match reply.space.checked_sub(OFF_MARS) {
                Some(place) => g.off_mars[place as usize].map(|owner| owner as P),
                None => g.seats().find(|&owner| has(g.owned[owner], reply.space)),
            };
            if let Some(owner) = owner.filter(|&owner| g.can_pay(owner, DONATION as i16)) {
                g.ask_later(owner, Priority::Default, donation())?;
            }
        }
        // Here the player is the owner of the city
        _ if reply.tag == PAID => g.draw_cards(p, 1),
        _ => {}
    }
    Ok(None)
}

pub(crate) fn donation() -> Question {
    let step = Step::new(ST_JOSEPH_OF_CUPERTINO_MISSION, MISSION_DONATION);
    Question { most: DONATION, ..Question::options(Reaction::Go(step)).option_with(PAID, Pick::Pay).option(NOT_PAID) }
}

pub(crate) fn consulting() -> Question {
    let step = Step::new(NEPTUNIAN_POWER_CONSULTANTS, 1);
    Question { most: CONSULTING, steel: true, ..Question::options(Reaction::Go(step)).option_with(PAID, Pick::Pay).option(NOT_PAID) }
}

/// Where the first player `p` can place the ocean of `owner`.
pub(crate) fn ocean_for(g: &Game, p: P, owner: P) -> Result<Question, Refused> {
    Question::space(g.spaces_for(p, Place::Ocean, None), Reaction::OceanFor(owner as u8))
}

fn own_greeneries(g: &Game, p: P, budget: Option<&Budget>) -> Spaces {
    g.payable(p, g.greeneries & g.owned[p] & !g.too_many_delegates(p, 1), budget, 1)
}

const NOMADS_COME: u8 = 0;
const NOMADS_MOVE: u8 = 1;

/// Free land beside the nomads. A space that costs M€ is free for them once its ocean or its step of temperature can't come any more, but not
/// for tiles. The one that comes with a colony always costs them.
fn ways_of_nomads(g: &Game, p: P) -> Spaces {
    let (board, spaces) = (g.board(), g.free_land() & around(g.board(), g.nomads));
    let has_to_pay = bits(spaces & board.costly).any(|space| {
        let bonus = &board.bonus[space as usize];
        bonus[bonus::OCEAN] > 0 && g.can_add_ocean() || bonus[bonus::TEMPERATURE] > 0 && g.steps_left(Parameter::Temperature) > 0
    });
    let has_colony = g.colony_space().is_some_and(|space| has(spaces, space));
    if has_to_pay || has_colony { g.payable(p, spaces, None, 1) } else { spaces }
}
