//! What trades and colonies are worth.
//!
//! A FIRST ESTIMATE: only so that the bot trades and builds in a sensible way. Nothing here was learned from games yet.

use super::view::{Prices, View};
use crate::colonies::{Fee, Tile};
use crate::def::*;
use crate::state::*;

/// Trades on a tile in each generation, guessed.
const TRADES: f64 = 0.5;
/// What a card that has to be paid with another one is worth, as a part of a card.
const EXCHANGED: f64 = 0.4;

impl View<'_> {
    fn tile(&self, number: u8) -> Option<&Tile> {
        self.g.colony_tiles().iter().find(|tile| tile.number == number)
    }

    fn worth_of(&self, p: &Prices, (benefit, count): (Benefit, u8)) -> f64 {
        let each = match benefit {
            Benefit::Stock(unit) => p.stock[unit],
            Benefit::Production(unit) => p.production[unit],
            Benefit::Add(store) => self.g.cards_to_add(self.p, Some(store), 0).iter().map(|card| self.resource_worth(card, p)).fold(0.0, f64::max),
            Benefit::Draw => p.card,
            Benefit::DrawAndDiscard => EXCHANGED * p.card,
            Benefit::Ocean => self.oceans(p, 1.0),
        };
        count as f64 * each
    }

    pub fn worth_of_fee(&self, fee: Fee) -> f64 {
        let unit = match fee {
            Fee::Energy => ENERGY,
            Fee::Titanium => TITANIUM,
            Fee::Money => MONEY,
        };
        self.g.trade_cost(self.p, fee) as f64 * self.now().stock[unit]
    }

    /// The income of a trade after so many steps of the marker.
    pub fn worth_of_income(&self, number: u8, steps: u8) -> f64 {
        self.tile(number).map_or(0.0, |tile| self.worth_of(self.now(), tile.printed().trade[tile.raised(steps) as usize]))
    }

    /// A trade now: the income, and the bonuses for own colonies less those that others get.
    pub fn worth_of_trade(&self, number: u8) -> f64 {
        let (Some(tile), Some(colonies)) = (self.tile(number), self.g.colonies()) else { return 0.0 };
        let own = tile.colonies_of(self.p) as f64;
        let others = tile.count as f64 - own;
        self.worth_of_income(number, colonies.traders[self.p].offset) + (own - self.hurt * others) * self.worth_of(self.now(), tile.printed().owner)
    }

    /// The same trade in the next generation. The fleet comes back by then, so waiting saves nothing but the fee.
    pub fn worth_of_trade_later(&self, number: u8) -> f64 {
        0.5 * self.worth_of_trade(number)
    }

    /// The best of these tiles for a new colony and what it is worth: the bonus at once and those of later trades.
    pub fn best_tile_to_build(&self, tiles: Spaces) -> Option<(u8, f64)> {
        let worth = |number: u8| {
            let tile = self.tile(number)?;
            let printed = tile.printed();
            let now = self.worth_of(self.now(), *printed.build.get(tile.count as usize)?);
            Some((number, now + TRADES * self.remaining * self.worth_of(self.now(), printed.owner)))
        };
        bits(tiles).filter_map(worth).reduce(|a, b| if b.1 > a.1 { b } else { a })
    }
}
