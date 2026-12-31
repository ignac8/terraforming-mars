//! What milestones and awards count. The rules and the bot, who asks what a play would change, use the same words for it.

use crate::cards::{Sort, listeners};
use crate::def::*;
use crate::jobs::{Question, Reaction, Then};
use crate::rules::{Budget, around};
use crate::state::*;
use crate::turmoil::DELEGATES_EACH;

/// What a player has to have of each resource after paying for this milestone.
fn kept(milestone: Milestone) -> i16 {
    match milestone {
        Milestone::Merchant => 2,
        Milestone::Merchant3 => 3,
        _ => 0,
    }
}
/// M€ that the milestone Briber costs more than others.
const BRIBE: i16 = 12;
/// What Terraformer needs in a game with Turmoil.
const TERRAFORMER_WITH_TURMOIL: i16 = 26;

fn count(spaces: Spaces) -> i16 {
    spaces.count_ones() as i16
}

/// The most of these spaces that hang together.
fn largest_group(board: &Board, mut left: Spaces) -> i16 {
    let mut most = 0;
    while left != 0 {
        let mut group = left & left.wrapping_neg();
        loop {
            let more = group | around(board, group) & left;
            if more == group {
                break;
            }
            group = more;
        }
        left &= !group;
        most = most.max(count(group));
    }
    most
}

/// What a player has of everything that a play can change. The rest is read from the game.
pub(crate) trait Counts {
    fn game(&self) -> &Game;
    fn seat(&self) -> P;
    fn tag(&self, tag: usize) -> i16;
    fn events(&self) -> i16;
    fn cards(&self, sort: Sort) -> i16;
    fn rating(&self) -> i16;
    fn production(&self, unit: usize) -> i16;
    fn stock(&self, unit: usize) -> i16;
    /// Resources on own cards, animals and microbes among them, and kinds of resources there.
    fn stored(&self) -> i16;
    fn life(&self) -> i16;
    fn kinds(&self) -> i16;
    /// Own tiles, and which of them are cities and greeneries.
    fn tiles(&self) -> Spaces;
    fn cities(&self) -> Spaces;
    fn greeneries(&self) -> Spaces;
    /// Own cities off Mars, which are in none of these sets.
    fn off_mars(&self) -> i16;
    /// The special tiles of everybody.
    fn special(&self) -> Spaces;

    /// What the milestone counts: with `Milestone::needs` it is reached, but for Briber and Merchant.
    fn milestone(&self, milestone: Milestone) -> i16 {
        if !ALL_MAPS && !milestone.is_usual() {
            return 0;
        }
        let (g, p) = (self.game(), self.seat());
        let me = &g.players[p];
        let with_wild = |tag: usize| self.tag(tag) + self.tag(tag::WILD);
        match milestone {
            Milestone::Terraformer | Milestone::Terraformer29 => self.rating(),
            Milestone::Mayor => count(self.cities()) + self.off_mars(),
            Milestone::Gardener => count(self.greeneries()),
            Milestone::Builder | Milestone::Builder7 => with_wild(tag::BUILDING),
            Milestone::Planner => g.len(Zone::Hand, p) as i16,
            Milestone::Diversifier => (tag::kinds().filter(|&tag| self.tag(tag) > 0).count() as i16 + self.tag(tag::WILD)).min(g.tags_in_game()),
            Milestone::Tactician | Milestone::Tactician4 => self.cards(Sort::Demanding),
            Milestone::PolarExplorer => count(self.tiles() & g.board().bottom),
            Milestone::Energizer => self.production(ENERGY),
            Milestone::RimSettler => with_wild(tag::JOVIAN),
            Milestone::Generalist => (0..6).filter(|&unit| self.production(unit) > 0).count() as i16,
            Milestone::Specialist => (0..6).map(|unit| self.production(unit)).max().unwrap_or(0),
            Milestone::Ecologist => self.tag(tag::PLANT) + self.tag(tag::ANIMAL) + self.tag(tag::MICROBE) + self.tag(tag::WILD),
            Milestone::Tycoon | Milestone::Tycoon10 => self.cards(Sort::Active) + self.cards(Sort::Automated),
            Milestone::Legend | Milestone::Legend4 => self.events(),
            Milestone::LandSpecialist => count(self.tiles() & self.special()),
            // Nobody has any without that expansion. The game has the milestone on Utopia Planitia all the same.
            Milestone::Pioneer => g.count_colonies(Some(p)),
            Milestone::Trader => self.kinds(),
            Milestone::Smith | Milestone::Metallurgist => self.production(STEEL) + self.production(TITANIUM),
            Milestone::Researcher => with_wild(tag::SCIENCE),
            Milestone::Agronomist => with_wild(tag::PLANT),
            Milestone::VSpacefarer | Milestone::Spacefarer => with_wild(tag::SPACE),
            Milestone::Geologist => count(self.tiles() & (g.board().volcanic | around(g.board(), g.board().volcanic))),
            Milestone::Engineer => self.production(ENERGY) + self.production(HEAT),
            Milestone::Farmer => self.life(),
            Milestone::Planetologist => {
                // Earth, Venus and Jovian. There are no Venus tags without that expansion, so it takes two wild tags.
                let venus = if g.has_venus() { self.tag(tag::VENUS) } else { 0 };
                let mut tags = [self.tag(tag::EARTH), venus, self.tag(tag::JOVIAN)];
                for _ in 0..self.tag(tag::WILD) {
                    tags.sort();
                    tags[0] += 1;
                }
                tags.into_iter().min().unwrap_or(0)
            }
            Milestone::Architect => with_wild(tag::CITY),
            Milestone::Coastguard => count(self.tiles() & around(g.board(), g.oceans)),
            Milestone::CForester => self.production(PLANTS),
            Milestone::Fundraiser => self.production(MONEY),
            Milestone::Briber => 0,
            Milestone::Hydrologist => me.steps[Parameter::Oceans as usize] as i16,
            Milestone::Landshaper => {
                (self.tiles() & self.special() != 0) as i16 + (self.cities() != 0 || self.off_mars() > 0) as i16 + (self.greeneries() != 0) as i16
            }
            Milestone::Merchant | Milestone::Merchant3 => me.stock.iter().filter(|&&amount| amount >= kept(milestone)).count() as i16,
            Milestone::Philantropist => self.cards(Sort::Pointed),
            Milestone::Producer => (0..6).map(|unit| self.production(unit)).sum(),
            Milestone::Sponsor => self.cards(Sort::Dear),
            Milestone::Terran => with_wild(tag::EARTH),
            Milestone::Thawer => me.steps[Parameter::Temperature as usize] as i16,
            Milestone::Hoverlord => g.stored_of(p, Store::Floater),
            // Amazonis Planitia has the milestone also without Turmoil
            Milestone::Lobbyist => g.turmoil().map_or(0, |government| DELEGATES_EACH as i16 - government.reserve[p] as i16),
        }
    }

    fn award(&self, award: Award) -> i16 {
        if !ALL_MAPS && !award.is_usual() {
            return 0;
        }
        let (g, p) = (self.game(), self.seat());
        let me = &g.players[p];
        let last = || g.phase == Phase::End || g.phase == Phase::Production && g.is_terraformed();
        let coming = |unit: usize| if last() { 0 } else { self.production(unit) };
        match award {
            Award::Landlord => count(self.tiles()) + self.off_mars(),
            Award::Scientist => self.tag(tag::SCIENCE),
            Award::Banker => self.production(MONEY),
            Award::Thermalist => self.stock(HEAT) + coming(HEAT) + if last() { 0 } else { self.stock(ENERGY) },
            Award::Miner => self.stock(STEEL) + coming(STEEL) + self.stock(TITANIUM) + coming(TITANIUM),
            Award::Cultivator => count(self.greeneries()),
            Award::Magnate => self.cards(Sort::Automated),
            Award::SpaceBaron => self.tag(tag::SPACE),
            Award::Excentric => self.stored(),
            Award::Contractor => self.tag(tag::BUILDING),
            Award::Celebrity => self.cards(Sort::Dear),
            Award::Industrialist => self.stock(STEEL) + coming(STEEL) + if last() { self.stock(ENERGY) } else { self.production(ENERGY) },
            Award::DesertSettler => count(self.tiles() & g.board().south),
            Award::EstateDealer => count(self.tiles() & around(g.board(), g.oceans)),
            Award::Benefactor => self.rating(),
            Award::Suburbian => count(self.tiles() & g.board().edge),
            Award::Investor => self.tag(tag::EARTH),
            Award::Botanist => self.production(PLANTS),
            Award::Incorporator => self.cards(Sort::Cheap),
            Award::Metropolist => count(self.cities()) + self.off_mars(),
            Award::Traveller => self.tag(tag::JOVIAN) + self.tag(tag::EARTH),
            // Each city off Mars is a group of its own
            Award::Landscaper => largest_group(g.board(), self.tiles()).max((self.off_mars() > 0) as i16),
            Award::Highlander => count(self.tiles() & !around(g.board(), g.oceans)) + self.off_mars(),
            Award::Promoter => self.events(),
            Award::Blacksmith => self.production(STEEL) + self.production(TITANIUM),
            Award::Electrician => self.tag(tag::POWER),
            Award::Founder => count(self.tiles() & around(g.board(), self.special())),
            Award::Mogul => (STEEL..=HEAT).map(|unit| self.production(unit)).sum(),
            Award::AZoologist => self.life(),
            Award::Forecaster => self.cards(Sort::Demanding),
            Award::Administrator => self.cards(Sort::Untagged),
            Award::Biologist => self.tag(tag::MICROBE) + self.tag(tag::PLANT) + self.tag(tag::ANIMAL),
            Award::Collector => me.stock.iter().filter(|&&amount| amount > 0).count() as i16 + self.kinds(),
            // Only project cards
            Award::Innovator => self.cards(Sort::Automated) + self.cards(Sort::Active) + self.events() - g.has_corporation_in_events(p) as i16,
            Award::Physicist => self.tag(tag::SCIENCE) + self.tag(tag::SPACE),
            Award::Manufacturer => self.production(STEEL) + self.production(HEAT),
            Award::Visionary => g.len(Zone::Hand, p) as i16,
            Award::Constructor => g.count_colonies(Some(p)) + count(self.cities()) + self.off_mars(),
            Award::Venuphile => {
                if g.has_venus() {
                    self.tag(tag::VENUS)
                } else {
                    0
                }
            }
            Award::Politician => g.led_parties(p) + g.influence(p),
        }
    }
}

/// What a player has in the game as it is.
struct Now<'a> {
    g: &'a Game,
    p: P,
}

impl Counts for Now<'_> {
    fn game(&self) -> &Game {
        self.g
    }
    fn seat(&self) -> P {
        self.p
    }
    fn tag(&self, tag: usize) -> i16 {
        self.g.players[self.p].tags[tag] as i16
    }
    fn events(&self) -> i16 {
        self.g.events(self.p)
    }
    fn cards(&self, sort: Sort) -> i16 {
        self.g.count_played(self.p, &self.g.sorts()[sort])
    }
    fn rating(&self) -> i16 {
        self.g.players[self.p].rating
    }
    fn production(&self, unit: usize) -> i16 {
        self.g.players[self.p].production[unit]
    }
    fn stock(&self, unit: usize) -> i16 {
        self.g.players[self.p].stock[unit]
    }
    fn stored(&self) -> i16 {
        self.g.all_stored(self.p)
    }
    fn life(&self) -> i16 {
        self.g.life_stored(self.p)
    }
    fn kinds(&self) -> i16 {
        self.g.kinds_stored(self.p)
    }
    fn tiles(&self) -> Spaces {
        self.g.owned[self.p] & self.g.tiles
    }
    fn cities(&self) -> Spaces {
        self.tiles() & self.g.cities
    }
    fn greeneries(&self) -> Spaces {
        self.tiles() & self.g.greeneries
    }
    fn off_mars(&self) -> i16 {
        self.g.cities_off_mars(Some(self.p))
    }
    fn special(&self) -> Spaces {
        self.g.special_tiles()
    }
}

impl Milestone {
    /// The score that reaches it in a game without Turmoil, see `Game::needed`. For Briber and both kinds of Merchant see `Game::reaches`.
    fn needs(self) -> i16 {
        match self {
            Milestone::Briber => 1,
            Milestone::Planetologist => 2,
            Milestone::Mayor | Milestone::Gardener | Milestone::PolarExplorer | Milestone::RimSettler => 3,
            Milestone::LandSpecialist | Milestone::Trader | Milestone::Geologist | Milestone::Architect | Milestone::Coastguard => 3,
            Milestone::CForester | Milestone::Landshaper | Milestone::Sponsor => 3,
            Milestone::Ecologist | Milestone::Pioneer | Milestone::Researcher | Milestone::Agronomist => 4,
            Milestone::VSpacefarer | Milestone::Spacefarer | Milestone::Hydrologist | Milestone::Legend4 | Milestone::Tactician4 => 4,
            Milestone::Tactician | Milestone::Legend | Milestone::Farmer | Milestone::Philantropist | Milestone::Terran | Milestone::Thawer => 5,
            Milestone::Energizer | Milestone::Generalist | Milestone::Smith | Milestone::Metallurgist => 6,
            Milestone::Merchant | Milestone::Merchant3 => 6,
            Milestone::Builder7 | Milestone::Hoverlord => 7,
            Milestone::Lobbyist => DELEGATES_EACH as i16,
            Milestone::Builder | Milestone::Diversifier => 8,
            Milestone::Specialist | Milestone::Engineer | Milestone::Tycoon10 => 10,
            Milestone::Fundraiser => 12,
            Milestone::Tycoon => 15,
            Milestone::Planner | Milestone::Producer => 16,
            Milestone::Terraformer29 => 29,
            Milestone::Terraformer => 35,
        }
    }
}

impl Game {
    /// The score that reaches the milestone in this game. Ratings are lower with Turmoil.
    pub fn needed(&self, milestone: Milestone) -> i16 {
        if milestone == Milestone::Terraformer && self.turmoil().is_some() { TERRAFORMER_WITH_TURMOIL } else { milestone.needs() }
    }

    /// What the player has of what this milestone counts, see `Counts::milestone`.
    pub(crate) fn milestone_score(&self, p: P, milestone: Milestone) -> i16 {
        Now { g: self, p }.milestone(milestone)
    }

    /// Whether the player has what the milestone asks for.
    pub fn reaches(&self, p: P, milestone: Milestone) -> bool {
        match milestone {
            Milestone::Briber if ALL_MAPS => self.can_pay(p, self.claim_cost(p, milestone)),
            Milestone::Merchant | Milestone::Merchant3 if ALL_MAPS => {
                self.can_afford(p, &Budget { cost: self.milestone_cost(p), reserved: [kept(milestone); 6], ..Budget::default() })
            }
            _ => self.milestone_score(p, milestone) >= self.needed(milestone),
        }
    }

    pub fn award_score(&self, p: P, award: Award) -> i16 {
        Now { g: self, p }.award(award)
    }

    /// What the player pays for this milestone.
    pub fn claim_cost(&self, p: P, milestone: Milestone) -> i16 {
        self.milestone_cost(p) + if ALL_MAPS && milestone == Milestone::Briber { BRIBE } else { 0 }
    }

    /// What a question about a payment asks for.
    pub fn bill(&self, q: &Question) -> Budget {
        let keeps = match q.reaction {
            Reaction::Pay(Then::Milestone(place)) if ALL_MAPS => kept(self.goals().milestones[place as usize]),
            _ => 0,
        };
        Budget { cost: q.most as i16, with: source::metals(q.steel, q.titanium), reserved: [keeps; 6], ..Budget::default() }
    }

    /// Tiles that are no oceans, greeneries or plain cities.
    pub(crate) fn special_tiles(&self) -> Spaces {
        bits(self.tiles & !self.oceans & !self.greeneries).filter(|&space| self.tile[space as usize] != tile::CITY).fold(0, |sum, space| sum | 1 << space)
    }

    /// Cards of the player that can have resources, with what is on them.
    fn with_resources(&self, p: P) -> impl Iterator<Item = (Store, i16)> + '_ {
        self.listening(p, &listeners().store).filter_map(move |card| Some((self.def(card).store?, self.stored(p, card) as i16)))
    }

    /// All resources on cards.
    pub(crate) fn all_stored(&self, p: P) -> i16 {
        self.with_resources(p).map(|(_, stored)| stored).sum()
    }

    /// Animals and microbes on cards.
    pub(crate) fn life_stored(&self, p: P) -> i16 {
        self.with_resources(p).filter(|(store, _)| matches!(store, Store::Animal | Store::Microbe)).map(|(_, stored)| stored).sum()
    }

    /// How many kinds of resources the player has on cards.
    pub(crate) fn kinds_stored(&self, p: P) -> i16 {
        self.with_resources(p).filter(|&(_, stored)| stored > 0).fold(0u32, |sum, (store, _)| sum | 1 << store as u32).count_ones() as i16
    }
}
