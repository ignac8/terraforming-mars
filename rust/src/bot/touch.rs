//! What a play touches and what goals and cards in play look at, as bits. Where the two have no bit in common, nothing has to be worked out.
//!
//! These bits only save time: with all of them set the bot answers the same. Builds with debug assertions, as in the tests, check that each time.

use crate::data::card::*;
use crate::def::*;

/// Tags have the bits of their numbers.
pub type Touch = u32;
pub const EVENT: Touch = 1 << 12;
pub const ACTIVE: Touch = 1 << 13;
pub const AUTOMATED: Touch = 1 << 14;
/// Cards with requirements, cards for 20 M€ or more, and cards with at most one tag.
pub const DEMANDING: Touch = 1 << 15;
pub const DEAR: Touch = 1 << 16;
pub const FEW_TAGS: Touch = 1 << 17;
pub const RATING: Touch = 1 << 18;
pub const TILES: Touch = 1 << 19;
/// Production of the first resource. The other five follow.
const PRODUCTION: u32 = 20;
/// Resources on cards, and what lies in stock.
pub const STORED: Touch = 1 << 26;
pub const STOCK: Touch = 1 << 27;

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
        Kind::Corporation => 0,
    };
    let tags = (0..tag::COUNT).filter(|&tag| def.has(tag)).fold(0, |sum, tag| sum | 1 << tag);
    let one = |is: bool, bit: Touch| if is { bit } else { 0 };
    kind | tags | one(!def.requirements.is_empty(), DEMANDING) | one(def.cost >= 20, DEAR) | one(def.tags.iter().sum::<u8>() <= 1, FEW_TAGS)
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

pub fn of_milestone(milestone: Milestone) -> Touch {
    match milestone {
        Milestone::Terraformer => RATING,
        Milestone::Mayor | Milestone::Gardener | Milestone::PolarExplorer => TILES,
        Milestone::Builder => tags(&[tag::BUILDING, tag::WILD]),
        Milestone::Diversifier => ALL_TAGS,
        Milestone::RimSettler => tags(&[tag::JOVIAN, tag::WILD]),
        Milestone::Ecologist => LIFE | tags(&[tag::WILD]),
        Milestone::Tactician => DEMANDING,
        Milestone::Tycoon => ACTIVE | AUTOMATED,
        Milestone::Legend => EVENT,
        Milestone::Energizer => production(ENERGY),
        Milestone::Generalist | Milestone::Specialist => ALL_PRODUCTION,
        // Cards in the hand: no play here changes them
        Milestone::Planner => 0,
    }
}

pub fn of_award(award: Award) -> Touch {
    match award {
        Award::Landlord | Award::Cultivator | Award::DesertSettler | Award::EstateDealer => TILES,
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
        Award::Excentric => STORED,
    }
}
