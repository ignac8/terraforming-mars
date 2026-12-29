//! The cards and corporations of Colonies.

use super::*;
use crate::colonies::{Tile, Tiles};
use crate::data::card::*;
use crate::data::{COLONIES, LUNA};
use crate::jobs::{Act, Pick, Priority, Reaction, Then};

pub const CARDS: &[Entry] = &[
    // A floater for M€ of somebody who has enough
    (
        AIR_RAID,
        Code {
            can_play: Some(|g, p, _, _| !g.cards_to_add(p, Some(Store::Floater), 1).is_empty() && rich(g, p) != 0),
            play: Some(|g, p, this| {
                g.later(p, Priority::AttackOpponent, Act::Go(Step::new(this, 0)))?;
                g.defer(p, Act::RemoveFrom { store: Store::Floater, count: 1, least: 1, whose: Whose::Own, then: Then::Nothing })?;
                Ok(None)
            }),
            go: Some(air_raid),
            ..Code::NONE
        },
    ),
    // Production for cards without tags. This one isn't on the table yet, so it is the 1.
    (
        COMMUNITY_SERVICES,
        Code {
            play: Some(|g, p, _| {
                let count = g.count_played(p, &g.sorts()[Sort::Untagged]);
                g.add_production(p, MONEY, count + 1)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (CONSCRIPTION, Code { discount: Some(|g, p, this| if g.players[p].last_played == this { 16 } else { 0 }), ..Code::NONE }),
    // The plant production is declared
    (
        ECOLOGY_RESEARCH,
        Code {
            play: Some(|g, p, _| {
                for (store, count) in [(Store::Animal, 1), (Store::Microbe, 2)] {
                    if !g.cards_to_add(p, Some(store), 0).is_empty() {
                        g.defer(p, Act::AddTo { store: Some(store), count, min: 0, robots: false, tag: None })?;
                    }
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // The rest is declared, and that asks for a tile too
    (ICE_MOON_COLONY, Code { can_play: Some(|g, p, _, _| g.tiles_to_build(p, false, &Budget::default()) != 0), ..Code::NONE }),
    // A floater for a Jovian card, or M€ for those here
    (
        JUPITER_FLOATING_STATION,
        Code {
            can_act: Some(|_, _, _| true),
            act: Some(|_, _, this| Ok(Some(Question::options(Reaction::Go(Step::new(this, 0))).option(ADD).option(USE)))),
            go: Some(|g, p, step, reply| {
                match reply.tag {
                    ADD => add_to_jovian(g, p, 1)?,
                    _ => g.add_stock(p, MONEY, g.stored(p, step.card).min(4) as i16),
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // One marker up, another one down
    (
        MARKET_MANIPULATION,
        Code {
            can_play: Some(|g, _, _, _| can_manipulate(g)),
            play: Some(|g, _, this| {
                let (mut up, down) = markers(g);
                // The only marker that can go down has to stay for that
                if down.count_ones() == 1 {
                    up &= !down;
                }
                Ok(Some(Question::colony(up, Reaction::Go(Step::with(this, UP, down)))))
            }),
            go: Some(manipulate),
            ..Code::NONE
        },
    ),
    // Animals for Earth tags, M€ for animals
    (
        MARTIAN_ZOO,
        Code {
            on_card_played: Some(|g, p, this, card| {
                let count = g.def(card).tags[tag::EARTH];
                if count > 0 {
                    g.add_to_card(p, this, count)?;
                }
                Ok(None)
            }),
            can_act: Some(|g, p, this| g.stored(p, this) > 0),
            act: Some(|g, p, this| {
                g.add_stock(p, MONEY, g.stored(p, this) as i16);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A colony and less M€ production
    (
        MINORITY_REFUGE,
        Code {
            can_play: Some(|g, p, _, _| can_settle(g, p)),
            play: Some(|g, p, this| {
                g.defer(p, Act::BuildColony { again: false, only: where_to_settle(g, p), then: Then::Go(Step::new(this, 0)) })?;
                Ok(None)
            }),
            go: Some(|g, p, _, _| {
                g.add_production(p, MONEY, -2)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // The same, but the production goes down first
    (
        PIONEER_SETTLEMENT,
        Code {
            can_play: Some(|g, p, _, _| can_settle(g, p) && g.count_colonies(Some(p)) <= 1),
            play: Some(|g, p, _| {
                g.defer(p, Act::BuildColony { again: false, only: where_to_settle(g, p), then: Then::Nothing })?;
                g.add_production(p, MONEY, -2)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // The bonuses of all own colonies, one after the other
    (
        PRODUCTIVE_OUTPOST,
        Code {
            play: Some(|g, p, _| {
                for i in 0..g.colony_tiles().len() {
                    let tile = g.colony_tiles()[i];
                    for _ in 0..tile.colonies_of(p) {
                        g.defer(p, Act::OwnBonus { tile: tile.number })?;
                    }
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        QUANTUM_COMMUNICATIONS,
        Code {
            play: Some(|g, p, _| {
                g.add_production(p, MONEY, g.count_colonies(None))?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A card for each dear project card
    (
        SPIN_OFF_DEPARTMENT,
        Code {
            on_card_played: Some(|g, p, _, card| {
                if g.def(card).kind != Kind::Corporation && g.def(card).cost >= 20 {
                    g.draw_cards(p, 1);
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A trade for a floater from here, or a floater. Somebody can also use it where trades are paid: see `Fee::Floater`.
    (
        TITAN_FLOATING_LAUNCH_PAD,
        Code {
            can_act: Some(|_, _, _| true),
            act: Some(|g, p, this| {
                if g.stored(p, this) == 0 || g.tiles_to_trade(p) == 0 {
                    add_to_jovian(g, p, 1)?;
                    return Ok(None);
                }
                Ok(Some(Question::options(Reaction::Go(Step::new(this, 0))).option(USE).option(ADD)))
            }),
            go: Some(launch),
            ..Code::NONE
        },
    ),
    // Floaters for a Jovian card, or titanium for those here
    (
        TITAN_SHUTTLES,
        Code {
            can_act: Some(|_, _, _| true),
            act: Some(|g, p, this| {
                let stored = g.stored(p, this);
                if stored == 0 {
                    add_to_jovian(g, p, 2)?;
                    return Ok(None);
                }
                let question = Question { least: 1, most: stored as u16, ..Question::options(Reaction::Go(Step::new(this, 0))) };
                Ok(Some(question.option(ADD).option_with(USE, Pick::Amount)))
            }),
            go: Some(|g, p, step, reply| {
                match reply.tag {
                    ADD => add_to_jovian(g, p, 2)?,
                    _ => {
                        g.remove_from_card(p, step.card, reply.amount as u8);
                        g.add_stock(p, TITANIUM, reply.amount as i16);
                    }
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // The same as its requirements
    (
        URBAN_DECOMPOSERS,
        Code { can_play: Some(|g, p, _, _| g.count_colonies(Some(p)) > 0 && (g.cities & g.owned[p] != 0 || g.cities_off_mars(Some(p)) > 0)), ..Code::NONE },
    ),
    // One more tile, and M€ production for each tag that is new to the player
    (
        ARIDOR,
        Code {
            first: Some(|g, p, this| {
                let left = (0..COLONIES.len() as u8).filter(|&number| g.colony_tiles().iter().all(|tile| tile.number != number));
                let question = Question::colony(left.fold(0, |sum, number| sum | 1 << number), Reaction::Go(Step::new(this, 0)));
                g.ask_later(p, Priority::Default, question)?;
                Ok(None)
            }),
            go: Some(|g, _, _, reply| {
                g.add_colony_tile(reply.space)?;
                Ok(None)
            }),
            on_card_played: Some(|g, p, _, card| {
                // The game keeps a list of the tags. They never go away, so a tag is new if all of it is on this card.
                let def = g.def(card);
                if def.kind != Kind::Event {
                    let new = tag::kinds().filter(|&tag| def.has(tag) && g.players[p].tags[tag] == def.tags[tag]).count();
                    (0..new).try_for_each(|_| g.add_production(p, MONEY, 1))?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Animals for plant and animal tags, also its own
    (
        ARKLIGHT,
        Code {
            on_card_played: Some(|g, p, this, card| {
                let tags = &g.def(card).tags;
                let count = tags[tag::ANIMAL] + tags[tag::PLANT];
                if count > 0 {
                    g.add_to_card(p, this, count)?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // M€ production for every new colony: see `Game::build_colony`
    (POSEIDON, Code::NONE),
    // Its action is declared, and its floaters are heat: see `Game::spend_heat`
    (STORMCRAFT_INCORPORATED, Code::NONE),
    // Cards that need Colonies and another expansion

    // M€ for every new colony and for every trade: see `Game::build_colony` and `Game::finish_trade`
    (COLONY_TRADE_HUB, Code::NONE),
    (VENUS_TRADE_HUB, Code::NONE),
    // All markers go up before the colony is built
    (
        EARLY_COLONIZATION,
        Code {
            play: Some(|g, _, _| {
                g.colonies_mut()
                    .into_iter()
                    .flat_map(|colonies| colonies.tiles.iter_mut())
                    .filter(|tile| tile.awake)
                    .for_each(|tile| tile.marker = tile.raised(2));
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        OLD_MINING_COLONY,
        Code {
            can_play: Some(|g, p, _, _| g.len(Zone::Hand, p) > 0),
            play: Some(|g, p, _| {
                g.defer(p, Act::DiscardCards { count: 1, then: Then::Nothing })?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (STRATEGIC_BASE_PLANNING, super::preludes::priced::<3>()),
    // Any cards of the hand for 2 M€ each
    (
        CERES_TECH_MARKET,
        Code {
            can_act: Some(|g, p, _| g.len(Zone::Hand, p) > 0),
            act: Some(|g, p, this| Ok(Some(Question::cards(g.cards(Zone::Hand, p).collect(), 1, g.len(Zone::Hand, p), Reaction::Go(Step::new(this, 0)))))),
            go: Some(|g, p, _, reply| {
                g.discard_from_hand(p, |card| reply.cards.has(card));
                g.add_stock(p, MONEY, 2 * reply.cards.len() as i16);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A resource for up to 3 cards that have some. It only asks if there are more, or if a card loses points by it.
    (
        L1_TRADE_TERMINAL,
        Code {
            play: Some(|g, p, this| {
                let mut cards = g.cards_or_robots(p, None, 1, true);
                cards.remove(this);
                if cards.len() > 3 || cards.has(VERMIN) {
                    return Ok(Some(Question::cards(cards, 0, cards.len().min(3), Reaction::Go(Step::new(this, 0)))));
                }
                cards.iter().try_for_each(|card| g.add_to_card(p, card, 1))?;
                Ok(None)
            }),
            go: Some(|g, p, _, reply| {
                reply.cards.iter().try_for_each(|card| g.add_to_card(p, card, 1))?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
];

/// Tags of options.
const ADD: u8 = 0;
const USE: u8 = 1;

fn add_to_jovian(g: &mut Game, p: P, count: u8) -> Done {
    g.defer(p, Act::AddTo { store: Some(Store::Floater), count, min: 0, robots: false, tag: Some(tag::JOVIAN as u8) })
}

/// Opponents from whom Air Raid can steal, as bits.
fn rich(g: &Game, p: P) -> u8 {
    g.others(p).filter(|&other| g.players[other].stock[MONEY] >= 5).fold(0, |sum, other| sum | 1 << other)
}

/// Step 0: the attack. 1: the victim is chosen.
fn air_raid(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    if step.step == 0 {
        let question = bits(rich(g, p)).fold(Question::options(Reaction::Go(Step::new(step.card, 1))), |question, victim| question.option(victim));
        return Ok((question.choices_count > 0).then_some(question));
    }
    g.attack(p, reply.tag as P, MONEY, 5, true);
    Ok(None)
}

/// The tiles whose marker can go up, and those whose marker can go down.
fn markers(g: &Game) -> (Tiles, Tiles) {
    let set = |fits: &dyn Fn(&Tile) -> bool| g.colony_tiles().iter().filter(|tile| tile.awake && fits(tile)).fold(0, |sum: Tiles, tile| sum | 1 << tile.number);
    (set(&|tile| tile.marker < Printed::HIGHEST), set(&|tile| tile.marker > tile.count))
}

fn can_manipulate(g: &Game) -> bool {
    let (up, down) = markers(g);
    up != 0 && down != 0 && !(up.is_power_of_two() && up == down)
}

/// Whether Minority Refuge and Pioneer Settlement can be played. Without enough M€ production only a colony on Luna makes up for the loss.
fn can_settle(g: &Game, p: P) -> bool {
    let production = g.players[p].production[MONEY];
    g.tiles_to_build(p, false, &Budget::default()) != 0
        && (production > -4 || production == -4 && g.has(p, POSEIDON) || luna(g).is_some_and(|tile| tile.has_room() && tile.colonies_of(p) == 0))
}

fn luna(g: &Game) -> Option<&Tile> {
    g.colony_tiles().iter().find(|tile| tile.number == LUNA)
}

/// The game sends also those with Poseidon to Luna.
fn where_to_settle(g: &Game, p: P) -> Option<u8> {
    (g.players[p].production[MONEY] <= -4).then_some(LUNA)
}

const UP: u8 = 0;
const DOWN: u8 = 1;

/// The step says which marker was chosen. Its data are the tiles that could go down when the card was played.
fn manipulate(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    let tile = g.tile_mut(reply.space)?;
    if step.step == DOWN {
        tile.marker = tile.marker.saturating_sub(1);
        return Ok(None);
    }
    tile.marker = tile.raised(1);
    let down = step.data & !(1 << reply.space);
    g.ask_later(p, Priority::Default, Question::colony(down, Reaction::Go(Step::new(step.card, DOWN))))?;
    Ok(None)
}

/// Step 0: the option is chosen. 1: the tile for the trade.
fn launch(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    if step.step == 1 {
        g.remove_from_card(p, step.card, 1);
        g.trade(p, reply.space)?;
    } else if reply.tag == ADD {
        add_to_jovian(g, p, 1)?;
    } else {
        let question = Question::colony(g.tiles_to_trade(p), Reaction::Go(Step::new(step.card, 1)));
        g.ask_later(p, Priority::Default, question)?;
    }
    Ok(None)
}
