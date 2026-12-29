//! Cards that need Venus and are code. What only looks at the level of Venus is in `effects.rs`, and `rules::Budget` knows what Dirigibles pay.

use super::promo::used_actions;
use super::various::MANUTECH_EFFECT;
use super::*;
use crate::data::card::*;
use crate::jobs::{Act, Drawn, Pick, Priority, Reaction, Then};

pub const CARDS: &[Entry] = &[
    (AIR_SCRAPPING_EXPEDITION, Code { play: Some(|g, p, _| add_to_venus_card(g, p, &[Store::Floater], 3)), ..Code::NONE }),
    (FREYJA_BIODOMES, Code { play: Some(|g, p, _| add_to_venus_card(g, p, &[Store::Animal, Store::Microbe], 2)), ..Code::NONE }),
    (VENUSIAN_PLANTS, Code { play: Some(|g, p, _| add_to_venus_card(g, p, &[Store::Animal, Store::Microbe], 1)), ..Code::NONE }),
    // Temperature or Venus two steps, and no question if only one of them can go up
    (
        ATMOSCOOP,
        Code {
            can_play: Some(|g, p, _, budget| can_raise_one(g, p, budget, &[Parameter::Temperature, Parameter::Venus])),
            play: Some(|g, p, this| {
                let open = [Parameter::Temperature, Parameter::Venus].into_iter().filter(|&what| g.steps_left(what) > 0);
                let question = open.fold(Question::options(Reaction::Go(Step::new(this, 0))), |q, what| q.option(what as u8));
                match question.choices() {
                    [] => {}
                    &[only] => g.change_level(Cause::Player(p), Parameter::ALL[only.tag as usize], 2)?,
                    _ => return Ok(Some(question)),
                }
                Ok(None)
            }),
            go: Some(|g, p, _, reply| g.change_level(Cause::Player(p), Parameter::ALL[reply.tag as usize], 2).map(|()| None)),
            ..Code::NONE
        },
    ),
    // Up to 4 M€ from somebody with a Venus tag. Wild tags don't count, and it can be left out.
    (
        COMET_FOR_VENUS,
        Code {
            play: Some(|g, p, this| {
                let players = g.others(p).filter(|&other| g.tag_count(other, tag::VENUS, Tags::Raw) > 0).fold(0, |sum, other| sum | 1 << other);
                let question = Question { players, ..Question::options(Reaction::Go(Step::new(this, 0))) };
                Ok((players != 0).then(|| question.option_with(ATTACK, Pick::Player).option(LEAVE)))
            }),
            go: Some(|g, p, _, reply| {
                if reply.tag == ATTACK {
                    g.attack(p, reply.player as P, MONEY, 4, false);
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        IO_SULPHUR_RESEARCH,
        Code {
            play: Some(|g, p, _| {
                g.draw_cards(p, if g.tag_count(p, tag::VENUS, Tags::WithWild) >= 3 { 3 } else { 1 });
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // The game asks again for what the requirements say
    (LUXURY_FOODS, Code::NONE),
    // One card less, then three more, and one for everybody else
    (
        SPONSORED_ACADEMIES,
        Code {
            can_play: Some(|g, p, _, _| g.len(Zone::Hand, p) >= 2),
            play: Some(|g, p, this| {
                g.later(p, Priority::SponsoredAcademies, Act::DiscardCards { count: 1, then: Then::Nothing })?;
                g.later(p, Priority::SponsoredAcademies, Act::Go(Step::new(this, 3)))?;
                g.others(p).try_for_each(|other| g.later(other, Priority::DrawCards, Act::Go(Step::new(this, 1))))?;
                Ok(None)
            }),
            // So many cards
            go: Some(|g, p, step, _| {
                g.draw_cards(p, step.step as usize);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A floater besides those that pay
    (
        STRATOSPHERIC_BIRDS,
        Code {
            can_play: Some(|g, p, this, _| {
                let mut with_floaters = g.cards_to_add(p, Some(Store::Floater), 1).iter();
                match (with_floaters.next(), with_floaters.next()) {
                    (None, _) => false,
                    // The game counts only M€ then, not heat that counts as M€
                    (Some(DIRIGIBLES), None) => (g.stored(p, DIRIGIBLES) as i16 - 1) * 3 + g.players[p].stock[MONEY] >= g.card_cost(p, this),
                    _ => true,
                }
            }),
            play: Some(|g, p, _| {
                g.defer(p, Act::RemoveFrom { store: Store::Floater, count: 1, least: 1, whose: Whose::Own, then: Then::Nothing })?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // A microbe more, or any number of them for 3 M€ each
    (
        SULPHUR_EATING_BACTERIA,
        Code {
            can_act: Some(|_, _, _| true),
            act: Some(|g, p, this| {
                let stored = g.stored(p, this);
                if stored == 0 {
                    g.add_to_card(p, this, 1)?;
                    return Ok(None);
                }
                let question = Question { least: 1, most: stored as u16, ..Question::options(Reaction::Go(Step::new(this, 0))) };
                Ok(Some(question.option(ADD).option_with(SPEND, Pick::Amount)))
            }),
            go: Some(|g, p, step, reply| {
                if reply.tag == ADD {
                    g.add_to_card(p, step.card, 1)?;
                } else {
                    g.remove_from_card(p, step.card, reply.amount as u8);
                    g.add_stock(p, MONEY, 3 * reply.amount as i16);
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Counts its own science tag too
    (
        VENUSIAN_ANIMALS,
        Code {
            on_card_played: Some(|g, p, this, card| {
                let count = g.def(card).tags[tag::SCIENCE];
                if count > 0 {
                    g.add_to_card(p, this, count)?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // `Game::change_level` pays
    (APHRODITE, Code::NONE),
    (
        CELESTIC,
        Code {
            first: Some(|g, p, _| {
                draw_floater_cards(g, p);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (MANUTECH, MANUTECH_EFFECT),
    // An action of another card that was used already
    (
        VIRON,
        Code {
            can_act: Some(|g, p, this| !g.players[p].used.has(this) && !used_actions(g, p, this).is_empty()),
            act: Some(|g, p, this| Ok(Some(Question::cards(used_actions(g, p, this), 1, 1, Reaction::Go(Step::new(this, 0)))))),
            go: Some(|g, p, _, reply| g.use_action(p, reply.card).map(|()| None)),
            ..Code::NONE
        },
    ),
    // Prelude 2. The choice of a parameter is declared
    (
        ATMOSPHERIC_ENHANCERS,
        Code {
            can_play: Some(|g, p, _, budget| can_raise_one(g, p, budget, &[Parameter::Oxygen, Parameter::Temperature, Parameter::Venus])),
            play: Some(|g, p, _| {
                draw_floater_cards(g, p);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        PLANETARY_ALLIANCE,
        Code {
            play: Some(|g, p, _| {
                for tag in [tag::JOVIAN, tag::VENUS] {
                    g.draw_where(1, |g, card| g.def(card).has(tag), |g, card| g.put(Zone::Hand, p, card));
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // `Game::change_level` pays
    (VENUS_CONTRACT, Code::NONE),
    // Production for each pair of an Earth and a Venus tag. Each wild tag goes where there are fewer.
    (
        CLOUD_TOURISM,
        Code {
            play: Some(|g, p, _| {
                let raw = |tag: usize| g.tag_count(p, tag, Tags::Raw);
                let (mut earth, mut venus) = (raw(tag::EARTH), raw(tag::VENUS) + 1);
                (0..raw(tag::WILD)).for_each(|_| if earth < venus { earth += 1 } else { venus += 1 });
                g.add_production(p, MONEY, earth.min(venus))?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // Venus cards are free, and the others can be bought
    (
        VENUS_ORBITAL_SURVEY,
        Code {
            can_act: Some(|g, _, _| g.can_draw(2)),
            act: Some(|g, p, this| {
                g.later(p, Priority::DrawCards, Act::Go(Step::new(this, 0)))?;
                Ok(None)
            }),
            go: Some(|g, p, _, _| {
                let mut others = Drawn::EMPTY;
                let mut result = Ok(());
                g.draw_where(
                    2,
                    |_, _| true,
                    |g, card| {
                        if g.def(card).has(tag::VENUS) {
                            g.put(Zone::Hand, p, card);
                        } else {
                            result = others.push(card);
                        }
                    },
                );
                result?;
                if !others.is_empty() {
                    g.defer(p, Act::Choose { drawn: others, keep: others.len() as u8, pay: true })?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // 12 M€ for a step, and 1 less for each Venus tag
    (
        VENUS_SHUTTLES,
        Code {
            // Not `can_pay`: the game refuses it while plants are below zero
            can_act: Some(|g, p, _| {
                let reds = g.reds_cost(p, &Raises::one(Parameter::Venus));
                g.can_afford(p, &Budget { cost: shuttle_cost(g, p), reds, ..Budget::default() })
            }),
            act: Some(|g, p, this| {
                let then = Then::Go(Step::new(this, 0));
                g.defer(p, Act::Pay { amount: shuttle_cost(g, p) as u16, steel: false, titanium: false, then })?;
                Ok(None)
            }),
            go: Some(|g, p, _, _| g.change_level(Cause::Player(p), Parameter::Venus, 1).map(|()| None)),
            ..Code::NONE
        },
    ),
];

const ATTACK: u8 = 0;
const LEAVE: u8 = 1;
const ADD: u8 = 0;
const SPEND: u8 = 1;

/// Whether the player can pay the Reds for two steps of one of these parameters.
fn can_raise_one(g: &Game, p: P, budget: &Budget, parameters: &[Parameter]) -> bool {
    parameters.iter().any(|&what| g.can_afford(p, &Budget { reds: g.reds_cost(p, &Raises::of(what, 2)), ..*budget }))
}

/// Resources for a card of the player with a Venus tag that collects one of these. A single such card gets them at once.
fn add_to_venus_card(g: &mut Game, p: P, stores: &[Store], count: u8) -> Asks {
    let cards = stores.iter().flat_map(|&store| g.cards_to_add(p, Some(store), 0).iter().collect::<Vec<_>>());
    let cards: CardSet = cards.filter(|&card| g.def(card).has(tag::VENUS)).collect();
    match (cards.len(), cards.first()) {
        (0, _) | (_, None) => Ok(None),
        (1, Some(card)) => g.add_to_card(p, card, count).map(|()| None),
        _ => Ok(Some(Question::cards(cards, 1, 1, Reaction::AddTo(count)))),
    }
}

/// Two cards that collect floaters or do something with them.
fn draw_floater_cards(g: &mut Game, p: P) {
    g.draw_where(2, |g, card| g.def(card).about_floaters, |g, card| g.put(Zone::Hand, p, card));
}

fn shuttle_cost(g: &Game, p: P) -> i16 {
    (12 - g.tag_count(p, tag::VENUS, Tags::WithWild)).max(0)
}
