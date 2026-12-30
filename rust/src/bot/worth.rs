//! What a card is worth to a player in M€, from the effects it declares.
//!
//! Cards whose effect is written as code have a line in `special` or `use_worth`, and those that react to other cards one in
//! `triggers`.

use std::sync::LazyLock;

use super::data::EXTRAS;
use super::math::{exp, round};
use super::pace::*;
use super::touch::{self, Touch};
use super::view::{Prices, TileKind, View};
use crate::data::card::*;
use crate::data::{DEFS, ROWS, TOURNAMENT_CORPORATIONS};
use crate::def::*;
use crate::state::*;

/// Which part of declared effects counts.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Only {
    All,
    /// Without the price.
    Gains,
    Production,
}

/// The place of energy in `View::missing`, after the tags.
const MISSING_ENERGY: usize = tag::COUNT;

/// What attacks take from the plants of others, as printed.
const PLANT_ATTACKS: [(Card, f64); 7] =
    [(ASTEROID, 3.0), (BIG_ASTEROID, 4.0), (COMET, 3.0), (DEIMOS_DOWN, 8.0), (GIANT_ICE_ASTEROID, 6.0), (MINING_EXPEDITION, 2.0), (VIRUS, 5.0)];
/// Cards in the hands of opponents that they play in a generation.
const HAND_PLAYED: f64 = 0.35;
/// Cards that an opponent sees in a generation. About half of them are bought.
const NEW_CARDS: f64 = 4.0;

/// What the worth of a project card is made of, see `View::parts_of_gain`. The last is all that no other part counts.
pub const PARTS: [&str; 13] =
    ["points", "production", "terraforming", "tiles", "resources", "action", "effects", "tags", "goals", "learned", "misjudged", "draft", "other"];
/// The part that counts only for a pick in a draft, see `Mind::draft`.
pub const IN_DRAFT: usize = 11;

pub fn is_tournament(card: Card) -> bool {
    TOURNAMENT_CORPORATIONS.iter().any(|numbers| numbers.contains(&card.0))
}

/// The card with the same effect that the estimates here name: of a corporation and its copy for tournaments they know one.
fn printed(card: Card) -> Card {
    match card {
        ECOTEC => ECOTEC_TOURNAMENT,
        PALLADIN_SHIPPING => PALLADIN_SHIPPING_TOURNAMENT,
        SAGITTA_FRONTIER_SERVICES => SAGITTA_FRONTIER_SERVICES_TOURNAMENT,
        CREDICOR_TOURNAMENT => CREDICOR,
        INTERPLANETARY_CINEMATICS_TOURNAMENT => INTERPLANETARY_CINEMATICS,
        INVENTRIX_TOURNAMENT => INVENTRIX,
        PHOBOLOG_TOURNAMENT => PHOBOLOG,
        ECOLINE_TOURNAMENT => ECOLINE,
        TERACTOR_TOURNAMENT => TERACTOR,
        UNITED_NATIONS_MARS_INITIATIVE_TOURNAMENT => UNITED_NATIONS_MARS_INITIATIVE,
        _ => card,
    }
}

fn worth_on_track(p: &Prices, bonus: TrackBonus) -> f64 {
    match bonus {
        TrackBonus::HeatProduction => p.production[HEAT],
        TrackBonus::PlantProduction => p.production[PLANTS],
        TrackBonus::Card => p.card,
        TrackBonus::Rating => p.tr,
        TrackBonus::Colony => 0.0,
        TrackBonus::Ocean => p.ocean,
        TrackBonus::Temperature => p.temperature,
    }
}

/// How many of `wanted` steps will still be open if about `left` are expected to be.
fn still_open(wanted: f64, left: f64) -> f64 {
    let mut sum = 0.0;
    let mut chance = exp(-left);
    let mut none = chance; // that at most i are left
    let mut i = 1.0;
    while i <= wanted {
        sum += 1.0 - none;
        chance *= left / i;
        none += chance;
        i += 1.0;
    }
    sum
}

/// Energy production that a card takes.
fn energy_taken(card: Card, def: &Def) -> f64 {
    if matches!(card, NOCTIS_CITY | URBANIZED_AREA | IMMIGRANT_CITY) {
        return 1.0;
    }
    match def.behavior.and_then(|b| b.production) {
        Some(production) => match production[ENERGY] {
            Count::N(change) => (-(change as f64)).max(0.0),
            Count::Of(_) => 0.0,
        },
        None => 0.0,
    }
}

/// What the card can't be played without, as bits by the places in `Notes::missing`: tags, and energy production.
fn waits_for(card: Card, def: &Def) -> u32 {
    let tags = def.requirements.iter().map(|r| {
        if let Needs::Tag(tag) = r.kind
            && !r.max
        {
            1 << tag
        } else {
            0
        }
    });
    tags.fold(if energy_taken(card, def) > 0.0 { 1 << MISSING_ENERGY } else { 0 }, |sum, bit| sum | bit)
}

/// M€ that Media Group and Optimal Aerobraking pay.
fn event_pay(g: &Game, card: Card) -> f64 {
    if g.is_changed(card) { 2.0 } else { 3.0 }
}

fn draws_cards(def: &Def) -> bool {
    def.action.is_some_and(|action| action.draw.is_some())
}

/// The points that a card counts.
fn counted(def: &Def) -> Option<&'static Counter> {
    if let Points::Of(counter) = def.points { Some(counter) } else { None }
}

fn is_number(count: &Count) -> bool {
    matches!(count, Count::N(_))
}

fn energy_for_action(def: &Def) -> u8 {
    def.action.and_then(|action| action.spend).map_or(0, |spend| spend.units[ENERGY])
}

/// Cards that a view has to find among those of a player, at one level of the card rebalance.
pub struct Special {
    /// Those with a line in `triggers`.
    pub paying: CardSet,
    /// Those whose action takes energy.
    pub hungry: CardSet,
    /// By the card: what it waits for, see `waits_for`.
    pub waits_for: [u32; NUMBERS],
    /// By the card: what playing it touches, and what it looks at if it is one of `paying`.
    pub touches: [Touch; NUMBERS],
    pub looks_at: [Touch; NUMBERS],
}

pub static SPECIAL: LazyLock<[Special; ROWS.len()]> = LazyLock::new(|| {
    std::array::from_fn(|level| {
        let def = |i: usize| &DEFS[ROWS[level][i] as usize];
        let all = |test: &dyn Fn(Card, &Def) -> bool| (0..NUMBERS).filter(|&i| test(Card(i as u16), def(i))).map(|i| Card(i as u16)).collect();
        Special {
            paying: all(&pays),
            hungry: all(&|_, def| energy_for_action(def) > 0),
            waits_for: std::array::from_fn(|i| waits_for(Card(i as u16), def(i))),
            touches: std::array::from_fn(|i| touch::of_card(def(i))),
            looks_at: std::array::from_fn(|i| touch::of_payer(printed(Card(i as u16)), counted(def(i)).map_or(0, |points| points.tags as Touch))),
        }
    })
});

/// Whether `triggers` has a line for this card in play.
pub fn pays(card: Card, def: &Def) -> bool {
    matches!(
        printed(card),
        OLYMPUS_CONFERENCE
            | MARS_UNIVERSITY
            | VIRAL_ENHANCERS
            | DECOMPOSERS
            | ECOLOGICAL_ZONE
            | MEDIA_GROUP
            | OPTIMAL_AEROBRAKING
            | INTERPLANETARY_CINEMATICS
            | CREDICOR
            | SATURN_SYSTEMS
            | SAGITTA_FRONTIER_SERVICES_TOURNAMENT
            | RECYCLON_TOURNAMENT
            | PALLADIN_SHIPPING_TOURNAMENT
            | ECOTEC_TOURNAMENT
    ) || counted(def).is_some_and(|points| points.tags.is_power_of_two())
}

pub struct Prospect {
    value: f64,
    /// How much of the learned part counts. 0 if the card can't be played any more.
    weight: f64,
    n: f64,
}

impl View<'_> {
    fn tag_count(&self, tag: usize) -> f64 {
        let tags = &self.me().tags;
        (tags[tag] + if tag == tag::WILD { 0 } else { tags[tag::WILD] }) as f64
    }

    /// Whether the player has played this card or a copy of it with another cost or text.
    pub fn has_played(&self, p: P, card: Card) -> bool {
        let played = &self.g.players[p].played;
        played.has(card) || card == CREDICOR && played.has(CREDICOR_TOURNAMENT)
    }

    fn row(&self, card: Card) -> usize {
        ROWS[self.g.setup.rebalance as usize][card.0 as usize] as usize
    }

    pub fn tags_of(&self, card: Card) -> &'static [u8] {
        EXTRAS[self.row(card)].tags
    }

    pub fn branches(&self, card: Card, action: bool) -> &'static [(u8, f64)] {
        let extra = &EXTRAS[self.row(card)];
        if action { extra.action } else { extra.play }
    }

    fn others_make(&self, unit: usize, least: f64) -> bool {
        self.others().any(|other| other.production[unit] as f64 >= least)
    }

    /// How many of `count` there will be when the card is played. More of them come until then.
    fn count_of(&self, card: Card, count: &Count, p: &Prices) -> f64 {
        let c = match count {
            Count::N(n) => return *n as f64,
            Count::Of(counter) => *counter,
        };
        let now = self.g.count_by(self.p, card, c, false) as f64;
        let remaining = self.remaining;
        if p.n >= remaining {
            return now;
        }
        let others = self.opponents;
        let mut more = 0.0;
        if c.tags.is_power_of_two() {
            let tag = c.tags.trailing_zeros() as usize;
            more = if c.others {
                others * self.coming(tag, remaining, p.n)
            } else {
                self.paying(tag, remaining, p.n) * if c.all == Some(true) { others + 1.0 } else { 1.0 }
            };
        } else if c.cities.is_some() {
            more = self.coming(CITY, remaining, p.n) * if c.all == Some(false) { 1.0 } else { others + 1.0 };
        } else if c.greeneries {
            more = self.coming(GREENERY, remaining, p.n) * if c.all == Some(false) { 1.0 } else { others + 1.0 };
        } else if c.events {
            more = self.coming(EVENT, remaining, p.n) * if c.all == Some(true) { others + 1.0 } else { 1.0 };
        }
        now + more * c.each as f64 / c.per as f64
    }

    /// The most plants that one of the others has who can lose them.
    fn plants_to_take(&self) -> i16 {
        let g = self.g;
        let open = |&other: &P| self.w.see_shield == 0.0 || !g.is_protected(other, PLANTS);
        g.others(self.p).filter(open).map(|other| g.players[other].stock[PLANTS]).max().unwrap_or(0).max(0)
    }

    /// What a resource on an own card is worth: `plain_resource_worth`, and what it does for awards.
    pub fn resource_worth(&self, card: Card, p: &Prices) -> f64 {
        let value = self.plain_resource_worth(card, p);
        if self.w.stored_goal > 0.0 { value + self.w.stored_goal * self.goals().stored(self, self.g.def(card).store, 1.0) } else { value }
    }

    /// Points per resource on the card and what else a resource there buys.
    pub fn plain_resource_worth(&self, card: Card, p: &Prices) -> f64 {
        let def = self.g.def(card);
        let mut value: f64 = 0.0;
        if let Some(points) = counted(def)
            && points.here
        {
            value = points.each as f64 / points.per as f64 * p.vp;
        }
        for branch in def.action.map_or(&[][..], |action| action.or) {
            let spent = branch.spend.map_or(0, |spend| spend.here);
            if spent > 0 {
                value = value.max(self.effects(card, branch, p, Only::Gains) / spent as f64);
            }
        }
        match card {
            OLYMPUS_CONFERENCE => value.max(0.8 * p.card),
            SEARCH_FOR_LIFE => {
                if self.g.stored(self.p, card) == 0 {
                    3.0 * p.vp
                } else {
                    0.0
                }
            }
            RECYCLON_TOURNAMENT => value.max(p.production[PLANTS] / 3.0),
            _ => value,
        }
    }

    /// What `count` more energy production or tags of a kind bring closer: a part of the best card in hand that waits for them.
    pub fn missing_worth(&self, what: usize, count: f64) -> f64 {
        if count <= 0.0 {
            return 0.0;
        }
        if self.notes.waited_for >> what & 1 == 0 {
            return 0.0;
        }
        if self.notes.searching.get() >> what & 1 == 1 {
            self.notes.in_a_ring.set(true);
        }
        let (worth, most) = self.notes.missing[what].get().unwrap_or_else(|| {
            let mut found = (0.0, 0.0);
            // Also keeps the search below from asking again
            self.notes.missing[what].set(Some(found));
            self.notes.searching.set(self.notes.searching.get() | 1 << what);
            for &card in self.hand() {
                let def = self.g.def(card);
                let missing = if what == MISSING_ENERGY {
                    energy_taken(card, def) - self.me().production[ENERGY] as f64
                } else {
                    let need =
                        |r: &Requirement| if matches!(r.kind, Needs::Tag(tag) if tag == what) && !r.max { r.count as f64 - self.tag_count(what) } else { 0.0 };
                    def.requirements.iter().map(need).fold(0.0, f64::max)
                };
                if missing > 0.0 {
                    let net = (self.gain(card, self.remaining.min(1.0)) - self.cost(card) as f64) / missing;
                    if net > found.0 {
                        found = (net, missing);
                    }
                }
            }
            self.notes.searching.set(self.notes.searching.get() & !(1 << what));
            self.notes.missing[what].set(Some(found));
            found
        });
        self.w.enable * worth * count.min(most)
    }

    pub fn missing_energy(&self, count: f64) -> f64 {
        self.missing_worth(MISSING_ENERGY, count)
    }

    /// What `count` more or less energy production changes for the actions of cards in play.
    pub fn hungry_worth(&self, p: &Prices, count: f64) -> f64 {
        let mut needs = [(0.0, 0.0); 16];
        let mut found = 0;
        for &card in self.notes.hungry_cards.iter() {
            let def = self.g.def(card);
            let need = energy_for_action(def) as f64;
            if need > 0.0 {
                let worth = self.use_worth(card, self.prices(self.remaining - p.n / 2.0)) * if draws_cards(def) { self.w.draw_use } else { self.w.action_use };
                if worth > 0.0 && found < needs.len() {
                    needs[found] = (need, worth);
                    found += 1;
                }
            }
        }
        if found == 0 {
            return 0.0;
        }
        let needs = &mut needs[..found];
        // Best first, in the order of the table where they are equal
        for i in 1..needs.len() {
            let mut at = i;
            while at > 0 && needs[at].1 / needs[at].0 - needs[at - 1].1 / needs[at - 1].0 > 0.0 {
                needs.swap(at, at - 1);
                at -= 1;
            }
        }
        // What they bring in a generation with so many steps of energy production
        let fed_by = |made: f64| {
            let mut left = made.max(0.0);
            let mut sum = 0.0;
            for &(need, worth) in needs.iter() {
                // Too little is a part of the way, but no use yet
                sum += if left >= need { worth } else { 0.5 * worth * left / need };
                left = (left - need).max(0.0);
            }
            sum
        };
        let made = self.me().production[ENERGY] as f64;
        self.w.hungry * (fed_by(made + count) - fed_by(made)) * p.t / self.w.prod_mc
    }

    /// The best of the player's cards for a resource of this type. `None`: of any type.
    fn best_holder(&self, this: Card, store: Option<Store>, least: u8, p: &Prices) -> f64 {
        let mut best: f64 = 0.0;
        for &card in self.table().iter().chain([&this]) {
            let own = self.g.def(card).store;
            if own.is_some() && (store.is_none() || own == store) && self.g.stored(self.p, card) >= least && (least == 0 || card != this) {
                best = best.max(self.resource_worth(card, p));
            }
        }
        // Later it can go to a card that is still in the hand
        if self.w.grow_fed > 0.0 && !p.now && least == 0 {
            for &card in self.hand() {
                let own = self.g.def(card).store;
                if card != this && own.is_some() && (store.is_none() || own == store) {
                    best = best.max(self.w.grow_fed * self.resource_worth(card, p));
                }
            }
        }
        best
    }

    /// What the resources that this card adds to others are worth, with what they are worth on a card for animals and on one for microbes.
    fn feeds(&self, card: Card, p: &Prices, animal: f64, microbe: f64) -> f64 {
        match printed(card) {
            IMPORTED_HYDROGEN => (3.0 * p.stock[PLANTS]).max(3.0 * microbe).max(2.0 * animal),
            LARGE_CONVOY => (5.0 * p.stock[PLANTS]).max(4.0 * animal),
            LOCAL_HEAT_TRAPPING => (4.0 * p.stock[PLANTS]).max(2.0 * animal),
            _ => self.g.def(card).behavior.map_or(0.0, |b| {
                let each = |add: &AddTo| match (add.store, &add.count) {
                    (Some(Store::Animal), Count::N(count)) => *count as f64 * animal,
                    (Some(Store::Microbe), Count::N(count)) => *count as f64 * microbe,
                    _ => 0.0,
                };
                b.add_to_any.iter().map(each).sum()
            }),
        }
    }

    /// What the cards in the hand would bring more by adding their animals or microbes to this card.
    fn fed_by_hand(&self, card: Card, p: &Prices) -> f64 {
        let Some(store @ (Store::Animal | Store::Microbe)) = self.g.def(card).store else { return 0.0 };
        let best = |store: Store| {
            let holders = self.table().iter().filter(|&&own| own != card && self.g.def(own).store == Some(store));
            holders.map(|&own| self.resource_worth(own, p)).fold(0.0, f64::max)
        };
        let (animal, microbe, own) = (best(Store::Animal), best(Store::Microbe), self.resource_worth(card, p));
        let (with_animal, with_microbe) = if store == Store::Animal { (animal.max(own), microbe) } else { (animal, microbe.max(own)) };
        let more = |&other: &Card| if other == card { 0.0 } else { self.feeds(other, p, with_animal, with_microbe) - self.feeds(other, p, animal, microbe) };
        self.hand().iter().map(more).sum()
    }

    /// What the weights for points that grow add to a card that isn't on the table yet.
    fn growing(&self, card: Card, p: &Prices) -> f64 {
        let w = self.w;
        let mut value = if w.grow_fed > 0.0 { w.grow_fed * self.fed_by_hand(card, p) } else { 0.0 };
        if let Some(points) = counted(self.g.def(card)).filter(|points| points.here && w.grow_whole > 0.0) {
            value -= w.grow_whole * points.each as f64 * (points.per as f64 - 1.0) / (2.0 * points.per as f64) * p.vp;
        }
        value
    }

    /// The resources that Manutech gets with steps of production.
    pub fn gained_too(&self, p: &Prices, unit: usize, count: f64) -> f64 {
        if count > 0.0 && self.g.has_manutech(self.p) { count * p.stock[unit] } else { 0.0 }
    }

    /// What it does for awards if so much of this comes or goes now.
    fn stock_goal(&self, p: &Prices, unit: usize, count: f64) -> f64 {
        if self.w.stock_goal == 0.0 || !p.now || matches!(unit, MONEY | PLANTS) {
            return 0.0;
        }
        let mut change = [0; 6];
        change[unit] = count as i16;
        self.w.stock_goal * self.goals().stock(self, change)
    }

    /// What declared effects are worth.
    pub fn effects(&self, card: Card, b: &Behavior, p: &Prices, only: Only) -> f64 {
        let (w, me) = (self.w, self.me());
        let mut value = 0.0;
        if only != Only::Production {
            if !b.or.is_empty() {
                value += b.or.iter().map(|one| self.effects(card, one, p, Only::All)).fold(f64::NEG_INFINITY, f64::max);
            }
            if let Some(spend) = &b.spend
                && only == Only::All
            {
                for unit in MONEY..=HEAT {
                    if spend.units[unit] > 0 {
                        let metal = unit == MONEY && (spend.titanium_too && me.stock[TITANIUM] > 0 || spend.steel_too && me.stock[STEEL] > 0);
                        value -= spend.units[unit] as f64 * p.stock[unit] * if metal { 0.9 } else { 1.0 };
                        value += self.stock_goal(p, unit, -(spend.units[unit] as f64));
                    }
                }
            }
        }
        if only != Only::Production && b.any_resource > 0 {
            value += b.any_resource as f64 * p.stock.iter().copied().fold(0.0, f64::max);
        }
        if let Some(production) = &b.production {
            for (unit, count) in production.some() {
                let count = self.count_of(card, count, p);
                let scale = if count < 0.0 && unit == ENERGY { w.energy_loss } else { 1.0 };
                value += count * p.production[unit] * scale + self.gained_too(p, unit, count);
                if count != 0.0 {
                    value += self.goals().production(self, unit, round(count));
                }
                if unit == ENERGY {
                    value += self.missing_energy(count) + self.hungry_worth(p, count);
                }
            }
        }
        if only == Only::Production {
            return value;
        }
        if let Some(stock) = &b.stock {
            for (unit, count) in stock.some() {
                let count = self.count_of(card, count, p);
                value += count * p.stock[unit] * if unit == MONEY { w.cash } else { w.goods };
                value += self.stock_goal(p, unit, round(count));
            }
        }
        if let Some(count) = &b.add_here {
            value += self.count_of(card, count, p) * self.resource_worth(card, p);
        }
        for add in b.add_to_any {
            value += self.count_of(card, &add.count, p) * self.best_holder(card, add.store, add.min, p);
        }
        if let Some((store, ..)) = b.remove_from_any {
            let g = self.g;
            let targets = g.others(self.p).any(|other| !g.cards_to_add(other, Some(store), 1).is_empty());
            // Without a target the player would have to take from themselves
            value += if targets { 0.5 * self.hurt * p.vp } else { -0.5 * p.vp };
        }
        if let Some((unit, count)) = b.decrease_any {
            let count = count as f64;
            // Later there will be somebody
            let hit = p.n < self.remaining || self.others_make(unit, count);
            value += count * p.production[unit] * if hit { self.hurt } else { -0.5 };
        }
        if b.remove_plants > 0 {
            let most = self.plants_to_take() as f64;
            value += (b.remove_plants as f64).min(most.max(if p.now { 0.0 } else { 2.0 })) * p.stock[PLANTS] * self.hurt;
        }
        if let Some(tr) = &b.tr {
            let steps = self.count_of(card, tr, p);
            value += steps * p.tr + self.goals().rating(self, round(steps));
        }
        if b.temperature > 0 {
            value += self.raise(p, Parameter::Temperature, b.temperature as f64);
        }
        if b.oxygen > 0 {
            value += self.raise(p, Parameter::Oxygen, b.oxygen as f64);
        }
        if b.venus > 0 {
            value += self.raise(p, Parameter::Venus, b.venus as f64);
        }
        if b.oceans > 0 {
            value += self.oceans(p, b.oceans as f64);
            if b.ocean_on == Place::Land {
                value -= 2.0;
            }
        }
        if b.city_at.is_some() {
            value += 1.0;
        } else if b.city.is_some() {
            value += self.city();
        }
        if b.greenery.is_some() {
            value += self.greenery(self.remaining - p.n);
        }
        if let Some((_, place)) = b.tile {
            value += w.own_tile;
            let next = counted(self.g.def(card)).filter(|points| points.next_to_this);
            if next.is_some_and(|points| points.cities.is_some()) {
                value += self.best_spot(TileKind::CityNeighbour);
            } else if next.is_some_and(|points| points.oceans) {
                value += self.best_spot(TileKind::OceanNeighbour);
            } else {
                value += if place == Place::Ocean { 1.5 } else { (0.7 * self.best_spot(TileKind::Other)).max(0.0) };
            }
        }
        if b.steel_value != 0 {
            value += me.stock[STEEL] as f64 * 0.8 + (me.production[STEEL] as f64 + 0.3) * p.t;
        }
        if b.titanium_value != 0 {
            value += me.stock[TITANIUM] as f64 * 0.8 + (me.production[TITANIUM] as f64 + 0.3) * p.t;
        }
        if let Some(draw) = &b.draw {
            let seen = self.count_of(card, &draw.count, p);
            let kept = if draw.keep > 0 { draw.keep as f64 } else { seen };
            let each = if draw.pay { (0.55 * (p.card + 1.0) - 0.4).max(0.0) } else { p.card };
            value += kept * each + (seen - kept) * w.keep_bonus * p.card / w.card;
        }
        if b.colony.is_some() || b.fleets + b.trade_offset + b.trade_discount > 0 {
            value += self.worth_for_colonies(b);
        }
        if b.greenery_discount > 0 {
            value += (me.production[PLANTS] as f64 + 1.0) * p.t * p.stock[PLANTS] / 7.0;
        }
        value
    }

    /// Steps of temperature, oxygen or Venus, with what the track gives on the way.
    pub fn raise(&self, p: &Prices, what: Parameter, wanted: f64) -> f64 {
        let left = self.left[what as usize];
        let steps = if p.now { wanted.min(left) } else { still_open(wanted, self.left_later(what, self.remaining - p.n)) };
        let mut value = steps * p.tr + self.goals().rating(self, round(steps));
        if p.now {
            let from = what.steps_to(self.g.level(what)) as f64;
            let given = self.g.board().track[what as usize].iter().filter(|&&(level, _)| {
                let there = what.steps_to(level) as f64;
                from < there && from + steps >= there
            });
            value += given.fold(0.0, |sum, (_, bonus)| sum + worth_on_track(p, *bonus));
            // Those of Venus bring no end closer
            if what != Parameter::Venus {
                value += self.sooner(p, steps);
            }
        }
        value
    }

    pub fn oceans(&self, p: &Prices, wanted: f64) -> f64 {
        let count = if p.now { wanted.min(self.left[2]) } else { still_open(wanted, self.left_later(Parameter::Oceans, self.remaining - p.n)) };
        let algae = if self.g.has(self.p, ARCTIC_ALGAE) { 2.0 * p.stock[PLANTS] } else { 0.0 };
        let sooner = if p.now { self.sooner(p, count) } else { 0.0 };
        count * (p.tr + self.w.ocean_spot + algae) + self.goals().rating(self, round(count)) + sooner
    }

    /// One use of a card's action, 0 if it isn't worth doing.
    pub fn use_worth(&self, card: Card, p: &Prices) -> f64 {
        let me = self.me();
        let energy = || if p.now { me.stock[ENERGY] as f64 } else { me.production[ENERGY] as f64 + 0.5 };
        match card {
            SEARCH_FOR_LIFE => return if self.g.stored(self.p, card) > 0 { 0.0 } else { 0.085 * 3.0 * p.vp - p.stock[MONEY] },
            EXTREME_COLD_FUNGUS => return (2.0 * self.best_holder(card, Some(Store::Microbe), 0, p)).max(p.stock[PLANTS]),
            POWER_INFRASTRUCTURE if self.g.is_changed(card) => {
                let each = p.stock[MONEY] - p.stock[ENERGY];
                // If the energy is worth more itself, only one of it is spent for the 1 M€ more
                let spent = if each > 0.0 { energy() } else { energy().min(1.0) };
                return (spent * each + energy().min(1.0) * p.stock[MONEY]).max(0.0);
            }
            POWER_INFRASTRUCTURE => return energy() * (p.stock[MONEY] - p.stock[ENERGY]).max(0.0),
            UNITED_NATIONS_MARS_INITIATIVE | UNITED_NATIONS_MARS_INITIATIVE_TOURNAMENT => return p.tr - 3.0 * p.stock[MONEY],
            // The first use brings energy, and then there is some in every generation
            FACTORUM_TOURNAMENT => {
                let first = if me.stock[ENERGY] == 0 && p.now { p.production[ENERGY] } else { 0.0 };
                return (p.card - 3.0 * p.stock[MONEY]).max(first);
            }
            UTOPIA_INVEST_TOURNAMENT => {
                let units = (MONEY..=HEAT).filter(|&unit| me.production[unit] > Game::lowest_production(unit));
                return units.map(|unit| 4.0 * p.stock[unit] - p.production[unit]).fold(0.0, f64::max);
            }
            _ => {}
        }
        let Some(action) = self.g.def(card).action else { return 0.0 };
        if action.or.is_empty() {
            return self.effects(card, action, p, Only::All).max(0.0);
        }
        let branch = |b: &Behavior| if b.spend.is_some_and(|spend| spend.here > 0) { 0.0 } else { self.effects(card, b, p, Only::All) };
        action.or.iter().map(branch).fold(0.0, f64::max)
    }

    /// In what part of the generations the player will have what the action takes.
    fn fed(&self, card: Card, p: &Prices) -> f64 {
        let def = self.g.def(card);
        let production = self.me().production.map(|made| made as f64);
        let own = def.behavior.and_then(|b| b.production);
        let mut share: f64 = 1.0;
        if let Some(action) = def.action
            && action.or.is_empty()
        {
            for unit in MONEY..=HEAT {
                let need = action.spend.map_or(0, |spend| spend.units[unit]) as f64;
                if need > 0.0 && unit != MONEY {
                    let declared = own.map_or(0.0, |own| if let Count::N(count) = own[unit] { count as f64 } else { 0.0 });
                    let made = production[unit] + if unit == HEAT { production[ENERGY] } else { 0.0 } + declared;
                    // Energy doesn't pile up: no use before there is enough production, and that grows slowly
                    share = share.min(if unit == ENERGY { 1.0 - (need - made).max(0.0) / 0.35 / (p.n + 0.5) } else { (made + 0.05 * p.n + 0.1) / need });
                } else if need > 3.0 {
                    share = share.min(0.6);
                }
            }
            if let Some(made) = action.production
                && let Count::N(loss) = made[ENERGY]
                && loss < 0
            {
                share = share.min((production[ENERGY] + 0.25 * p.n) / (p.n + 1.0));
            }
        }
        if card == ELECTRO_CATAPULT {
            share = (0.5 + 0.5 * production[STEEL] + 0.5 * production[PLANTS] + 0.05 * p.n).min(1.0);
        }
        share.min(1.0).max(0.0)
    }

    /// An action every generation from the play on. Its later uses are priced as they are worth then.
    fn action_worth(&self, card: Card, p: &Prices) -> f64 {
        let coded = matches!(
            card,
            SEARCH_FOR_LIFE
                | EXTREME_COLD_FUNGUS
                | POWER_INFRASTRUCTURE
                | UNITED_NATIONS_MARS_INITIATIVE
                | UNITED_NATIONS_MARS_INITIATIVE_TOURNAMENT
                | FACTORUM_TOURNAMENT
                | UTOPIA_INVEST_TOURNAMENT
        );
        if !coded && self.g.def(card).action.is_none() {
            return 0.0;
        }
        let delay = self.remaining - p.n;
        let once = self.use_worth(card, p);
        let middle = self.use_worth(card, self.prices(delay + p.n / 2.0));
        let last = self.use_worth(card, self.prices(delay + p.n));
        if once + middle + last <= 0.0 {
            return 0.0;
        }
        let mean = (once + 4.0 * middle * self.keep(p.n, p.n / 2.0) + last * self.keep(p.n, 0.0)) / 6.0;
        let def = self.g.def(card);
        let points = counted(def).is_some_and(|points| points.here) && def.action.is_none_or(|action| action.spend.is_none());
        let used = if points {
            self.w.animal_use
        } else if draws_cards(def) {
            self.w.draw_use
        } else {
            self.w.action_use
        };
        (once + p.n * mean) * used * self.fed(card, p)
    }

    /// How likely it is that an opponent plays this card in a generation, as far as the player can know from the cards seen so far.
    fn threat(&self, card: Card) -> f64 {
        let g = self.g;
        if g.seats().any(|p| g.has(p, card)) || self.hand().contains(&card) {
            return 0.0;
        }
        let hands = g.others(self.p).map(|other| g.len(Zone::Hand, other)).sum::<usize>() as f64;
        (HAND_PLAYED * hands + 0.5 * NEW_CARDS * self.opponents) / (hands + g.draw_pile().len() as f64).max(20.0)
    }

    /// Plants that opponents will probably take from the player in a generation, if about `kept` lie around.
    fn plants_lost(&self, kept: f64) -> f64 {
        let mut lost = 0.0;
        for (card, amount) in PLANT_ATTACKS {
            lost += self.threat(card) * kept.min(amount);
        }
        // They take from the one who has most
        let rest = self.others().map(|other| other.production[PLANTS]).max().unwrap_or(0).max(0) as f64;
        lost * (kept + 1.0) / (kept + rest + 2.0)
    }

    /// What protection from the attacks of others is worth.
    fn protection(&self, p: &Prices) -> f64 {
        let g = self.g;
        let mut each = self.plants_lost((1.5 + self.me().production[PLANTS] as f64).min(7.0)) * p.stock[PLANTS];
        for (card, store) in [(PREDATORS, Store::Animal), (ANTS, Store::Microbe)] {
            let holders = self.table().iter().filter(|&&own| g.def(own).store == Some(store));
            let own = holders.map(|&own| self.plain_resource_worth(own, p)).fold(0.0, f64::max);
            let in_play = g.others(self.p).any(|other| g.has(other, card));
            each += own * if in_play { 0.6 } else { self.threat(card) * 0.3 * p.n };
        }
        each * p.t
    }

    /// Production that others lose.
    fn drain(&self, p: &Prices, unit: usize, count: f64, steal: bool) -> f64 {
        let hit = self.others_make(unit, if unit == MONEY { count - 5.0 } else { count });
        if hit { count * p.production[unit] * (self.hurt + if steal { 1.0 } else { 0.0 }) } else { 0.0 }
    }

    /// Cities that all players will build.
    fn all_cities(&self, p: &Prices) -> f64 {
        self.coming(CITY, p.n, 0.0) * (1.0 + self.opponents)
    }

    /// Plays of any of these tags that will come after this card.
    fn plays(&self, p: &Prices, tags: &[usize]) -> f64 {
        tags.iter().fold(0.0, |sum, &tag| sum + self.paying(tag, p.n, 0.0))
    }

    /// Effects written as code. They come on top of what the card declares.
    fn special(&self, card: Card, p: &Prices) -> f64 {
        let (w, me, g) = (self.w, self.me(), self.g);
        let life = [tag::PLANT, tag::MICROBE, tag::ANIMAL];
        let (stock, production) = (&p.stock, &p.production);
        let own_production = |unit: usize| me.production[unit] as f64;
        match card {
            ADAPTATION_TECHNOLOGY => 0.5 * p.t,
            SPECIAL_DESIGN => 1.0,
            ARCTIC_ALGAE => 2.0 * stock[PLANTS] * if p.n > 0.0 { self.left_later(Parameter::Oceans, self.remaining - p.n) } else { 0.0 },
            DECOMPOSERS => (1.0 + self.plays(p, &life)) * self.resource_worth(card, p),
            ECOLOGICAL_ZONE => (2.0 + self.plays(p, &[tag::PLANT, tag::ANIMAL])) * self.resource_worth(card, p),
            HERBIVORES => self.coming(GREENERY, p.n, 0.0) * self.resource_worth(card, p),
            PETS => (1.0 + self.all_cities(p)) * self.resource_worth(card, p),
            FLOODING => self.oceans(p, 1.0) + 4.0 * self.hurt * stock[MONEY],
            IMMIGRANT_CITY => self.city() - production[ENERGY] * w.energy_loss - 2.0 * production[MONEY] + (1.0 + 0.5 * self.all_cities(p)) * production[MONEY],
            ROVER_CONSTRUCTION => 2.0 * self.flow(CITY, p) * (1.0 + self.opponents),
            IMPORTED_HYDROGEN => {
                let microbes = 3.0 * self.best_holder(card, Some(Store::Microbe), 0, p);
                (3.0 * stock[PLANTS]).max(microbes).max(2.0 * self.best_holder(card, Some(Store::Animal), 0, p))
            }
            LARGE_CONVOY => (5.0 * stock[PLANTS]).max(4.0 * self.best_holder(card, Some(Store::Animal), 0, p)),
            LOCAL_HEAT_TRAPPING => {
                (4.0 * stock[PLANTS]).max(2.0 * self.best_holder(card, Some(Store::Animal), 0, p)) - 5.0 * stock[HEAT] + self.stock_goal(p, HEAT, -5.0)
            }
            INSULATION => own_production(HEAT) * (production[MONEY] - production[HEAT]).max(0.0),
            MINING_RIGHTS => production[STEEL] + 0.4 * (production[TITANIUM] - production[STEEL]) + 2.0 + w.own_tile,
            MINING_AREA => production[STEEL] + 0.3 * (production[TITANIUM] - production[STEEL]) + 2.0 + w.own_tile,
            MOSS => -stock[PLANTS],
            NITROPHILIC_MOSS => -2.0 * stock[PLANTS],
            NITROGEN_RICH_ASTEROID => {
                (if self.tag_count(tag::PLANT) + self.paying(tag::PLANT, self.remaining, p.n) >= 3.0 { 4.0 } else { 1.0 }) * production[PLANTS]
            }
            NOCTIS_CITY | URBANIZED_AREA => self.city() - production[ENERGY] * w.energy_loss,
            OPTIMAL_AEROBRAKING => self.flow(SPACE_EVENT, p) * (event_pay(g, card) + 3.0 * stock[HEAT]),
            MEDIA_GROUP => self.flow(EVENT, p) * event_pay(g, card),
            VIRAL_ENHANCERS => (1.0 + self.plays(p, &life)) * stock[PLANTS],
            MARS_UNIVERSITY => self.flow(tag::SCIENCE, p) * (0.45 * p.card),
            OLYMPUS_CONFERENCE => self.flow(tag::SCIENCE, p) * (0.5 * p.card),
            STANDARD_TECHNOLOGY => 3.0 * self.flow(PROJECT, p),
            ASTEROID_MINING_CONSORTIUM => self.drain(p, TITANIUM, 1.0, true),
            GREAT_ESCARPMENT_CONSORTIUM => self.drain(p, STEEL, 1.0, true),
            ENERGY_TAPPING | POWER_SUPPLY_CONSORTIUM => self.drain(p, ENERGY, 1.0, true),
            HACKERS => self.drain(p, MONEY, 2.0, false),
            HIRED_RAIDERS => 3.0 * stock[MONEY] * (w.cash + self.hurt) + if self.others().any(|other| other.stock[STEEL] > 1) { 0.5 } else { 0.0 },
            SABOTAGE => 7.0 * self.hurt * stock[MONEY],
            VIRUS => self.hurt * self.plants_to_take().min(5) as f64 * stock[PLANTS],
            INDENTURED_WORKERS => {
                if p.now && !self.hand().iter().any(|&card| g.def(card).cost >= 8) {
                    0.0
                } else {
                    8.0 * stock[MONEY] * w.cash
                }
            }
            INDUSTRIAL_CENTER => self.best_spot(TileKind::Other).max(0.0),
            LAND_CLAIM => 0.4 * p.vp,
            PROTECTED_HABITATS => w.guard * self.protection(p),
            TERRAFORMING_GANYMEDE => (self.tag_count(tag::JOVIAN) + 1.0 + self.paying(tag::JOVIAN, self.remaining, p.n)) * p.tr,
            ROBOTIC_WORKFORCE => {
                let mut best: f64 = if p.now { 0.0 } else { 1.5 * production[MONEY] };
                for &own in self.table() {
                    let def = g.def(own);
                    if def.has(tag::BUILDING)
                        && let Some(b) = def.behavior
                        && b.production.is_some()
                    {
                        best = best.max(self.effects(own, b, p, Only::Production));
                    }
                }
                best
            }
            // Corporations
            CREDICOR | CREDICOR_TOURNAMENT => 4.0 * self.flow(DEAR, p),
            ECOLINE => 2.0 * p.t * stock[PLANTS] / 7.0,
            HELION => 0.6 * p.t,
            INTERPLANETARY_CINEMATICS | INTERPLANETARY_CINEMATICS_TOURNAMENT => 2.0 * self.flow(EVENT, p),
            INVENTRIX => 0.4 * p.t,
            MINING_GUILD => 0.25 * p.n * production[STEEL] * 0.5,
            THARSIS_REPUBLIC => 3.0 * self.coming(CITY, p.n, 0.0) + 0.5 * self.all_cities(p) * production[MONEY],
            SATURN_SYSTEMS => (1.0 + self.coming(tag::JOVIAN, p.n, 0.0)) * production[MONEY],
            INVENTRIX_TOURNAMENT => 3.0 * p.card + 0.4 * p.t,
            PHOBOLOG_TOURNAMENT => 10.0 * stock[MONEY], // its own titanium is worth more too
            SAGITTA_FRONTIER_SERVICES_TOURNAMENT => p.card + (0.08 * 4.0 + 0.5) * self.flow(CARD, p),
            NIRGAL_ENTERPRISES_TOURNAMENT => 2.0 * 8.0 * stock[MONEY],
            RECYCLON_TOURNAMENT => (1.0 + 0.5 * self.plays(p, &[tag::BUILDING])) / 3.0 * production[PLANTS],
            MANUTECH | MANUTECH_TOURNAMENT => stock[STEEL] + stock[PLANTS] + 2.0 * p.t,
            PALLADIN_SHIPPING_TOURNAMENT => self.paying(SPACE_EVENT, p.n, 0.0) * stock[TITANIUM],
            ECOTEC_TOURNAMENT => (2.0 + self.plays(p, &life)) * stock[PLANTS],
            UNITED_NATIONS_MARS_INITIATIVE_TOURNAMENT => self.oceans(p, 1.0) + self.city() + self.greenery(0.0),
            _ => 0.0,
        }
    }

    /// What cards in play pay when this card is played.
    fn triggers(&self, card: Card, p: &Prices) -> f64 {
        let g = self.g;
        let def = g.def(card);
        let count = |tag: usize| def.tags[tag] as f64;
        let life = count(tag::PLANT) + count(tag::MICROBE) + count(tag::ANIMAL);
        let event = def.kind == Kind::Event;
        let special = &SPECIAL[g.setup.rebalance as usize];
        let touches = special.touches[card.0 as usize];
        if self.notes.payers_look_at & touches == 0 && !cfg!(debug_assertions) {
            return 0.0;
        }
        let mut value = 0.0;
        for &own in self.notes.paying_cards.iter() {
            let is_touched = special.looks_at[own.0 as usize] & touches != 0;
            if !is_touched && !cfg!(debug_assertions) {
                continue;
            }
            let before = value;
            match printed(own) {
                OLYMPUS_CONFERENCE => value += count(tag::SCIENCE) * 0.5 * p.card,
                MARS_UNIVERSITY => value += count(tag::SCIENCE) * 0.45 * p.card,
                VIRAL_ENHANCERS => value += life * p.stock[PLANTS],
                DECOMPOSERS => value += life * self.resource_worth(own, p),
                ECOLOGICAL_ZONE => value += (count(tag::PLANT) + count(tag::ANIMAL)) * self.resource_worth(own, p),
                MEDIA_GROUP => value += if event { event_pay(g, own) } else { 0.0 },
                OPTIMAL_AEROBRAKING => value += if event && def.has(tag::SPACE) { event_pay(g, own) + 3.0 * p.stock[HEAT] } else { 0.0 },
                INTERPLANETARY_CINEMATICS => value += if event { 2.0 } else { 0.0 },
                CREDICOR => value += if def.cost >= 20 { 4.0 } else { 0.0 },
                SATURN_SYSTEMS => value += count(tag::JOVIAN) * p.production[MONEY],
                SAGITTA_FRONTIER_SERVICES_TOURNAMENT => {
                    let tags = def.tags.iter().sum::<u8>() + event as u8;
                    value += [4.0, 1.0].get(tags as usize).unwrap_or(&0.0);
                }
                RECYCLON_TOURNAMENT => value += count(tag::BUILDING) * p.production[PLANTS] / 3.0,
                PALLADIN_SHIPPING_TOURNAMENT => value += if event && def.has(tag::SPACE) { p.stock[TITANIUM] } else { 0.0 },
                ECOTEC_TOURNAMENT => value += if life > 0.0 { life * p.stock[PLANTS].max(self.best_holder(card, Some(Store::Microbe), 0, p)) } else { 0.0 },
                _ => {} // see `pays`
            }
            // Cards in play that count tags at the end
            if let Some(points) = counted(g.def(own))
                && points.tags.is_power_of_two()
            {
                value += count(points.tags.trailing_zeros() as usize) * points.each as f64 / points.per as f64 * p.vp;
            }
            debug_assert!(is_touched || value == before, "{own:?} looks at {card:?}");
        }
        value
    }

    fn tag_worth(&self, card: Card, p: &Prices) -> f64 {
        let def = self.g.def(card);
        if def.kind == Kind::Event {
            return 0.0;
        }
        let tags = self.tags_of(card);
        let kept = &self.powers.all_tags[self.row(card)];
        let mut value = kept.get().unwrap_or_else(|| {
            let sum = tags.iter().fold(0.0, |sum, &tag| sum + self.powers.tags[tag as usize]);
            kept.set(Some(sum));
            sum
        });
        value *= (p.n / 6.0).min(1.0);
        for (i, &tag) in tags.iter().enumerate() {
            if self.notes.waited_for >> tag & 1 == 1 && !tags[..i].contains(&tag) {
                value += self.missing_worth(tag as usize, def.tags[tag as usize] as f64);
            }
        }
        value
    }

    /// Points printed on the card, or counted at the end from what will probably be there then.
    fn points(&self, card: Card, p: &Prices) -> f64 {
        let points = match self.g.def(card).points {
            Points::N(points) => return points as f64 * p.vp,
            Points::Of(points) if !points.here && !points.next_to_this => points,
            _ => return 0.0, // counted with the resources, with the place, or in `use_worth`
        };
        let mut count = self.g.count_by(self.p, card, &Counter { per: 1, each: 1, ..*points }, true) as f64;
        if points.cities.is_some() {
            count += self.coming(CITY, self.remaining, 0.0) * (1.0 + self.opponents);
        }
        if points.tags != 0 {
            let single = points.tags.is_power_of_two();
            let tag = points.tags.trailing_zeros() as usize;
            count += if single { self.paying(tag, self.remaining, 0.0) } else { 0.0 };
            count += 0.4 * self.hand().iter().filter(|&&other| other != card && single && self.g.def(other).has(tag)).count() as f64;
        }
        let per = points.per as f64;
        (count - if points.per == 1 { 0.0 } else { (per - 1.0) / 2.0 }).max(0.0) * points.each as f64 / per * p.vp
    }

    /// What a card on the table will still bring, in M€: its action, its effects and points that it doesn't have yet.
    pub fn yet_to_come(&self, card: Card) -> f64 {
        let (p, def) = (self.now(), self.g.def(card));
        let mut value = self.action_worth(card, p) + self.triggers(card, p);
        if let Points::Of(points) = def.points
            && !points.here
            && !points.next_to_this
        {
            let now = self.g.count_for(self.p, card, &Count::Of(points), true) as f64;
            value += (self.points(card, p) - now * p.vp).max(0.0);
        }
        value + def.discounts.iter().fold(0.0, |sum, one| sum + one.amount as f64 * self.flow(one.tag.map_or(CARD, play_of), p) * 0.95)
    }

    /// What the card brings if it is played `delay` generations from now, in M€ of that time, before its price.
    pub fn gain(&self, card: Card, delay: f64) -> f64 {
        let p = self.prices(delay);
        self.plain_gain(card, p) + self.taste_of(card, p.n)
    }

    /// The same without the learned part.
    fn plain_gain(&self, card: Card, p: &Prices) -> f64 {
        // While `missing` is being worked out, the result can depend on where the question comes from
        let keep = self.notes.searching.get() == 0;
        if keep && let Some(value) = self.notes.gains.get(card, p.time) {
            return value;
        }
        let value = self.work_out_gain(card, p);
        if keep {
            self.notes.gains.set(card, p.time, value);
        }
        value
    }

    fn work_out_gain(&self, card: Card, p: &Prices) -> f64 {
        let def = self.g.def(card);
        let corporation = def.kind == Kind::Corporation;
        // Printed corporations have a learned number of their own, which holds their action
        let mut value = self.points(card, p)
            + if corporation && !is_tournament(card) { 0.0 } else { self.action_worth(card, p) }
            + self.triggers(card, p)
            + self.tag_worth(card, p);
        if let Some(b) = def.behavior {
            value += self.effects(card, b, p, Only::All);
        }
        value += self.special(card, p) + self.growing(card, p);
        if !corporation {
            value += self.goals().card(self, card);
        }
        for discount in def.discounts {
            value += discount.amount as f64 * self.flow(discount.tag.map_or(CARD, play_of), p) * 0.95;
        }
        value
    }

    /// What `gain` is made of, by the kinds of `PARTS`. Only to tell people: the bot looks at the sum.
    pub fn parts_of_gain(&self, card: Card, delay: f64) -> [f64; PARTS.len()] {
        let (p, def) = (self.prices(delay), self.g.def(card));
        let b = def.behavior.unwrap_or(&Behavior::NONE);
        let effects = |b: Behavior| self.effects(card, &b, p, Only::All);
        let misjudged = self.learned(&self.mind.misjudged, card, p.n);
        let mut parts = [
            self.points(card, p),
            effects(Behavior { production: b.production, ..Behavior::NONE }),
            effects(Behavior {
                tr: b.tr,
                temperature: b.temperature,
                oxygen: b.oxygen,
                venus: b.venus,
                oceans: b.oceans,
                ocean_on: b.ocean_on,
                ..Behavior::NONE
            }),
            effects(Behavior { city: b.city, city_at: b.city_at, greenery: b.greenery, tile: b.tile, ..Behavior::NONE }),
            effects(Behavior { stock: b.stock, draw: b.draw, add_here: b.add_here, add_to_any: b.add_to_any, ..Behavior::NONE }),
            self.action_worth(card, p) + self.growing(card, p),
            self.triggers(card, p) + def.discounts.iter().fold(0.0, |sum, one| sum + one.amount as f64 * self.flow(one.tag.map_or(CARD, play_of), p) * 0.95),
            self.tag_worth(card, p),
            self.goals().card(self, card),
            self.taste_of(card, p.n) - misjudged,
            misjudged,
            0.0,
            0.0,
        ];
        parts[PARTS.len() - 1] = self.gain(card, delay) - parts.iter().sum::<f64>();
        parts
    }

    /// Generations until the card can probably be played. `None`: it can't be any more.
    pub fn delay(&self, card: Card) -> Option<f64> {
        let (delay, chance) = self.wait(card, self.cost(card) as f64);
        (delay <= self.remaining + 0.3 && chance > 0.0).then_some(delay)
    }

    /// The learned part: M€ that the card is better than its effects say, for an early and for a late play.
    fn taste_of(&self, card: Card, n: f64) -> f64 {
        if !card.is_project() {
            return 0.0;
        }
        let learned = self.learned(&self.mind.taste, card, n);
        if self.w.plan > 0.0 { learned + self.w.plan * super::plan::pull(self, self.places(), card) * (n / 3.0).min(1.0) } else { learned }
    }

    /// The part of that which is a number for the card itself, from a table such as `Mind::taste`.
    fn learned(&self, table: &[[f64; 2]], card: Card, n: f64) -> f64 {
        if !card.is_project() {
            return 0.0;
        }
        let taste = table[card.place()];
        let early = (n / 10.0).min(1.0);
        self.w.taste * (early * taste[0] + (1.0 - early) * taste[1])
    }

    /// Generations until the card can be played, and the chance that it still is. Infinite if never.
    fn wait(&self, card: Card, cost: f64) -> (f64, f64) {
        let (w, me, def) = (self.w, self.me(), self.g.def(card));
        let mut delay: f64 = 0.0;
        let mut chance = 1.0;
        for need in def.requirements {
            let found = self.wait_for(card, need);
            delay = delay.max(found.0);
            chance *= found.1;
        }
        if let Some(production) = def.behavior.and_then(|b| b.production) {
            for unit in (MONEY..=HEAT).filter(|&unit| unit != ENERGY && is_number(&production[unit])) {
                if let Count::N(change) = production[unit]
                    && change < 0
                {
                    let missing = -(change as f64) - me.production[unit] as f64 - if unit == MONEY { 5.0 } else { 0.0 };
                    if missing > 0.0 {
                        delay = delay.max(0.8 * missing + 0.4);
                        chance *= 0.9f64.powf(missing);
                    }
                }
            }
        }
        let energy = energy_taken(card, def) - me.production[ENERGY] as f64;
        if energy > 0.0 {
            delay = delay.max(0.6 * energy + 0.4);
            chance *= 0.9f64.powf(energy);
        }
        // A dear card has to wait for the money, and then nothing else can be played
        let income = (me.rating + me.production[MONEY]) as f64;
        delay = delay.max(w.saving * (cost / income.max(10.0) - 0.8));
        (delay, chance * self.powers.trust.get(delay, |delay| w.wait_trust.powf(delay)))
    }

    fn wait_for(&self, card: Card, need: &Requirement) -> (f64, f64) {
        let (g, w) = (self.g, self.w);
        let met = g.meets(self.p, need);
        let time = self.remaining + 0.7;
        let wanted = need.count as f64;
        // Steps to the level, and steps left of this parameter
        let steps = match need.kind {
            Needs::Level(Parameter::Oceans) => Some((wanted - g.board().max[Parameter::Oceans as usize] as f64 + self.left[2], self.left[2])),
            Needs::Level(what) => Some(((wanted - g.level(what) as f64) / Parameter::STEP[what as usize] as f64, self.left[what as usize])),
            _ => None,
        };
        let easier = match need.kind {
            Needs::Level(what) if w.see_easier > 0.0 => g.always_easier(self.p, what) as f64,
            _ => 0.0,
        };
        if need.max {
            // Close to the limit others may end it before there is money for the card
            let steps = steps.map_or(9.0, |(steps, _)| steps + easier);
            return if met { (0.0, 1.0 - w.closing / (steps.max(0.0) + 1.0)) } else { (f64::INFINITY, 0.0) };
        }
        if met {
            return (0.0, 1.0);
        }
        if let Some((steps, left)) = steps {
            let nearer = if w.see_easier > 0.0 {
                easier
            } else if g.has(self.p, INVENTRIX_TOURNAMENT) {
                2.0
            } else {
                0.0
            };
            // A tenth of the steps takes a third of the time that is left, a half two thirds, nearly all of them 0.9
            return (0.91 * time * ((steps - nearer).max(0.0) / left.max(1.0)).min(1.0).sqrt(), 1.0);
        }
        match need.kind {
            Needs::Tag(tag) => {
                let missing = wanted - self.tag_count(tag);
                let fits = |&&other: &&Card| other != card && g.def(other).kind != Kind::Event && g.def(other).has(tag);
                let in_hand = self.hand().iter().filter(fits).count() as f64;
                let far = (missing - 0.7 * in_hand).max(0.0);
                (if far == 0.0 { 0.5 } else { 0.5 + w.tag_wait * self.until(tag, far).min(2.0 * far) }, w.tag_trust.powf(missing))
            }
            Needs::Greeneries | Needs::Cities => {
                let what = if need.kind == Needs::Greeneries { GREENERY } else { CITY };
                (0.3 + 0.7 * self.until(what, if need.all { wanted / (1.0 + self.opponents) } else { wanted }), 0.95)
            }
            _ => (1.5, 0.7),
        }
    }

    /// What having the card is worth in M€ now without the learned part. It is played as soon as it can be, or some generations
    /// later if that is better.
    fn prospect(&self, card: Card) -> Prospect {
        let (w, me, def) = (self.w, self.me(), self.g.def(card));
        let mut cost = self.cost(card) as f64;
        let (delay, chance) = self.wait(card, cost);
        if delay > self.remaining + 0.3 || chance <= 0.0 {
            return Prospect { value: 0.0, weight: 0.0, n: 0.0 };
        }
        let metal = if def.has(tag::BUILDING) {
            me.stock[STEEL] as f64 + 2.0 * me.production[STEEL] as f64
        } else if def.has(tag::SPACE) {
            1.5 * (me.stock[TITANIUM] as f64 + 2.0 * me.production[TITANIUM] as f64)
        } else {
            0.0
        };
        cost -= w.metal_fit * cost.min(2.0 * metal);
        let at = |when: f64, trust: f64| {
            let weight = trust * chance * self.keep(self.remaining, (self.remaining - when).max(0.0));
            let p = self.prices(when);
            let value = weight * (self.plain_gain(card, p) - w.dear_buy * cost * if when == 0.0 { self.money } else { 1.0 });
            Prospect { value, weight, n: p.n }
        };
        let mut best = if delay < 0.8 {
            at(delay, 1.0)
        } else {
            // Nobody knows exactly when. If it is sooner, the card brings more, and if it is much later, it isn't played
            let sooner = at(0.7 * delay, 1.0);
            let later = if 1.2 * delay > self.remaining + 0.3 { Prospect { value: 0.0, weight: 0.0, n: 0.0 } } else { at(1.2 * delay, 1.0) };
            Prospect { value: 0.5 * (sooner.value.max(0.0) + later.value.max(0.0)), weight: 0.5 * (sooner.weight + later.weight), n: sooner.n }
        };
        for (more, trust) in [(1.0, 0.95), (3.0, 0.85), (self.remaining - delay, 0.7)] {
            if delay + more <= self.remaining {
                let found = at(delay + more, trust);
                if found.value > best.value && found.value > 0.0 {
                    best = found;
                }
            }
        }
        best
    }

    /// Like `potential`, but below 0 for a card that isn't worth its price.
    pub fn liking(&self, card: Card) -> f64 {
        let found = self.prospect(card);
        found.value + found.weight * self.taste_of(card, found.n)
    }

    /// What having the card is worth, in M€ now. Never below 0: it doesn't have to be played.
    pub fn potential(&self, card: Card) -> f64 {
        if let Some(value) = self.notes.potentials.get(card, 0) {
            return value;
        }
        let found = self.prospect(card);
        let value = if found.weight == 0.0 { 0.0 } else { (found.value + found.weight * self.taste_of(card, found.n)).max(0.0) };
        self.notes.potentials.set(card, 0, value);
        value
    }
}
