//! The table as a player sees it, and the prices that follow from it.
//!
//! A `View` is made for one decision, and the state doesn't change meanwhile. So whatever is worked out is kept in it.

use std::cell::Cell;

use super::data::BONUSES;
use super::goals::Goals;
use super::learned::{END, LENGTH, Mind, Weights};
use super::math::{exp, round};
use super::notes::{Notes, TIMES};
use super::pace::{PLAYS, Play, SPACE_EVENT};
use crate::data::DEFS;
use crate::data::card::*;
use crate::def::*;
use crate::rules::{Discounts, around};
use crate::state::*;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum TileKind {
    Greenery,
    City,
    Ocean,
    CityNeighbour,
    OceanNeighbour,
    Other,
}

/// What things are worth some generations from now, in M€ of that time.
pub struct Prices {
    /// For what is done now. The game compares objects to know this.
    pub now: bool,
    /// Half generations from now.
    pub time: u8,
    /// Generations of production to come.
    pub n: f64,
    /// The same with later ones counting less.
    pub t: f64,
    pub vp: f64,
    pub tr: f64,
    pub temperature: f64,
    pub oxygen: f64,
    pub ocean: f64,
    pub card: f64,
    pub stock: [f64; 6],
    pub production: [f64; 6],
    flow: [Cell<Option<f64>>; PLAYS],
}

/// What follows from the numbers of the mind alone, kept from question to question. The same few are asked for again and again.
pub struct Powers {
    /// What each tag of a card is worth, by its number, and all tags of a card together, by its row in `DEFS`.
    pub(super) tags: [f64; tag::COUNT],
    pub(super) all_tags: [Cell<Option<f64>>; DEFS.len()],
    /// Powers of the discount, of `vpFade` and of `waitTrust`.
    pub(super) discount: Known,
    pub(super) fade: Known,
    pub(super) trust: Known,
    /// Bills to the power of `density`, and parts of the way to a milestone to that of `milestoneCurve`.
    pub(super) bills: Known,
    pub(super) ways: Known,
    /// What production is worth by the generations that are left, see `View::sum`.
    pub(super) sums: Known,
}

impl Powers {
    pub fn new(mind: &Mind) -> Powers {
        let w = &mind.weights;
        let mut tags = [w.tag_other; tag::COUNT];
        tags[tag::SCIENCE] = w.tag_science;
        tags[tag::JOVIAN] = w.tag_jovian;
        tags[tag::EARTH] = w.tag_earth;
        tags[tag::PLANT] = w.tag_plant;
        tags[tag::MICROBE] = w.tag_microbe;
        tags[tag::POWER] = w.tag_power;
        tags[tag::BUILDING] = 0.0;
        Powers {
            tags,
            all_tags: [const { Cell::new(None) }; DEFS.len()],
            discount: Known::new(),
            fade: Known::new(),
            trust: Known::new(),
            bills: Known::new(),
            ways: Known::new(),
            sums: Known::new(),
        }
    }
}

/// Values of a function that takes long and always gives the same for the same number.
pub(super) struct Known {
    kept: [Cell<(f64, f64)>; Known::SIZE],
}

impl Known {
    const SIZE: usize = 256;

    fn new() -> Known {
        // `NAN` isn't equal to anything, so an empty place is never taken for a value
        Known { kept: [const { Cell::new((f64::NAN, 0.0)) }; Known::SIZE] }
    }

    pub fn get(&self, x: f64, work_out: impl FnOnce(f64) -> f64) -> f64 {
        let hash = x.to_bits().wrapping_mul(0x9e3779b97f4a7c15) >> 56;
        let place = &self.kept[hash as usize];
        let (known, value) = place.get();
        if known == x {
            return value;
        }
        let value = work_out(x);
        place.set((x, value));
        value
    }
}

pub struct View<'a> {
    pub g: &'a Game,
    pub p: P,
    pub mind: &'a Mind,
    pub w: &'a Weights,
    /// Steps left of each parameter. Those of Venus don't bring the end nearer, and there are none without it.
    pub left: [f64; Parameter::COUNT],
    /// Generations of production after this one, estimated.
    pub remaining: f64,
    /// Chance that this generation is the last one.
    pub last: f64,
    /// An M€ in hand now.
    pub money: f64,
    /// What it is worth when one opponent loses something, as a part of its price.
    pub hurt: f64,
    pub opponents: f64,
    /// How much the player gains if the game ends in this generation, in points: more the further ahead, 0 if behind.
    pub ending: f64,
    /// `Weights::lead`, or 0 for a seat that isn't the one that thinks.
    pub lead: f64,
    pub(super) powers: &'a Powers,
    pub(super) notes: Box<Notes>,
}

/// With more steps than this left nobody thinks of the end yet.
const HURRY_FROM: f64 = 6.0;
/// Points ahead from which on more of them don't count.
const FAR_AHEAD: f64 = 10.0;

/// Chance that this generation is the last one with so many steps left.
fn chance_of_the_end(g: &Game, steps: f64) -> f64 {
    let end = &END[g.count() - 2];
    if steps <= 0.0 { 1.0 } else { 1.0 / (1.0 + exp((steps - end[0]) / end[1])) }
}

/// Points ahead of the best other player, as the table is now.
fn lead(g: &Game, p: P) -> f64 {
    g.points(p) as f64 - g.others(p).map(|other| g.points(other)).max().unwrap_or(0) as f64
}

impl<'a> View<'a> {
    pub fn new(g: &'a Game, p: P, mind: &'a Mind, powers: &'a Powers) -> View<'a> {
        let mut notes = Notes::new();
        notes.start(g, p, false);
        View::with(g, p, mind, powers, notes)
    }

    /// With notes that fit this state and this seat.
    pub fn with(g: &'a Game, p: P, mind: &'a Mind, powers: &'a Powers, notes: Box<Notes>) -> View<'a> {
        let w = &mind.weights;
        let left = Parameter::ALL.map(|what| if what == Parameter::Venus && !g.has_venus() { 0.0 } else { (g.steps_left(what) as f64).max(0.0) });
        let steps = left[0] + left[1] + left[2];
        let length = &LENGTH[g.count() - 2];
        let generation = g.generation as f64;
        let usual = length[0] + length[1] * steps + length[2] * steps * steps + length[3] * generation + length[4] * steps * generation;
        let last = chance_of_the_end(g, steps);
        let opponents = g.count() as f64 - 1.0;
        View {
            g,
            p,
            mind,
            w,
            left,
            remaining: if steps == 0.0 { 0.0 } else { (usual + w.length).max(0.15) },
            last,
            money: 1.0 - last * (1.0 - w.money_last),
            hurt: w.hurt * 2.0 / opponents,
            opponents,
            ending: if w.hurry != 0.0 && steps > 0.0 && steps <= HURRY_FROM { w.hurry * lead(g, p).clamp(0.0, FAR_AHEAD) / FAR_AHEAD } else { 0.0 },
            lead: w.lead,
            powers,
            notes,
        }
    }

    pub fn me(&self) -> &'a Player {
        &self.g.players[self.p]
    }

    pub fn discounts(&self) -> &Discounts {
        self.notes.discounts.get_or_init(|| self.g.discounts(self.p))
    }

    /// What the player pays for a card, in M€.
    pub fn cost(&self, card: Card) -> i16 {
        self.g.price(card, self.discounts())
    }

    pub fn hand(&self) -> &[Card] {
        &self.notes.hand
    }

    /// The corporation and the played cards in order.
    pub fn table(&self) -> &[Card] {
        &self.notes.table
    }

    pub fn others(&self) -> impl Iterator<Item = &'a Player> + use<'a> {
        let g = self.g;
        g.others(self.p).map(move |other| &g.players[other])
    }

    /// What an M€ with `to` generations left is worth to one with `from` left.
    pub fn keep(&self, from: f64, to: f64) -> f64 {
        self.powers.discount.get(from - to, |x| self.w.discount.powf(x))
    }

    /// The sum of the values of one M€ in each of the next `n` generations, when that many are left.
    fn sum(&self, n: f64) -> f64 {
        self.powers.sums.get(n, |n| {
            let mut sum = 0.0;
            let mut left = n;
            while left >= 1.0 {
                sum += self.keep(n, left - 1.0);
                left -= 1.0;
            }
            self.w.prod_mc * (sum + left.max(0.0) * self.keep(n, 0.0))
        })
    }

    pub fn now(&self) -> &Prices {
        self.prices(0.0)
    }

    /// Prices `delay` generations from now, to the nearest half.
    pub fn prices(&self, delay: f64) -> &Prices {
        let half = round(delay * 2.0);
        debug_assert!(half >= 0.0 && half < TIMES as f64);
        let time = (half as usize).min(TIMES - 1);
        self.notes.prices[time].get_or_init(|| {
            self.notes.priced.set(self.notes.priced.get() | 1 << time);
            self.make_prices(half / 2.0)
        })
    }

    /// 1 M€ for each play of this kind, from the time of `p` to the end.
    pub fn flow(&self, what: Play, p: &Prices) -> f64 {
        p.flow[what].get().unwrap_or_else(|| {
            let flow = self.count_flow(what, p.n);
            p.flow[what].set(Some(flow));
            flow
        })
    }

    /// Steps of a parameter that will probably be left after `delay` generations.
    pub fn left_later(&self, what: Parameter, delay: f64) -> f64 {
        (self.left[what as usize] * (1.0 - delay / (self.remaining + 0.7))).max(0.0)
    }

    /// The part of a parameter's steps that is still open after `delay` generations, at most 1.
    fn open(&self, what: Parameter, delay: f64) -> f64 {
        let steps = self.left[what as usize];
        if steps <= 0.0 {
            0.0
        } else if delay == 0.0 {
            1.0
        } else {
            (steps * (1.0 - delay / (self.remaining + 0.7))).min(1.0).max(0.0)
        }
    }

    /// What is left of the price of steel or titanium if there is more of it, with what is still produced, than the cards that it pays for can
    /// take: those in the hand, or those that usually come until the end if they cost more. `Weights::idle_metal` is what the rest loses.
    fn finds_use(&self, unit: usize) -> f64 {
        if self.w.idle_metal == 0.0 {
            return 1.0;
        }
        let me = self.me();
        let (tag, value, usual, events) = if unit == STEEL { (tag::BUILDING, me.steel_value, 12.0, 0.0) } else { (tag::SPACE, me.titanium_value, 18.0, 1.0) };
        let supply = me.stock[unit] as f64 + me.production[unit] as f64 * self.remaining;
        let hand = self.hand().iter().filter(|&&card| self.g.def(card).has(tag)).map(|&card| self.cost(card) as f64).sum::<f64>();
        let coming = usual * (self.coming(tag, self.remaining, 0.0) + events * self.coming(SPACE_EVENT, self.remaining, 0.0));
        let share = (hand.max(coming) / value as f64 / supply.max(1.0)).min(1.0);
        1.0 - self.w.idle_metal * (1.0 - share)
    }

    fn make_prices(&self, delay: f64) -> Prices {
        let (w, me) = (self.w, self.me());
        let n = (self.remaining - delay).max(0.0);
        let t = self.sum(n);
        let money = if delay == 0.0 { self.money } else { 1.0 };
        let vp = w.vp_end * self.powers.fade.get(n, |n| w.vp_fade.powf(n));
        let tr = t + vp;
        let temperature = tr * self.open(Parameter::Temperature, delay);
        let oxygen = tr * self.open(Parameter::Oxygen, delay);
        let ocean = (tr + w.ocean_spot) * self.open(Parameter::Oceans, delay);
        // Who holds many cards already can't pay for more of them
        let card = w.card * n / (n + w.card_half) / (1.0 + w.hand_full * self.hand().len() as f64 / 10.0);
        let mut greenery = vp * (1.0 + w.greenery_adj) + 2.0 + oxygen;
        if w.tile_pays != 0.0 && self.g.has(self.p, HERBIVORES) {
            greenery += w.tile_pays * 0.5 * vp;
        }
        let later = n.min(1.0); // things that need another generation are lost in the last one
        let plants = w.plant * greenery / me.greenery_cost as f64;
        let helion = if me.heat_is_money { 0.95 * money } else { 0.03 };
        let heat = (w.heat * temperature / 8.0).max(helion);
        // Heat made later may find the temperature full
        let heat_later = (w.heat * tr / 8.0 * self.open(Parameter::Temperature, delay + n * 0.4)).max(if me.heat_is_money { 0.95 } else { 0.03 });
        let metal = money * (0.35 + 0.65 * later);
        let steel = me.steel_value as f64 * w.steel * self.finds_use(STEEL);
        let titanium = me.titanium_value as f64 * w.titanium * self.finds_use(TITANIUM);
        let heat_times = self.sum((n - 0.7).max(0.0));
        let heat_production = heat_later * heat_times;
        Prices {
            now: delay == 0.0,
            time: (delay * 2.0) as u8,
            n,
            t,
            vp,
            tr,
            temperature,
            oxygen,
            ocean,
            card,
            stock: [money, steel * metal, titanium * metal, plants, heat.min(heat * n), heat],
            production: [
                t,
                steel * t * 0.95,
                titanium * t * 0.95,
                // The points of a greenery don't lose value with time, its TR does
                plants * (0.5 * n + 0.5 * t / w.prod_mc),
                heat_production + w.energy_extra * t,
                heat_production,
            ],
            flow: [const { Cell::new(None) }; PLAYS],
        }
    }

    /// What plays bring towards milestones and awards.
    pub fn goals(&self) -> &Goals {
        self.notes.goals.get_or_init(|| Goals::new(self))
    }

    /// How far the player went along each direction.
    pub fn places(&self) -> &[f64; 5] {
        self.notes.places.get_or_init(|| super::plan::places(self))
    }

    /// The best of these places for a tile of this kind and what it is worth.
    pub fn choose(&self, spaces: Spaces, kind: TileKind) -> Option<(u8, f64)> {
        // The best five, those with the lower number first if they are equal
        let mut best = [(0, 0.0); 5];
        let mut count = 0;
        let places = Places::new(self);
        for space in bits(spaces) {
            let value = places.worth(space, kind);
            let mut at = count;
            while at > 0 && value > best[at - 1].1 {
                if at < 5 {
                    best[at] = best[at - 1];
                }
                at -= 1;
            }
            if at < 5 {
                best[at] = (space, value);
                count = (count + 1).min(5);
            }
        }
        let best = &mut best[..count];
        if kind != TileKind::Ocean {
            // Milestones and awards are only asked about these few
            for (space, value) in best.iter_mut() {
                *value += self.goals().tile(self, *space, kind);
            }
        }
        best.iter().copied().reduce(|a, b| if b.1 > a.1 { b } else { a })
    }

    pub fn best_spot(&self, kind: TileKind) -> f64 {
        let kept = &self.notes.spots[kind as usize];
        kept.get().unwrap_or_else(|| {
            let spaces = match kind {
                TileKind::Greenery => self.g.spaces_for(self.p, Place::Greenery, None),
                TileKind::City | TileKind::OceanNeighbour => self.g.spaces_for(self.p, Place::City, None),
                TileKind::Ocean => self.g.board().ocean & self.g.unclaimed(self.p),
                TileKind::CityNeighbour | TileKind::Other => self.g.spaces_for(self.p, Place::Land, None),
            };
            let best = self.choose(spaces, kind).map_or(-20.0, |(_, value)| value);
            kept.set(Some(best));
            best
        })
    }

    /// A city on Mars in the best place.
    pub fn city(&self) -> f64 {
        self.best_spot(TileKind::City) + self.tile_pays(TileKind::City, self.now())
    }

    /// What own cards in play give for an own tile, and those of nobody else.
    fn tile_pays(&self, kind: TileKind, p: &Prices) -> f64 {
        if self.w.tile_pays == 0.0 {
            return 0.0;
        }
        let gift = |&card: &Card| match (card, kind) {
            (HERBIVORES, TileKind::Greenery) | (PETS, TileKind::City) => self.resource_worth(card, p),
            (IMMIGRANT_CITY, TileKind::City) => p.production[MONEY],
            (ROVER_CONSTRUCTION, TileKind::City) => 2.0 * p.stock[MONEY],
            (THARSIS_REPUBLIC, TileKind::City) => 3.0 * p.stock[MONEY] + p.production[MONEY],
            _ => 0.0,
        };
        self.w.tile_pays * self.table().iter().map(gift).sum::<f64>()
    }

    /// A greenery in the best place with its point and its step of oxygen.
    pub fn greenery(&self, delay: f64) -> f64 {
        let p = self.prices(delay);
        let sooner = if p.now { self.sooner(p, self.left[1].min(1.0)) } else { 0.0 };
        self.best_spot(TileKind::Greenery) + p.vp + p.oxygen + self.tile_pays(TileKind::Greenery, p) + sooner
    }

    /// What it is worth to who is ahead that so many steps made now bring the end closer, see `Weights::hurry`.
    pub fn sooner(&self, p: &Prices, steps: f64) -> f64 {
        if self.ending == 0.0 || steps <= 0.0 {
            return 0.0;
        }
        self.ending * p.vp * (chance_of_the_end(self.g, self.left[0] + self.left[1] + self.left[2] - steps) - self.last)
    }

    /// How far a lead in an award can still turn.
    pub fn award_spread(&self, score: f64) -> f64 {
        self.w.award_margin + self.w.award_edge * self.remaining * (score.max(0.0).sqrt() * 1.5).max(2.0)
    }
}

/// What all places have in common that are weighed for a tile.
pub struct Places<'v, 'a> {
    view: &'v View<'a>,
    p: &'v Prices,
    /// What each kind of bonus is worth, by its number.
    gives: [f64; bonus::COUNT],
    /// Land without a tile, and that where a city could be.
    free: Spaces,
    free_for_city: Spaces,
    /// How much of the usual time is left for neighbours to come, at most 1.
    time: f64,
}

impl<'v, 'a> Places<'v, 'a> {
    pub fn new(view: &'v View<'a>) -> Places<'v, 'a> {
        let (g, p, board) = (view.g, view.now(), view.g.board());
        let mut gives = [0.0; bonus::COUNT];
        gives[bonus::STEEL] = p.stock[STEEL];
        gives[bonus::TITANIUM] = p.stock[TITANIUM];
        gives[bonus::PLANT] = p.stock[PLANTS];
        gives[bonus::HEAT] = p.stock[HEAT];
        gives[bonus::CARD] = p.card;
        gives[bonus::ENERGY] = p.stock[ENERGY];
        gives[bonus::ANY] = p.stock.iter().copied().fold(0.0, f64::max);
        // Hellas asks for M€ even if there is no step left, Vastitas Borealis only if there is one
        gives[bonus::OCEAN] = p.ocean - board.cost as f64 * p.stock[MONEY];
        gives[bonus::TEMPERATURE] = (p.temperature - board.cost as f64 * p.stock[MONEY]).max(0.0);
        let free = !g.tiles & board.land;
        Places { view, p, gives, free, free_for_city: free & !around(board, g.cities), time: (p.n / 4.0).min(1.0) }
    }

    /// What a place is worth for a tile, beyond the tile itself, in M€ now.
    pub fn worth(&self, space: u8, kind: TileKind) -> f64 {
        let (view, p, time) = (self.view, self.p, self.time);
        let (g, board) = (view.g, view.g.board());
        let bonuses = BONUSES[g.setup.board as usize][space as usize];
        let mut value = bonuses.iter().fold(0.0, |sum, &given| sum + self.gives[given as usize]);
        let near = board.next[space as usize];
        let (built, mine) = (near & g.tiles, g.owned[view.p]);
        let count = |spaces: Spaces| spaces.count_ones() as f64;
        let own_cities = count(built & g.cities & mine);
        let other_cities = count(built & g.cities & !mine);
        let greeneries = count(built & g.greeneries);
        let oceans = count(built & g.oceans);
        let free = count(near & self.free);
        let free_ocean = count(near & !g.tiles & board.ocean);
        let own = count(built & mine);
        value += oceans * (2.0 + view.w.ocean_pays) * view.money;
        match kind {
            TileKind::Greenery => {
                value += p.vp * (own_cities - view.hurt * 1.5 * other_cities);
                // Without a city beside it, it may still get one, own or not
                value += if own_cities == 0.0 { p.vp * count(near & self.free_for_city).min(1.0) * 0.25 * time } else { 0.0 };
                value += own * 0.2;
            }
            TileKind::City => value += p.vp * (greeneries + free * view.w.adjacency * (0.15 + 0.85 * time)) + free_ocean * 0.5 * time,
            TileKind::Ocean => value += own * 0.4 * time - other_cities * 0.2,
            TileKind::CityNeighbour => value += p.vp * (own_cities + other_cities + 0.3 * time * (free / 2.0).min(2.0)),
            TileKind::OceanNeighbour => value += p.vp * (oceans + free_ocean * 0.9 * time + greeneries + free * view.w.adjacency * time),
            TileKind::Other => value += p.vp * (view.hurt * other_cities - 0.8 * own_cities),
        }
        value
    }
}
