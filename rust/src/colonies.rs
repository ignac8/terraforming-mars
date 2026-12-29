//! Colony tiles: dealing them, building on them, trading with them, and what happens to them after a generation.
//!
//! A tile goes by its number in `data::COLONIES` everywhere. A program without expansions has no room for them.

use crate::cards::Asks;
use crate::data::card::{COLONY_TRADE_HUB, POSEIDON, STORMCRAFT_INCORPORATED, TITAN_FLOATING_LAUNCH_PAD, VENUS_TRADE_HUB};
use crate::data::{COLONIES, STANDARD_PROJECTS};
use crate::def::*;
use crate::jobs::*;
use crate::rules::Budget;
use crate::sizes::HAS_EXPANSIONS;
use crate::state::*;

/// M€ that Venus Trade Hub gives for each trade of its owner.
pub const HUB_MONEY: i16 = 3;

/// The most tiles of a game: seven with 5 players, and one that a corporation adds.
pub const TILES: usize = 8;
/// The most trade fleets of a player.
pub const FLEETS: u8 = 4;

/// A set of tiles, a bit for each.
pub type Tiles = u16;

/// A colony tile of a game.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Tile {
    pub number: u8,
    pub marker: u8,
    /// Who has the first `count` places.
    pub owners: [u8; Printed::MOST],
    pub count: u8,
    /// Whose fleet is there.
    pub visitor: Option<u8>,
    pub awake: bool,
}

/// What a player has for trading.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Trader {
    pub fleets: u8,
    /// Fleets that have traded in this generation.
    pub used: u8,
    /// Steps by which the marker goes up before a trade.
    pub offset: u8,
    pub discount: u8,
}

/// All that a game with Colonies has more than others.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Colonies {
    /// The first `count` are in the game.
    pub tiles: [Tile; TILES],
    pub count: u8,
    pub traders: [Trader; PLAYERS],
    pub giving: Giving,
}

/// The bonuses for the owners of a tile, while some of them still choose.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Giving {
    pub tile: u8,
    /// How many each player still gets after the one that they choose something for now.
    pub left: [u8; PLAYERS],
    /// How the game goes on when all have got theirs.
    pub then: Cont,
}

impl Giving {
    pub const NONE: Giving = Giving { tile: 0, left: [0; PLAYERS], then: Cont::Nothing };
}

/// What a trade can be paid with, in the order of the game.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Fee {
    /// One from Titan Floating Launch-pad, whose action this is.
    Floater,
    Energy,
    Titanium,
    Money,
}

impl Fee {
    pub const ALL: [(Fee, &str); 4] = [(Fee::Floater, "floater"), (Fee::Energy, "energy"), (Fee::Titanium, "titanium"), (Fee::Money, "money")];
}

/// The trades that a player can make: each of `tiles` with each of `fees`.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct Trades {
    /// Bits by the place in `Fee::ALL`.
    pub fees: u8,
    pub tiles: Tiles,
}

impl Tile {
    pub(crate) const NONE: Tile = Tile { number: 0, marker: 0, owners: [0; Printed::MOST], count: 0, visitor: None, awake: false };

    pub fn printed(&self) -> &'static Printed {
        &COLONIES[self.number as usize]
    }

    pub fn owners(&self) -> &[u8] {
        &self.owners[..self.count as usize]
    }

    pub fn has_room(&self) -> bool {
        (self.count as usize) < Printed::MOST
    }

    /// How many colonies this player has here.
    pub fn colonies_of(&self, p: P) -> u8 {
        self.owners().iter().filter(|&&owner| owner as P == p).count() as u8
    }

    /// The place of the marker if somebody with this offset trades here.
    pub fn raised(&self, offset: u8) -> u8 {
        (self.marker + offset).min(Printed::HIGHEST)
    }
}

impl Colonies {
    pub const NONE: Colonies =
        Colonies { tiles: [Tile::NONE; TILES], count: 0, traders: [Trader { fleets: 1, used: 0, offset: 0, discount: 0 }; PLAYERS], giving: Giving::NONE };

    pub fn tiles(&self) -> &[Tile] {
        &self.tiles[..self.count as usize]
    }

    /// Adds a tile behind the others.
    pub fn add(&mut self, tile: Tile) -> Done {
        *self.tiles.get_mut(self.count as usize).ok_or(Refused::Full)? = tile;
        self.count += 1;
        Ok(())
    }
}

impl Setup {
    /// The standard projects in the order in which the game offers them. Answers and `Menu::projects` count by these places.
    pub fn projects(&self) -> &'static [(Project, u8)] {
        let has = |module: u8| (HAS_EXPANSIONS && self.modules & module != 0) as usize;
        STANDARD_PROJECTS[has(module::VENUS) + 2 * has(module::COLONIES)]
    }
}

impl Game {
    /// Everything about colonies, in a game that has them.
    pub fn colonies(&self) -> Option<&Colonies> {
        if self.has_colonies() { self.colonies.first() } else { None }
    }

    pub(crate) fn colonies_mut(&mut self) -> Option<&mut Colonies> {
        if self.has_colonies() { self.colonies.first_mut() } else { None }
    }

    pub fn colony_tiles(&self) -> &[Tile] {
        self.colonies().map_or(&[], Colonies::tiles)
    }

    pub(crate) fn tile_mut(&mut self, number: u8) -> Result<&mut Tile, Refused> {
        let tiles = self.colonies_mut().map_or(&mut [][..], |colonies| &mut colonies.tiles[..colonies.count as usize]);
        tiles.iter_mut().find(|tile| tile.number == number).ok_or(Refused::NotAllowed)
    }

    fn trader_mut(&mut self, p: P) -> Result<&mut Trader, Refused> {
        self.colonies_mut().map(|colonies| &mut colonies.traders[p]).ok_or(Refused::Broken("no colonies in this game"))
    }

    /// Colonies of this player, or of all.
    pub fn count_colonies(&self, p: Option<P>) -> i16 {
        self.colony_tiles().iter().map(|tile| p.map_or(tile.count, |p| tile.colonies_of(p)) as i16).sum()
    }

    /// Deals the tiles as the game does with the same random numbers. The game then has them in the order of their names.
    pub(crate) fn deal_colonies(&mut self) -> Done {
        let mut left: Vec<u8> = (0..COLONIES.len() as u8).collect();
        let mut deck = Vec::with_capacity(left.len());
        while !left.is_empty() {
            deck.push(left.remove(self.rng.below(left.len())));
        }
        let count = self.count() + if self.count() == 2 { 3 } else { 2 };
        let mut dealt = deck.split_off(deck.len() - count);
        dealt.sort_by_key(|&number| COLONIES[number as usize].name);
        for number in dealt {
            let awake = COLONIES[number as usize].sleeps.is_none();
            self.colonies_mut().ok_or(Refused::Broken("no room for colonies"))?.add(Tile { number, marker: 1, awake, ..Tile::NONE })?;
        }
        Ok(())
    }

    /// Wakes the tiles that wait for a card that collects this.
    pub(crate) fn wake_tiles(&mut self, store: Option<Store>) {
        if store.is_some()
            && let Some(colonies) = self.colonies_mut()
        {
            colonies.tiles.iter_mut().filter(|tile| tile.printed().sleeps == store).for_each(|tile| tile.awake = true);
        }
    }

    /// All fleets come home after a generation. Those on the tiles stay until `tidy_colonies`, and the World Government comes before that.
    pub(crate) fn return_fleets(&mut self) {
        if let Some(colonies) = self.colonies_mut() {
            colonies.traders.iter_mut().for_each(|trader| trader.used = 0);
        }
    }

    /// The tiles are free again after a generation, and the markers go up.
    pub(crate) fn tidy_colonies(&mut self) {
        if let Some(colonies) = self.colonies_mut() {
            for tile in colonies.tiles.iter_mut().filter(|tile| tile.awake) {
                tile.marker = tile.raised(1);
                tile.visitor = None;
            }
        }
    }

    // Building

    /// Tiles where the player can build, with `budget` for what has to be paid besides. `again`: also where the player has a colony already.
    pub fn tiles_to_build(&self, p: P, again: bool, budget: &Budget) -> Tiles {
        let is_open = |tile: &&Tile| tile.awake && tile.has_room() && (again || tile.colonies_of(p) == 0);
        let can_have = |tile: &&Tile| {
            let ocean = || Budget { reds: self.reds_cost(p, &Raises::one(Parameter::Oceans)), ..*budget };
            tile.printed().build[0].0 != Benefit::Ocean || self.can_afford(p, &ocean())
        };
        self.colony_tiles().iter().filter(is_open).filter(can_have).fold(0, |sum, tile| sum | 1 << tile.number)
    }

    /// The choice for a new colony. Cards that name a tile don't look whether the player has a colony there.
    ///
    /// The game doesn't look for room either, and then gives a bonus that isn't printed. Here nothing is built instead.
    pub(crate) fn tiles_for_colony(&self, p: P, again: bool, only: Option<u8>) -> Tiles {
        match only {
            Some(number) => self.colony_tiles().iter().filter(|tile| tile.number == number && tile.has_room()).fold(0, |sum, tile| sum | 1 << tile.number),
            None => self.tiles_to_build(p, again, &Budget::default()),
        }
    }

    pub(crate) fn build_colony(&mut self, p: P, number: u8) -> Done {
        let tile = *self.tile_mut(number)?;
        let place = tile.count as usize;
        self.gain(p, *tile.printed().build.get(place).ok_or(Refused::NotAllowed)?)?;
        let tile = self.tile_mut(number)?;
        tile.owners[place] = p as u8;
        tile.count += 1;
        tile.marker = tile.marker.max(tile.count);
        for owner in self.seats() {
            if self.has(owner, POSEIDON) {
                self.add_production(owner, MONEY, 1)?;
            }
            if self.has(owner, COLONY_TRADE_HUB) {
                self.add_stock(owner, MONEY, 2);
            }
        }
        Ok(())
    }

    /// Puts another tile behind those of the game. It is awake if somebody has played a card for it already.
    pub(crate) fn add_colony_tile(&mut self, number: u8) -> Done {
        let store = COLONIES[number as usize].sleeps;
        let awake = store.is_none() || self.seats().any(|p| !self.cards_to_add(p, store, 0).is_empty());
        self.colonies_mut().ok_or(Refused::NotAllowed)?.add(Tile { number, marker: 1, awake, ..Tile::NONE })
    }

    // Trading

    /// More fleets, a higher marker and a discount, as a card declares them.
    pub(crate) fn improve_trades(&mut self, p: P, b: &Behavior) -> Done {
        let trader = self.trader_mut(p)?;
        trader.fleets = (trader.fleets + b.fleets).min(FLEETS);
        trader.offset += b.trade_offset;
        trader.discount += b.trade_discount;
        Ok(())
    }

    /// What the player pays for a trade in this way.
    pub fn trade_cost(&self, p: P, fee: Fee) -> i16 {
        let discount = self.colonies().map_or(0, |colonies| colonies.traders[p].discount) as i16;
        match fee {
            Fee::Floater => 1,
            Fee::Energy | Fee::Titanium => 3 - discount,
            Fee::Money => 9 - discount,
        }
    }

    /// Tiles that wait for a fleet, if the player has one left.
    pub fn tiles_to_trade(&self, p: P) -> Tiles {
        let Some(colonies) = self.colonies().filter(|colonies| colonies.traders[p].fleets > colonies.traders[p].used) else { return 0 };
        colonies.tiles().iter().filter(|tile| tile.awake && tile.visitor.is_none()).fold(0, |sum, tile| sum | 1 << tile.number)
    }

    pub fn trades(&self, p: P) -> Trades {
        let tiles = self.tiles_to_trade(p);
        if tiles == 0 {
            return Trades::default();
        }
        let can_pay = |fee: Fee| {
            let cost = self.trade_cost(p, fee);
            match fee {
                Fee::Floater => self.stored_if_played(p, TITAN_FLOATING_LAUNCH_PAD) > 0 && !self.players[p].used.has(TITAN_FLOATING_LAUNCH_PAD),
                Fee::Energy => self.players[p].stock[ENERGY] >= cost,
                Fee::Titanium => self.players[p].stock[TITANIUM] >= cost,
                Fee::Money => self.can_pay(p, cost),
            }
        };
        let fees = Fee::ALL.iter().enumerate().filter(|(_, one)| can_pay(one.0)).fold(0, |sum, (i, _)| sum | 1 << i);
        if fees == 0 { Trades::default() } else { Trades { fees, tiles } }
    }

    pub(crate) fn pay_and_trade(&mut self, p: P, fee: Fee, number: u8) -> Done {
        let cost = self.trade_cost(p, fee);
        match fee {
            Fee::Floater => {
                self.remove_from_card(p, TITAN_FLOATING_LAUNCH_PAD, 1);
                self.players[p].used.add(TITAN_FLOATING_LAUNCH_PAD);
            }
            Fee::Energy => self.add_stock(p, ENERGY, -cost),
            Fee::Titanium => self.add_stock(p, TITANIUM, -cost),
            Fee::Money => return self.defer(p, Act::Pay { amount: cost as u16, steel: false, titanium: false, then: Then::Trade(number) }),
        }
        self.trade(p, number)
    }

    /// Raises the marker first, and asks how far if it matters.
    pub(crate) fn trade(&mut self, p: P, number: u8) -> Done {
        let offset = self.trader_mut(p)?.offset;
        let tile = self.tile_mut(number)?;
        let (to, printed) = (tile.raised(offset), tile.printed());
        let steps = to - tile.marker;
        if steps > 0 && printed.asks && printed.trade[to as usize].0 != printed.trade[tile.marker as usize].0 {
            return self.defer(p, Act::RaiseMarker { tile: number, steps });
        }
        tile.marker = to;
        self.finish_trade(p, number)
    }

    /// How far to raise the marker, the most steps first.
    pub(crate) fn ask_to_raise(steps: u8, number: u8) -> Question {
        (0..=steps).rev().fold(Question::options(Reaction::RaiseMarker(number)), |question, steps| question.option(steps))
    }

    pub(crate) fn raise_marker(&mut self, p: P, number: u8, steps: u8) -> Done {
        let tile = self.tile_mut(number)?;
        tile.marker = tile.raised(steps);
        self.finish_trade(p, number)
    }

    fn finish_trade(&mut self, p: P, number: u8) -> Done {
        let tile = *self.tile_mut(number)?;
        self.gain(p, tile.printed().trade[tile.marker as usize])?;
        self.defer(p, Act::OwnersBonus { tile: number })?;
        self.tile_mut(number)?.visitor = Some(p as u8);
        self.trader_mut(p)?.used += 1;
        if self.has(p, VENUS_TRADE_HUB) {
            self.add_stock(p, MONEY, HUB_MONEY);
        }
        self.defer(p, Act::LowerMarker { tile: number })
    }

    pub(crate) fn lower_marker(&mut self, number: u8) -> Done {
        let tile = self.tile_mut(number)?;
        tile.marker = tile.count;
        Ok(())
    }

    // Bonuses

    pub(crate) fn gain(&mut self, p: P, benefit: (Benefit, u8)) -> Done {
        match benefit {
            (Benefit::Stock(unit), count) => self.add_stock(p, unit, count as i16),
            (Benefit::Production(unit), count) => self.add_production(p, unit, count as i16)?,
            (Benefit::Add(store), count) => self.defer(p, Act::AddTo { store: Some(store), count, min: 0, robots: false, tag: None })?,
            (Benefit::Draw, count) => self.defer(p, Act::DrawAll { count })?,
            (Benefit::DrawAndDiscard, _) => self.defer(p, Act::DrawAndDiscard)?,
            (Benefit::Ocean, _) => self.defer(p, Act::Ocean { on: On::OCEAN, bonuses: true, then: Then::Nothing })?,
        }
        Ok(())
    }

    /// The bonus for one colony, and what it asks. Cards and resources for cards come at once here, not after other jobs.
    pub(crate) fn owner_bonus(&mut self, p: P, number: u8) -> Asks {
        match self.tile_mut(number)?.printed().owner {
            (Benefit::Add(store), count) => self.run(p, Act::AddTo { store: Some(store), count, min: 0, robots: false, tag: None }),
            (Benefit::Draw, count) => self.run(p, Act::DrawAll { count }),
            benefit => self.gain(p, benefit).map(|()| None),
        }
    }

    /// Everybody with colonies there gets the bonuses, one player after the other. Those who have to choose something do it at the same time, and
    /// `then` waits for all of them. Returns whether somebody has to.
    pub(crate) fn start_bonuses(&mut self, number: u8, then: Cont) -> Result<bool, Refused> {
        let tile = *self.tile_mut(number)?;
        if let Some(colonies) = self.colonies_mut() {
            colonies.giving = Giving { tile: number, then, ..Giving::NONE };
        }
        for (i, &owner) in tile.owners().iter().enumerate() {
            if !tile.owners[..i].contains(&owner) {
                self.next_bonuses(owner, number, tile.colonies_of(owner as P))?;
            }
        }
        Ok(self.is_giving_bonuses())
    }

    /// The bonuses that are `left` for this player, until one asks something.
    fn next_bonuses(&mut self, owner: u8, tile: u8, mut left: u8) -> Done {
        let p = owner as P;
        while left > 0 {
            left -= 1;
            if let Some(question) = self.owner_bonus(p, tile)? {
                if self.waiting[p] != Waiting::No {
                    return Err(Refused::Broken("two questions for one player"));
                }
                self.waiting[p] = Waiting::Question(self.keep_question(question)?);
                self.colonies_mut().ok_or(Refused::NotAllowed)?.giving.left[p] = left;
                self.cont[p] = Cont::Bonuses(owner);
                return Ok(());
            }
        }
        Ok(())
    }

    fn is_giving_bonuses(&self) -> bool {
        self.seats().any(|p| matches!(self.cont[p], Cont::Bonuses(_)))
    }

    /// After an owner has chosen: what comes next, once all have got everything.
    pub(crate) fn go_on_with_bonuses(&mut self, owner: u8) -> Result<Cont, Refused> {
        let giving = &mut self.colonies_mut().ok_or(Refused::NotAllowed)?.giving;
        let (tile, left) = (giving.tile, std::mem::take(&mut giving.left[owner as usize]));
        self.next_bonuses(owner, tile, left)?;
        if self.is_giving_bonuses() {
            return Ok(Cont::Nothing);
        }
        Ok(self.colonies_mut().map_or(Cont::Nothing, |colonies| std::mem::replace(&mut colonies.giving, Giving::NONE).then))
    }

    // The space on Terra Cimmeria that comes with a colony

    /// That space, if there is one in this game.
    pub(crate) fn colony_space(&self) -> Option<u8> {
        if self.has_colonies() { self.board().colony } else { None }
    }

    // Stormcraft Incorporated, whose floaters are 2 heat each

    /// Floaters that the player can use as heat.
    pub fn floaters_for_heat(&self, p: P) -> i16 {
        if self.has_colonies() { self.stored_if_played(p, STORMCRAFT_INCORPORATED) as i16 } else { 0 }
    }

    /// Heat that the player can spend as heat.
    pub fn available_heat(&self, p: P) -> i16 {
        self.players[p].stock[HEAT] + 2 * self.floaters_for_heat(p)
    }

    /// Takes the heat, or asks how much of it to take in floaters. `then` comes after that.
    pub(crate) fn spend_heat(&mut self, p: P, amount: i16, then: Then) -> Done {
        let floaters = self.floaters_for_heat(p);
        if floaters > 0 {
            // What there is now. When the player answers, it can be less: Local Heat Trapping asks before heat for its price is gone
            let limits = [self.players[p].stock[HEAT].clamp(0, amount), floaters.min((amount + 1) / 2)].map(|most| most as u16);
            return self.ask_later(p, Priority::Default, Question::heat(amount as u16, limits, Reaction::SpendHeat(then)));
        }
        self.add_stock(p, HEAT, -amount);
        self.then(p, then, &Reply::NONE)
    }
}

impl Question {
    /// How to spend so much heat, with at most `limits` of heat and of floaters.
    fn heat(amount: u16, [heat, floaters]: [u16; 2], reaction: Reaction) -> Question {
        Question { ask: Ask::Heat, most: amount, spaces: heat as Spaces | (floaters as Spaces) << 16, reaction, ..Question::NONE }
    }

    /// The most heat and the most floaters that the question allows.
    pub fn heat_limits(&self) -> [u16; 2] {
        [self.spaces as u16, (self.spaces >> 16) as u16]
    }

    /// Whether this pays for the heat, with nothing left out that isn't needed.
    pub fn is_right_heat(&self, [heat, floaters]: [u16; 2]) -> bool {
        let limits = self.heat_limits();
        let is_there = heat <= limits[0] && floaters <= limits[1];
        let value = heat as u32 + 2 * floaters as u32;
        let amount = self.most as u32;
        is_there && value >= amount && (heat == 0 || value - 1 < amount) && (floaters == 0 || value - 2 < amount)
    }

    /// All right ways to pay so much, the one with the most heat first.
    pub fn ways_to_spend_heat(&self) -> impl Iterator<Item = [u16; 2]> + '_ {
        (0..=self.most.div_ceil(2)).map(|floaters| [self.most.saturating_sub(2 * floaters), floaters]).filter(|&way| self.is_right_heat(way))
    }
}
