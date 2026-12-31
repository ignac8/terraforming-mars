//! Actions, and Supercapacitors.

use super::*;
use crate::data::card::*;
use crate::jobs::{Act, Pick, Reaction, Then};

pub const CARDS: &[Entry] = &[
    // Linked cards lie in `Zone::Hosted`, with their robots as resources. Their price is in `Game::price`.
    (
        SELF_REPLICATING_ROBOTS,
        Code {
            can_act: Some(|g, p, _| g.len(Zone::Hosted, p) > 0 || g.cards(Zone::Hand, p).any(|card| can_link(g, card))),
            act: Some(|g, p, this| {
                let hosted: CardSet = g.cards(Zone::Hosted, p).collect();
                let hand: CardSet = g.cards(Zone::Hand, p).filter(|&card| can_link(g, card)).collect();
                let cards = hosted.iter().chain(hand.iter()).collect();
                let mut question = Question { cards, ..Question::options(Reaction::Go(Step::new(this, 0))) };
                if !hosted.is_empty() {
                    question = question.option_with(ROBOTS_DOUBLE, Pick::Hosted);
                }
                if !hand.is_empty() {
                    question = question.option_with(ROBOTS_LINK, Pick::NotHosted);
                }
                Ok(Some(question))
            }),
            go: Some(|g, p, _, reply| {
                let robots = &mut g.on_card[reply.card.0 as usize];
                if reply.tag == ROBOTS_DOUBLE {
                    // The game goes on beyond 255, which no price can show
                    *robots = robots.saturating_mul(2);
                } else {
                    *robots = 2;
                    g.take(Zone::Hand, p, reply.card);
                    g.put(Zone::Hosted, p, reply.card);
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // An action that was used already, once more
    (
        PROJECT_INSPECTION,
        Code {
            can_play: Some(|g, p, this, _| !used_actions(g, p, this).is_empty()),
            play: Some(|g, p, this| {
                let cards = used_actions(g, p, this);
                Ok((!cards.is_empty()).then(|| Question::cards(cards, 1, 1, Reaction::Go(Step::new(this, 0)))))
            }),
            go: Some(|g, p, _, reply| {
                g.use_action(p, reply.card)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (HI_TECH_LAB, ENERGY_FOR_CARDS),
    (TYCHO_MAGNETICS, ENERGY_FOR_CARDS),
    (
        ENERGY_MARKET,
        Code {
            can_act: Some(|g, p, _| g.can_pay(p, 2) || g.players[p].production[ENERGY] >= 1),
            act: Some(|g, p, this| {
                let (money, production) = (g.spendable_money(p), g.players[p].production[ENERGY]);
                match (money >= 2, production >= 1) {
                    (true, true) => Ok(Some(Question::options(Reaction::Go(Step::new(this, MARKET_CHOICE))).option(MARKET_BUY).option(MARKET_SELL))),
                    (true, false) => Ok(Some(energy_to_buy(this, money))),
                    (false, true) => sell_energy(g, p),
                    (false, false) => Ok(None),
                }
            }),
            go: Some(|g, p, step, reply| {
                match step.step {
                    MARKET_CHOICE if reply.tag == MARKET_SELL => return sell_energy(g, p),
                    MARKET_CHOICE => return Ok(Some(energy_to_buy(step.card, g.spendable_money(p)))),
                    MARKET_AMOUNT => {
                        let then = Then::Go(Step::with(step.card, MARKET_PAID, reply.amount));
                        g.defer(p, Act::Pay { amount: reply.amount * 2, steel: false, titanium: false, then })?;
                    }
                    _ => g.add_stock(p, ENERGY, step.data as i16),
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        ASTEROID_RIGHTS,
        Code {
            can_act: Some(|g, p, this| g.can_pay(p, 1) || g.stored(p, this) > 0),
            act: Some(|g, p, this| {
                let cards = g.cards_to_add(p, Some(Store::Asteroid), 0);
                let question = Question::options(Reaction::Go(Step::new(this, 0)));
                let spend = question.option(RIGHTS_TITANIUM).option(RIGHTS_PRODUCTION);
                if !g.can_pay(p, 1) {
                    return Ok(Some(spend));
                }
                if g.stored(p, this) > 0 {
                    return Ok(Some(spend.option_card(g, RIGHTS_ADD, Store::Asteroid, cards)));
                }
                if cards.len() == 1 {
                    return buy_asteroid(g, p, this);
                }
                Ok(Some(Question::cards(cards, 1, 1, Reaction::Go(Step::new(this, 1)))))
            }),
            go: Some(|g, p, step, reply| {
                if step.step == 1 || reply.tag == RIGHTS_ADD {
                    return buy_asteroid(g, p, reply.card);
                }
                g.remove_from_card(p, step.card, 1);
                if reply.tag == RIGHTS_TITANIUM {
                    g.add_stock(p, TITANIUM, 2);
                } else {
                    g.add_production(p, MONEY, 1)?;
                }
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // One microbe or animal on a card that collects them
    (
        MOHOLE_LAKE,
        Code {
            can_act: Some(|_, _, _| true),
            act: Some(|g, p, this| {
                let animals = g.cards_to_add(p, Some(Store::Animal), 0);
                let cards: CardSet = g.cards_to_add(p, Some(Store::Microbe), 0).iter().chain(animals.iter()).collect();
                match (cards.len(), cards.first()) {
                    (_, None) => {}
                    (1, Some(card)) => g.add_to_card(p, card, 1)?,
                    _ => return Ok(Some(Question::cards(cards, 1, 1, Reaction::Go(Step::new(this, 0))))),
                }
                Ok(None)
            }),
            go: Some(|g, p, _, reply| {
                g.add_to_card(p, reply.card, 1)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // The top card is shown and discarded, and one with a space tag gives an asteroid
    (
        ASTEROID_DEFLECTION_SYSTEM,
        Code {
            can_act: Some(|g, _, _| g.can_draw(1)),
            act: Some(|g, p, this| {
                let card = g.draw_top().ok_or(Refused::Broken("an empty deck"))?;
                if g.def(card).has(tag::SPACE) {
                    g.add_to_card(p, this, 1)?;
                }
                g.discard(card);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        SATURN_SURFING,
        Code {
            can_act: Some(|g, p, this| g.stored(p, this) > 0),
            act: Some(|g, p, this| {
                g.add_stock(p, MONEY, g.stored(p, this).min(5) as i16);
                g.remove_from_card(p, this, 1);
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    (
        TESLARACT,
        Code {
            can_act: Some(|g, p, _| g.players[p].production[ENERGY] > 0),
            act: Some(|g, p, _| {
                g.add_production_units(p, &[0, 0, 0, 1, -1, 0])?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
    // The question comes when all produce, see `Game::produce`
    (
        SUPERCAPACITORS,
        Code {
            go: Some(|g, p, _, reply| {
                g.finish_production(p, reply.amount as i16)?;
                Ok(None)
            }),
            ..Code::NONE
        },
    ),
];

const ROBOTS_DOUBLE: u8 = 0;
const ROBOTS_LINK: u8 = 1;

fn can_link(g: &Game, card: Card) -> bool {
    g.def(card).has(tag::SPACE) || g.def(card).has(tag::BUILDING)
}

/// Cards of the player whose action was used in this generation and could be used again, for the card `this` that does it.
pub(crate) fn used_actions(g: &Game, p: P, this: Card) -> CardSet {
    // For Project Inspection it is itself no card in the hand
    let has_hand = g.cards(Zone::Hand, p).any(|card| card != this);
    let fits = |&card: &Card| g.has(p, card) && listeners().action.has(card) && g.can_act(p, card) && (has_hand || !NEED_HAND.contains(&card));
    g.players[p].used.iter().filter(fits).collect()
}

/// Cards whose action needs any card in the hand.
const NEED_HAND: [Card; 2] = [FOCUSED_ORGANIZATION, CERES_TECH_MARKET];

/// One card for one energy, or one of as many cards as energy is spent.
const ENERGY_FOR_CARDS: Code = Code {
    can_act: Some(|g, p, _| g.players[p].stock[ENERGY] > 0 && g.can_draw(1)),
    act: Some(|g, p, this| {
        let there = (g.draw_pile().len() + g.discard_pile().len()) as i16;
        Ok(Some(Question::amount(1, g.players[p].stock[ENERGY].min(there), Reaction::Go(Step::new(this, 0)))))
    }),
    go: Some(|g, p, _, reply| {
        g.add_stock(p, ENERGY, -(reply.amount as i16));
        if reply.amount == 1 {
            g.draw_cards(p, 1);
        } else {
            g.defer(p, Act::DrawMany { count: reply.amount })?;
        }
        Ok(None)
    }),
    ..Code::NONE
};

const MARKET_BUY: u8 = 0;
const MARKET_SELL: u8 = 1;
/// Steps of Energy Market: what to do is chosen, how much to buy is chosen, it is paid.
const MARKET_CHOICE: u8 = 0;
const MARKET_AMOUNT: u8 = 1;
const MARKET_PAID: u8 = 2;

fn energy_to_buy(this: Card, money: i16) -> Question {
    Question::amount(1, money / 2, Reaction::Go(Step::new(this, MARKET_AMOUNT)))
}

fn sell_energy(g: &mut Game, p: P) -> Asks {
    g.add_production(p, ENERGY, -1)?;
    g.add_stock(p, MONEY, 8);
    Ok(None)
}

const RIGHTS_TITANIUM: u8 = 0;
const RIGHTS_PRODUCTION: u8 = 1;
const RIGHTS_ADD: u8 = 2;

/// The asteroid is there before it is paid.
fn buy_asteroid(g: &mut Game, p: P, card: Card) -> Asks {
    g.defer(p, Act::Pay { amount: 1, steel: false, titanium: false, then: Then::Nothing })?;
    g.add_to_card(p, card, 1)?;
    Ok(None)
}

/// How much of this energy turns into heat.
pub(crate) fn supercapacitors(energy: i16) -> Question {
    Question::amount(0, energy, Reaction::Go(Step::new(SUPERCAPACITORS, 0)))
}
