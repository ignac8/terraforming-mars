//! Questions about a state that change nothing: costs, what is allowed, what counts.

use crate::cards::{Sorts, code, listeners, sorts};
use crate::data::TAGS_IN_GAME;
use crate::data::card::*;
use crate::def::*;
use crate::jobs::{Part, Payment, Which};
use crate::state::*;

/// What a card or project costs and what it can be paid with. The game's `CanAffordOptions`.
#[derive(Clone, Copy, Debug, Default)]
pub struct Budget {
    pub cost: i16,
    /// A bit for each `source` that is worth something here besides M€, and heat for those whose heat is money.
    pub with: u16,
    /// M€ for the Reds, see `Game::reds_cost`. Neither metal nor what is on cards can pay for them.
    pub reds: i16,
    /// What they are for, so that more can come to it: see `Game::raising`.
    pub raises: Raises,
    /// What is no longer there to pay with: heat that the card itself takes, or what was paid already.
    pub reserved: [i16; 6],
}

impl Budget {
    pub fn takes(&self, source: usize) -> bool {
        self.with >> source & 1 != 0
    }

    /// Whether anything but M€, metal and heat is worth something, which only some cards of expansions allow.
    pub fn takes_more(&self) -> bool {
        HAS_EXPANSIONS && self.with >> source::PLANTS != 0
    }
}

/// Which tags count.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Tags {
    /// With wild tags, during an action or for a milestone.
    WithWild,
    Raw,
}

pub const CARD_COST: i16 = 3;
pub const MILESTONE_COST: i16 = 8;
pub const GOALS: u8 = 3;
/// So many steps that a requirement for temperature, oxygen or oceans is always met.
pub const ANY_REQUIREMENT: u8 = 50;

/// All bits of the spaces that are next to one of `spaces`.
pub fn around(board: &Board, spaces: Spaces) -> Spaces {
    bits(spaces).fold(0, |sum, space| sum | board.next[space as usize])
}

/// What one player pays less for cards.
#[derive(Clone, Copy, Default, PartialEq, Debug)]
pub struct Discounts {
    pub every_card: i16,
    /// Whether there are any for tags.
    pub by_tag: bool,
    /// For each tag of this kind on the card.
    pub each_tag: [i16; tag::COUNT],
    /// For a card that has this tag, once.
    pub cards_with: [i16; tag::COUNT],
    /// For a card with requirements.
    pub demanding: i16,
    /// The player, if they have Self-Replicating Robots: cards there cost less by their robots.
    pub robots: Option<u8>,
    /// Whether the player can pay with plants, graphene or microbes where the tags of a card allow it.
    pub plants: bool,
    pub graphene: bool,
    pub microbes: bool,
    /// Whether there are microbes on one card only, for those who can pay with some.
    pub one_with_microbes: bool,
    pub floaters: bool,
    /// The same for floaters.
    pub one_with_floaters: bool,
}

impl Discounts {
    /// The price of a card, never below 0. `more`: what else it costs less.
    fn cost(&self, def: &Def, more: i16) -> i16 {
        let mut cost = def.cost as i16 - self.every_card - more;
        if !self.by_tag {
            return cost.max(0);
        }
        for (tag, &count) in def.tags.iter().enumerate() {
            cost -= self.each_tag[tag] * count as i16 + self.cards_with[tag] * (count > 0) as i16;
        }
        cost.max(0)
    }
}

impl Game {
    // Money

    pub fn spendable_money(&self, p: P) -> i16 {
        let player = &self.players[p];
        player.stock[MONEY] + if player.heat_is_money { self.available_heat(p) } else { 0 }
    }

    // Inline, as `price`, `budget`, `can_play` and `has_effects`: thinking asks them all the time, and with more callers the compiler stops doing it
    // by itself
    #[inline(always)]
    pub fn can_afford(&self, p: P, budget: &Budget) -> bool {
        let player = &self.players[p];
        // All of it together can be more than the numbers of the state can hold
        let mut left: [i32; 6] = std::array::from_fn(|unit| player.stock[unit] as i32 - budget.reserved[unit] as i32);
        left[HEAT] += 2 * self.floaters_for_heat(p) as i32;
        let mut usable = left[MONEY];
        if player.heat_is_money {
            usable += left[HEAT];
        }
        if (budget.reds as i32) > usable {
            return false;
        }
        if budget.takes(source::STEEL) {
            usable += left[STEEL] * player.steel_value as i32;
        }
        if budget.takes(source::TITANIUM) {
            usable += left[TITANIUM] * player.titanium_value as i32;
        }
        if budget.takes_more() {
            usable += if budget.takes(source::PLANTS) { left[PLANTS] * source::PLANT_VALUE as i32 } else { 0 };
            for (source, card, value) in source::on_cards() {
                usable += if budget.takes(source) { self.stored_if_played(p, card) as i32 * value as i32 } else { 0 };
            }
        }
        left.iter().all(|&amount| amount >= 0) && budget.cost as i32 + budget.reds as i32 <= usable
    }

    /// The same budget if this is raised too. The Reds take their M€ for all of it together.
    pub(crate) fn raising(&self, p: P, budget: &Budget, more: &Raises) -> Budget {
        let raises = budget.raises.and(more);
        Budget { reds: self.reds_cost(p, &raises), raises, ..*budget }
    }

    /// Whether anything in the stock is below zero, which Moss can do to the plants. Then nothing is affordable but a
    /// plain number of M€ that the player has: not even a rise of the rating that costs nothing.
    pub fn is_short(&self, p: P) -> bool {
        self.players[p].stock.iter().any(|&amount| amount < 0)
    }

    /// As `can_afford` with a plain number: the game then doesn't look at the rest of the stock if the M€ are enough.
    pub fn can_pay(&self, p: P, cost: i16) -> bool {
        cost <= self.players[p].stock[MONEY] || self.can_afford(p, &Budget { cost, ..Budget::default() })
    }

    /// Whether production comes at once too, by the printed Manutech or that of tournaments.
    pub fn has_manutech(&self, p: P) -> bool {
        self.has(p, MANUTECH_TOURNAMENT) || self.has_venus() && self.has(p, MANUTECH)
    }

    /// Whether the player has all this and it is enough. Too much is fine, and so is what can't be used here.
    pub fn is_enough(&self, p: P, payment: &Payment, budget: &Budget) -> bool {
        let player = &self.players[p];
        let has = |unit: usize, amount: u16| {
            let stock = if unit == HEAT { self.available_heat(p) } else { player.stock[unit] };
            amount as i32 <= (stock - budget.reserved[unit]) as i32
        };
        let worth = |source: usize, value: i16| if budget.takes(source) { payment[source] as i32 * value as i32 } else { 0 };
        let mut value = payment[source::MONEY] as i32;
        value += worth(source::STEEL, player.steel_value as i16) + worth(source::TITANIUM, player.titanium_value as i16);
        if player.heat_is_money {
            value += payment[source::HEAT] as i32;
        }
        if budget.takes_more() {
            value += worth(source::PLANTS, source::PLANT_VALUE);
            value += source::on_cards().map(|(source, _, value)| worth(source, value)).sum::<i32>();
        }
        payment.from_stock().all(|(unit, amount)| has(unit, amount))
            && (!payment.is_from_cards() || source::on_cards().all(|(source, card, _)| payment[source] <= self.stored_to_pay(p, card, budget) as u16))
            && value >= budget.cost as i32
    }

    /// What the player pays for a card, in M€.
    pub fn card_cost(&self, p: P, card: Card) -> i16 {
        self.price(card, &self.discounts(p))
    }

    /// The same with discounts that are known already.
    #[inline(always)]
    pub fn price(&self, card: Card, discounts: &Discounts) -> i16 {
        let def = self.def(card);
        if !self.has_promo() {
            return discounts.cost(def, 0);
        }
        let mut more = 0;
        if discounts.demanding > 0 && !def.requirements.is_empty() {
            more += discounts.demanding;
        }
        if let Some(p) = discounts.robots
            && self.holds(Zone::Hosted, p as P, card)
        {
            more += self.on_card[card.0 as usize] as i16;
        }
        discounts.cost(def, more)
    }

    /// Resources on a card that the player may not have played. Then there are none.
    pub fn stored_if_played(&self, p: P, card: Card) -> u8 {
        if self.has(p, card) { self.stored(p, card) } else { 0 }
    }

    /// How many of the resources on this card can be paid.
    pub fn stored_to_pay(&self, p: P, card: Card, budget: &Budget) -> u8 {
        let kept = card == PSYCHROPHILES && budget.takes(source::KEPT_MICROBE) || card == DIRIGIBLES && budget.takes(source::KEPT_FLOATER);
        self.stored_if_played(p, card).saturating_sub(kept as u8)
    }

    /// What the cards in play take off the prices of this player's cards now.
    pub fn discounts(&self, p: P) -> Discounts {
        let mut found = Discounts::default();
        for source in self.listening(p, &listeners().discount) {
            for discount in self.def(source).discounts {
                // A program without expansions has no cards with a Venus tag
                if discount.tag.is_some_and(|tag| tag >= tag::COUNT) {
                    continue;
                }
                let amount = discount.amount as i16;
                found.by_tag |= discount.tag.is_some();
                match discount.tag {
                    None => found.every_card += amount,
                    Some(tag) if discount.once => found.cards_with[tag] += amount,
                    Some(tag) => found.each_tag[tag] += amount,
                }
            }
            if let Some(discount) = code(source).discount {
                found.every_card += discount(self, p, source);
            }
        }
        if self.has_promo() {
            found.demanding = if self.has(p, CUTTING_EDGE_TECHNOLOGY) { 2 } else { 0 };
            found.robots = self.has(p, SELF_REPLICATING_ROBOTS).then_some(p as u8);
            found.plants = self.has(p, MARTIAN_LUMBER_CORP);
            found.graphene = self.has(p, CARBON_NANOSYSTEMS);
        }
        found.microbes = self.has_preludes() && self.has(p, PSYCHROPHILES);
        found.floaters = self.has_venus() && self.has(p, DIRIGIBLES);
        found.one_with_floaters = found.floaters && self.cards_to_add(p, Some(Store::Floater), 1).len() == 1;
        found.one_with_microbes = found.microbes && self.cards_to_add(p, Some(Store::Microbe), 1).len() == 1;
        found
    }

    /// Played cards of the player that are in this set, in no special order.
    pub(crate) fn listening(&self, p: P, set: &CardSet) -> impl Iterator<Item = Card> + use<> {
        self.players[p].played.and(set).iter()
    }

    /// How many cards of this set the player has played.
    pub(crate) fn count_played(&self, p: P, set: &CardSet) -> i16 {
        self.players[p].played.and(set).len() as i16
    }

    pub(crate) fn sorts(&self) -> &'static Sorts {
        sorts(self.setup.rebalance)
    }

    #[inline(always)]
    pub fn budget(&self, p: P, card: Card, discounts: &Discounts) -> Budget {
        let def = self.def(card);
        let mut reserved = [0; 6];
        reserved[HEAT] = def.reserved_heat as i16;
        let (is_building, is_space) = (def.has(tag::BUILDING), def.has(tag::SPACE));
        let mut with = source::metals(is_building, is_space);
        if HAS_EXPANSIONS {
            with |= source::only_if(discounts.plants && is_building, source::PLANTS)
                | source::only_if(discounts.microbes && def.has(tag::PLANT), source::MICROBES)
                | source::only_if(discounts.one_with_microbes && card == SOIL_ENRICHMENT, source::KEPT_MICROBE)
                | source::only_if(discounts.floaters && def.has(tag::VENUS), source::FLOATERS)
                | source::only_if(discounts.one_with_floaters && card == STRATOSPHERIC_BIRDS, source::KEPT_FLOATER)
                | source::only_if(discounts.graphene && (is_space || def.has(tag::CITY)), source::GRAPHENE);
        }
        let budget = Budget { cost: self.price(card, discounts), with, reserved, ..Budget::default() };
        if self.is_policy(Party::Reds) { self.raising(p, &budget, &self.raised_by_card(p, card)) } else { budget }
    }

    pub fn project_cost(&self, p: P, project: Project, printed: u8) -> i16 {
        let discount: i16 = self
            .listening(p, &listeners().standard_project_discount)
            .filter_map(|card| Some(code(card).standard_project_discount?(self, p, card, project)))
            .sum();
        (printed as i16 - discount).max(0)
    }

    /// What a standard project costs the player and what it can be paid with.
    pub fn project_budget(&self, p: P, project: Project, printed: u8) -> Budget {
        let asteroids = self.has_promo() && matches!(project, Project::Aquifer | Project::Asteroid) && self.has(p, KUIPER_COOPERATIVE);
        let science = self.has_preludes() && self.has(p, SPIRE);
        let with = source::only_if(asteroids, source::ASTEROIDS) | source::only_if(science, source::SCIENCE);
        let raises = match project {
            Project::Asteroid => Raises::one(Parameter::Temperature),
            Project::Aquifer => Raises::one(Parameter::Oceans),
            Project::Greenery => Raises::one(Parameter::Oxygen),
            Project::AirScrapping => Raises::one(Parameter::Venus),
            Project::PowerPlant | Project::City | Project::Colony => Raises::NONE,
        };
        self.raising(p, &Budget { cost: self.project_cost(p, project, printed), with, ..Budget::default() }, &raises)
    }

    /// The standard projects that the player can use, as bits by their places in `Setup::projects`.
    pub fn usable_projects(&self, p: P) -> u8 {
        let usable = |(i, &(project, printed)): (usize, &(Project, u8))| (self.can_do_project(p, project, printed) as u8) << i;
        self.setup.projects().iter().enumerate().map(usable).sum()
    }

    pub fn can_do_project(&self, p: P, project: Project, printed: u8) -> bool {
        let budget = self.project_budget(p, project, printed);
        self.can_afford(p, &budget)
            && match project {
                Project::City => self.spaces_for(p, Place::City, Some(&budget)) != 0,
                Project::Greenery => self.spaces_for(p, Place::Greenery, Some(&budget)) != 0,
                Project::Colony => self.tiles_to_build(p, false, &budget) != 0,
                Project::AirScrapping => self.has_venus(),
                _ => true,
            }
    }

    /// What the player pays for each card they buy. With two corporations both change it.
    pub fn card_price(&self, p: P) -> i16 {
        CARD_COST + self.listening(p, &listeners().card_price).map(|card| self.def(card).card_price as i16 - CARD_COST).sum::<i16>()
    }

    /// M€ for each ocean beside a tile that the player places.
    pub fn ocean_bonus(&self, p: P) -> i16 {
        if self.turmoil().is_some() && self.has(p, LAKEFRONT_RESORTS) { 3 } else { 2 }
    }

    fn is_nirgal(&self, p: P) -> bool {
        self.has(p, NIRGAL_ENTERPRISES_TOURNAMENT) || HAS_EXPANSIONS && self.has(p, NIRGAL_ENTERPRISES)
    }

    pub fn milestone_cost(&self, p: P) -> i16 {
        if self.is_nirgal(p) { 0 } else { MILESTONE_COST }
    }

    pub fn award_cost(&self, p: P) -> i16 {
        if self.is_nirgal(p) { 0 } else { 8 + 6 * self.awards_count as i16 }
    }

    // What counts

    pub fn tag_count(&self, p: P, tag: usize, tags: Tags) -> i16 {
        let counts = &self.players[p].tags;
        let wild = if tags == Tags::WithWild && tag != tag::WILD { counts[tag::WILD] } else { 0 };
        (counts[tag] + wild) as i16
    }

    pub fn different_tags(&self, p: P) -> i16 {
        let counts = &self.players[p].tags;
        let different = tag::kinds().filter(|&tag| counts[tag] > 0).count() as i16;
        (different + counts[tag::WILD] as i16).min(self.tags_in_game())
    }

    /// The same as if the player had this tag too.
    pub fn different_tags_with(&self, p: P, tag: usize) -> i16 {
        let more = (self.players[p].tags[tag] == 0) as i16;
        (self.different_tags(p) + more).min(self.tags_in_game())
    }

    /// Kinds of tags on the cards of this game, without wild and event tags.
    pub fn tags_in_game(&self) -> i16 {
        TAGS_IN_GAME + self.has_venus() as i16
    }

    /// Played events. Pharmacy Union counts as one once it lies face down.
    pub fn events(&self, p: P) -> i16 {
        (self.players[p].events + self.has_corporation_in_events(p) as u8) as i16
    }

    /// Whether Pharmacy Union lies among the events of the player.
    pub fn has_corporation_in_events(&self, p: P) -> bool {
        self.has_promo() && self.players[p].is_disabled
    }

    /// The player with Mons Insurance.
    pub(crate) fn insurer(&self) -> Option<P> {
        if self.has_promo() { self.seats().find(|&p| self.has(p, MONS_INSURANCE)) } else { None }
    }

    /// Whether every city costs its owner a point, because there are 10 animals on Vermin.
    pub fn is_infested(&self) -> bool {
        self.has_promo() && self.seats().any(|p| self.stored_if_played(p, VERMIN) >= 10)
    }

    pub fn is_protected(&self, p: P, unit: usize) -> bool {
        unit == PLANTS && (self.has(p, PROTECTED_HABITATS) || self.has(p, ASTEROID_DEFLECTION_SYSTEM))
    }

    pub fn lowest_production(unit: usize) -> i16 {
        if unit == MONEY { -5 } else { 0 }
    }

    pub fn can_lose_production(&self, p: P, unit: usize, count: i16) -> bool {
        self.players[p].production[unit] - Game::lowest_production(unit) >= count
    }

    /// Players whose production can be lowered, as bits.
    pub fn who_can_lose_production(&self, unit: usize, count: u8) -> u8 {
        self.seats().filter(|&p| self.can_lose_production(p, unit, count as i16)).fold(0, |sum, p| sum | 1 << p)
    }

    pub fn space_of(&self, card: Card) -> Option<u8> {
        bits(self.tiles).find(|&space| self.tile_card[space as usize] == card)
    }

    /// `points`: for victory points, where wild tags don't count.
    pub fn count_for(&self, p: P, card: Card, count: &Count, points: bool) -> i16 {
        match count {
            Count::N(n) => *n as i16,
            Count::Of(counter) => self.count_by(p, card, counter, points),
        }
    }

    pub fn count_by(&self, p: P, card: Card, c: &Counter, points: bool) -> i16 {
        let board = self.board();
        let near = if !c.next_to_this { Spaces::MAX } else { self.space_of(card).map_or(0, |space| board.next[space as usize]) };
        let mine = if c.all == Some(false) { self.owned[p] } else { Spaces::MAX };
        let mut sum = 0;
        if let Some(place) = c.cities {
            if place != Where::OffMars {
                sum += (self.cities & near & mine).count_ones() as i16;
            }
            if place != Where::OnMars && !c.next_to_this {
                sum += self.cities_off_mars((c.all == Some(false)).then_some(p));
            }
        }
        if c.oceans {
            sum += (self.oceans & near).count_ones() as i16;
        }
        if c.greeneries {
            sum += (self.greeneries & near & mine).count_ones() as i16;
        }
        if c.tags != 0 {
            let on_card = if self.has(p, card) { &[0; tag::COUNT] } else { &self.def(card).tags };
            if c.tags.is_power_of_two() {
                let tag = c.tags.trailing_zeros() as usize;
                if !c.others {
                    sum += self.tag_count(p, tag, if points { Tags::Raw } else { Tags::WithWild }) + on_card[tag] as i16;
                }
                if c.others || c.all == Some(true) {
                    sum += self.others(p).map(|other| self.tag_count(other, tag, Tags::Raw)).sum::<i16>();
                }
            } else {
                for tag in bits(c.tags) {
                    sum += (self.players[p].tags[tag as usize] + on_card[tag as usize]) as i16;
                }
                sum += self.players[p].tags[tag::WILD] as i16;
            }
        }
        if c.here {
            sum += self.stored(p, card) as i16;
        }
        if let Some(store) = c.stored {
            sum += self.stored_of(p, store);
        }
        if c.colonies {
            sum += self.count_colonies((c.all != Some(true)).then_some(p));
        }
        if c.events {
            sum += if c.all == Some(true) { self.seats().map(|p| self.events(p)).sum() } else { self.events(p) };
        }
        (sum * c.each as i16).div_euclid(c.per as i16)
    }

    pub fn count_units(&self, p: P, card: Card, units: &Units) -> [i16; 6] {
        let mut found = [0; 6];
        units.some().for_each(|(unit, count)| found[unit] = self.count_for(p, card, count, false));
        found
    }

    // Spaces

    /// Without those that ask for more than the player has. `times`: how often what is printed there is gained.
    pub(crate) fn payable(&self, p: P, spaces: Spaces, budget: Option<&Budget>, times: i8) -> Spaces {
        let board = self.board();
        let (costly, cost) = match self.colony_space() {
            Some(space) => (1 << space, Board::COLONY_COST as i16),
            None => (board.costly, board.cost as i16),
        };
        if spaces & costly == 0 {
            return spaces;
        }
        let mut budget = budget.copied().unwrap_or_default();
        let cost = cost * times as i16;
        budget.cost += cost;
        // A colony raises nothing
        if self.colony_space().is_none() {
            let gives_ocean = bits(board.costly).any(|space| board.bonus[space as usize][bonus::OCEAN] > 0);
            budget = self.raising(p, &budget, &Raises::of(if gives_ocean { Parameter::Oceans } else { Parameter::Temperature }, times));
        }
        // Metal can pay for a card, but not for the space of its tile
        let space_alone = Budget { cost, reds: budget.reds, reserved: budget.reserved, ..Budget::default() };
        if self.can_afford(p, &budget) && self.can_afford(p, &space_alone) { spaces } else { spaces & !costly }
    }

    /// Spaces that nobody else has claimed or built on.
    pub fn unclaimed(&self, p: P) -> Spaces {
        !self.others(p).fold(self.tiles, |sum, other| sum | self.owned[other])
    }

    pub fn land_for(&self, p: P, budget: Option<&Budget>) -> Spaces {
        let mut reserved = self.board().noctis.map_or(0, |space| 1 << space);
        if let Some(space) = self.colony_space() {
            let mut budget = budget.copied().unwrap_or_default();
            budget.cost += Board::COLONY_COST as i16;
            if self.tiles_to_build(p, false, &budget) == 0 {
                reserved |= 1 << space;
            }
        }
        self.payable(p, self.board().land & !reserved & !self.nomads & self.unclaimed(p) & !self.too_many_delegates(p, 1), budget, 1)
    }

    /// Land without a tile or a marker, also of the player's own.
    pub fn free_land(&self) -> Spaces {
        let taken = self.owned.iter().fold(self.tiles, |sum, spaces| sum | spaces);
        self.board().land & !taken & !self.board().noctis.map_or(0, |space| 1 << space)
    }

    /// Where the player can place a tile, with `budget` for what has to be paid besides the costs of the space.
    pub fn spaces_for(&self, p: P, place: Place, budget: Option<&Budget>) -> Spaces {
        let board = self.board();
        if place == Place::Ocean {
            return self.payable(p, board.ocean & self.unclaimed(p), budget, 1);
        }
        let land = self.land_for(p, budget);
        match place {
            Place::Land | Place::Ocean => land,
            Place::City => land & !around(board, self.cities),
            Place::AwayFromCities => land & !around(board, self.cities),
            Place::Isolated => land & !around(board, self.tiles),
            Place::Volcanic => {
                if board.volcanic == 0 {
                    land
                } else {
                    land & board.volcanic
                }
            }
            Place::Greenery => {
                let beside = land & around(board, self.owned[p] & self.tiles);
                if beside == 0 { land } else { beside }
            }
        }
    }

    /// Where the player can place a greenery on `place`, which raises oxygen.
    pub fn spaces_for_greenery(&self, p: P, place: Place) -> Spaces {
        self.spaces_for(p, place, Some(&self.raising(p, &Budget::default(), &Raises::one(Parameter::Oxygen))))
    }

    pub fn can_add_ocean(&self) -> bool {
        self.steps_left(Parameter::Oceans) > 0
    }

    // Cards

    pub fn meets_requirements(&self, p: P, card: Card) -> bool {
        let requirements = self.def(card).requirements;
        if requirements.is_empty() {
            return true;
        }
        // A wild tag can stand for only one of several tags
        let (mut asked, mut there) = (0, 0);
        for r in requirements {
            if let Needs::Tag(tag) = r.kind
                && !r.all
                && !r.max
            {
                asked += 1;
                there += (self.players[p].tags[tag] > 0) as i16;
            }
        }
        if asked > 1 && there + (self.players[p].tags[tag::WILD] as i16) < asked {
            return false;
        }
        requirements.iter().all(|r| self.meets(p, r))
    }

    /// Whether the player meets this requirement, looked at alone.
    pub fn meets(&self, p: P, r: &Requirement) -> bool {
        let mine = if r.all { Spaces::MAX } else { self.owned[p] };
        let level = match r.kind {
            Needs::Tag(tag) => {
                let others: i16 = if r.all { self.others(p).map(|other| self.tag_count(other, tag, Tags::Raw)).sum() } else { 0 };
                others + self.tag_count(p, tag, if r.max { Tags::Raw } else { Tags::WithWild })
            }
            Needs::Level(what) => {
                let easier = self.easier(p, what) * Parameter::STEP[what as usize] as i16;
                self.level(what) as i16 + if r.max { -easier } else { easier }
            }
            Needs::Greeneries => (self.greeneries & mine).count_ones() as i16,
            Needs::Cities => (self.cities & mine).count_ones() as i16 + self.cities_off_mars((!r.all).then_some(p)),
            Needs::Production(unit) => self.players[p].production[unit],
            Needs::Rating => self.players[p].rating,
            Needs::Party(party) => self.turmoil().map_or(0, |government| (government.ruling == party || government.delegates[party as usize][p] >= 2) as i16),
            Needs::PartyLeaders => self.led_parties(p),
            Needs::Chairman => self.is_chairman(p) as i16,
            Needs::ResourceTypes => {
                if HAS_EXPANSIONS {
                    self.resource_types(p)
                } else {
                    0
                }
            }
            Needs::PlantsRemoved => self.plants_removed as i16,
            Needs::Colonies => self.count_colonies((!r.all).then_some(p)),
            Needs::Stored(store) => self.stored_of(p, store),
        };
        if r.max { level <= r.count as i16 } else { level >= r.count as i16 }
    }

    /// How many resources of this kind lie on the player's cards.
    pub fn stored_of(&self, p: P, store: Store) -> i16 {
        self.listening(p, &listeners().store).filter(|&card| self.def(card).store == Some(store)).map(|card| self.stored(p, card) as i16).sum()
    }

    /// By how many steps requirements for this parameter are easier for all cards of this player.
    pub fn always_easier(&self, p: P, what: Parameter) -> i16 {
        let always = self.listening(p, &listeners().easier).filter_map(|card| self.def(card).easier).filter(|easier| !easier.next_only);
        always.filter(|easier| easier.what.is_none_or(|only| only == what)).map(|easier| easier.steps as i16).sum()
    }

    /// How many different resources the player has, on cards too.
    fn resource_types(&self, p: P) -> i16 {
        let stores = self.listening(p, &listeners().store).filter(|&card| self.stored(p, card) > 0).filter_map(|card| self.def(card).store);
        let kinds = stores.fold(0u16, |sum, store| sum | 1 << store as u16);
        (self.players[p].stock.iter().filter(|&&amount| amount > 0).count() + kinds.count_ones() as usize) as i16
    }

    /// By how many steps the player's requirements for this parameter are easier now.
    fn easier(&self, p: P, what: Parameter) -> i16 {
        let player = &self.players[p];
        let others: i16 = self
            .listening(p, &listeners().easier)
            .filter_map(|card| self.def(card).easier.filter(|easier| !easier.next_only || player.last_played == card))
            .filter(|easier| easier.what.is_none_or(|only| only == what))
            .map(|easier| easier.steps as i16)
            .sum();
        if !self.has_preludes() {
            return others;
        }
        let next = if player.last_played == ECOLOGY_EXPERTS { ANY_REQUIREMENT } else { 0 };
        others + (next + player.easier) as i16
    }

    #[inline(always)]
    pub fn can_play(&self, p: P, card: Card, discounts: &Discounts) -> bool {
        // Cheapest test first: most cards in a hand are too expensive
        let budget = self.budget(p, card, discounts);
        self.can_afford(p, &budget) && self.meets_requirements(p, card) && self.has_effects(p, card, &budget)
    }

    /// Whether the effects of the card can take place next to what `budget` takes.
    #[inline(always)]
    pub(crate) fn has_effects(&self, p: P, card: Card, budget: &Budget) -> bool {
        self.def(card).behavior.is_none_or(|behavior| self.can_execute(p, card, behavior, Some(budget)))
            && code(card).can_play.is_none_or(|can_play| can_play(self, p, card, budget))
    }

    /// Whether this payment for the card is enough and leaves the M€ for the space of its tile and for the Reds.
    pub fn pays_for(&self, p: P, card: Card, payment: &Payment, discounts: &Discounts) -> bool {
        let budget = self.budget(p, card, discounts);
        let mut reserved = budget.reserved;
        for (unit, amount) in payment.from_stock() {
            reserved[unit] = reserved[unit].saturating_add(amount.min(i16::MAX as u16) as i16);
        }
        self.is_enough(p, payment, &budget) && self.has_effects(p, card, &Budget { reserved, reds: budget.reds, raises: budget.raises, ..Budget::default() })
    }

    pub fn can_act(&self, p: P, card: Card) -> bool {
        self.def(card).action.is_none_or(|action| self.can_execute(p, card, action, None)) && code(card).can_act.is_none_or(|can_act| can_act(self, p, card))
    }

    /// Cards of the player whose action can be used now.
    pub fn usable_actions(&self, p: P) -> CardSet {
        self.listening(p, &listeners().action).filter(|&card| self.can_use(p, card)).collect()
    }

    /// All cards on Self-Replicating Robots.
    pub fn hosted(&self) -> CardSet {
        self.seats().flat_map(|p| self.cards(Zone::Hosted, p)).collect()
    }

    /// Whether this played card has an action that can be used now.
    pub fn can_use(&self, p: P, card: Card) -> bool {
        let player = &self.players[p];
        player.played.has(card) && listeners().action.has(card) && !player.used.has(card) && self.can_act(p, card)
    }

    pub fn playable_cards(&self, p: P) -> CardSet {
        let discounts = self.discounts(p);
        let mut cards: CardSet = self.cards(Zone::Hand, p).filter(|&card| self.can_play(p, card, &discounts)).collect();
        if self.has_promo() {
            self.cards(Zone::Hosted, p).filter(|&card| self.can_play(p, card, &discounts)).for_each(|card| cards.add(card));
        }
        cards
    }

    /// The effects that `part` is about.
    pub fn behavior(&self, part: &Part) -> Result<&'static Behavior, Refused> {
        let def = self.def(part.card);
        let whole = match part.which {
            Which::Play | Which::Again => def.behavior,
            Which::Action => def.action,
            Which::First => def.first,
        }
        .ok_or(Refused::Broken("no such effects"))?;
        Ok(if part.or == Part::ALL { whole } else { &whole.or[part.or as usize] })
    }

    /// Cards of the player that can get resources: of one kind or any, with at least `min` on them.
    pub fn cards_to_add(&self, p: P, store: Option<Store>, min: u8) -> CardSet {
        let fits = |&card: &Card| self.def(card).store.is_some_and(|other| store.is_none_or(|store| store == other)) && self.stored(p, card) >= min;
        self.listening(p, &listeners().store).filter(fits).collect()
    }

    /// Cards of the player that can get these resources, with `tag` only those with this tag or a wild one.
    pub fn cards_for(&self, p: P, store: Option<Store>, min: u8, robots: bool, tag: Option<usize>) -> CardSet {
        let cards = self.cards_or_robots(p, store, min, robots);
        let Some(tag) = tag else { return cards };
        cards.iter().filter(|&card| self.def(card).has(tag) || self.def(card).has(tag::WILD)).collect()
    }

    /// As `cards_to_add`, with `robots` also from the cards on Self-Replicating Robots.
    pub fn cards_or_robots(&self, p: P, store: Option<Store>, min: u8, robots: bool) -> CardSet {
        let mut cards = self.cards_to_add(p, store, min);
        if robots {
            let fits = |&card: &Card| (store.is_none() || self.def(card).store == store) && self.on_card[card.0 as usize] >= min;
            self.cards(Zone::Hosted, p).filter(fits).for_each(|card| cards.add(card));
        }
        cards
    }

    /// Cards with at least `min` resources that the player can take, each with its owner.
    pub fn cards_to_take_from(&self, p: P, store: Store, whose: Whose, min: i16) -> impl Iterator<Item = (P, Card)> + '_ {
        let owners = self.seats().filter(move |&owner| if owner == p { whose != Whose::Others } else { whose != Whose::Own });
        owners.flat_map(move |owner| {
            let safe = owner != p && matches!(store, Store::Animal | Store::Microbe) && self.has(owner, PROTECTED_HABITATS);
            self.listening(owner, &listeners().store)
                .filter(move |&card| {
                    let (def, stored) = (self.def(card), self.stored(owner, card) as i16);
                    !safe && def.store == Some(store) && !def.protected && stored > 0 && stored >= min
                })
                .map(move |card| (owner, card))
        })
    }

    /// Whether declared effects can be carried out. The game's `canExecute`.
    pub fn can_execute(&self, p: P, card: Card, b: &Behavior, budget: Option<&Budget>) -> bool {
        let player = &self.players[p];
        if let Some(production) = &b.production {
            let change = self.count_units(p, card, production);
            if (0..6).any(|unit| player.production[unit] + change[unit] < Game::lowest_production(unit)) {
                return false;
            }
        }
        if !b.or.is_empty() && !b.or.iter().any(|sub| self.can_execute(p, card, sub, budget)) {
            return false;
        }
        if let Some(draw) = &b.draw
            && !self.can_draw(self.count_for(p, card, &draw.count, false) as usize)
        {
            return false;
        }
        if let Some(spend) = &b.spend {
            let money = spend.units[MONEY];
            let reds = self.reds_cost(p, &self.raised_by(p, card, b));
            if money > 0
                && !self.can_afford(p, &Budget { cost: money as i16, with: source::metals(spend.steel_too, spend.titanium_too), reds, ..Budget::default() })
            {
                return false;
            }
            if reds > 0 {
                // Each thing that is spent is looked at alone
                let mut reserved = [0; 6];
                reserved[HEAT] = spend.units[HEAT] as i16;
                if !self.can_afford(p, &Budget { reds, reserved, ..Budget::default() }) {
                    return false;
                }
            }
            if (STEEL..HEAT).any(|unit| player.stock[unit] < spend.units[unit] as i16)
                || self.available_heat(p) < spend.units[HEAT] as i16
                || self.stored(p, card) < spend.here
            {
                return false;
            }
            if HAS_EXPANSIONS
                && let Some(store) = spend.from_any
                && self.cards_to_add(p, Some(store), 1).is_empty()
            {
                return false;
            }
            if spend.cards > 0 && self.cards(Zone::Hand, p).filter(|&other| other != card).count() < spend.cards as usize {
                return false;
            }
        }
        if let Some((store, count, whose)) = &b.remove_from_any
            && self.cards_to_take_from(p, *store, *whose, self.count_for(p, card, count, false)).next().is_none()
        {
            return false;
        }
        if let Some((unit, count)) = b.decrease_any
            && self.who_can_lose_production(unit, count) == 0
        {
            return false;
        }
        if let Some(count) = &b.delegates
            && self.turmoil().is_none_or(|government| (government.reserve[p] as i16) < self.count_for(p, card, count, false))
        {
            return false;
        }
        if let Some(place) = b.city
            && self.spaces_for(p, place, budget) == 0
        {
            return false;
        }
        if let Some(place) = b.city_at
            && self.off_mars[place as usize].is_some()
        {
            return false;
        }
        if let Some(place) = b.greenery
            && self.spaces_for(p, place, budget) == 0
        {
            return false;
        }
        if let Some((_, place)) = b.tile
            && self.spaces_for(p, place, budget) == 0
        {
            return false;
        }
        if let Some(again) = b.colony
            && self.tiles_to_build(p, again, &budget.copied().unwrap_or_default()) == 0
        {
            return false;
        }
        if let [add] = b.add_to_any
            && add.must
        {
            let cards = self.cards_for(p, add.store, add.min, add.robots, add.tag);
            let takes_from_itself = b.spend.is_some_and(|spend| spend.here > 0);
            if cards.is_empty() || takes_from_itself && cards.len() == 1 && cards.has(card) {
                return false;
            }
        }
        true
    }

    // Goals

    pub fn is_claimed(&self, milestone: u8) -> bool {
        self.milestones[..self.milestones_count as usize].iter().any(|&(which, _)| which == milestone)
    }

    pub fn is_funded(&self, award: u8) -> bool {
        self.awards[..self.awards_count as usize].iter().any(|&(which, _)| which == award)
    }

    pub fn is_terraformed(&self) -> bool {
        [Parameter::Oxygen, Parameter::Temperature, Parameter::Oceans].iter().all(|&what| self.steps_left(what) <= 0)
    }

    fn award_points(&self, p: P) -> i16 {
        let mut points = 0;
        for &(award, _) in &self.awards[..self.awards_count as usize] {
            let award = self.goals().awards[award as usize];
            let score = self.award_score(p, award);
            let better = self.others(p).filter(|&other| self.award_score(other, award) > score).count();
            // Nobody is second with two players or after two first places
            points += match better {
                0 => 5,
                1 if self.count() > 2 => 2,
                _ => 0,
            };
        }
        points
    }

    /// The points that the player would have if the game ended now.
    pub fn points(&self, p: P) -> i16 {
        self.points_by_kind(p).iter().sum::<i16>() + self.government_points(p)
    }

    /// The points for the rating, milestones, awards, greeneries, cities and cards. Those for the government aren't here.
    pub fn points_by_kind(&self, p: P) -> [i16; 6] {
        let own = self.owned[p];
        let count = |spaces: Spaces| spaces.count_ones() as i16;
        let milestones = self.milestones[..self.milestones_count as usize].iter().filter(|&&(_, by)| by as usize == p).count() as i16;
        let cities = bits(own & self.cities).map(|city| count(self.board().next[city as usize] & self.greeneries)).sum();
        let cards = self.listening(p, &listeners().points).map(|card| match &self.def(card).points {
            Points::None => 0,
            Points::N(n) => *n as i16,
            Points::Of(counter) => self.count_for(p, card, &Count::Of(counter), true),
            Points::Code => code(card).points.map_or(0, |points| points(self, p, card)),
        });
        let cards = cards.sum::<i16>() - if self.is_infested() { count(own & self.cities) + self.cities_off_mars(Some(p)) } else { 0 };
        [self.players[p].rating, 5 * milestones, self.award_points(p), count(own & self.greeneries), cities, cards]
    }
}
