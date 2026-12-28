//! Questions about a state that change nothing: costs, what is allowed, what counts.

use crate::cards::{Sorts, code, listeners, sorts};
use crate::data::card::*;
use crate::data::{STANDARD_PROJECTS, TAGS_IN_GAME};
use crate::def::*;
use crate::jobs::{Part, Payment, Which};
use crate::state::*;

/// What a card or project costs and what it can be paid with. The game's `CanAffordOptions`.
#[derive(Clone, Copy, Debug, Default)]
pub struct Budget {
    pub cost: i16,
    pub steel: bool,
    pub titanium: bool,
    /// The microbes of Psychrophiles.
    pub microbes: bool,
    /// The science of Spire.
    pub science: bool,
    /// M€ for the Reds, see `Game::reds_cost`. Neither metal nor what is on cards can pay for them.
    pub reds: i16,
    /// What is no longer there to pay with: heat that the card itself takes, or what was paid already.
    pub reserved: [i16; 6],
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
/// What a microbe of Psychrophiles and a science resource of Spire pay.
pub const ON_CARD_VALUE: i32 = 2;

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
}

impl Discounts {
    /// The price of a card, never below 0.
    pub fn cost(&self, def: &Def) -> i16 {
        let mut cost = def.cost as i16 - self.every_card;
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
        if (budget.reds as i32) > usable {
            return false;
        }
        if budget.steel {
            usable += left[STEEL] * player.steel_value as i32;
        }
        if budget.titanium {
            usable += left[TITANIUM] * player.titanium_value as i32;
        }
        if budget.microbes {
            usable += ON_CARD_VALUE * self.stored_if_there(p, PSYCHROPHILES) as i32;
        }
        if budget.science {
            usable += ON_CARD_VALUE * self.stored_if_there(p, SPIRE) as i32;
        }
        left.iter().all(|&amount| amount >= 0) && budget.cost as i32 + budget.reds as i32 <= usable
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
        if budget.microbes {
            value += payment.microbes as i32 * ON_CARD_VALUE;
        }
        if budget.science {
            value += payment.science as i32 * ON_CARD_VALUE;
        }
        if player.heat_is_money {
            value += payment.heat as i32;
        }
        has(MONEY, payment.money)
            && has(STEEL, payment.steel)
            && has(TITANIUM, payment.titanium)
            && has(PLANTS, payment.plants)
            && has(HEAT, payment.heat)
            && payment.microbes <= self.stored_if_there(p, PSYCHROPHILES) as u16
            && payment.science <= self.stored_if_there(p, SPIRE) as u16
            && value >= budget.cost as i32
    }

    /// Resources on a card that can pay for something, 0 if the player doesn't have it.
    pub fn stored_if_there(&self, p: P, card: Card) -> u8 {
        if self.has(p, card) { self.stored(p, card) } else { 0 }
    }

    /// What the player pays for a card, in M€.
    pub fn card_cost(&self, p: P, card: Card) -> i16 {
        self.discounts(p).cost(self.def(card))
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

    pub fn budget(&self, p: P, card: Card, discounts: &Discounts) -> Budget {
        let def = self.def(card);
        let mut reserved = [0; 6];
        reserved[HEAT] = def.reserved_heat as i16;
        Budget {
            cost: discounts.cost(def),
            steel: def.has(tag::BUILDING),
            titanium: def.has(tag::SPACE),
            microbes: def.has(tag::PLANT),
            science: false,
            reds: if self.is_policy(Party::Reds) { self.reds_cost(p, &self.raised_by_card(p, card)) } else { 0 },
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

    /// What a standard project costs the player and what it can be paid with.
    pub fn project_budget(&self, p: P, project: Project, printed: u8) -> Budget {
        let raises = match project {
            Project::Asteroid => Raises::one(Parameter::Temperature),
            Project::Aquifer => Raises::one(Parameter::Oceans),
            Project::Greenery => Raises::one(Parameter::Oxygen),
            Project::PowerPlant | Project::City => Raises::NONE,
        };
        Budget { cost: self.project_cost(p, project, printed), science: true, reds: self.reds_cost(p, &raises), ..Budget::default() }
    }

    /// The standard projects that the player can use, as bits by their places in `data::STANDARD_PROJECTS`.
    pub fn usable_projects(&self, p: P) -> u8 {
        let usable = |&i: &usize| self.can_do_project(p, STANDARD_PROJECTS[i].0, STANDARD_PROJECTS[i].1);
        (0..STANDARD_PROJECTS.len()).filter(usable).fold(0, |sum, i| sum | 1 << i)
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

    /// What the player pays for each card they buy. With two corporations both change it.
    pub fn card_price(&self, p: P) -> i16 {
        CARD_COST + self.listening(p, &listeners().card_price).map(|card| self.def(card).card_price as i16 - CARD_COST).sum::<i16>()
    }

    /// M€ for each ocean beside a tile that the player places.
    pub fn ocean_bonus(&self, p: P) -> i16 {
        if self.has(p, LAKEFRONT_RESORTS) { 3 } else { 2 }
    }

    pub fn milestone_cost(&self, p: P) -> i16 {
        if self.has(p, NIRGAL_ENTERPRISES) || self.has(p, NIRGAL_ENTERPRISES_TOURNAMENT) { 0 } else { MILESTONE_COST }
    }

    pub fn award_cost(&self, p: P) -> i16 {
        if self.has(p, NIRGAL_ENTERPRISES) || self.has(p, NIRGAL_ENTERPRISES_TOURNAMENT) { 0 } else { 8 + 6 * self.awards_count as i16 }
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
        (different + counts[tag::WILD] as i16).min(TAGS_IN_GAME)
    }

    pub fn is_protected(&self, p: P, unit: usize) -> bool {
        unit == PLANTS && self.has(p, PROTECTED_HABITATS)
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
            sum += if c.all == Some(true) { self.seats().map(|p| self.players[p].events as i16).sum() } else { self.players[p].events as i16 };
        }
        (sum * c.each as i16).div_euclid(c.per as i16)
    }

    pub fn count_units(&self, p: P, card: Card, units: &Units) -> [i16; 6] {
        let mut found = [0; 6];
        units.some().for_each(|(unit, count)| found[unit] = self.count_for(p, card, count, false));
        found
    }

    // Spaces

    fn payable(&self, p: P, spaces: Spaces, budget: Option<&Budget>) -> Spaces {
        let board = self.board();
        if spaces & board.costly == 0 {
            return spaces;
        }
        let mut budget = budget.copied().unwrap_or_default();
        budget.cost += board.cost as i16;
        // The game looks at what the space raises instead of what the card does, not at both
        let gives_ocean = bits(board.costly).any(|space| board.bonus[space as usize][bonus::OCEAN] > 0);
        budget.reds = self.reds_cost(p, &Raises::one(if gives_ocean { Parameter::Oceans } else { Parameter::Temperature }));
        // Metal can pay for a card, but not for the space of its tile
        let space_alone = Budget { cost: board.cost as i16, reds: budget.reds, reserved: budget.reserved, ..Budget::default() };
        if self.can_afford(p, &budget) && self.can_afford(p, &space_alone) { spaces } else { spaces & !board.costly }
    }

    /// Spaces that nobody else has claimed or built on.
    pub fn unclaimed(&self, p: P) -> Spaces {
        !self.others(p).fold(self.tiles, |sum, other| sum | self.owned[other])
    }

    pub fn land_for(&self, p: P, budget: Option<&Budget>) -> Spaces {
        let reserved = self.board().noctis.map_or(0, |space| 1 << space);
        self.payable(p, self.board().land & !reserved & self.unclaimed(p) & !self.too_many_delegates(p), budget)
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
            Needs::Stored(store) => {
                self.listening(p, &listeners().store).filter(|&card| self.def(card).store == Some(store)).map(|card| self.stored(p, card) as i16).sum()
            }
        };
        if r.max { level <= r.count as i16 } else { level >= r.count as i16 }
    }

    /// By how many steps the player's requirements for this parameter are easier now.
    fn easier(&self, p: P, what: Parameter) -> i16 {
        let player = &self.players[p];
        let next = if player.last_played == ECOLOGY_EXPERTS { ANY_REQUIREMENT } else { 0 };
        let others: i16 = self
            .listening(p, &listeners().easier)
            .filter_map(|card| self.def(card).easier.filter(|easier| !easier.next_only || player.last_played == card))
            .filter(|easier| easier.what.is_none_or(|only| only == what))
            .map(|easier| easier.steps as i16)
            .sum();
        others + (next + player.easier) as i16
    }

    pub fn can_play(&self, p: P, card: Card, discounts: &Discounts) -> bool {
        // Cheapest test first: most cards in a hand are too expensive
        let budget = self.budget(p, card, discounts);
        self.can_afford(p, &budget) && self.meets_requirements(p, card) && self.has_effects(p, card, &budget)
    }

    /// Whether the effects of the card can take place next to what `budget` takes.
    pub(crate) fn has_effects(&self, p: P, card: Card, budget: &Budget) -> bool {
        self.def(card).behavior.is_none_or(|behavior| self.can_execute(p, card, behavior, Some(budget)))
            && code(card).can_play.is_none_or(|can_play| can_play(self, p, card, budget))
    }

    /// Whether this payment for the card is enough and leaves the M€ for the space of its tile.
    pub fn pays_for(&self, p: P, card: Card, payment: &Payment, discounts: &Discounts) -> bool {
        let budget = self.budget(p, card, discounts);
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

    /// Whether this played card has an action that can be used now.
    pub fn can_use(&self, p: P, card: Card) -> bool {
        let player = &self.players[p];
        player.played.has(card) && listeners().action.has(card) && !player.used.has(card) && self.can_act(p, card)
    }

    pub fn playable_cards(&self, p: P) -> CardSet {
        let discounts = self.discounts(p);
        self.cards(Zone::Hand, p).filter(|&card| self.can_play(p, card, &discounts)).collect()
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
            if money > 0 && !self.can_afford(p, &Budget { cost: money as i16, steel: spend.steel_too, titanium: spend.titanium_too, reds, ..Budget::default() })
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
            if (STEEL..=HEAT).any(|unit| player.stock[unit] < spend.units[unit] as i16) || self.stored(p, card) < spend.here {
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
        if b.delegates > 0 && self.turmoil().is_none_or(|government| government.reserve[p] < b.delegates) {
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
            let cards = self.cards_to_add(p, add.store, add.min);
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
        [self.players[p].rating, 5 * milestones, self.award_points(p), count(own & self.greeneries), cities, cards.sum()]
    }
}
