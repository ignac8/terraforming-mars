//! The words that cards, boards and goals are described with. `data.rs` holds the descriptions, made from the game's code.

use std::ops::Range;

use crate::data::{CORPORATIONS, PRELUDES, PROJECTS, TOURNAMENT_CORPORATIONS, USUAL_PROJECTS};
use crate::sizes::{HAS_EXPANSIONS, NUMBERS};

/// A card by its number in `data::DEFS`. A changed copy has the number of its printed card.
#[derive(Clone, Copy, PartialEq, Eq, Debug, PartialOrd, Ord)]
pub struct Card(pub u16);

impl Card {
    pub const NONE: Card = Card(u16::MAX);

    pub fn is_project(self) -> bool {
        if HAS_EXPANSIONS { PROJECTS.iter().any(|numbers| numbers.contains(&self.0)) } else { (self.0 as usize) < USUAL_PROJECTS }
    }

    pub fn is_corporation(self) -> bool {
        !self.is_project() && !self.is_prelude() && self != Card::NONE
    }

    pub fn is_prelude(self) -> bool {
        HAS_EXPANSIONS && PRELUDES.iter().any(|numbers| numbers.contains(&self.0))
    }

    /// The place among all cards of its kind, by the numbers: project cards, preludes or corporations.
    pub fn place(self) -> usize {
        let before = |ranges: &[Range<u16>]| ranges.iter().map(|numbers| (self.0.clamp(numbers.start, numbers.end) - numbers.start) as usize).sum::<usize>();
        let projects = if HAS_EXPANSIONS { before(&PROJECTS) } else { (self.0 as usize).min(USUAL_PROJECTS) };
        if self.is_project() {
            projects
        } else if self.is_prelude() {
            before(&PRELUDES)
        } else {
            self.0 as usize - projects - if HAS_EXPANSIONS { before(&PRELUDES) } else { 0 }
        }
    }

    /// All project cards in the order of the game's deck before it is shuffled.
    pub fn projects() -> impl Iterator<Item = Card> {
        PROJECTS.into_iter().flatten().filter(|&number| (number as usize) < NUMBERS).map(Card)
    }

    /// The same for the preludes.
    pub fn preludes() -> impl Iterator<Item = Card> {
        PRELUDES.into_iter().flatten().filter(|&number| (number as usize) < NUMBERS).map(Card)
    }

    /// The same for the printed corporations.
    pub fn printed_corporations() -> impl Iterator<Item = Card> {
        CORPORATIONS.into_iter().flatten().filter(|&number| (number as usize) < NUMBERS).map(Card)
    }

    pub fn tournament_corporations() -> impl Iterator<Item = Card> {
        TOURNAMENT_CORPORATIONS.into_iter().flatten().map(Card)
    }

    /// The card with this number, if this program has it.
    pub fn numbered(number: u16) -> Option<Card> {
        ((number as usize) < NUMBERS).then_some(Card(number))
    }
}

pub const MONEY: usize = 0;
pub const STEEL: usize = 1;
pub const TITANIUM: usize = 2;
pub const PLANTS: usize = 3;
pub const ENERGY: usize = 4;
pub const HEAT: usize = 5;

/// What a game has besides the base game and Corporate Era, as bits.
pub mod module {
    pub const PRELUDE: u8 = 1;
    pub const PRELUDE_2: u8 = 2;
    pub const PROMO: u8 = 4;
    pub const TURMOIL: u8 = 8;
    /// The game's names for them, in the order of the bits.
    pub const NAMES: [&str; 4] = ["prelude", "prelude2", "promo", "turmoil"];
    /// Stands for an expansion that these rules don't know yet, so no game has it.
    pub const UNKNOWN: u8 = 128;
}

/// The parties of Turmoil in the order of their board.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Party {
    MarsFirst,
    Scientists,
    Unity,
    Greens,
    Reds,
    Kelvinists,
}

impl Party {
    pub const COUNT: usize = 6;
    pub const ALL: [Party; Party::COUNT] = [Party::MarsFirst, Party::Scientists, Party::Unity, Party::Greens, Party::Reds, Party::Kelvinists];
}

/// A global event of Turmoil by its number in `data::EVENTS`.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Event(pub u8);

impl Event {
    pub const NONE: Event = Event(u8::MAX);
}

/// What is printed on a global event besides its effect.
pub struct EventDef {
    pub name: &'static str,
    /// The party that gets a neutral delegate when the event is revealed.
    pub revealed: Party,
    /// The one that gets a neutral delegate when it becomes the current event.
    pub current: Party,
    /// The modules that a game needs to have it, as bits of `module`.
    pub needs: u8,
}

/// What bills are paid with, as places in `Payment`. The words of an answer have them in this order without the zeros at the end, so a new one goes
/// to the end, together with its card in `ON_CARDS`.
pub mod source {
    use super::Card;
    use crate::data::card::{CARBON_NANOSYSTEMS, KUIPER_COOPERATIVE, PSYCHROPHILES, SPIRE};
    use crate::sizes::HAS_EXPANSIONS;

    pub const MONEY: usize = 0;
    pub const STEEL: usize = 1;
    pub const TITANIUM: usize = 2;
    pub const HEAT: usize = 3;
    /// Worth something only with Martian Lumber Corp, but the game takes them always.
    pub const PLANTS: usize = 4;
    pub const GRAPHENE: usize = 5;
    pub const ASTEROIDS: usize = 6;
    /// Those of Psychrophiles.
    pub const MICROBES: usize = 7;
    /// That of Spire.
    pub const SCIENCE: usize = 8;
    /// Those of Dirigibles.
    pub const FLOATERS: usize = 9;
    /// Not a source: with this bit in `Budget::with` one microbe has to stay.
    pub const KEPT_MICROBE: usize = 15;
    pub const COUNT: usize = if HAS_EXPANSIONS { FIRST_ON_CARD + ON_CARDS.len() } else { FIRST_ON_CARD };

    /// Which resource of the stock each of the first ones is.
    pub const UNITS: [usize; FIRST_ON_CARD] = [super::MONEY, super::STEEL, super::TITANIUM, super::HEAT, super::PLANTS];
    /// How many M€ a plant pays.
    pub const PLANT_VALUE: i16 = 3;
    pub const FIRST_ON_CARD: usize = GRAPHENE;
    /// The cards that the others lie on, and how many M€ one of them pays. `Card::NONE` stands for a card that these rules don't have yet.
    const ON_CARDS: [(Card, i16); 5] = [(CARBON_NANOSYSTEMS, 4), (KUIPER_COOPERATIVE, 1), (PSYCHROPHILES, 2), (SPIRE, 2), (Card::NONE, 3)];

    /// Those that lie on cards, each with its card and how many M€ one of them pays.
    pub fn on_cards() -> impl Iterator<Item = (usize, Card, i16)> {
        ON_CARDS.into_iter().take(COUNT - FIRST_ON_CARD).enumerate().map(|(i, (card, value))| (FIRST_ON_CARD + i, card, value))
    }

    /// The bit of this source for `Budget::with`, if it is allowed.
    pub const fn only_if(allowed: bool, source: usize) -> u16 {
        (allowed as u16) << source
    }

    pub const fn metals(steel: bool, titanium: bool) -> u16 {
        only_if(steel, STEEL) | only_if(titanium, TITANIUM)
    }
}

/// Tags as places in `Def::tags`.
pub mod tag {
    pub const BUILDING: usize = 0;
    pub const SPACE: usize = 1;
    pub const SCIENCE: usize = 2;
    pub const POWER: usize = 3;
    pub const EARTH: usize = 4;
    pub const JOVIAN: usize = 5;
    pub const PLANT: usize = 6;
    pub const MICROBE: usize = 7;
    pub const ANIMAL: usize = 8;
    pub const CITY: usize = 9;
    pub const WILD: usize = 10;
    pub const EVENT: usize = 11;
    pub const COUNT: usize = 12;
}

/// Tiles with the numbers of the game's own `TileType`.
pub mod tile {
    pub const GREENERY: u8 = 0;
    pub const OCEAN: u8 = 1;
    pub const CITY: u8 = 2;
    pub const CAPITAL: u8 = 3;
    pub const ECOLOGICAL_ZONE: u8 = 5;
    pub const INDUSTRIAL_CENTER: u8 = 6;
    pub const MINING_AREA: u8 = 8;
    pub const MINING_RIGHTS: u8 = 9;
    pub const GREAT_DAM: u8 = 15;
    pub const NONE: u8 = 255;
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    Event,
    Active,
    Automated,
    Corporation,
    Prelude,
}

/// What a card collects on itself.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Store {
    Microbe,
    Animal,
    Science,
    Fighter,
    Asteroid,
    Floater,
    Disease,
    Graphene,
    Hydroelectric,
    Director,
    Preservation,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Place {
    Land,
    Ocean,
    Greenery,
    City,
    Isolated,
    Volcanic,
    /// Land without a city next to it.
    AwayFromCities,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Where {
    OnMars,
    OffMars,
    Everywhere,
}

/// Whose cards an effect may take resources from.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Whose {
    Own,
    Others,
    All,
}

/// A number, or something to count. The game's `Countable`.
#[derive(Clone, Copy, Debug)]
pub enum Count {
    N(i8),
    Of(&'static Counter),
}

#[derive(Clone, Copy, Debug)]
pub struct Counter {
    /// One bit per tag. More than one: any of them counts.
    pub tags: u16,
    pub cities: Option<Where>,
    pub greeneries: bool,
    pub oceans: bool,
    /// Resources on the card itself.
    pub here: bool,
    pub events: bool,
    /// Only tiles beside the tile of this card.
    pub next_to_this: bool,
    /// Tiles count for everybody unless this is `Some(false)`, tags and events only with `Some(true)`.
    pub all: Option<bool>,
    /// Only the tags of the others.
    pub others: bool,
    pub each: u8,
    pub per: u8,
}

impl Counter {
    pub const NONE: Counter = Counter {
        tags: 0,
        cities: None,
        greeneries: false,
        oceans: false,
        here: false,
        events: false,
        next_to_this: false,
        all: None,
        others: false,
        each: 1,
        per: 1,
    };
}

/// A count for each resource.
#[derive(Clone, Copy, Debug)]
pub struct Units {
    counts: [Count; 6],
    /// The resources whose count isn't 0, as bits.
    some: u8,
}

pub const fn units(counts: [Count; 6]) -> Units {
    let (mut some, mut unit) = (0, 0);
    while unit < counts.len() {
        if !matches!(counts[unit], Count::N(0)) {
            some |= 1 << unit;
        }
        unit += 1;
    }
    Units { counts, some }
}

impl Units {
    /// The resources whose count isn't 0, in order, with their counts.
    pub fn some(&self) -> impl Iterator<Item = (usize, &Count)> {
        crate::state::bits(self.some).map(|unit| (unit as usize, &self.counts[unit as usize]))
    }
}

impl std::ops::Deref for Units {
    type Target = [Count; 6];
    fn deref(&self) -> &[Count; 6] {
        &self.counts
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Spend {
    pub units: [u8; 6],
    /// Resources from the card itself.
    pub here: u8,
    /// One such resource from a card of the player.
    pub from_any: Option<Store>,
    pub steel_too: bool,
    pub titanium_too: bool,
}

impl Spend {
    pub const NONE: Spend = Spend { units: [0; 6], here: 0, from_any: None, steel_too: false, titanium_too: false };
}

#[derive(Clone, Copy, Debug)]
pub struct AddTo {
    /// `None`: a card that collects anything.
    pub store: Option<Store>,
    pub count: Count,
    /// Only cards that already have so many.
    pub min: u8,
    /// Without such a card the effect can't be used.
    pub must: bool,
    /// Also cards on Self-Replicating Robots, with their robots as resources.
    pub robots: bool,
}

impl AddTo {
    pub const NONE: AddTo = AddTo { store: None, count: Count::N(0), min: 0, must: false, robots: false };
}

#[derive(Clone, Copy, Debug)]
pub struct Draw {
    pub count: Count,
    /// 0: all.
    pub keep: u8,
    pub pay: bool,
    /// Only cards with this tag. The others are discarded.
    pub tag: Option<usize>,
}

impl Draw {
    pub const NONE: Draw = Draw { count: Count::N(0), keep: 0, pay: false, tag: None };
}

/// Declared effects. The game's `Behavior`.
#[derive(Clone, Copy, Debug)]
pub struct Behavior {
    pub or: &'static [Behavior],
    pub or_auto: bool,
    pub spend: Option<Spend>,
    pub production: Option<Units>,
    pub stock: Option<Units>,
    pub add_here: Option<Count>,
    pub add_to_any: &'static [AddTo],
    pub remove_from_any: Option<(Store, Count, Whose)>,
    pub decrease_any: Option<(usize, u8)>,
    pub remove_plants: u8,
    pub tr: Option<Count>,
    pub temperature: u8,
    pub oxygen: u8,
    pub city: Option<Place>,
    /// A city off Mars, by its place in `data::CITIES_OFF_MARS`.
    pub city_at: Option<u8>,
    pub greenery: Option<Place>,
    pub oceans: u8,
    pub ocean_on: Place,
    /// The first player chooses the space, and everything else is for the player of the card.
    pub ocean_by_first: bool,
    pub tile: Option<(u8, Place)>,
    pub titanium_value: i8,
    pub steel_value: i8,
    pub draw: Option<Draw>,
    pub greenery_discount: u8,
    /// So many of one resource that the player chooses.
    pub any_resource: u8,
    /// So many delegates to one party.
    pub delegates: u8,
}

impl Behavior {
    pub const NONE: Behavior = Behavior {
        or: &[],
        or_auto: false,
        spend: None,
        production: None,
        stock: None,
        add_here: None,
        add_to_any: &[],
        remove_from_any: None,
        decrease_any: None,
        remove_plants: 0,
        tr: None,
        temperature: 0,
        oxygen: 0,
        city: None,
        city_at: None,
        greenery: None,
        oceans: 0,
        ocean_on: Place::Ocean,
        ocean_by_first: false,
        tile: None,
        titanium_value: 0,
        steel_value: 0,
        draw: None,
        greenery_discount: 0,
        any_resource: 0,
        delegates: 0,
    };
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Needs {
    Tag(usize),
    Level(Parameter),
    Greeneries,
    Cities,
    Production(usize),
    Rating,
    /// On all cards of the player together.
    Stored(Store),
    /// Different resources that the player has, also those on cards.
    ResourceTypes,
    /// Somebody has lost plants to another player in this generation.
    PlantsRemoved,
    /// The party rules, or two delegates of the player are there.
    Party(Party),
    /// How many parties the player leads.
    PartyLeaders,
    Chairman,
}

/// Makes requirements for the levels of parameters easier.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Easier {
    pub steps: u8,
    /// Only for this one, or for all.
    pub what: Option<Parameter>,
    /// Only for the card that is played right after this one.
    pub next_only: bool,
}

#[derive(Clone, Copy, Debug)]
pub struct Requirement {
    pub kind: Needs,
    pub count: i8,
    pub max: bool,
    pub all: bool,
}

#[derive(Clone, Copy, Debug)]
pub enum Points {
    None,
    N(i8),
    Of(&'static Counter),
    /// The hook `points` of the card's code.
    Code,
}

#[derive(Clone, Copy, Debug)]
pub struct Discount {
    /// `None`: for every card.
    pub tag: Option<usize>,
    pub amount: u8,
    /// Once per card and not for each of its tags.
    pub once: bool,
}

/// Everything that a card declares.
#[derive(Clone, Copy, Debug)]
pub struct Def {
    pub name: &'static str,
    pub cost: u8,
    pub kind: Kind,
    pub tags: [u8; tag::COUNT],
    pub requirements: &'static [Requirement],
    pub behavior: Option<&'static Behavior>,
    pub action: Option<&'static Behavior>,
    /// The first action of a corporation.
    pub first: Option<&'static Behavior>,
    pub points: Points,
    pub store: Option<Store>,
    /// Nobody can take the resources on it.
    pub protected: bool,
    pub discounts: &'static [Discount],
    pub easier: Option<Easier>,
    pub reserved_heat: u8,
    pub start_money: u8,
    /// What the player of a corporation pays for each card they buy.
    pub card_price: u8,
    /// Some of its effects are code in the game, so it needs an entry in `cards/`.
    pub coded: bool,
    /// What the game checks before it is played, where that isn't what `behavior` raises.
    pub raises: Option<Raises>,
    /// Its picture has points above 0, whatever they come to at the end.
    pub shows_points: bool,
}

impl Def {
    pub const NONE: Def = Def {
        name: "",
        cost: 0,
        kind: Kind::Automated,
        tags: [0; tag::COUNT],
        requirements: &[],
        behavior: None,
        action: None,
        first: None,
        points: Points::None,
        store: None,
        protected: false,
        discounts: &[],
        easier: None,
        reserved_heat: 0,
        start_money: 0,
        card_price: 3,
        coded: false,
        raises: None,
        shows_points: false,
    };

    pub fn has(&self, tag: usize) -> bool {
        self.tags[tag] > 0
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Project {
    PowerPlant,
    Asteroid,
    Aquifer,
    Greenery,
    City,
}

/// An enum that also knows the names of its values. The site tells goals by these names.
macro_rules! named {
    ($(#[$about:meta])* $name:ident: $($one:ident)*) => {
        $(#[$about])*
        #[derive(Clone, Copy, PartialEq, Eq, Debug)]
        pub enum $name { $($one),* }

        impl $name {
            pub const ALL: &[($name, &str)] = &[$(($name::$one, stringify!($one))),*];

            pub fn named(name: &str) -> Option<$name> {
                $name::ALL.iter().find(|one| one.1 == name).map(|one| one.0)
            }
        }
    };
}

named! {
    /// The names of the game without spaces and dots. One line for each map, then those that only come up at random.
    Milestone:
    Terraformer Mayor Gardener Builder Planner
    Diversifier Tactician PolarExplorer Energizer RimSettler
    Generalist Specialist Ecologist Tycoon Legend
    LandSpecialist Pioneer Trader Smith Researcher
    Agronomist VSpacefarer Geologist Engineer Farmer
    Planetologist Architect Coastguard CForester Fundraiser
    Briber Builder7 Hydrologist Landshaper Legend4 Merchant Metallurgist Philantropist
    Producer Spacefarer Sponsor Tactician4 Terraformer29 Terran Thawer Tycoon10
    Lobbyist
}

named! {
    /// As `Milestone`.
    Award:
    Landlord Scientist Banker Thermalist Miner
    Cultivator Magnate SpaceBaron Excentric Contractor
    Celebrity Industrialist DesertSettler EstateDealer Benefactor
    Suburbian Investor Botanist Incorporator Metropolist
    Traveller Landscaper Highlander Promoter Blacksmith
    Electrician Founder Mogul AZoologist Forecaster
    Administrator Biologist Collector Manufacturer Visionary
    Politician
}

/// Whether this program plays on all maps with any milestones and awards, or only on Tharsis, Hellas and Elysium with their own.
///
/// What only the others need asks this first, so that it isn't even there in a program without them. It can follow the switch for the larger program
/// once the server chooses between the two.
pub const ALL_MAPS: bool = true;
/// How many maps in `data::BOARDS` every program knows: the first ones.
pub const USUAL_MAPS: usize = 3;

impl Milestone {
    /// Whether it belongs to Tharsis, Hellas or Elysium.
    pub fn is_usual(self) -> bool {
        (self as usize) < Milestone::LandSpecialist as usize
    }
}

impl Award {
    /// As for milestones.
    pub fn is_usual(self) -> bool {
        (self as usize) < Award::Suburbian as usize
    }
}

/// The most milestones and the most awards of a game. It is 5 of each, and one more with Venus. Only three of each can be claimed and funded.
///
/// The program for smaller games has no room for the sixth, since each place takes time.
pub const MOST_GOALS: usize = if cfg!(feature = "big-map") { 6 } else { 5 };

/// The milestones or the awards of a game, from 1 to `MOST_GOALS`, but always 5 in the smaller program. It is read as a slice.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Few<T> {
    /// Beyond `count` the first one again.
    all: [T; MOST_GOALS],
    count: u8,
}

const fn is_possible(count: usize) -> bool {
    count == MOST_GOALS || cfg!(feature = "big-map") && count > 0 && count < MOST_GOALS
}

impl<T: Copy> Few<T> {
    /// It doesn't compile with a number that no game has.
    pub const fn of<const COUNT: usize>(goals: [T; COUNT]) -> Few<T> {
        const { assert!(is_possible(COUNT)) };
        let mut all = [goals[0]; MOST_GOALS];
        let mut place = 0;
        while place < COUNT {
            all[place] = goals[place];
            place += 1;
        }
        Few { all, count: COUNT as u8 }
    }

    pub fn from_slice(goals: &[T]) -> Option<Few<T>> {
        if !is_possible(goals.len()) {
            return None;
        }
        let mut all = [goals[0]; MOST_GOALS];
        all[..goals.len()].copy_from_slice(goals);
        Some(Few { all, count: goals.len() as u8 })
    }
}

impl<T> std::ops::Deref for Few<T> {
    type Target = [T];
    fn deref(&self) -> &[T] {
        let count = if cfg!(feature = "big-map") { self.count as usize } else { MOST_GOALS };
        &self.all[..count]
    }
}

/// The milestones and awards of a game: those of its map, or random ones.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct GoalSet {
    pub milestones: Few<Milestone>,
    pub awards: Few<Award>,
}

/// How many spaces a map can have. Those of a smaller one come first.
pub const SPACES: usize = if cfg!(feature = "big-map") { 93 } else { 63 };

/// A set of spaces, a bit for each.
#[cfg(not(feature = "big-map"))]
pub type Spaces = u64;
#[cfg(feature = "big-map")]
pub type Spaces = u128;

/// A table with a row for each space, from the rows for the first ones.
pub const fn for_spaces<T: Copy, const COUNT: usize>(rows: [T; COUNT], none: T) -> [T; SPACES] {
    let mut all = [none; SPACES];
    let mut space = 0;
    while space < COUNT {
        all[space] = rows[space];
        space += 1;
    }
    all
}

/// A global parameter, by its place in `Game::levels`, `Board::max`, `Board::track` and `Player::steps`.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Parameter {
    Temperature,
    Oxygen,
    Oceans,
    /// Nothing raises it without that expansion.
    Venus,
}

impl Parameter {
    pub const COUNT: usize = 4;
    /// Where they begin, and how much one step is.
    pub const START: [i8; Parameter::COUNT] = [-30, 0, 0, 0];
    pub const STEP: [i8; Parameter::COUNT] = [2, 1, 1, 2];
}

/// What effects raise for a player, in steps of the rating and of each parameter. The game's `TRSource`.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Raises {
    pub rating: i16,
    pub steps: [i8; Parameter::COUNT],
}

impl Raises {
    pub const NONE: Raises = Raises { rating: 0, steps: [0; Parameter::COUNT] };

    /// One step of a parameter.
    pub const fn one(what: Parameter) -> Raises {
        let mut steps = [0; Parameter::COUNT];
        steps[what as usize] = 1;
        Raises { rating: 0, steps }
    }

    pub const fn rating(rating: i16) -> Raises {
        Raises { rating, ..Raises::NONE }
    }
}

/// What a parameter gives when it is raised to a certain level.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum TrackBonus {
    HeatProduction,
    PlantProduction,
    Card,
    Rating,
    Colony,
    Ocean,
    Temperature,
}

/// Who raises or lowers a parameter.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Cause {
    /// A player, who gains the rating and all bonuses.
    Player(usize),
    /// Nobody, as the World Government. This player only chooses the space if an ocean comes with it.
    Nobody(usize),
}

/// What a space gives, as places in `Board::bonus`. The first four are STEEL, TITANIUM, PLANTS and HEAT.
pub mod bonus {
    pub const STEEL: usize = 0;
    pub const TITANIUM: usize = 1;
    pub const PLANT: usize = 2;
    pub const HEAT: usize = 3;
    pub const CARD: usize = 4;
    pub const OCEAN: usize = 5;
    /// A step of temperature. As the ocean it has to be paid.
    pub const TEMPERATURE: usize = 6;
    pub const ENERGY: usize = 7;
    pub const COUNT: usize = 8;
}

/// The number of the first place off Mars, those of `data::CITIES_OFF_MARS` in order. They aren't in any set of spaces, and they have no neighbours.
pub const OFF_MARS: u8 = 200;

/// A map. Sets of spaces are bits, from 2 on row by row from the top left: the number is one less than in the game.
#[derive(Debug)]
pub struct Board {
    pub name: &'static str,
    pub land: Spaces,
    pub ocean: Spaces,
    pub volcanic: Spaces,
    /// Below the equator.
    pub south: Spaces,
    /// The two bottom rows.
    pub bottom: Spaces,
    /// The outermost spaces.
    pub edge: Spaces,
    /// The space that is kept for Noctis City.
    pub noctis: Option<u8>,
    /// Spaces where placing a tile costs `cost` M€ because of the ocean or the step of temperature that comes with it.
    pub costly: Spaces,
    pub cost: u8,
    /// Spaces with so many delegates, which only games with Turmoil give.
    pub delegates: &'static [(u8, u8)],
    pub bonus: [[u8; bonus::COUNT]; SPACES],
    /// The neighbours of each space.
    pub next: [Spaces; SPACES],
    /// The highest level of each parameter.
    pub max: [i8; Parameter::COUNT],
    /// The levels at which each parameter gives something.
    pub track: [&'static [(i8, TrackBonus)]; Parameter::COUNT],
    /// Those of a game without random milestones and awards.
    pub goals: GoalSet,
}
