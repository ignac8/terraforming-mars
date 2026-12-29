//! What the bot answers to questions of promo cards: something sensible, not more. It hasn't learned these cards.

use super::view::View;
use crate::data::card::*;
use crate::def::*;
use crate::jobs::*;

/// What an option of a promo card is worth, and the card to choose with it. The tags are those of `src/cards/promo`.
pub(super) fn option(view: &View, q: &Question, step: Step, choice: &Choice) -> Option<(f64, u16)> {
    let (g, p) = (view.g, view.now());
    let price = p.stock[MONEY];
    let here = |card: Card| view.resource_worth(card, p);
    let best = |worth: &dyn Fn(Card) -> f64| {
        let cards = q.cards_of(g, choice.pick);
        cards.iter().map(|card| (worth(card), card.number())).reduce(|a, b| if b.0 > a.0 { b } else { a })
    };
    Some(match (step.card, step.step, choice.tag) {
        (CRASH_SITE_CLEANUP, _, unit) => (p.stock[unit as usize] * if unit as usize == STEEL { 2.0 } else { 1.0 }, 0),
        // Robots that a card can't use any more are worth nothing
        (SELF_REPLICATING_ROBOTS, _, 0) => best(&|card| g.on_card[card.0 as usize].min(view.cost(card).max(0) as u8) as f64)?,
        (SELF_REPLICATING_ROBOTS, ..) => best(&|card| view.cost(card).min(2) as f64 + 0.01 * view.cost(card) as f64)?,
        (ENERGY_MARKET, _, 0) => (0.0, 0),
        (ENERGY_MARKET, ..) => (8.0 * price - p.production[ENERGY], 0),
        (ASTEROID_RIGHTS, _, 0) => (2.0 * p.stock[TITANIUM], 0),
        (ASTEROID_RIGHTS, _, 1) => (p.production[MONEY], 0),
        (ASTRODRILL, 0, 0) => (3.0 * p.stock[TITANIUM] - here(ASTRODRILL), 0),
        (ASTEROID_RIGHTS, ..) | (ASTRODRILL, 0, 1) => {
            let (worth, card) = best(&here)?;
            (worth, if matches!(choice.pick, Pick::OnlyCardOf(_)) { 0 } else { card })
        }
        (ASTRODRILL, 0, _) => (p.stock[TITANIUM], 0),
        (ASTRODRILL, _, unit) => (p.stock[unit as usize], 0),
        (FACTORUM, _, 0) => (p.production[ENERGY], 0),
        (FACTORUM, ..) => (p.card - 3.0 * price, 0),
        (ST_JOSEPH_OF_CUPERTINO_MISSION, _, 0) => (p.card - 2.0 * price, 0),
        (NEPTUNIAN_POWER_CONSULTANTS, _, 0) => (p.production[ENERGY] + here(NEPTUNIAN_POWER_CONSULTANTS) - 5.0 * price, 0),
        (ST_JOSEPH_OF_CUPERTINO_MISSION | NEPTUNIAN_POWER_CONSULTANTS, ..) => (0.0, 0),
        (PHARMACY_UNION, _, 0) => (3.0 * p.tr, 0),
        (PHARMACY_UNION, ..) => (p.tr, 0),
        (RECYCLON, _, 0) => (p.production[PLANTS], 0),
        (RECYCLON, ..) => (0.1, 0),
        (SPLICE, _, 0) => (here(Card::of(step.data)), 0),
        (SPLICE, ..) => (2.0 * g.def(Card::of(step.data)).tags[tag::MICROBE] as f64 * price, 0),
        _ => return None,
    })
}

/// What a card is worth when a promo card asks for some of them.
pub(super) fn card(view: &View, asking: Card, card: Card) -> Option<f64> {
    let (g, p) = (view.g, view.now());
    let copied = || {
        g.def(card)
            .behavior
            .and_then(|b| b.production.as_ref())
            .map_or(0.0, |units| g.count_units(view.p, card, units).iter().zip(&p.production).map(|(&count, price)| count as f64 * price).sum())
    };
    Some(match asking {
        MOHOLE_LAKE | ASTEROID_RIGHTS => view.resource_worth(card, p),
        SOIL_ENRICHMENT => -view.resource_worth(card, p),
        ASTRA_MECHANICA => view.potential(card),
        CYBERIA_SYSTEMS => copied(),
        // Any action, and all cards are shown
        PROJECT_INSPECTION | PUBLIC_PLANS => 1.0,
        _ => return None,
    })
}
