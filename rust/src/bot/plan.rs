//! A gentle pull towards what the player already does: five directions that players go, and how much more each kind of card is worth to
//! somebody who is a step further along one. Nothing is locked in: the place is looked up anew for every decision.
//!
//! A step is one standard deviation between players of the same generation.
//! The directions: cards and science, building and power, space and Jovian, plants, cities and money.

use std::sync::LazyLock;

use super::learned::{PART, PLACE, SHIFT, WAYS};
use super::view::View;
use crate::cards::Sort;
use crate::data::{DEFS, ROWS};
use crate::def::*;
use crate::state::*;

/// What `SHIFT` prices, in its order.
fn kinds(def: &Def) -> [f64; SHIFT[0].len()] {
    let event = def.kind == Kind::Event;
    let tags = |tag: usize| if event { 0.0 } else { def.tags[tag] as f64 };
    let b = def.behavior.unwrap_or(&Behavior::NONE);
    let made = |unit: usize| match b.production {
        Some(production) => match production[unit] {
            Count::N(count) => count as f64,
            Count::Of(_) => 1.0,
        },
        None => 0.0,
    };
    let plants = b.stock.map_or(0.0, |stock| if let Count::N(count) = stock[PLANTS] { count as f64 } else { 1.0 });
    let one = |found: bool| if found { 1.0 } else { 0.0 };
    [
        tags(tag::SCIENCE),
        tags(tag::JOVIAN),
        tags(tag::SPACE),
        tags(tag::BUILDING),
        tags(tag::PLANT),
        tags(tag::EARTH),
        tags(tag::POWER),
        tags(tag::CITY),
        one(event),
        one(def.kind == Kind::Active),
        one(b.draw.is_some() || def.action.is_some_and(|action| action.draw.is_some())),
        made(PLANTS) + 0.25 * plants,
        (-made(ENERGY)).max(0.0),
        made(STEEL) + made(TITANIUM),
        b.temperature as f64 + b.oceans as f64,
        one(b.city.is_some() || b.city_at.is_some()),
        one(def.store == Some(Store::Animal)),
    ]
}

/// What the directions are read from: production, tags, kinds of cards and tiles.
fn counts(g: &Game, p: P) -> [f64; PART[0].len()] {
    let me = &g.players[p];
    let mut found = [0.0; PART[0].len()];
    for unit in MONEY..=HEAT {
        found[unit] = me.production[unit] as f64;
    }
    for tag in tag::BUILDING..=tag::CITY {
        found[6 + tag] = me.tags[tag] as f64;
    }
    found[16] = me.events as f64;
    found[17] = g.count_played(p, &g.sorts()[Sort::Active]) as f64;
    found[18] = g.count_played(p, &g.sorts()[Sort::Automated]) as f64;
    let own = g.owned[p] & g.tiles;
    found[20] = (own & g.greeneries).count_ones() as f64;
    found[21] = (own & g.cities).count_ones() as f64 + g.cities_off_mars(Some(p)) as f64;
    found
}

/// Steps along each direction, 0 for the usual player of this generation.
pub fn places(view: &View) -> [f64; WAYS] {
    let (g, p) = (view.g, view.p);
    let counts = counts(g, p);
    let at = (g.generation as usize - 1).min(PLACE[0].len() - 1);
    std::array::from_fn(|way| {
        let sum = counts.iter().zip(PART[way]).fold(0.0, |sum, (count, part)| sum + count * part);
        let (mean, spread) = PLACE[way][at];
        ((sum - mean) / spread.max(0.5)).clamp(-3.0, 3.0)
    })
}

/// M€ that the card is worth more to this player, for one step each at the full size.
pub fn pull(view: &View, places: &[f64; WAYS], card: Card) -> f64 {
    /// For each row of `DEFS`: one step along each direction.
    static ALONG: LazyLock<Vec<[f64; WAYS]>> = LazyLock::new(|| {
        let along = |kinds: &[f64], way: usize| kinds.iter().zip(SHIFT[way]).fold(0.0, |sum, (kind, shift)| sum + kind * shift);
        DEFS.iter().map(|def| kinds(def)).map(|kinds| std::array::from_fn(|way| along(&kinds, way))).collect()
    });
    let along = &ALONG[ROWS[view.g.setup.rebalance as usize][card.0 as usize] as usize];
    (0..WAYS).fold(0.0, |sum, way| sum + places[way] * along[way])
}
