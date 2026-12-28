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
    pub steel: bool,
    pub titanium: bool,
    /// 3 M€ each, for building cards with Martian Lumber Corp.
    pub plants: bool,
    /// 4 M€ each, for city and space cards with Carbon Nanosystems.
    pub graphene: bool,
    /// 1 M€ each, for oceans and asteroids as standard projects with Kuiper Cooperative.
    pub asteroids: bool,
    /// What is no longer there to pay with: heat that the card itself takes, or what was paid already.
    pub reserved: [i16; 6],
}

const PLANT_VALUE: i32 = 3;
const GRAPHENE_VALUE: i32 = 4;

/// Which tags count.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Tags {
    /// With wild tags, during an action or for a milestone.
    WithWild,
    Raw,
}

pub const MAX_OXYGEN: u8 = 14;
pub const MAX_TEMPERATURE: i8 = 8;
pub const MAX_OCEANS: u32 = 9;
pub const CARD_COST: i16 = 3;
pub const MILESTONE_COST: i16 = 8;
pub const GOALS: u8 = 3;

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
    /// Whether the player can pay with plants or graphene where the tags of a card allow it.
    pub plants: bool,
    pub graphene: bool,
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
        player.stock[MONEY] + if player.heat_is_money { player.stock[HEAT] } else { 0 }
    }

    pub fn can_afford(&self, p: P, budget: &Budget) -> bool {
        let player = &self.players[p];
        // All of it together can be more than the numbers of the state can hold
        let left: [i32; 6] = std::array::from_fn(|unit| player.stock[unit] as i32 - budget.reserved[unit] as i32);
        let mut usable = left[MONEY];
        if player.heat_is_money {
            usable += left[HEAT];
        }
        if budget.steel {
            usable += left[STEEL] * player.steel_value as i32;
        }
        if budget.titanium {
            usable += left[TITANIUM] * player.titanium_value as i32;
        }
        if self.has_promo() {
            let on = |allowed: bool, card: Card| if allowed { self.stored_if_played(p, card) as i32 } else { 0 };
            usable += if budget.plants { left[PLANTS] * PLANT_VALUE } else { 0 };
            usable += on(budget.graphene, CARBON_NANOSYSTEMS) * GRAPHENE_VALUE + on(budget.asteroids, KUIPER_COOPERATIVE);
        }
        left.iter().all(|&amount| amount >= 0) && budget.cost as i32 <= usable
    }

    /// Whether anything in the stock is below zero, which Moss can do to the plants. Then nothing is affordable but a
    /// plain number of M€ that the player has.
    pub fn is_short(&self, p: P) -> bool {
        self.players[p].stock.iter().any(|&amount| amount < 0)
    }

    /// As `can_afford` with a plain number: the game then doesn't look at the rest of the stock if the M€ are enough.
    pub fn can_pay(&self, p: P, cost: i16) -> bool {
        cost <= self.players[p].stock[MONEY] || self.can_afford(p, &Budget { cost, ..Budget::default() })
    }

    /// Whether the player has all this and it is enough. Too much is fine, and so is what can't be used here.
    pub fn is_enough(&self, p: P, payment: &Payment, budget: &Budget) -> bool {
        let player = &self.players[p];
        let has = |unit: usize, amount: u16| amount as i32 <= (player.stock[unit] - budget.reserved[unit]) as i32;
        let mut value = payment.money as i32;
        if budget.steel {
            value += payment.steel as i32 * player.steel_value as i32;
        }
        if budget.titanium {
            value += payment.titanium as i32 * player.titanium_value as i32;
        }
        if player.heat_is_money {
            value += payment.heat as i32;
        }
        if self.has_promo() {
            let (plants, graphene, asteroids) = (payment.plants as i32, payment.graphene as i32, payment.asteroids as i32);
            value += if budget.plants { plants * PLANT_VALUE } else { 0 };
            value += if budget.graphene { graphene * GRAPHENE_VALUE } else { 0 };
            value += if budget.asteroids { asteroids } else { 0 };
        }
        has(MONEY, payment.money)
            && has(STEEL, payment.steel)
            && has(TITANIUM, payment.titanium)
            && has(PLANTS, payment.plants)
            && has(HEAT, payment.heat)
            && (payment.graphene == 0 || payment.graphene <= self.stored_if_played(p, CARBON_NANOSYSTEMS) as u16)
            && (payment.asteroids == 0 || payment.asteroids <= self.stored_if_played(p, KUIPER_COOPERATIVE) as u16)
            && value >= budget.cost as i32
    }

    /// What the player pays for a card, in M€.
    pub fn card_cost(&self, p: P, card: Card) -> i16 {
        self.price(card, &self.discounts(p))
    }

    /// The same with discounts that are known already.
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

    /// What the cards in play take off the prices of this player's cards now.
    pub fn discounts(&self, p: P) -> Discounts {
        let mut found = Discounts::default();
        for source in self.listening(p, &listeners().discount) {
            for discount in self.def(source).discounts {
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

    pub fn budget(&self, card: Card, discounts: &Discounts) -> Budget {
        let def = self.def(card);
        let mut reserved = [0; 6];
        reserved[HEAT] = def.reserved_heat as i16;
        Budget {
            cost: self.price(card, discounts),
            steel: def.has(tag::BUILDING),
            titanium: def.has(tag::SPACE),
            plants: discounts.plants && def.has(tag::BUILDING),
            graphene: discounts.graphene && (def.has(tag::CITY) || def.has(tag::SPACE)),
            asteroids: false,
            reserved,
        }
    }

    pub fn project_cost(&self, p: P, project: Project, printed: u8) -> i16 {
        let discount: i16 = self
            .listening(p, &listeners().standard_project_discount)
            .filter_map(|card| Some(code(card).standard_project_discount?(self, p, card, project)))
            .sum();
        (printed as i16 - discount).max(0)
    }

    pub fn project_budget(&self, p: P, project: Project, printed: u8) -> Budget {
        let asteroids = self.has_promo() && matches!(project, Project::Aquifer | Project::Asteroid) && self.has(p, KUIPER_COOPERATIVE);
        Budget { cost: self.project_cost(p, project, printed), asteroids, ..Budget::default() }
    }

    pub fn can_do_project(&self, p: P, project: Project, printed: u8) -> bool {
        let budget = self.project_budget(p, project, printed);
        self.can_afford(p, &budget)
            && match project {
                Project::City => self.spaces_for(p, Place::City, Some(&budget)) != 0,
                Project::Greenery => self.spaces_for(p, Place::Greenery, Some(&budget)) != 0,
                _ => true,
            }
    }

    pub fn milestone_cost(&self, p: P) -> i16 {
        if self.has(p, NIRGAL_ENTERPRISES_TOURNAMENT) { 0 } else { MILESTONE_COST }
    }

    pub fn award_cost(&self, p: P) -> i16 {
        if self.has(p, NIRGAL_ENTERPRISES_TOURNAMENT) { 0 } else { 8 + 6 * self.awards_count as i16 }
    }

    // What counts

    pub fn tag_count(&self, p: P, tag: usize, tags: Tags) -> i16 {
        let counts = &self.players[p].tags;
        let wild = if tags == Tags::WithWild && tag != tag::WILD { counts[tag::WILD] } else { 0 };
        (counts[tag] + wild) as i16
    }

    pub fn different_tags(&self, p: P) -> i16 {
        let counts = &self.players[p].tags;
        let different = (0..tag::WILD).filter(|&tag| counts[tag] > 0).count() as i16;
        (different + counts[tag::WILD] as i16).min(TAGS_IN_GAME[self.setup.expansions as usize])
    }

    /// The same as if the player had this tag too.
    pub fn different_tags_with(&self, p: P, tag: usize) -> i16 {
        let more = (self.players[p].tags[tag] == 0) as i16;
        (self.different_tags(p) + more).min(TAGS_IN_GAME[self.setup.expansions as usize])
    }

    /// Played events. Pharmacy Union counts as one once it lies face down.
    pub fn events(&self, p: P) -> i16 {
        (self.players[p].events + (self.has_promo() && self.players[p].is_disabled) as u8) as i16
    }

    /// The player with Mons Insurance.
    pub(crate) fn insurer(&self) -> Option<P> {
        if self.has_promo() { self.seats().find(|&p| self.players[p].corporation == MONS_INSURANCE) } else { None }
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

    pub(crate) fn payable(&self, p: P, spaces: Spaces, budget: Option<&Budget>) -> Spaces {
        let board = self.board();
        if spaces & board.costly == 0 {
            return spaces;
        }
        let mut budget = budget.copied().unwrap_or_default();
        budget.cost += board.cost as i16;
        // Metal can pay for a card, but not for the space of its tile
        let space_alone = Budget { cost: board.cost as i16, reserved: budget.reserved, ..Budget::default() };
        if self.can_afford(p, &budget) && self.can_afford(p, &space_alone) { spaces } else { spaces & !board.costly }
    }

    /// Spaces that nobody else has claimed or built on.
    pub fn unclaimed(&self, p: P) -> Spaces {
        !self.others(p).fold(self.tiles, |sum, other| sum | self.owned[other])
    }

    pub fn land_for(&self, p: P, budget: Option<&Budget>) -> Spaces {
        let reserved = self.board().noctis.map_or(0, |space| 1 << space);
        self.payable(p, self.board().land & !reserved & !self.nomads & self.unclaimed(p), budget)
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
            return self.payable(p, board.ocean & self.unclaimed(p), budget);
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

    pub fn can_add_ocean(&self) -> bool {
        self.oceans.count_ones() < MAX_OCEANS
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
        let easier = |scale: i16| if r.max { -self.easier(p) * scale } else { self.easier(p) * scale };
        let level = match r.kind {
            Needs::Tag(tag) => {
                let others: i16 = if r.all { self.others(p).map(|other| self.tag_count(other, tag, Tags::Raw)).sum() } else { 0 };
                others + self.tag_count(p, tag, if r.max { Tags::Raw } else { Tags::WithWild })
            }
            Needs::Oceans => self.oceans.count_ones() as i16 + easier(1),
            Needs::Oxygen => self.oxygen as i16 + easier(1),
            Needs::Temperature => self.temperature as i16 + easier(2),
            Needs::Greeneries => (self.greeneries & mine).count_ones() as i16,
            Needs::Cities => (self.cities & mine).count_ones() as i16 + self.cities_off_mars((!r.all).then_some(p)),
            Needs::Production(unit) => self.players[p].production[unit],
            Needs::ResourceTypes => self.resource_types(p),
            Needs::PlantsRemoved => self.plants_removed as i16,
        };
        if r.max { level <= r.count as i16 } else { level >= r.count as i16 }
    }

    /// How many different resources the player has, on cards too.
    fn resource_types(&self, p: P) -> i16 {
        let stores = self.listening(p, &listeners().store).filter(|&card| self.stored(p, card) > 0).filter_map(|card| self.def(card).store);
        let kinds = stores.fold(0u16, |sum, store| sum | 1 << store as u16);
        (self.players[p].stock.iter().filter(|&&amount| amount > 0).count() + kinds.count_ones() as usize) as i16
    }

    fn easier(&self, p: P) -> i16 {
        self.listening(p, &listeners().easier)
            .filter(|&card| !self.def(card).easier_next_only || self.players[p].last_played == card)
            .map(|card| self.def(card).easier as i16)
            .sum()
    }

    pub fn can_play(&self, p: P, card: Card, discounts: &Discounts) -> bool {
        // Cheapest test first: most cards in a hand are too expensive
        let budget = self.budget(card, discounts);
        self.can_afford(p, &budget) && self.meets_requirements(p, card) && self.has_effects(p, card, &budget)
    }

    /// Whether the effects of the card can take place next to what `budget` takes.
    fn has_effects(&self, p: P, card: Card, budget: &Budget) -> bool {
        self.def(card).behavior.is_none_or(|behavior| self.can_execute(p, card, behavior, Some(budget)))
            && code(card).can_play.is_none_or(|can_play| can_play(self, p, card, budget))
    }

    /// Whether this payment for the card is enough and leaves the M€ for the space of its tile.
    pub fn pays_for(&self, p: P, card: Card, payment: &Payment, discounts: &Discounts) -> bool {
        let budget = self.budget(card, discounts);
        let mut reserved = budget.reserved;
        for (unit, amount) in [(MONEY, payment.money), (STEEL, payment.steel), (TITANIUM, payment.titanium), (PLANTS, payment.plants), (HEAT, payment.heat)] {
            reserved[unit] = reserved[unit].saturating_add(amount.min(i16::MAX as u16) as i16);
        }
        self.is_enough(p, payment, &budget) && self.has_effects(p, card, &Budget { reserved, ..Budget::default() })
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
        self.cards(Zone::Hand, p).chain(self.cards(Zone::Hosted, p)).filter(|&card| self.can_play(p, card, &discounts)).collect()
    }

    /// The effects that `part` is about.
    pub fn behavior(&self, part: &Part) -> Result<&'static Behavior, Refused> {
        let def = self.def(part.card);
        let whole = match part.which {
            Which::Play => def.behavior,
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

    /// The same, with `robots` also from the cards on Self-Replicating Robots.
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
            if money > 0 && !self.can_afford(p, &Budget { cost: money as i16, steel: spend.steel_too, titanium: spend.titanium_too, ..Budget::default() }) {
                return false;
            }
            if (STEEL..=HEAT).any(|unit| player.stock[unit] < spend.units[unit] as i16) || self.stored(p, card) < spend.here {
                return false;
            }
            if let Some(store) = spend.from_any
                && self.cards_to_add(p, Some(store), 1).is_empty()
            {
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
        if let [add] = b.add_to_any
            && add.must
        {
            let cards = self.cards_or_robots(p, add.store, add.min, add.robots);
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

    pub fn reaches(&self, p: P, milestone: Milestone) -> bool {
        let player = &self.players[p];
        let own = self.owned[p] & self.tiles;
        let spaces = |spaces: Spaces| (spaces & own).count_ones() as i16;
        let milestone_tags = |tag| self.tag_count(p, tag, Tags::WithWild);
        match milestone {
            Milestone::Terraformer => player.rating >= 35,
            Milestone::Mayor => spaces(self.cities) + self.cities_off_mars(Some(p)) >= 3,
            Milestone::Gardener => spaces(self.greeneries) >= 3,
            Milestone::Builder => milestone_tags(tag::BUILDING) >= 8,
            Milestone::Planner => self.len(Zone::Hand, p) >= 16,
            Milestone::Diversifier => self.different_tags(p) >= 8,
            Milestone::Tactician => self.table(p).filter(|&card| self.def(card).kind != Kind::Event && !self.def(card).requirements.is_empty()).count() >= 5,
            Milestone::PolarExplorer => spaces(self.board().bottom) >= 3,
            Milestone::Energizer => player.production[ENERGY] >= 6,
            Milestone::RimSettler => milestone_tags(tag::JOVIAN) >= 3,
            Milestone::Generalist => player.production.iter().all(|&production| production > 0),
            Milestone::Specialist => player.production.iter().any(|&production| production >= 10),
            Milestone::Ecologist => player.tags[tag::PLANT] + player.tags[tag::ANIMAL] + player.tags[tag::MICROBE] + player.tags[tag::WILD] >= 4,
            Milestone::Tycoon => self.projects_in_play(p) >= 15,
            Milestone::Legend => self.events(p) >= 5,
        }
    }

    fn projects_in_play(&self, p: P) -> i16 {
        self.len(Zone::Table, p) as i16 - self.players[p].events as i16
    }

    pub fn award_score(&self, p: P, award: Award) -> i16 {
        let player = &self.players[p];
        let own = self.owned[p] & self.tiles;
        let last = self.phase == Phase::End || self.phase == Phase::Production && self.is_terraformed();
        let coming = |unit: usize| if last { 0 } else { player.production[unit] };
        let spaces = |spaces: Spaces| (spaces & own).count_ones() as i16;
        match award {
            Award::Landlord => spaces(Spaces::MAX) + self.cities_off_mars(Some(p)),
            Award::Scientist => player.tags[tag::SCIENCE] as i16,
            Award::Banker => player.production[MONEY],
            Award::Thermalist => player.stock[HEAT] + coming(HEAT) + if last { 0 } else { player.stock[ENERGY] },
            Award::Miner => player.stock[STEEL] + coming(STEEL) + player.stock[TITANIUM] + coming(TITANIUM),
            Award::Cultivator => spaces(self.greeneries),
            Award::Magnate => self.count_played(p, &self.sorts().automated),
            Award::SpaceBaron => player.tags[tag::SPACE] as i16,
            Award::Excentric => self.listening(p, &listeners().store).map(|card| self.stored(p, card) as i16).sum(),
            Award::Contractor => player.tags[tag::BUILDING] as i16,
            Award::Celebrity => self.count_played(p, &self.sorts().dear),
            Award::Industrialist => player.stock[STEEL] + coming(STEEL) + if last { player.stock[ENERGY] } else { player.production[ENERGY] },
            Award::DesertSettler => spaces(self.board().south),
            Award::EstateDealer => spaces(around(self.board(), self.oceans)),
            Award::Benefactor => player.rating,
        }
    }

    pub fn is_terraformed(&self) -> bool {
        self.oxygen >= MAX_OXYGEN && self.temperature >= MAX_TEMPERATURE && !self.can_add_ocean()
    }

    fn award_points(&self, p: P) -> i16 {
        let mut points = 0;
        for &(award, _) in &self.awards[..self.awards_count as usize] {
            let award = self.board().awards[award as usize];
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
        self.points_by_kind(p).iter().sum()
    }

    /// The points for the rating, milestones, awards, greeneries, cities and cards.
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
