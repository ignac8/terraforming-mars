//! What a play brings towards the milestones and awards of a game.
//!
//! No play is made for that: the few numbers that the goals look at are changed.

use std::cell::Cell;

use super::math::exp;
use super::touch::{self, Touch};
use super::view::{TileKind, View};
use super::worth::SPECIAL;
use crate::aims::Counts;
use crate::cards::Sort;
use crate::def::*;
use crate::rules::GOALS;
use crate::state::*;

/// All that goals count of one player and that a play can change.
#[derive(Clone, Copy)]
struct Facts {
    tags: [i16; tag::COUNT],
    events: i16,
    /// A card that comes to those in play.
    new_card: Option<&'static Def>,
    rating: i16,
    production: [i16; 6],
    stock: [i16; 6],
    /// Resources that come to those on own cards, all of one kind.
    more_stored: i16,
    kind_stored: Option<Store>,
    /// Own tiles, and which of them are cities and greeneries.
    tiles: Spaces,
    cities: Spaces,
    greeneries: Spaces,
    /// A new special tile.
    more_special: Spaces,
    /// Own cities off Mars, which aren't in these sets.
    off_mars: i16,
}

impl Facts {
    fn new(g: &Game, p: P) -> Facts {
        let me = &g.players[p];
        let own = g.owned[p] & g.tiles;
        Facts {
            tags: me.tags.map(|count| count as i16),
            events: g.events(p),
            new_card: None,
            rating: me.rating,
            production: me.production,
            stock: me.stock,
            more_stored: 0,
            kind_stored: None,
            tiles: own,
            cities: own & g.cities,
            greeneries: own & g.greeneries,
            more_special: 0,
            off_mars: g.cities_off_mars(Some(p)),
        }
    }

    fn play_new(&mut self, def: &'static Def) {
        self.new_card = Some(def);
        if def.kind == Kind::Event {
            self.events += 1;
        } else {
            (0..tag::COUNT).for_each(|tag| self.tags[tag] += def.tags[tag] as i16);
        }
    }
}

/// A player with these facts in place of what the game has.
struct After<'a> {
    g: &'a Game,
    p: P,
    facts: &'a Facts,
}

impl Counts for After<'_> {
    fn game(&self) -> &Game {
        self.g
    }
    fn seat(&self) -> P {
        self.p
    }
    fn tag(&self, tag: usize) -> i16 {
        self.facts.tags[tag]
    }
    fn events(&self) -> i16 {
        self.facts.events
    }
    fn cards(&self, sort: Sort) -> i16 {
        self.g.count_played(self.p, &self.g.sorts()[sort]) + self.facts.new_card.is_some_and(|def| sort.has(def)) as i16
    }
    fn rating(&self) -> i16 {
        self.facts.rating
    }
    fn production(&self, unit: usize) -> i16 {
        self.facts.production[unit]
    }
    fn stock(&self, unit: usize) -> i16 {
        self.facts.stock[unit]
    }
    fn stored(&self) -> i16 {
        self.g.all_stored(self.p) + self.facts.more_stored
    }
    fn life(&self) -> i16 {
        self.g.life_stored(self.p) + if self.facts.kind_stored.is_some_and(is_life) { self.facts.more_stored } else { 0 }
    }
    fn kinds(&self) -> i16 {
        let more = self.facts.kind_stored.map_or(0, |kind| {
            let before = self.g.stored_of(self.p, kind);
            (before + self.facts.more_stored > 0) as i16 - (before > 0) as i16
        });
        self.g.kinds_stored(self.p) + more
    }
    fn tiles(&self) -> Spaces {
        self.facts.tiles
    }
    fn cities(&self) -> Spaces {
        self.facts.cities
    }
    fn greeneries(&self) -> Spaces {
        self.facts.greeneries
    }
    fn off_mars(&self) -> i16 {
        self.facts.off_mars
    }
    fn special(&self) -> Spaces {
        self.g.special_tiles() | self.facts.more_special
    }
}

/// Whether Farmer and A. Zoologist count it.
fn is_life(kind: Store) -> bool {
    matches!(kind, Store::Animal | Store::Microbe)
}

#[derive(Clone, Copy)]
enum What {
    Milestone(Milestone),
    Award(Award),
}

#[derive(Clone)]
struct Goal {
    what: What,
    /// What it looks at.
    looks_at: Touch,
    before: i16,
    /// How near the player is to it with this score and with some more, as far as somebody has asked.
    near: [Cell<Option<f64>>; 4],
    worth: f64,
    /// The score that a milestone needs, or the best score of the others.
    other: f64,
}

pub struct Goals {
    /// Only the first `count` are there.
    list: [Option<Goal>; 2 * MOST_GOALS],
    count: usize,
    facts: Facts,
}

/// Places in `Notes::known`: project cards and preludes, then steps of production and of the rating from -8 to 8, then tiles of three kinds.
const OF_PRODUCTION: usize = HELD;
const STEPS: usize = 17;
const OF_RATING: usize = OF_PRODUCTION + 6 * STEPS;
const OF_TILES: usize = OF_RATING + STEPS;
pub const KNOWN: usize = OF_TILES + 3 * SPACES;

/// The place for this many steps, if it has one.
fn place_of(first: usize, steps: i16) -> Option<usize> {
    (-8..=8).contains(&steps).then(|| (first as i16 + steps + 8) as usize)
}

/// The milestones that nobody has claimed, with their places.
fn free_milestones(g: &Game) -> impl Iterator<Item = (usize, Milestone)> + '_ {
    g.goals().milestones.iter().copied().enumerate().filter(|&(i, _)| !g.is_claimed(i as u8))
}

/// The others who still play in this generation.
fn who_may_claim(g: &Game, p: P) -> impl Iterator<Item = P> + '_ {
    g.others(p).filter(|&other| g.passed >> other & 1 == 0)
}

/// The free milestones, as bits, that another who still plays has reached.
fn reached_by_others(g: &Game, p: P) -> u8 {
    free_milestones(g).filter(|&(_, milestone)| who_may_claim(g, p).any(|other| g.reaches(other, milestone))).fold(0, |sum, (i, _)| sum | 1 << i)
}

/// Whether the player is one step away from a free milestone and can take that step and pay for the claim without a card from the hand.
fn can_finish(g: &Game, p: P) -> bool {
    let me = &g.players[p];
    let money = me.stock[MONEY] + if me.heat_is_money { me.stock[HEAT] } else { 0 } - g.milestone_cost(p);
    if money < 0 {
        return false;
    }
    let pays = |wanted: Project| {
        g.setup.projects().iter().any(|&(project, printed)| {
            let budget = g.project_budget(p, project, printed);
            project == wanted && budget.cost + budget.reds <= money
        })
    };
    let is_left = |what: Parameter| g.steps_left(what) > 0;
    let greenery = || me.stock[PLANTS] >= me.greenery_cost as i16 || pays(Project::Greenery);
    let warmer = || is_left(Parameter::Temperature) && (me.stock[HEAT] >= 8 || pays(Project::Asteroid));
    let ocean = || g.can_add_ocean() && pays(Project::Aquifer);
    free_milestones(g).any(|(_, milestone)| {
        g.milestone_score(p, milestone) == g.needed(milestone) - 1
            && match milestone {
                Milestone::Mayor => pays(Project::City),
                Milestone::Gardener => greenery(),
                Milestone::PolarExplorer => greenery() || pays(Project::City),
                Milestone::Terraformer | Milestone::Terraformer29 => {
                    warmer() || is_left(Parameter::Oxygen) && greenery() || ocean() || is_left(Parameter::Venus) && pays(Project::AirScrapping)
                }
                Milestone::Energizer | Milestone::Engineer | Milestone::Producer => pays(Project::PowerPlant),
                Milestone::Generalist => me.production[ENERGY] <= 0 && pays(Project::PowerPlant),
                Milestone::Specialist => me.production[ENERGY] == g.needed(milestone) - 1 && pays(Project::PowerPlant),
                Milestone::Pioneer => pays(Project::Colony),
                Milestone::Hydrologist => ocean(),
                Milestone::Thawer => warmer(),
                _ => false,
            }
    })
}

impl Goals {
    pub fn new(view: &View) -> Goals {
        let (g, p, w, vp) = (view.g, view.p, view.w, view.now().vp);
        let mut goals = Goals { list: [const { None }; 2 * MOST_GOALS], count: 0, facts: Facts::new(g, p) };
        if g.milestones_count < GOALS {
            for (i, &milestone) in g.goals().milestones.iter().enumerate() {
                let what = What::Milestone(milestone);
                let worth = w.milestone * (5.0 * vp - g.claim_cost(p, milestone) as f64);
                let before = goals.score(view, what, &goals.facts);
                if before < g.needed(milestone) && !g.is_claimed(i as u8) {
                    goals.add(Goal {
                        what,
                        looks_at: touch::of_milestone(milestone),
                        before,
                        near: Default::default(),
                        worth,
                        other: g.needed(milestone) as f64,
                    });
                }
            }
        }
        let worth = w.award_push * 5.0 * vp;
        let funded = g.awards_count as f64;
        for (i, &award) in g.goals().awards.iter().enumerate() {
            let chance = if g.is_funded(i as u8) { 1.0 } else { w.award_hope * (GOALS as f64 - funded) / (g.goals().awards.len() as f64 - funded).max(1.0) };
            if chance > 0.0 {
                let best = g.others(p).map(|other| g.award_score(other, award)).max().unwrap_or(0);
                let what = What::Award(award);
                goals.add(Goal {
                    what,
                    looks_at: touch::of_award(award),
                    before: goals.score(view, what, &goals.facts),
                    near: Default::default(),
                    worth: chance * worth,
                    other: best as f64,
                });
            }
        }
        goals
    }

    fn add(&mut self, goal: Goal) {
        self.list[self.count] = Some(goal);
        self.count += 1;
    }

    fn there(&self) -> impl Iterator<Item = &Goal> {
        self.list[..self.count].iter().flatten()
    }

    /// The free milestones, as bits, that the player is one step away from and that another who still plays has reached. With one place left any free milestone of another counts.
    pub fn in_danger(&self, g: &Game, p: P) -> u8 {
        let is_near = |goal: &Goal, milestone| matches!(goal.what, What::Milestone(one) if one == milestone) && goal.before == g.needed(milestone) - 1;
        // Briber and Merchant don't go by their score
        let short = free_milestones(g).filter(|&(_, milestone)| self.there().any(|goal| is_near(goal, milestone)) && !g.reaches(p, milestone));
        let short = short.fold(0u8, |sum, (i, _)| sum | 1 << i);
        if short == 0 {
            return 0;
        }
        let reached = reached_by_others(g, p);
        if g.milestones_count + 1 == GOALS && reached != 0 { short } else { short & reached }
    }

    /// The free milestones, as bits, that the player hasn't reached and that another who still plays may claim in the next turn. That one has reached it, or with one place left any
    /// free one, or could reach one then and claim it with what lies open on the table.
    pub fn in_open_danger(&self, g: &Game, p: P) -> u8 {
        let missing = free_milestones(g).filter(|&(_, milestone)| !g.reaches(p, milestone)).fold(0u8, |sum, (i, _)| sum | 1 << i);
        if missing == 0 {
            return 0;
        }
        let reached = reached_by_others(g, p);
        if g.milestones_count + 1 < GOALS {
            return missing & reached;
        }
        if reached != 0 || who_may_claim(g, p).any(|other| can_finish(g, other)) { missing } else { 0 }
    }

    fn score(&self, view: &View, what: What, facts: &Facts) -> i16 {
        let after = After { g: view.g, p: view.p, facts };
        match what {
            What::Milestone(milestone) => after.milestone(milestone),
            What::Award(award) => after.award(award),
        }
    }

    /// How much nearer to a goal the player is with this score, as a part of the whole way.
    fn nearer(view: &View, goal: &Goal, score: i16) -> f64 {
        let near = |score: i16| match goal.near.get((score - goal.before) as usize) {
            Some(kept) => kept.get().unwrap_or_else(|| {
                let near = Goals::near(view, goal, score);
                kept.set(Some(near));
                near
            }),
            None => Goals::near(view, goal, score),
        };
        near(score) - near(goal.before)
    }

    /// How near a score is to a goal, from 0 to 1.
    fn near(view: &View, goal: &Goal, score: i16) -> f64 {
        let (score, other) = (score as f64, goal.other);
        match goal.what {
            What::Milestone(_) => {
                let start = if other > 20.0 { 20.0 } else { 0.0 }; // the terraform rating doesn't start at 0
                let way = ((score - start) / (other - start)).min(1.0).max(0.0);
                view.powers.ways.get(way, |way| way.powf(view.w.milestone_curve))
            }
            What::Award(_) => 1.0 / (1.0 + exp(-2.5 * (score - other) / view.award_spread(score.max(other)))),
        }
    }

    /// What a change of the facts is worth that touches only this.
    fn worth_of(&self, view: &View, place: Option<usize>, touched: Touch, change: impl FnOnce(&mut Facts)) -> f64 {
        if let Some(place) = place {
            if view.notes.asked[place / 64].get() >> (place % 64) & 1 == 1 {
                return view.notes.known[place].get();
            }
        }
        let mut goals = self.there().filter(|goal| goal.looks_at & touched != 0).peekable();
        let mut facts = self.facts;
        if goals.peek().is_some() {
            change(&mut facts);
        }
        debug_assert!(self.there().all(|goal| goal.looks_at & touched != 0 || self.score(view, goal.what, &facts) == goal.before));
        let mut value = 0.0;
        for goal in goals {
            let after = self.score(view, goal.what, &facts);
            if after != goal.before {
                value += goal.worth * Goals::nearer(view, goal, after);
            }
        }
        if let Some(place) = place {
            let asked = &view.notes.asked[place / 64];
            asked.set(asked.get() | 1 << (place % 64));
            view.notes.known[place].set(value);
        }
        value
    }

    /// The card on the table: its tags, kind, requirements and cost. What its effects do is counted with them.
    pub fn card(&self, view: &View, card: Card) -> f64 {
        if view.g.has(view.p, card) {
            0.0
        } else {
            self.worth_of(view, Some(card.0 as usize), SPECIAL[view.g.setup.rebalance as usize].touches[card.0 as usize], |facts| {
                facts.play_new(view.g.def(card))
            })
        }
    }

    /// Steps of production, up or down.
    pub fn production(&self, view: &View, unit: usize, steps: f64) -> f64 {
        let steps = steps as i16;
        self.worth_of(view, place_of(OF_PRODUCTION + unit * STEPS, steps), touch::production(unit), |facts| facts.production[unit] += steps)
    }

    pub fn rating(&self, view: &View, steps: f64) -> f64 {
        let steps = steps as i16;
        self.worth_of(view, place_of(OF_RATING, steps), touch::RATING, |facts| facts.rating += steps)
    }

    /// A tile of the player on a free place.
    pub fn tile(&self, view: &View, space: u8, kind: TileKind) -> f64 {
        let (slot, kind) = match kind {
            TileKind::Greenery => (0, TileKind::Greenery),
            TileKind::City | TileKind::OceanNeighbour => (1, TileKind::City),
            _ => (2, TileKind::Other), // a nuclear zone is neither
        };
        self.worth_of(view, Some(OF_TILES + slot * SPACES + space as usize), touch::TILES, |facts| {
            let bit = 1 << space;
            facts.tiles |= bit;
            match kind {
                TileKind::Greenery => facts.greeneries |= bit,
                TileKind::City => facts.cities |= bit,
                _ => facts.more_special |= bit,
            }
        })
    }

    /// Resources on an own card, more or fewer. `kind`: what that card collects.
    pub fn stored(&self, view: &View, kind: Option<Store>, count: f64) -> f64 {
        let touched = if !ALL_MAPS { touch::STORED } else { touch::STORED | touch::KINDS | if kind.is_some_and(is_life) { touch::LIFE_STORED } else { 0 } };
        self.worth_of(view, None, touched, |facts| (facts.more_stored, facts.kind_stored) = (facts.more_stored + count as i16, kind))
    }

    /// Steel, titanium, energy and heat that come or go.
    pub fn stock(&self, view: &View, change: [i16; 6]) -> f64 {
        self.worth_of(view, None, touch::STOCK, |facts| facts.stock.iter_mut().zip(change).for_each(|(stock, change)| *stock += change))
    }
}
