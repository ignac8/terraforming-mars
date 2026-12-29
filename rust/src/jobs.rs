//! What the game still has to do (`Job`), what it asks (`Question`), and what players answer (`Answer`).
//!
//! The game's code keeps functions for later. Here everything that waits is a small value that says what to do.

use crate::colonies::Tiles;
use crate::def::*;
use crate::state::*;

/// When a job runs, lower first, then in the order they came. The game's `Priority`.
#[derive(Clone, Copy, PartialEq, Eq, Debug, PartialOrd, Ord)]
pub enum Priority {
    Superpower,
    Cost,
    PharmacyUnion,
    BeforeOpponentTrigger,
    OpponentTrigger,
    OlympusConference,
    DrawCards,
    BuildColony,
    RaiseMarker,
    PlaceOcean,
    Default,
    DiscardAndDraw,
    AttackOpponent,
    Gain,
    Lose,
    LowerMarker,
    DiscardCards,
    RoboticWorkforce,
    BackOfTheLine,
}

/// Which declared effects to carry out, and which part of them is already done.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Part {
    pub card: Card,
    pub which: Which,
    /// One of the choices in `Behavior::or`, or `Part::ALL`.
    pub or: u8,
    pub paid: bool,
    pub removed: bool,
    /// Only what Robotic Workforce copies: own production and that of others.
    pub only_production: bool,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Which {
    Play,
    Action,
    First,
}

impl Part {
    pub const ALL: u8 = 255;

    pub const fn of(card: Card, which: Which) -> Part {
        Part { card, which, or: Part::ALL, paid: false, removed: false, only_production: false }
    }
}

/// A step of a card whose effect is code: `Code::go` gets it back.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Step {
    pub card: Card,
    pub step: u8,
    pub data: u16,
}

impl Step {
    pub const fn new(card: Card, step: u8) -> Step {
        Step { card, step, data: 0 }
    }

    pub const fn with(card: Card, step: u8, data: u16) -> Step {
        Step { card, step, data }
    }
}

/// What follows once a job is done. The game's `andThen`.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Then {
    Nothing,
    Go(Step),
    /// The rest of declared effects.
    Rest(Part),
    /// The milestone at this place in `Setup::goals` is claimed.
    Milestone(u8),
    /// Bought cards go into the hand: those with a bit in `bought`, the others are discarded.
    Keep(Drawn, u8),
    /// The ocean on Hellas.
    BonusOcean,
    /// The step of temperature on Vastitas Borealis.
    BonusTemperature,
    /// Other tiles of `Act::Tiles`.
    Tiles(u8, Step),
    /// The colony on Terra Cimmeria.
    BonusColony,
    /// The trade with this colony tile is paid.
    Trade(u8),
}

/// Up to four cards from the deck.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Drawn {
    pub cards: [Card; 4],
    pub count: u8,
}

impl Drawn {
    pub fn iter(&self) -> impl Iterator<Item = Card> + use<> {
        self.cards.into_iter().take(self.count as usize)
    }
}

/// Spaces for a tile.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum On {
    Place(Place),
    /// These, as words of the bits.
    These([u32; SPACES.div_ceil(32)]),
    /// Those that `Code::spaces` of the card finds when the tile is placed.
    Own(Card),
}

impl On {
    pub fn these(spaces: Spaces) -> On {
        On::These(std::array::from_fn(|word| (spaces >> (32 * word)) as u32))
    }
}

/// The three tiles that `Act::Tiles` can place, as bits.
pub mod any_order {
    pub const OCEAN: u8 = 1;
    pub const CITY: u8 = 2;
    pub const GREENERY: u8 = 4;
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Act {
    /// Asks the question at this place in `Game::questions`.
    Ask(u8),
    Go(Step),
    /// `amount` M€, also in steel or titanium where that is allowed.
    Pay {
        amount: u16,
        steel: bool,
        titanium: bool,
        then: Then,
    },
    Ocean {
        on: Place,
        bonuses: bool,
        then: Then,
    },
    /// The player of the job chooses the space and `owner` places the ocean.
    OceanFor {
        owner: u8,
    },
    City {
        on: On,
        bonuses: bool,
        then: Then,
    },
    Greenery {
        on: Place,
        bonuses: bool,
        then: Then,
    },
    Tile {
        tile: u8,
        card: Card,
        on: On,
        then: Then,
    },
    /// Tiles without what is printed on their spaces, in an order that the player chooses.
    Tiles {
        left: u8,
        then: Step,
    },
    /// Resources to a card that collects them.
    AddTo {
        store: Option<Store>,
        count: u8,
        min: u8,
        robots: bool,
        /// Only cards with this tag or a wild one.
        tag: Option<u8>,
    },
    /// Resources to this card.
    AddHere {
        card: Card,
        count: u8,
    },
    /// Somebody loses production.
    Decrease {
        unit: u8,
        count: u8,
        then: Then,
    },
    RemovePlants {
        count: u8,
    },
    /// Takes up to `count` resources from a card that has at least `least`. `Then::Go` is called without a card too.
    RemoveFrom {
        store: Store,
        count: u8,
        least: u8,
        whose: Whose,
        then: Then,
    },
    /// Positive or negative.
    Production {
        unit: u8,
        count: i8,
        then: Then,
    },
    Stock {
        unit: u8,
        count: i8,
    },
    Draw {
        count: u8,
        keep: u8,
        pay: bool,
    },
    Choose {
        drawn: Drawn,
        keep: u8,
        pay: bool,
    },
    /// Draws any number of cards to keep one.
    DrawMany {
        count: u16,
    },
    /// Keeps one of the cards in `Zone::Drawn`.
    ChooseOne,
    DiscardCards {
        count: u8,
    },
    /// Draws cards into the hand.
    DrawAll {
        count: u8,
    },
    DrawAndDiscard,
    /// A colony on a tile that the player chooses, if there is one.
    BuildColony {
        /// Also where the player has one already.
        again: bool,
        /// Only on this tile, also if the player has a colony there.
        only: Option<u8>,
        /// Not without a colony.
        then: Then,
    },
    /// Asks how far to raise the marker of a colony tile before a trade.
    RaiseMarker {
        tile: u8,
        steps: u8,
    },
    /// The bonuses of all who have a colony on the tile. `Game::go_on` does it, because several players can be asked.
    OwnersBonus {
        tile: u8,
    },
    LowerMarker {
        tile: u8,
    },
    /// The bonus for one colony of the player on the tile, without a trade.
    OwnBonus {
        tile: u8,
    },
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Job {
    pub priority: Priority,
    pub player: u8,
    pub act: Act,
}

impl Job {
    pub const NONE: Job = Job { priority: Priority::Default, player: 0, act: Act::Ask(0) };
}

/// How the game goes on when all jobs are done.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Cont {
    Nothing,
    /// The player has used an action.
    ActionDone(u8),
    /// The next action of this player.
    TakeAction(u8),
    TurnDone,
    ProductionDone,
    /// All jobs of this player, not those of others.
    ResearchDone(u8),
    FinalGreenery(u8),
    /// So many bonuses of a colony tile are left for this player. `Colonies::then` waits until all owners have theirs.
    Bonuses {
        player: u8,
        tile: u8,
        left: u8,
    },
}

/// What a player is asked. Everything but `Question` follows from the state.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Waiting {
    No,
    /// Corporation and first cards.
    Start,
    Draft,
    /// Another pick is allowed as long as others still draft. Needs no answer.
    DraftAgain,
    /// The first action of the corporation.
    FirstAction,
    /// Any action: see `Game::menu`.
    Menu,
    FinalGreenery,
    /// The question at this place in `Game::questions`.
    Question(u8),
}

/// What an option needs besides being chosen.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Pick {
    Nothing,
    /// One of `Question::cards`.
    Card,
    /// One of `Question::cards` that collects this.
    CardOf(Store),
    /// The only one of `Question::cards` that collects this. Nothing to pick then.
    OnlyCardOf(Store),
    /// One of `Question::players`.
    Player,
    /// One of `Question::spaces`.
    Space,
    /// From `Question::least` to `Question::most`.
    Amount,
    /// One of `Question::cards` that lies on Self-Replicating Robots, and one that doesn't.
    Hosted,
    NotHosted,
    /// `Question::most` M€ to pay, also in steel or titanium where that is allowed.
    Pay,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Choice {
    pub pick: Pick,
    /// For whoever asks, to know the option again.
    pub tag: u8,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Ask {
    /// From `least` to `most` of `cards`.
    Cards,
    /// One of `spaces`.
    Space,
    /// A number from `least` to `most`.
    Amount,
    /// One of `players`.
    Player,
    /// `most` M€, also in steel or titanium where that is allowed.
    Pay,
    /// One of `choices`.
    Options,
    /// One of the colony tiles in `spaces`, by their numbers.
    Colony,
    /// `most` heat, also in floaters.
    Heat,
    /// `most` resources of any kinds.
    Resources,
}

/// What to do with the answer.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Reaction {
    Go(Step),
    /// The tag of the choice is a place in `Behavior::or`.
    Or(Part),
    Pay(Then),
    Ocean(bool, Then),
    /// This player places the ocean.
    OceanFor(u8),
    City(bool, Then),
    Greenery(bool, Then),
    Tile(u8, Card, Then),
    Tiles(u8, Step),
    AddTo(u8),
    /// The tag of the choice is a player.
    RemovePlants(u8),
    Decrease(u8, u8, Then),
    RemoveFrom(Store, u8, Whose, Then),
    Choose(Drawn, bool),
    ChooseOne,
    Research(Drawn),
    DiscardCards,
    BuildColony(Then),
    SpendHeat(Then),
    /// The tag of the choice is the number of steps.
    RaiseMarker(u8),
}

/// Sabotage has the most: three resources of each opponent, or none.
pub const CHOICES: usize = 3 * (PLAYERS - 1) + 1;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Question {
    pub ask: Ask,
    pub steel: bool,
    pub titanium: bool,
    pub choices_count: u8,
    pub choices: [Choice; CHOICES],
    pub cards: CardSet,
    pub spaces: Spaces,
    /// Cities off Mars that can be chosen besides `spaces`, as bits by their place.
    pub off_mars: u8,
    pub players: u8,
    pub least: u8,
    pub most: u16,
    pub reaction: Reaction,
}

impl Question {
    pub const NONE: Question = Question {
        ask: Ask::Options,
        steel: false,
        titanium: false,
        choices_count: 0,
        choices: [Choice { pick: Pick::Nothing, tag: 0 }; CHOICES],
        cards: CardSet::EMPTY,
        spaces: 0,
        off_mars: 0,
        players: 0,
        least: 1,
        most: 1,
        reaction: Reaction::DiscardCards,
    };

    /// One of these spaces. Without any the whole answer is refused, as in the game.
    pub fn space(spaces: Spaces, reaction: Reaction) -> Result<Question, Refused> {
        if spaces == 0 {
            return Err(Refused::NoSpace);
        }
        Ok(Question { ask: Ask::Space, spaces, reaction, ..Question::NONE })
    }

    pub fn colony(tiles: Tiles, reaction: Reaction) -> Question {
        Question { ask: Ask::Colony, spaces: tiles as Spaces, reaction, ..Question::NONE }
    }

    /// Everything that can be chosen as a space.
    pub fn places(&self) -> impl Iterator<Item = u8> + use<> {
        bits(self.spaces).chain(bits(self.off_mars).map(|place| OFF_MARS + place))
    }

    pub fn leave_out(&mut self, space: u8) {
        match space.checked_sub(OFF_MARS) {
            Some(place) => self.off_mars &= !(1 << place),
            None => self.spaces &= !(1 << space),
        }
    }

    pub fn cards(cards: CardSet, least: usize, most: usize, reaction: Reaction) -> Question {
        Question { ask: Ask::Cards, cards, least: least as u8, most: most as u16, reaction, ..Question::NONE }
    }

    pub fn amount(least: u8, most: i16, reaction: Reaction) -> Question {
        Question { ask: Ask::Amount, least, most: most as u16, reaction, ..Question::NONE }
    }

    pub fn player(players: u8, reaction: Reaction) -> Question {
        Question { ask: Ask::Player, players, reaction, ..Question::NONE }
    }

    /// Options without anything in them yet: `option` and `option_with` add them.
    pub fn options(reaction: Reaction) -> Question {
        Question { reaction, ..Question::NONE }
    }

    pub fn option(self, tag: u8) -> Question {
        self.option_with(tag, Pick::Nothing)
    }

    pub fn option_with(mut self, tag: u8, pick: Pick) -> Question {
        self.choices[self.choices_count as usize] = Choice { pick, tag };
        self.choices_count += 1;
        self
    }

    /// An option to pick one of `cards` that collects this. `cards` holds at least one.
    pub fn option_card(mut self, g: &Game, tag: u8, store: Store, cards: CardSet) -> Question {
        cards.iter().for_each(|card| self.cards.add(card));
        let only = self.cards_of(g, Pick::CardOf(store)).len() == 1;
        self.option_with(tag, if only { Pick::OnlyCardOf(store) } else { Pick::CardOf(store) })
    }

    pub fn choices(&self) -> &[Choice] {
        &self.choices[..self.choices_count as usize]
    }

    /// The cards that can be picked with this choice.
    pub fn cards_of(&self, g: &Game, pick: Pick) -> CardSet {
        match pick {
            Pick::Card => self.cards,
            Pick::CardOf(store) | Pick::OnlyCardOf(store) => self.cards.iter().filter(|&card| g.def(card).store == Some(store)).collect(),
            Pick::Hosted => self.cards.and(&g.hosted()),
            Pick::NotHosted => {
                let hosted = g.hosted();
                self.cards.iter().filter(|&card| !hosted.has(card)).collect()
            }
            _ => CardSet::EMPTY,
        }
    }
}

/// How a bill is paid: how much of each `source`.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct Payment(pub [u16; source::COUNT]);

impl Payment {
    /// What it takes of the stock, as resources with their amounts.
    pub fn from_stock(&self) -> impl Iterator<Item = (usize, u16)> + '_ {
        source::UNITS.into_iter().zip(self.0)
    }

    /// Whether anything comes from cards.
    pub fn is_from_cards(&self) -> bool {
        self.0[source::FIRST_ON_CARD..].iter().any(|&amount| amount > 0)
    }
}

impl std::ops::Index<usize> for Payment {
    type Output = u16;
    fn index(&self, source: usize) -> &u16 {
        &self.0[source]
    }
}

impl std::ops::IndexMut<usize> for Payment {
    fn index_mut(&mut self, source: usize) -> &mut u16 {
        &mut self.0[source]
    }
}

/// An answer to what a player is asked. Cards of a set count in the order in which the question holds them.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Answer {
    // `Waiting::Start`
    Start {
        corporation: Card,
        cards: CardSet,
    },
    // `Waiting::Menu`
    Greenery(u8),
    Heat,
    Action(Card),
    Play(Card, Payment),
    /// By the place on the board.
    Milestone(u8),
    Award(u8),
    /// By the place in `Setup::projects`.
    Project(u8, Payment),
    /// The place in `Fee::ALL` and the number of the colony tile.
    Trade(u8, u8),
    Sell(CardSet),
    EndTurn,
    // Also `Waiting::FirstAction`
    Pass,
    FirstAction,
    // Drafts and questions
    Cards(CardSet),
    Space(u8),
    Amount(u16),
    Player(u8),
    Pay(Payment),
    /// A colony tile by its number.
    Colony(u8),
    /// Heat, and floaters for heat.
    Heats([u16; 2]),
    /// By its place in `Question::choices`, with the card, player or space that it needs.
    Option(u8, u16),
    /// The same for an option that has to be paid.
    PaidOption(u8, Payment),
    /// So many of each resource.
    Units([u8; 6]),
    // `Waiting::FinalGreenery` has `Space` and this
    NoGreenery,
}

/// An answer as a card's own code gets it: only the fields that the question asked for mean something.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Reply {
    /// The tag of the choice.
    pub tag: u8,
    pub card: Card,
    pub player: u8,
    /// Also the space where a tile was placed, or the number of a colony tile. 255: none was.
    pub space: u8,
    pub amount: u16,
    pub cards: CardSet,
    pub units: [u8; 6],
}

impl Reply {
    pub const NONE: Reply = Reply { tag: 0, card: Card::NONE, player: 255, space: 255, amount: 0, cards: CardSet::EMPTY, units: [0; 6] };
}

impl Game {
    /// Adds a job.
    pub fn later(&mut self, p: P, priority: Priority, act: Act) -> Done {
        if self.jobs_count as usize == JOBS {
            return Err(Refused::Full);
        }
        self.jobs[self.jobs_count as usize] = Job { priority, player: p as u8, act };
        self.jobs_count += 1;
        Ok(())
    }

    /// Adds a job with the priority that the game gives to this kind of job.
    pub fn defer(&mut self, p: P, act: Act) -> Done {
        self.later(p, act.usual_priority(), act)
    }

    /// Asks when the jobs before it are done. What can be chosen stays as it is now.
    pub fn ask_later(&mut self, p: P, priority: Priority, question: Question) -> Done {
        let place = self.keep_question(question)?;
        self.later(p, priority, Act::Ask(place))
    }

    /// As the game's `player.defer(input)`: nothing to ask is fine.
    pub fn ask_if_any(&mut self, p: P, question: Option<Question>) -> Done {
        match question {
            Some(question) => self.ask_later(p, Priority::Default, question),
            None => Ok(()),
        }
    }

    pub(crate) fn keep_question(&mut self, question: Question) -> Result<u8, Refused> {
        let place = self.questions_taken.trailing_ones() as usize;
        if place >= QUESTIONS {
            return Err(Refused::Full);
        }
        self.questions_taken |= 1 << place;
        self.questions[place] = question;
        Ok(place as u8)
    }

    pub(crate) fn drop_question(&mut self, place: u8) -> Question {
        self.questions_taken &= !(1 << place);
        std::mem::replace(&mut self.questions[place as usize], Question::NONE)
    }

    pub(crate) fn next_job(&mut self, only: Option<u8>) -> Option<Job> {
        let jobs = &self.jobs[..self.jobs_count as usize];
        let (at, _) = jobs.iter().enumerate().filter(|(_, job)| only.is_none_or(|p| p == job.player)).min_by_key(|(at, job)| (job.priority, *at))?;
        let job = jobs[at];
        self.jobs.copy_within(at + 1..self.jobs_count as usize, at);
        self.jobs_count -= 1;
        self.jobs[self.jobs_count as usize] = Job::NONE;
        Some(job)
    }
}

impl Act {
    fn usual_priority(&self) -> Priority {
        match self {
            Act::Ocean { .. } | Act::OceanFor { .. } => Priority::PlaceOcean,
            Act::AddTo { .. } | Act::Stock { .. } => Priority::Gain,
            Act::Production { count, .. } => {
                if *count < 0 {
                    Priority::Lose
                } else {
                    Priority::Gain
                }
            }
            Act::Decrease { .. } | Act::RemovePlants { .. } => Priority::AttackOpponent,
            Act::RemoveFrom { whose, .. } => {
                if *whose == Whose::Own {
                    Priority::Lose
                } else {
                    Priority::AttackOpponent
                }
            }
            Act::Draw { .. } | Act::Choose { .. } | Act::DrawAll { .. } | Act::DrawMany { .. } | Act::ChooseOne => Priority::DrawCards,
            Act::BuildColony { .. } => Priority::BuildColony,
            Act::RaiseMarker { .. } => Priority::RaiseMarker,
            Act::LowerMarker { .. } => Priority::LowerMarker,
            Act::DiscardCards { .. } => Priority::DiscardCards,
            Act::Ask(_)
            | Act::Go(_)
            | Act::Pay { .. }
            | Act::City { .. }
            | Act::Greenery { .. }
            | Act::Tile { .. }
            | Act::Tiles { .. }
            | Act::DrawAndDiscard
            | Act::OwnersBonus { .. }
            | Act::OwnBonus { .. }
            | Act::AddHere { .. } => Priority::Default,
        }
    }
}
