//! What a play touches and what goals and cards in play look at, as bits. Where the two have no bit in common, nothing has to be worked out.
//!
//! These bits only save time: with all of them set the bot answers the same. Builds with debug assertions, as in the tests, check that each time.

use crate::cards::Sort;
use crate::data::card::*;
use crate::def::*;

/// Tags have the bits of their numbers.
pub type Touch = u64;
pub const EVENT: Touch = 1 << 13;
pub const ACTIVE: Touch = 1 << 14;
pub const AUTOMATED: Touch = 1 << 15;
/// Cards with requirements, cards for 20 M€ or more, and cards with at most one tag.
pub const DEMANDING: Touch = 1 << 16;
pub const DEAR: Touch = 1 << 17;
pub const FEW_TAGS: Touch = 1 << 18;
pub const RATING: Touch = 1 << 19;
pub const TILES: Touch = 1 << 20;
/// Production of the first resource. The other five follow.
const PRODUCTION: u32 = 21;
/// Cards for 10 M€ or less, those without tags but wild ones, and those with points.
pub const CHEAP: Touch = 1 << 27;
pub const UNTAGGED: Touch = 1 << 28;
pub const POINTED: Touch = 1 << 29;
/// Resources on cards, and what lies in stock.
pub const STORED: Touch = 1 << 30;
pub const STOCK: Touch = 1 << 31;
/// Animals and microbes on cards, and the first or the last resource of a kind there.
pub const LIFE_STORED: Touch = 1 << 32;
pub const KINDS: Touch = 1 << 33;

pub const LIFE: Touch = tags(&[tag::PLANT, tag::MICROBE, tag::ANIMAL]);

pub const fn tags(of: &[usize]) -> Touch {
    let (mut sum, mut i) = (0, 0);
    while i < of.len() {
        sum |= 1 << of[i];
        i += 1;
    }
    sum
}

pub const fn production(unit: usize) -> Touch {
    1 << (PRODUCTION + unit as u32)
}

const ALL_PRODUCTION: Touch = 0b111111 << PRODUCTION;
const ALL_TAGS: Touch = (1 << tag::COUNT) - 1;

/// What playing this card touches, without its effects.
pub fn of_card(def: &Def) -> Touch {
    let kind = match def.kind {
        Kind::Event => EVENT,
        Kind::Active => ACTIVE,
        Kind::Automated => AUTOMATED,
        Kind::Corporation | Kind::Prelude => 0,
    };
    let tags = (0..tag::COUNT).filter(|&tag| def.has(tag)).fold(0, |sum, tag| sum | 1 << tag);
    let one = |is: bool, bit: Touch| if is { bit } else { 0 };
    kind | tags
        | one(!def.requirements.is_empty(), DEMANDING)
        | one(def.cost >= 20, DEAR)
        | one(def.tags.iter().sum::<u8>() <= 1, FEW_TAGS)
        | one(Sort::Cheap.has(def), CHEAP)
        | one(Sort::Untagged.has(def), UNTAGGED)
        | one(Sort::Pointed.has(def), POINTED)
}

/// What a card in play that pays for others looks at, by its line in `View::triggers`. `counts`: the tags that its points count.
pub fn of_payer(printed: Card, counts: Touch) -> Touch {
    counts
        | match printed {
            OLYMPUS_CONFERENCE | MARS_UNIVERSITY => tags(&[tag::SCIENCE]),
            VIRAL_ENHANCERS | DECOMPOSERS | ECOTEC_TOURNAMENT => LIFE,
            ECOLOGICAL_ZONE => tags(&[tag::PLANT, tag::ANIMAL]),
            MEDIA_GROUP | OPTIMAL_AEROBRAKING | INTERPLANETARY_CINEMATICS | PALLADIN_SHIPPING_TOURNAMENT => EVENT,
            CREDICOR => DEAR,
            SATURN_SYSTEMS => tags(&[tag::JOVIAN]),
            SAGITTA_FRONTIER_SERVICES_TOURNAMENT => FEW_TAGS,
            RECYCLON_TOURNAMENT => tags(&[tag::BUILDING]),
            _ => 0,
        }
}

/// Where it is 0, no play counts as a step towards the goal: not learned yet, but for Planner and what the games of the bot can't have.
pub fn of_milestone(milestone: Milestone) -> Touch {
    match milestone {
        Milestone::Terraformer | Milestone::Terraformer29 => RATING,
        Milestone::Mayor | Milestone::Gardener | Milestone::PolarExplorer => TILES,
        Milestone::LandSpecialist | Milestone::Geologist | Milestone::Coastguard | Milestone::Landshaper => TILES,
        Milestone::Builder | Milestone::Builder7 => tags(&[tag::BUILDING, tag::WILD]),
        Milestone::Diversifier => ALL_TAGS,
        Milestone::RimSettler => tags(&[tag::JOVIAN, tag::WILD]),
        Milestone::Ecologist => LIFE | tags(&[tag::WILD]),
        Milestone::Researcher => tags(&[tag::SCIENCE, tag::WILD]),
        Milestone::Agronomist => tags(&[tag::PLANT, tag::WILD]),
        Milestone::VSpacefarer | Milestone::Spacefarer => tags(&[tag::SPACE, tag::WILD]),
        Milestone::Architect => tags(&[tag::CITY, tag::WILD]),
        Milestone::Terran => tags(&[tag::EARTH, tag::WILD]),
        Milestone::Planetologist => tags(&[tag::EARTH, tag::VENUS, tag::JOVIAN, tag::WILD]),
        Milestone::Tactician | Milestone::Tactician4 => DEMANDING,
        Milestone::Sponsor => DEAR,
        Milestone::Philantropist => POINTED,
        Milestone::Tycoon | Milestone::Tycoon10 => ACTIVE | AUTOMATED,
        Milestone::Legend | Milestone::Legend4 => EVENT,
        Milestone::Energizer => production(ENERGY),
        Milestone::CForester => production(PLANTS),
        Milestone::Fundraiser => production(MONEY),
        Milestone::Smith | Milestone::Metallurgist => production(STEEL) | production(TITANIUM),
        Milestone::Engineer => production(ENERGY) | production(HEAT),
        Milestone::Generalist | Milestone::Specialist | Milestone::Producer => ALL_PRODUCTION,
        // Cards in the hand: no play here changes them
        Milestone::Planner => 0,
        Milestone::Farmer => LIFE_STORED,
        Milestone::Trader => KINDS,
        // Resources of the player, and who raised a parameter
        Milestone::Briber | Milestone::Merchant | Milestone::Merchant3 | Milestone::Hydrologist | Milestone::Thawer | Milestone::Hoverlord => 0,
        // Nobody gets nearer by a play, and without their expansions not at all
        Milestone::Pioneer | Milestone::Lobbyist => 0,
    }
}

/// As `of_milestone`.
pub fn of_award(award: Award) -> Touch {
    match award {
        Award::Landlord | Award::Cultivator | Award::DesertSettler | Award::EstateDealer => TILES,
        Award::Suburbian | Award::Metropolist | Award::Constructor | Award::Landscaper | Award::Highlander | Award::Founder => TILES,
        Award::Scientist => tags(&[tag::SCIENCE]),
        Award::SpaceBaron => tags(&[tag::SPACE]),
        Award::Contractor => tags(&[tag::BUILDING]),
        Award::Magnate => AUTOMATED,
        Award::Celebrity => DEAR,
        Award::Banker => production(MONEY),
        Award::Thermalist => production(HEAT) | STOCK,
        Award::Miner => production(STEEL) | production(TITANIUM) | STOCK,
        Award::Industrialist => production(STEEL) | production(ENERGY) | STOCK,
        Award::Benefactor => RATING,
        Award::Investor => tags(&[tag::EARTH]),
        Award::Physicist => tags(&[tag::SCIENCE, tag::SPACE]),
        Award::Innovator => ACTIVE | AUTOMATED | EVENT,
        Award::Traveller => tags(&[tag::JOVIAN, tag::EARTH]),
        Award::Venuphile => tags(&[tag::VENUS]),
        Award::Electrician => tags(&[tag::POWER]),
        Award::Biologist => LIFE,
        Award::Botanist => production(PLANTS),
        Award::Blacksmith => production(STEEL) | production(TITANIUM),
        Award::Manufacturer => production(STEEL) | production(HEAT),
        Award::Mogul => ALL_PRODUCTION & !production(MONEY),
        Award::Incorporator => CHEAP,
        Award::Administrator => UNTAGGED,
        Award::Forecaster => DEMANDING,
        Award::Promoter => EVENT,
        Award::Excentric => STORED,
        Award::AZoologist => LIFE_STORED,
        // Its kinds in stock aren't seen yet
        Award::Collector => KINDS,
        // Cards in the hand and delegates
        Award::Visionary | Award::Politician => 0,
    }
}
