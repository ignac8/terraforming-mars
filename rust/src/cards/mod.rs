//! Effects that are code in the game and so are code here too. What a card declares is in `data.rs` and never here.
//!
//! See the README for how to change or add one.

use std::sync::LazyLock;

use crate::data::card::ECOLOGY_EXPERTS;
use crate::data::{DEFS, ROWS};
use crate::def::*;
use crate::jobs::{Question, Reply, Step};
use crate::rules::{Budget, CARD_COST, Tags};
use crate::state::*;

mod actions;
mod attacks;
mod colonies;
mod preludes;
pub(crate) mod promo;
mod tags;
mod tiles;
mod turmoil;
mod various;
mod venus;

/// A question that a card asks when its turn comes, or nothing.
pub type Asks = Result<Option<Question>, Refused>;

/// What a card does beyond what it declares. Leave out what it doesn't have: `..Code::NONE`.
///
/// `P` is always the owner of the card, and `Card` is the card itself, so cards can share a function.
#[derive(Clone, Copy)]
#[allow(clippy::type_complexity)]
pub struct Code {
    /// `bespokeCanPlay`, asked after the requirements and the declared effects.
    pub can_play: Option<fn(&Game, P, Card, &Budget) -> bool>,
    /// `computeTr`: what the card raises when the player plays it now.
    pub raises: Option<fn(&Game, P) -> Raises>,
    /// `bespokePlay`. A question that it returns is asked later, with what can be chosen now.
    pub play: Option<fn(&mut Game, P, Card) -> Asks>,
    /// `canAct` or `bespokeCanAct`.
    pub can_act: Option<fn(&Game, P, Card) -> bool>,
    /// `action` or `bespokeAction`.
    pub act: Option<fn(&mut Game, P, Card) -> Asks>,
    /// `initialAction` of a corporation.
    pub first: Option<fn(&mut Game, P, Card) -> Asks>,
    /// Goes on with a `Step` of this card: a job whose turn has come (then the reply is `Reply::NONE`), the answer to a
    /// question, or what follows another job.
    pub go: Option<fn(&mut Game, P, Step, &Reply) -> Asks>,
    /// Spaces for a tile with `On::Own`.
    pub spaces: Option<fn(&Game, P, Card) -> Spaces>,
    /// `onCardPlayed`: the owner has played `Card`, which can be this card.
    pub on_card_played: Option<fn(&mut Game, P, Card, Card) -> Asks>,
    /// `onCardPlayedByAnyPlayer`: the last one has played the card.
    pub on_card_played_by_any: Option<fn(&mut Game, P, Card, Card, P) -> Asks>,
    /// `onTilePlaced`: the second player has placed the tile that is now on the space.
    pub on_tile_placed: Option<fn(&mut Game, P, Card, P, u8) -> Done>,
    /// `onResourceAdded`: the owner of the card, a card of theirs that has got resources, and how many.
    pub on_resource_added: Option<fn(&mut Game, P, Card, u8) -> Done>,
    /// `onProductionGain`: the production of this resource was changed by so much. Also called with 0 and less.
    pub on_production: Option<fn(&mut Game, P, Card, usize, i16) -> Done>,
    /// `onResourceAdded` when so many resources came to this card.
    pub on_added: Option<fn(&mut Game, P, Card, u8)>,
    /// `onStandardProject`.
    pub on_standard_project: Option<fn(&mut Game, P, Card, Project) -> Done>,
    /// `getStandardProjectDiscount`.
    pub standard_project_discount: Option<fn(&Game, P, Card, Project) -> i16>,
    /// `getCardDiscount`: what every card costs less.
    pub discount: Option<fn(&Game, P, Card) -> i16>,
    /// `getVictoryPoints` of a card with special points.
    pub points: Option<fn(&Game, P, Card) -> i16>,
    /// `productionBox`: what Robotic Workforce copies when it isn't declared.
    pub production_box: Option<fn(&Game, P, Card) -> [i16; 6]>,
}

impl Code {
    pub const NONE: Code = Code {
        can_play: None,
        raises: None,
        play: None,
        can_act: None,
        act: None,
        first: None,
        go: None,
        spaces: None,
        on_card_played: None,
        on_card_played_by_any: None,
        on_tile_placed: None,
        on_resource_added: None,
        on_production: None,
        on_added: None,
        on_standard_project: None,
        standard_project_discount: None,
        discount: None,
        points: None,
        production_box: None,
    };
}

/// Whether this card is played with Ecology Experts. It then counts the tags of that prelude too.
fn follows_ecology_experts(g: &Game, p: P) -> bool {
    g.phase == Phase::Preludes && g.table(p).last() == Some(ECOLOGY_EXPERTS)
}

pub type Entry = (Card, Code);

/// Sets of the cards that listen to something, so that nobody asks all the others.
pub(crate) struct Listeners {
    pub card_played: CardSet,
    pub card_played_by_any: CardSet,
    pub tile_placed: CardSet,
    pub resource_added: CardSet,
    pub production: CardSet,
    pub standard_project: CardSet,
    pub standard_project_discount: CardSet,
    pub discount: CardSet,
    pub action: CardSet,
    pub points: CardSet,
    pub easier: CardSet,
    pub store: CardSet,
    pub card_price: CardSet,
}

/// What goals and the bot count of the played cards. None of it are events.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum Sort {
    Automated,
    Active,
    /// Project cards with requirements, those that cost 20 M€ or more, and those that cost 10 M€ or less.
    Demanding,
    Dear,
    Cheap,
    /// Cards and corporations without tags, or with only wild ones, and those with points above 0.
    Untagged,
    Pointed,
}

impl Sort {
    pub const COUNT: usize = 7;
    pub const ALL: [Sort; Sort::COUNT] = [Sort::Automated, Sort::Active, Sort::Demanding, Sort::Dear, Sort::Cheap, Sort::Untagged, Sort::Pointed];

    pub fn has(self, def: &Def) -> bool {
        let is_project = matches!(def.kind, Kind::Automated | Kind::Active);
        match self {
            Sort::Automated => def.kind == Kind::Automated,
            Sort::Active => def.kind == Kind::Active,
            Sort::Demanding => is_project && !def.requirements.is_empty(),
            Sort::Dear => is_project && def.cost >= 20,
            Sort::Cheap => is_project && def.cost <= 10,
            Sort::Untagged => def.kind != Kind::Event && tag::kinds().all(|tag| def.tags[tag] == 0),
            Sort::Pointed => def.kind != Kind::Event && def.shows_points,
        }
    }
}

/// The cards of each sort at one level of the card rebalance.
pub(crate) struct Sorts([CardSet; Sort::COUNT]);

impl std::ops::Index<Sort> for Sorts {
    type Output = CardSet;
    fn index(&self, sort: Sort) -> &CardSet {
        &self.0[sort as usize]
    }
}

static SORTS: LazyLock<[Sorts; ROWS.len()]> = LazyLock::new(|| {
    std::array::from_fn(|level| {
        let all = |sort: Sort| (0..NUMBERS).filter(|&i| sort.has(&DEFS[ROWS[level][i] as usize])).map(|i| Card(i as u16)).collect();
        Sorts(Sort::ALL.map(all))
    })
});

pub(crate) fn sorts(rebalance: u8) -> &'static Sorts {
    &SORTS[rebalance as usize]
}

struct Tables {
    codes: [Code; NUMBERS],
    written: CardSet,
    listeners: Listeners,
}

static TABLES: LazyLock<Tables> = LazyLock::new(|| {
    let mut codes = [Code::NONE; NUMBERS];
    let mut written = CardSet::EMPTY;
    for (card, code) in
        [various::CARDS, tiles::CARDS, attacks::CARDS, tags::CARDS, actions::CARDS, preludes::CARDS, venus::CARDS, colonies::CARDS, turmoil::CARDS]
            .into_iter()
            .chain(promo::CARDS)
            .flatten()
            .copied()
    {
        if card.0 as usize >= NUMBERS {
            continue;
        }
        assert!(!written.has(card), "{} is written twice", DEFS[card.0 as usize].name);
        written.add(card);
        codes[card.0 as usize] = code;
    }
    let all = |test: &dyn Fn(&Code, &Def) -> bool| -> CardSet {
        let is = |i: usize| ROWS.iter().any(|rows| test(&codes[i], &DEFS[rows[i] as usize]));
        (0..codes.len()).filter(|&i| is(i)).map(|i| Card(i as u16)).collect()
    };
    let listeners = Listeners {
        card_played: all(&|code, _| code.on_card_played.is_some()),
        card_played_by_any: all(&|code, _| code.on_card_played_by_any.is_some()),
        tile_placed: all(&|code, _| code.on_tile_placed.is_some()),
        resource_added: all(&|code, _| code.on_resource_added.is_some()),
        production: all(&|code, _| code.on_production.is_some()),
        standard_project: all(&|code, _| code.on_standard_project.is_some()),
        standard_project_discount: all(&|code, _| code.standard_project_discount.is_some()),
        discount: all(&|code, def| code.discount.is_some() || !def.discounts.is_empty()),
        action: all(&|code, def| code.act.is_some() || def.action.is_some()),
        points: all(&|_, def| !matches!(def.points, Points::None)),
        easier: all(&|_, def| def.easier.is_some()),
        store: all(&|_, def| def.store.is_some()),
        card_price: all(&|_, def| def.card_price as i16 != CARD_COST),
    };
    Tables { codes, written, listeners }
});

pub fn code(card: Card) -> &'static Code {
    &TABLES.codes[card.0 as usize]
}

pub(crate) fn listeners() -> &'static Listeners {
    &TABLES.listeners
}

/// Whether everything that the card does is here.
pub fn is_written(card: Card) -> bool {
    TABLES.written.has(card) || !ROWS.iter().any(|rows| DEFS[rows[card.0 as usize] as usize].coded)
}
