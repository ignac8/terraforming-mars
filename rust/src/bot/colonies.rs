//! What trades and colonies are worth.
//!
//! A FIRST ESTIMATE: only so that the bot trades and builds in a sensible way. Nothing here was learned from games yet.

use super::view::{Prices, View};
use crate::colonies::{Fee, HUB_MONEY, Tile, Tiles};
use crate::data::LUNA;
use crate::data::card::*;
use crate::def::*;
use crate::jobs::*;
use crate::rules::Budget;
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
            Fee::Floater => return self.resource_worth(TITAN_FLOATING_LAUNCH_PAD, self.now()),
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
        let hub = if self.g.has(self.p, VENUS_TRADE_HUB) { HUB_MONEY as f64 * self.now().stock[MONEY] } else { 0.0 };
        hub + self.worth_of_income(number, colonies.traders[self.p].offset) + (own - self.hurt * others) * self.worth_of(self.now(), tile.printed().owner)
    }

    /// The same trade in the next generation. The fleet comes back by then, so waiting saves nothing but the fee.
    pub fn worth_of_trade_later(&self, number: u8) -> f64 {
        0.5 * self.worth_of_trade(number)
    }

    /// What cards declare about colonies and trades.
    pub fn worth_for_colonies(&self, b: &Behavior) -> f64 {
        let all = self.g.colony_tiles().iter().fold(0, |sum: Tiles, tile| sum | 1 << tile.number) as Spaces;
        let trade = bits(all).map(|number| self.worth_of_trade(number)).fold(0.0, f64::max);
        let colony = b.colony.map_or(0.0, |again| {
            let tiles = self.g.tiles_to_build(self.p, again, &Budget::default());
            self.best_tile_to_build(tiles as Spaces).map_or(0.0, |(_, worth)| worth)
        });
        let more = TRADES * trade * b.fleets as f64 + b.trade_offset as f64 + b.trade_discount as f64;
        colony + more * self.remaining
    }

    /// The tile to choose for this question, and what that is worth.
    pub fn best_tile(&self, q: &Question) -> Option<u8> {
        let income = |number: u8| self.worth_of_trade(number);
        let best = |worth: &dyn Fn(u8) -> f64| bits(q.spaces).reduce(|a, b| if worth(b) > worth(a) { b } else { a });
        match q.reaction {
            // One marker up, and another one down
            Reaction::Go(Step { card: MARKET_MANIPULATION, step: 1, .. }) => best(&|number| -income(number)),
            Reaction::Go(_) => best(&income),
            _ => self.best_tile_to_build(q.spaces).map(|(number, _)| number),
        }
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

/// What an option of these cards is worth. The tags are those of `src/cards/colonies.rs`.
pub(super) fn option(view: &View, q: &Question, step: Step, choice: &Choice) -> Option<(f64, u16)> {
    let (g, p) = (view.g, view.now());
    let here = view.resource_worth(step.card, p);
    Some(match (step.card, choice.tag) {
        (AIR_RAID, victim) => (g.players[victim as usize].rating as f64, 0),
        (JUPITER_FLOATING_STATION, 1) => (g.stored(view.p, step.card).min(4) as f64 * p.stock[MONEY], 0),
        (TITAN_FLOATING_LAUNCH_PAD, 1) => {
            let trade = bits(g.tiles_to_trade(view.p) as Spaces).map(|number| view.worth_of_trade(number)).fold(0.0, f64::max);
            (trade - here, 0)
        }
        (TITAN_SHUTTLES, 1) => (q.most as f64 * (p.stock[TITANIUM] - here), q.most),
        (JUPITER_FLOATING_STATION | TITAN_FLOATING_LAUNCH_PAD, _) => (here, 0),
        (TITAN_SHUTTLES, _) => (2.0 * here, 0),
        _ => return None,
    })
}

/// Whether the card asks for a colony on Luna although it is full, which the game allows with Poseidon at -4 M€ production and can't handle then.
pub fn builds_fourth(view: &View, card: Card) -> bool {
    matches!(card, MINORITY_REFUGE | PIONEER_SETTLEMENT)
        && view.g.players[view.p].production[MONEY] <= -4
        && view.g.colony_tiles().iter().any(|tile| tile.number == LUNA && !tile.has_room())
}
