//! Preludes, and the corporations and the project card that came with them.
//!
//! Manutech needs no word here: it is only in tournament games, and those have no preludes.

use super::*;
use crate::data::card::*;
use crate::jobs::{Act, Ask, Drawn, On, Pick, Priority, Reaction, Then};
use crate::preludes::MERGER_COST;
use crate::rules::ANY_REQUIREMENT;

pub const CARDS: &[Entry] = &[
    // Preludes with a price
    (GALILEAN_MINING, priced::<5>()),
    (HUGE_ASTEROID, priced::<5>()),
    (BUSINESS_EMPIRE, priced::<6>()),
    // Titanium for every asteroid that comes here
    (MAIN_BELT_ASTEROIDS, Code { on_added: Some(|g, p, _, count| g.add_stock(p, TITANIUM, count as i16)), ..priced::<5>() }),
    // All production below 1 is raised to 1
    (
        INDUSTRIAL_COMPLEX,
        Code {
            can_play: Some(|g, p, _, _| g.can_pay(p, 18)),
            play: Some(|g, p, _| {
                let more = g.players[p].production.map(|production| (1 - production).max(0));
                g.add_production_units(p, &more)?;
                pay(g, p, 18)
            }),
            ..Code::NONE
        },
    ),
    // An ocean that is paid for afterwards, so what it brings can help
    (
        AQUIFER_TURBINES,
        Code {
            can_play: Some(|g, p, _, _| if g.can_add_ocean() { aquifer_spaces(g, p) != 0 } else { g.can_pay(p, AQUIFER_COST) }),
            play: Some(|g, p, this| {
                g.defer(p, Act::Ocean { on: On::these(aquifer_spaces(g, p)), bonuses: true, then: Then::Go(Step::new(this, 0)) })?;
                Ok(None)
            }),
            go: Some(|g, p, _, _| {
                g.later(p, Priority::Lose, Act::Pay { amount: AQUIFER_COST as u16, steel: false, titanium: false, then: Then::Nothing })?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A project card for 25 M€ less. Without one the prelude fizzles.
    (
        ECCENTRIC_SPONSOR,
        Code {
            discount: Some(|g, p, this| if g.players[p].last_played == this { 25 } else { 0 }),
            play: Some(play_project_later),
            go: Some(|g, p, step, _| {
                let question = play_project(g, p);
                if question.is_none() {
                    g.fizzle(p, step.card)?;
                    g.players[p].last_played = Card::NONE;
                }
                Ok(question)
            }),
            ..Code::NONE
        },
    ),
    // A project card without a look at temperature, oxygen and oceans
    (
        ECOLOGY_EXPERTS,
        Code {
            can_play: Some(|g, p, _, _| {
                let mut then = *g;
                then.players[p].easier = ANY_REQUIREMENT;
                then.players[p].production[PLANTS] += 1;
                !then.playable_cards(p).is_empty()
            }),
            play: Some(play_project_later),
            go: Some(|g, p, _, _| Ok(play_project(g, p))),
            ..Code::NONE
        },
    ),
    // The next prelude of the deck can be played for 12 M€ and a director
    (
        BOARD_OF_DIRECTORS,
        Code {
            can_act: Some(|g, p, this| g.stored(p, this) > 0 && g.can_draw_prelude()),
            act: Some(|g, p, this| {
                let card = g.draw_prelude().ok_or(Refused::Broken("no prelude left"))?;
                if !g.can_pay(p, DIRECTOR_COST) {
                    g.discard_prelude(card)?;
                    return Ok(None);
                }
                Ok(Some(Question::cards([card].into_iter().collect(), 0, 1, Reaction::Go(Step::with(this, 0, card.0)))))
            }),
            go: Some(board_of_directors),
            ..Code::NONE
        },
    ),
    (
        FLOATING_TRADE_HUB,
        Code {
            act: Some(|g, p, this| {
                let floaters = g.cards_to_add(p, Some(Store::Floater), 0);
                let stored = g.stored(p, this);
                if stored == 0 && floaters.len() == 1 {
                    g.add_to_card(p, this, 2)?;
                    return Ok(None);
                }
                if stored == 0 {
                    return Ok(Some(Question::cards(floaters, 1, 1, Reaction::AddTo(2))));
                }
                let pick = if floaters.len() == 1 { Pick::Nothing } else { Pick::Card };
                let question = Question { cards: floaters, most: stored as u16, ..Question::options(Reaction::Go(Step::new(this, 0))) };
                Ok(Some((MONEY..=HEAT).fold(question.option_with(ADD_FLOATERS, pick), |q, unit| q.option_with(unit as u8, Pick::Amount))))
            }),
            go: Some(|g, p, step, reply| {
                if reply.tag == ADD_FLOATERS {
                    g.add_to_card(p, if reply.card == Card::NONE { step.card } else { reply.card }, 2)?;
                } else {
                    g.remove_from_card(p, step.card, reply.amount as u8);
                    g.add_stock(p, reply.tag as usize, reply.amount as i16);
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A resource and a card for a new card and another resource
    (
        FOCUSED_ORGANIZATION,
        Code {
            can_act: Some(|g, p, _| g.len(Zone::Hand, p) > 0 && g.players[p].stock.iter().sum::<i16>() > 0),
            act: Some(|g, p, this| {
                let question = Question { cards: g.cards(Zone::Hand, p).collect(), ..Question::options(Reaction::Go(Step::new(this, 0))) };
                let units = (MONEY..=HEAT).filter(|&unit| g.players[p].stock[unit] > 0);
                Ok(Some(units.fold(question, |q, unit| q.option_with(unit as u8, Pick::Card))))
            }),
            go: Some(|g, p, _, reply| {
                g.add_stock(p, reply.tag as usize, -1);
                g.discard_from_hand(p, |card| card == reply.card);
                g.draw_cards(p, 1);
                Ok(Some((MONEY..=HEAT).fold(Question::options(Reaction::Gain(1)), |q, unit| q.option(unit as u8))))
            }),
            ..Code::NONE
        },
    ),
    // Two cards with requirements
    (
        NOBEL_PRIZE,
        Code {
            play: Some(|g, p, _| {
                g.draw_where(2, |g, card| !g.def(card).requirements.is_empty(), |g, card| g.put(Zone::Hand, p, card));
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // From now on a step of the rating is lost in each generation, see `Game::raise_rating`. These five come with the prelude.
    (
        PRESERVATION_PROGRAM,
        Code {
            play: Some(|g, p, _| {
                g.players[p].loses_step = !g.players[p].raised_in_action;
                g.raise_rating(p, 5)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (PROJECT_EDEN, Code { can_play: Some(can_play_eden), play: Some(|g, _, this| Ok(eden_question(g, this, 0))), go: Some(eden), ..Code::NONE }),
    (
        RECESSION,
        Code {
            can_play: Some(|g, p, _, _| g.others(p).all(|other| g.players[other].production[MONEY] > Game::lowest_production(MONEY))),
            play: Some(|g, p, _| {
                for other in g.others(p) {
                    // Two attacks for those who remember them
                    g.note_attack(p, other);
                    g.add_production(other, MONEY, -1)?;
                    g.attack(p, other, MONEY, 5, false);
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // The cards and plants are declared
    (
        SOIL_BACTERIA,
        Code {
            on_card_played: Some(|g, p, _, card| {
                let tags = &g.def(card).tags;
                let count = tags[tag::PLANT] + tags[tag::MICROBE];
                if count > 0 {
                    g.later(p, Priority::Default, Act::Stock { unit: PLANTS as u8, count: count as i8 })?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // M€ for more production, once in an action. What lies on the card says whether it has given them in this one.
    (
        SUITABLE_INFRASTRUCTURE,
        Code {
            on_production: Some(|g, p, this, _, amount| {
                let acts = g.active as P == p && matches!(g.phase, Phase::Action | Phase::Preludes);
                if acts && amount > 0 && g.on_card[this.0 as usize] == 0 {
                    g.on_card[this.0 as usize] = 1;
                    g.add_stock(p, MONEY, 2);
                }
                Ok(())
            }),
            ..Code::NONE
        },
    ),
    // `Game::raise_rating` pays
    (TERRAFORMING_DEAL, Code::NONE),
    // Any parameter one step, as the World Government
    (
        WORLD_GOVERNMENT_ADVISOR,
        Code {
            act: Some(|g, p, this| {
                let mut question = Question { spaces: g.spaces_for(p, Place::Ocean, None), ..Question::options(Reaction::Go(Step::new(this, 0))) };
                if g.steps_left(Parameter::Temperature) > 0 {
                    question = question.option(TEMPERATURE);
                }
                if g.steps_left(Parameter::Oxygen) > 0 {
                    question = question.option(OXYGEN);
                }
                if g.can_add_ocean() {
                    question = question.option_with(OCEAN, Pick::Space);
                }
                let before = std::mem::replace(&mut g.phase, Phase::Solar);
                if question.choices_count > 0 {
                    g.ask_later(p, Priority::Default, question)?;
                }
                g.defer(p, Act::Phase(before))?;
                Ok(None)
            }),
            go: Some(|g, p, _, reply| {
                match reply.tag {
                    TEMPERATURE => g.change_level(g.cause(p), Parameter::Temperature, 1)?,
                    OXYGEN => g.change_level(g.cause(p), Parameter::Oxygen, 1)?,
                    _ => g.add_ocean(p, reply.space, true)?,
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (NEW_PARTNER, Code { play: Some(|g, _, _| g.offer_preludes(2)), ..Code::NONE }),
    // One of four corporations, then 42 M€
    (
        MERGER,
        Code {
            play: Some(|g, p, this| {
                let drawn = g.draw_corporations(4)?;
                // With what the corporation starts with
                let affordable: CardSet = drawn.iter().filter(|&card| g.can_pay(p, MERGER_COST as i16 - g.def(card).start_money as i16)).collect();
                if affordable.is_empty() {
                    g.fizzle(p, this)?;
                    drawn.iter().try_for_each(|card| g.discard_corporation(card))?;
                    return Ok(None);
                }
                Ok(Some(Question::cards(affordable, 1, 1, Reaction::Merge(drawn))))
            }),
            ..Code::NONE
        },
    ),
    // The other prelude once more
    (
        DOUBLE_DOWN,
        Code {
            can_play: Some(|g, p, _, _| !preludes_to_repeat(g, p).is_empty()),
            play: Some(|g, p, _| {
                let preludes = preludes_to_repeat(g, p);
                Ok(Some(Question::cards(preludes, 1, 1, Reaction::Prelude(Drawn::EMPTY, true))))
            }),
            ..Code::NONE
        },
    ),
    // Two actions at once, see `Game::has_head_start`. The steel is declared.
    (
        HEAD_START,
        Code {
            play: Some(|g, p, this| {
                g.add_stock(p, MONEY, 2 * g.len(Zone::Hand, p) as i16);
                g.on_card[this.0 as usize] += 2;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (ESTABLISHED_METHODS, Code { play: Some(|g, p, this| Ok(Some(ask_project(g, p, Then::Go(Step::new(this, 0)))))), go: Some(second_project), ..Code::NONE }),
    // Heat for plant tags
    (
        ALBEDO_PLANTS,
        Code {
            on_card_played: Some(|g, p, _, card| {
                g.add_stock(p, HEAT, 3 * g.def(card).tags[tag::PLANT] as i16);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A city where steel or titanium is printed
    (
        BOOM_TOWN,
        Code {
            can_play: Some(|g, p, _, _| boom_spaces(g, p) != 0),
            play: Some(|g, p, _| {
                g.defer(p, Act::City { on: On::these(boom_spaces(g, p)), bonuses: true, then: Then::Nothing })?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A city on a volcano, on any space for one where the map has none. The production is declared.
    (
        LAVA_TUBE_SETTLEMENT,
        Code {
            can_play: Some(|g, p, _, _| lava_spaces(g, p) != 0),
            play: Some(|g, p, _| {
                g.defer(p, Act::City { on: On::these(lava_spaces(g, p)), bonuses: true, then: Then::Nothing })?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A card for every earth tag
    (
        POINT_LUNA,
        Code {
            on_card_played: Some(|g, p, _, card| {
                g.draw_cards(p, g.def(card).tags[tag::EARTH] as usize);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // One of the lowest productions for 4 M€
    (
        ROBINSON_INDUSTRIES,
        Code {
            can_act: Some(|g, p, _| g.can_pay(p, 4)),
            act: Some(|g, p, this| {
                let production = &g.players[p].production;
                let lowest = production.iter().min();
                let units = (MONEY..=HEAT).filter(|&unit| Some(&production[unit]) == lowest);
                Ok(Some(units.fold(Question::options(Reaction::Go(Step::new(this, 0))), |q, unit| q.option(unit as u8))))
            }),
            go: Some(|g, p, step, reply| {
                if step.step == 0 {
                    let then = Then::Go(Step::with(step.card, 1, reply.tag as u16));
                    g.defer(p, Act::Pay { amount: 4, steel: false, titanium: false, then })?;
                } else {
                    g.add_production(p, step.data as usize, 1)?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (VALLEY_TRUST, Code { first: Some(|g, _, _| g.offer_preludes(3)), ..Code::NONE }),
    // An award for nothing, and M€ for cards with points on them
    (
        VITOR,
        Code {
            first: Some(|g, _, this| {
                let awards = (0..g.goals().awards.len() as u8).filter(|&award| !g.is_funded(award));
                Ok(Some(awards.fold(Question::options(Reaction::Go(Step::new(this, 0))), Question::option)))
            }),
            go: Some(|g, p, _, reply| {
                *g.awards.get_mut(g.awards_count as usize).ok_or(Refused::NotAllowed)? = (reply.tag, p as u8);
                g.awards_count += 1;
                Ok(None)
            }),
            on_card_played: Some(|g, p, _, card| {
                if g.def(card).shows_points {
                    g.add_stock(p, MONEY, 3);
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Science for cards with two tags, an event counts as one. `rules::Budget` knows what it pays.
    (
        SPIRE,
        Code {
            first: Some(|g, p, _| {
                g.draw_cards(p, 4);
                Ok(Some(Question::cards(g.cards(Zone::Hand, p).collect(), 3, 3, Reaction::DiscardCards(Then::Nothing))))
            }),
            on_card_played: Some(|g, p, this, card| {
                let def = g.def(card);
                if def.tags.iter().sum::<u8>() + (def.kind == Kind::Event) as u8 >= 2 {
                    g.add_to_card(p, this, 1)?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
];

fn pay(g: &mut Game, p: P, amount: u16) -> Asks {
    g.defer(p, Act::Pay { amount, steel: false, titanium: false, then: Then::Nothing })?;
    Ok(None)
}

/// A prelude whose effects are declared and that costs something.
const fn priced<const COST: u8>() -> Code {
    Code { can_play: Some(|g, p, _, _| g.can_pay(p, COST as i16)), play: Some(|g, p, _| pay(g, p, COST as u16)), ..Code::NONE }
}

const AQUIFER_COST: i16 = 3;

/// Spaces for an ocean where the player can pay with what the oceans beside it bring.
fn aquifer_spaces(g: &Game, p: P) -> Spaces {
    let money = g.spendable_money(p);
    let reds = g.reds_cost(p, &Raises::one(Parameter::Oceans));
    if money < reds {
        return 0; // They are paid before what the ocean brings
    }
    let oceans = |space: u8| (g.board().next[space as usize] & g.oceans).count_ones() as i16;
    let enough = |&space: &u8| money + g.ocean_bonus(p) * oceans(space) >= AQUIFER_COST + reds;
    bits(g.spaces_for(p, Place::Ocean, None)).filter(enough).fold(0, |sum, space| sum | 1 << space)
}

fn play_project_later(g: &mut Game, p: P, this: Card) -> Asks {
    g.defer(p, Act::Go(Step::new(this, 0)))?;
    Ok(None)
}

/// Asks for a card of the hand to play, if there is one.
fn play_project(g: &Game, p: P) -> Option<Question> {
    let cards = g.playable_cards(p);
    if cards.is_empty() { None } else { Some(Question { ask: Ask::Play, cards, reaction: Reaction::Play, ..Question::NONE }) }
}

const DIRECTOR_COST: i16 = 12;

/// Step 0: whether the player wants the prelude in `data`. 1: it is paid.
fn board_of_directors(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    let card = Card(step.data);
    if step.step == 1 {
        g.remove_from_card(p, step.card, 1);
        g.play_prelude(p, card)?;
    } else if reply.cards.is_empty() {
        g.discard_prelude(card)?;
    } else {
        let then = Then::Go(Step { step: 1, ..step });
        g.defer(p, Act::Pay { amount: DIRECTOR_COST as u16, steel: false, titanium: false, then })?;
    }
    Ok(None)
}

/// The tag of the option to add floaters. Those of the others are what the player gets for them.
const ADD_FLOATERS: u8 = 6;

// What Project Eden does once each, as bits and as the tags of its options
const EDEN_OCEAN: u8 = 1;
const EDEN_CITY: u8 = 2;
const EDEN_GREENERY: u8 = 4;
const EDEN_DISCARD: u8 = 8;

/// What is left to do besides what is in `done`.
fn eden_question(g: &Game, this: Card, done: u8) -> Option<Question> {
    let done = done | if g.can_add_ocean() { 0 } else { EDEN_OCEAN };
    let left = [EDEN_OCEAN, EDEN_CITY, EDEN_GREENERY, EDEN_DISCARD].into_iter().filter(|one| done & one == 0);
    let question = left.fold(Question::options(Reaction::Go(Step::with(this, 0, done as u16))), Question::option);
    if question.choices_count == 0 { None } else { Some(question) }
}

fn can_play_eden(g: &Game, p: P, this: Card, _: &Budget) -> bool {
    g.len(Zone::Hand, p) >= 3 && g.can_afford(p, &Budget { reds: g.reds_cost(p, &g.raised_by_card(p, this)), ..Budget::default() })
}

/// Step 0: something is chosen. 1: it is done. `data`: all that was chosen before, then with it.
fn eden(g: &mut Game, p: P, step: Step, reply: &Reply) -> Asks {
    if step.step == 1 {
        return Ok(eden_question(g, step.card, step.data as u8));
    }
    let then = Then::Go(Step::with(step.card, 1, step.data | reply.tag as u16));
    let act = match reply.tag {
        EDEN_OCEAN => Act::Ocean { on: On::OCEAN, bonuses: true, then },
        EDEN_CITY => Act::City { on: On::Place(Place::City), bonuses: true, then },
        EDEN_GREENERY => Act::Greenery { on: Place::Greenery, bonuses: true, then },
        _ => Act::DiscardCards { count: 3, then },
    };
    g.defer(p, act)?;
    Ok(None)
}

// The options of World Government Advisor
const TEMPERATURE: u8 = 0;
const OXYGEN: u8 = 1;
const OCEAN: u8 = 2;

/// Played preludes that have an effect now.
fn preludes_to_repeat(g: &Game, p: P) -> CardSet {
    g.table(p).filter(|&card| card.is_prelude() && card != DOUBLE_DOWN && g.can_play_prelude(p, card)).collect()
}

fn ask_project(g: &Game, p: P, then: Then) -> Question {
    Question { ask: Ask::Project, projects: g.usable_projects(p), reaction: Reaction::Project(then), ..Question::NONE }
}

/// Step 0: the first standard project is done. 1: all that came with it is done too.
fn second_project(g: &mut Game, p: P, step: Step, _: &Reply) -> Asks {
    if step.step == 0 {
        g.later(p, Priority::BackOfTheLine, Act::Go(Step { step: 1, ..step }))?;
        return Ok(None);
    }
    let question = ask_project(g, p, Then::Nothing);
    if question.projects == 0 {
        // Up to 10 M€ instead
        let amount = g.spendable_money(p).min(10);
        return pay(g, p, amount as u16);
    }
    Ok(Some(question))
}

fn boom_spaces(g: &Game, p: P) -> Spaces {
    let bonus = &g.board().bonus;
    let metal = |&space: &u8| bonus[space as usize][bonus::STEEL] > 0 || bonus[space as usize][bonus::TITANIUM] > 0;
    bits(g.spaces_for(p, Place::City, None)).filter(metal).fold(0, |sum, space| sum | 1 << space)
}

fn lava_spaces(g: &Game, p: P) -> Spaces {
    g.spaces_for(p, if g.board().volcanic == 0 { Place::City } else { Place::Volcanic }, None)
}
