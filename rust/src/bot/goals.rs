//! What a play brings towards the milestones and awards of a game.
//!
//! No play is made for that: the few numbers that the goals look at are changed.

use std::cell::Cell;

use super::math::exp;
use super::touch::{self, Touch};
use super::view::{TileKind, View};
use super::worth::SPECIAL;
use crate::data::{PROJECTS, STANDARD_PROJECTS, TAGS_IN_GAME};
use crate::def::*;
use crate::rules::{GOALS, MAX_OXYGEN, MAX_TEMPERATURE, around};
use crate::state::*;

/// All that goals count of one player.
#[derive(Clone, Copy)]
struct Facts {
    tags: [i16; tag::COUNT],
    events: i16,
    automated: i16,
    active: i16,
    /// Cards with requirements, and dear ones. Without events.
    demanding: i16,
    dear: i16,
    hand: i16,
    rating: i16,
    production: [i16; 6],
    stock: [i16; 6],
    stored: i16,
    /// Own tiles, and which of them are cities and greeneries.
    tiles: u64,
    cities: u64,
    greeneries: u64,
}

impl Facts {
    fn new(g: &Game, p: P) -> Facts {
        let me = &g.players[p];
        let own = g.owned[p] & g.tiles;
        Facts {
            tags: me.tags.map(|count| count as i16),
            events: me.events as i16,
            automated: g.count_played(p, &g.sorts().automated),
            active: g.count_played(p, &g.sorts().active),
            demanding: g.count_played(p, &g.sorts().demanding),
            dear: g.count_played(p, &g.sorts().dear),
            hand: g.len(Zone::Hand, p) as i16,
            rating: me.rating,
            production: me.production,
            stock: me.stock,
            stored: g.award_score(p, Award::Excentric),
            tiles: own,
            cities: own & g.cities,
            greeneries: own & g.greeneries,
        }
    }

    /// Without tags and events, which the state counts itself.
    fn play(&mut self, def: &Def) {
        match def.kind {
            Kind::Event | Kind::Corporation => return,
            Kind::Active => self.active += 1,
            Kind::Automated => self.automated += 1,
        }
        self.demanding += !def.requirements.is_empty() as i16;
        self.dear += (def.cost >= 20) as i16;
    }

    fn play_new(&mut self, def: &Def) {
        self.play(def);
        if def.kind == Kind::Event {
            self.events += 1;
        } else {
            (0..tag::COUNT).for_each(|tag| self.tags[tag] += def.tags[tag] as i16);
        }
    }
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
    list: [Option<Goal>; 10],
    facts: Facts,
    /// The game is over but for the last greeneries.
    last: bool,
}

/// Places in `Notes::known`: cards, then steps of production and of the rating from -8 to 8, then tiles of three kinds.
const OF_PRODUCTION: usize = PROJECTS;
const STEPS: usize = 17;
const OF_RATING: usize = OF_PRODUCTION + 6 * STEPS;
const OF_TILES: usize = OF_RATING + STEPS;
pub const KNOWN: usize = OF_TILES + 3 * 64;

/// The place for this many steps, if it has one.
fn place_of(first: usize, steps: i16) -> Option<usize> {
    (-8..=8).contains(&steps).then(|| (first as i16 + steps + 8) as usize)
}

fn needed(milestone: Milestone) -> i16 {
    match milestone {
        Milestone::Terraformer => 35,
        Milestone::Mayor | Milestone::Gardener | Milestone::PolarExplorer | Milestone::RimSettler => 3,
        Milestone::Builder | Milestone::Diversifier => 8,
        Milestone::Planner => 16,
        Milestone::Tactician | Milestone::Legend => 5,
        Milestone::Energizer | Milestone::Generalist => 6,
        Milestone::Specialist => 10,
        Milestone::Ecologist => 4,
        Milestone::Tycoon => 15,
    }
}

impl Goals {
    pub fn new(view: &View) -> Goals {
        let (g, p, w, vp) = (view.g, view.p, view.w, view.now().vp);
        let mut goals =
            Goals { list: [const { None }; 10], facts: Facts::new(g, p), last: g.phase == Phase::End || g.phase == Phase::Production && g.is_terraformed() };
        if g.milestones_count < GOALS {
            let worth = w.milestone * (5.0 * vp - g.milestone_cost(p) as f64);
            for (i, &milestone) in g.board().milestones.iter().enumerate() {
                let what = What::Milestone(milestone);
                let before = goals.score(g, what, &goals.facts);
                if before < needed(milestone) && !g.is_claimed(i as u8) {
                    goals.list[i] =
                        Some(Goal { what, looks_at: touch::of_milestone(milestone), before, near: Default::default(), worth, other: needed(milestone) as f64 });
                }
            }
        }
        let worth = w.award_push * 5.0 * vp;
        let funded = g.awards_count as f64;
        for (i, &award) in g.board().awards.iter().enumerate() {
            let chance = if g.is_funded(i as u8) { 1.0 } else { w.award_hope * (GOALS as f64 - funded) / (5.0 - funded).max(1.0) };
            if chance > 0.0 {
                let best = g.others(p).map(|other| g.award_score(other, award)).max().unwrap_or(0);
                let what = What::Award(award);
                goals.list[5 + i] = Some(Goal {
                    what,
                    looks_at: touch::of_award(award),
                    before: goals.score(g, what, &goals.facts),
                    near: Default::default(),
                    worth: chance * worth,
                    other: best as f64,
                });
            }
        }
        goals
    }

    /// The free milestones, as bits, that the player is one step away from and that another who still plays has reached. With one place left any free milestone of another counts.
    pub fn in_danger(&self, g: &Game, p: P) -> u8 {
        let is_short = |i: usize| self.list[i].as_ref().is_some_and(|goal| goal.before == needed(g.board().milestones[i]) - 1);
        let short = (0..5).filter(|&i| is_short(i)).fold(0u8, |sum, i| sum | 1 << i);
        if short == 0 {
            return 0;
        }
        let others = || g.others(p).filter(|&other| g.passed >> other & 1 == 0);
        let is_reached = |i: usize| !g.is_claimed(i as u8) && others().any(|other| g.reaches(other, g.board().milestones[i]));
        let reached = (0..5).filter(|&i| is_reached(i)).fold(0u8, |sum, i| sum | 1 << i);
        if g.milestones_count + 1 == GOALS && reached != 0 { short } else { short & reached }
    }

    /// The free milestones, as bits, that the player hasn't reached and that another who still plays may claim in the next turn. That one has reached it, or with one place left any
    /// free one, or could reach one then and claim it with what lies open on the table.
    pub fn in_open_danger(&self, g: &Game, p: P) -> u8 {
        let milestones = g.board().milestones;
        let free = |i: &usize| !g.is_claimed(*i as u8);
        let missing = (0..5).filter(free).filter(|&i| !g.reaches(p, milestones[i])).fold(0u8, |sum, i| sum | 1 << i);
        if missing == 0 {
            return 0;
        }
        let others = || g.others(p).filter(|&other| g.passed >> other & 1 == 0);
        let reached = (0..5).filter(free).filter(|&i| others().any(|other| g.reaches(other, milestones[i]))).fold(0u8, |sum, i| sum | 1 << i);
        if g.milestones_count + 1 < GOALS {
            return missing & reached;
        }
        if reached != 0 || others().any(|other| self.can_finish(g, other)) { missing } else { 0 }
    }

    /// Whether the player is one step away from a free milestone and can take that step and pay for the claim without a card from the hand.
    fn can_finish(&self, g: &Game, p: P) -> bool {
        let (me, facts) = (&g.players[p], Facts::new(g, p));
        let money = me.stock[MONEY] + if me.heat_is_money { me.stock[HEAT] } else { 0 } - g.milestone_cost(p);
        if money < 0 {
            return false;
        }
        let pays = |wanted: Project| STANDARD_PROJECTS.iter().any(|&(project, printed)| project == wanted && g.project_cost(p, project, printed) <= money);
        let greenery = || me.stock[PLANTS] >= me.greenery_cost as i16 || pays(Project::Greenery);
        (0..5).filter(|&i| !g.is_claimed(i)).map(|i| g.board().milestones[i as usize]).any(|milestone| {
            self.score(g, What::Milestone(milestone), &facts) == needed(milestone) - 1
                && match milestone {
                    Milestone::Mayor => pays(Project::City),
                    Milestone::Gardener => greenery(),
                    Milestone::PolarExplorer => greenery() || pays(Project::City),
                    Milestone::Terraformer => {
                        g.temperature < MAX_TEMPERATURE && (me.stock[HEAT] >= 8 || pays(Project::Asteroid))
                            || g.oxygen < MAX_OXYGEN && greenery()
                            || g.can_add_ocean() && pays(Project::Aquifer)
                    }
                    Milestone::Energizer => pays(Project::PowerPlant),
                    Milestone::Generalist => me.production[ENERGY] <= 0 && pays(Project::PowerPlant),
                    Milestone::Specialist => me.production[ENERGY] == needed(milestone) - 1 && pays(Project::PowerPlant),
                    _ => false,
                }
        })
    }

    fn score(&self, g: &Game, what: What, facts: &Facts) -> i16 {
        let count = |spaces: u64| spaces.count_ones() as i16;
        let coming = |unit: usize| if self.last { 0 } else { facts.production[unit] };
        let tags = &facts.tags;
        match what {
            What::Milestone(milestone) => match milestone {
                Milestone::Terraformer => facts.rating,
                Milestone::Mayor => count(facts.cities),
                Milestone::Gardener => count(facts.greeneries),
                Milestone::Builder => tags[tag::BUILDING] + tags[tag::WILD],
                Milestone::Planner => facts.hand,
                Milestone::Diversifier => (tags[..tag::WILD].iter().filter(|&&count| count > 0).count() as i16 + tags[tag::WILD]).min(TAGS_IN_GAME),
                Milestone::Tactician => facts.demanding,
                Milestone::PolarExplorer => count(facts.tiles & g.board().bottom),
                Milestone::Energizer => facts.production[ENERGY],
                Milestone::RimSettler => tags[tag::JOVIAN] + tags[tag::WILD],
                Milestone::Generalist => facts.production.iter().filter(|&&production| production > 0).count() as i16,
                Milestone::Specialist => facts.production.iter().copied().max().unwrap_or(0),
                Milestone::Ecologist => tags[tag::PLANT] + tags[tag::ANIMAL] + tags[tag::MICROBE] + tags[tag::WILD],
                Milestone::Tycoon => facts.active + facts.automated,
                Milestone::Legend => facts.events,
            },
            What::Award(award) => match award {
                Award::Landlord => count(facts.tiles),
                Award::Scientist => tags[tag::SCIENCE],
                Award::Banker => facts.production[MONEY],
                Award::Thermalist => facts.stock[HEAT] + coming(HEAT) + if self.last { 0 } else { facts.stock[ENERGY] },
                Award::Miner => facts.stock[STEEL] + coming(STEEL) + facts.stock[TITANIUM] + coming(TITANIUM),
                Award::Cultivator => count(facts.greeneries),
                Award::Magnate => facts.automated,
                Award::SpaceBaron => tags[tag::SPACE],
                Award::Excentric => facts.stored,
                Award::Contractor => tags[tag::BUILDING],
                Award::Celebrity => facts.dear,
                Award::Industrialist => facts.stock[STEEL] + coming(STEEL) + if self.last { facts.stock[ENERGY] } else { facts.production[ENERGY] },
                Award::DesertSettler => count(facts.tiles & g.board().south),
                Award::EstateDealer => count(facts.tiles & around(g.board(), g.oceans)),
                Award::Benefactor => facts.rating,
            },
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
        let mut goals = self.list.iter().flatten().filter(|goal| goal.looks_at & touched != 0).peekable();
        let mut facts = self.facts;
        if goals.peek().is_some() {
            change(&mut facts);
        }
        debug_assert!(self.list.iter().flatten().all(|goal| goal.looks_at & touched != 0 || self.score(view.g, goal.what, &facts) == goal.before));
        let mut value = 0.0;
        for goal in goals {
            let after = self.score(view.g, goal.what, &facts);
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
        self.worth_of(view, Some(OF_TILES + slot * 64 + space as usize), touch::TILES, |facts| {
            let bit = 1 << space;
            facts.tiles |= bit;
            match kind {
                TileKind::Greenery => facts.greeneries |= bit,
                TileKind::City => facts.cities |= bit,
                _ => {}
            }
        })
    }

    /// Resources on own cards, more or fewer.
    pub fn stored(&self, view: &View, count: f64) -> f64 {
        self.worth_of(view, None, touch::STORED, |facts| facts.stored += count as i16)
    }

    /// Steel, titanium, energy and heat that come or go.
    pub fn stock(&self, view: &View, change: [i16; 6]) -> f64 {
        self.worth_of(view, None, touch::STOCK, |facts| facts.stock.iter_mut().zip(change).for_each(|(stock, change)| *stock += change))
    }
}
