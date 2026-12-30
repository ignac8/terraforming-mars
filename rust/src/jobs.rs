//! What the game still has to do (`Job`), what it asks (`Question`), and what players answer (`Answer`).
//!
//! The game's code keeps functions for later. Here everything that waits is a small value that says what to do.

use crate::colonies::Tiles;
use crate::def::*;
use crate::sizes::HAS_EXPANSIONS;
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
    SponsoredAcademies,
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
    /// Double Down plays a prelude again that lies on the table: it gets no new resources.
    Again,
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
    /// The Reds are paid for so many steps of the rating.
    Rating(u8),
    /// What the player gets for the policy of the ruling party.
    Policy,
    /// Other tiles of `Act::Tiles`.
    Tiles(u8, Step),
    /// The colony on Terra Cimmeria.
    BonusColony,
    /// The trade with this colony tile is paid.
    Trade(u8),
}

/// Up to seven cards from the deck. They take nine bits each, or ten with expansions, because states with all their jobs and questions are
/// copied all the time.
///
/// Cards that a seat can't see are `Card::NONE`: only their number is known.
#[derive(Clone, Copy, PartialEq, Eq)]
pub struct Drawn([u32; if HAS_EXPANSIONS { 3 } else { 2 }]);

const _: () = assert!(crate::sizes::NUMBERS < Drawn::HIDDEN as usize);

impl Drawn {
    pub const MOST: usize = 7;
    /// All places are free.
    pub const EMPTY: Drawn = Drawn([u32::MAX; _]);
    const BITS: usize = if HAS_EXPANSIONS { 10 } else { 9 };
    const FREE: u64 = (1 << Drawn::BITS) - 1;
    const HIDDEN: u64 = Drawn::FREE - 1;
    /// How many cards share a word, if none lies in two of them.
    const IN_WORD: usize = 32 / Drawn::BITS;

    /// The first two words. All cards of the smaller program are there.
    fn both(&self) -> u64 {
        self.0[0] as u64 | (self.0[1] as u64) << 32
    }

    fn at(&self, at: usize) -> u64 {
        if HAS_EXPANSIONS {
            (self.0[at / Drawn::IN_WORD] >> (at % Drawn::IN_WORD * Drawn::BITS)) as u64 & Drawn::FREE
        } else {
            self.both() >> (at * Drawn::BITS) & Drawn::FREE
        }
    }

    pub fn len(&self) -> usize {
        (0..Drawn::MOST).take_while(|&at| self.at(at) != Drawn::FREE).count()
    }

    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }

    pub fn iter(&self) -> impl Iterator<Item = Card> + use<> {
        let drawn = *self;
        (0..self.len()).map(move |at| match drawn.at(at) {
            Drawn::HIDDEN => Card::NONE,
            card => Card(card as u16),
        })
    }

    /// Puts another card at this place, which isn't free.
    pub fn set(&mut self, at: usize, card: Card) {
        let card = if card == Card::NONE { Drawn::HIDDEN } else { card.0 as u64 };
        if HAS_EXPANSIONS {
            let (word, from) = (&mut self.0[at / Drawn::IN_WORD], at % Drawn::IN_WORD * Drawn::BITS);
            *word = *word & !((Drawn::FREE as u32) << from) | (card as u32) << from;
        } else {
            let both = self.both() & !(Drawn::FREE << (at * Drawn::BITS)) | card << (at * Drawn::BITS);
            (self.0[0], self.0[1]) = (both as u32, (both >> 32) as u32);
        }
    }

    pub fn push(&mut self, card: Card) -> Done {
        let at = self.len();
        if at == Drawn::MOST {
            return Err(Refused::Full);
        }
        self.set(at, card);
        Ok(())
    }

    pub fn of(cards: impl IntoIterator<Item = Card>) -> Result<Drawn, Refused> {
        let mut drawn = Drawn::EMPTY;
        cards.into_iter().try_for_each(|card| drawn.push(card))?;
        Ok(drawn)
    }
}

impl std::fmt::Debug for Drawn {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        f.debug_list().entries(self.iter()).finish()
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
    pub const OCEAN: On = On::Place(Place::Ocean);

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
        on: On,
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
    /// One resource, whichever the player wants.
    AnyStock,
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
        then: Then,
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
    /// A prelude that couldn't be played leaves the game.
    Fizzled(Card),
    /// Steps of the rating.
    Rating {
        steps: i8,
    },
    /// So many delegates from the reserve go to one party.
    Delegates {
        count: u8,
    },
    /// An ocean leaves the board.
    RemoveOcean,
    /// Corrosive Rain takes floaters from a card, or M€.
    LoseFloaters,
    /// So many resources of any kinds.
    Split {
        count: u8,
    },
    /// The game goes on in this phase.
    Phase(Phase),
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
    /// The player has used an action, or one of those that Head Start gives.
    ActionDone(u8, bool),
    /// The same for the first action of a corporation.
    FirstActionDone(u8, bool),
    /// The next action of this player.
    TakeAction(u8),
    /// The player has played a prelude.
    PreludeDone(u8),
    TurnDone,
    /// The step at this place in `BETWEEN`.
    Between(u8),
    /// Everybody does this part of the game at the same time, and this player is done but for own jobs, not those of others.
    PartDone(u8),
    FinalGreenery(u8),
    /// The next of the bonuses in `Colonies::giving` for this player.
    Bonuses(u8),
}

/// What comes between the production of one generation and the drafting or buying of the next.
///
/// A step that asks nobody goes on to the next one at once. One that asks everybody at the same time ends each part with `Cont::PartDone`.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Between {
    /// The end of the game instead of all others, if Mars is terraformed. If not, trade fleets come home.
    FinalGreeneries,
    /// If it finishes Mars, one more whole generation is played.
    WorldGovernment,
    /// The colony tiles are free again and their markers go up.
    Colonies,
    /// The rating falls and the current event takes place. Without Turmoil nothing happens in these three.
    GlobalEvent,
    NewGovernment,
    EndOfTurmoil,
    NextGeneration,
}

/// In the order of the game.
pub const BETWEEN: [Between; 7] = [
    Between::FinalGreeneries,
    Between::WorldGovernment,
    Between::Colonies,
    Between::GlobalEvent,
    Between::NewGovernment,
    Between::EndOfTurmoil,
    Between::NextGeneration,
];

impl Between {
    /// How the game goes on when this step is done.
    pub fn done(self) -> Cont {
        BETWEEN.iter().position(|&step| step == self).map_or(Cont::Nothing, |at| Cont::Between(at as u8 + 1))
    }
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
    /// A prelude to play.
    Prelude,
    /// The first action of a corporation.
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
    /// A number from `least` to `most`.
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
    /// One of `cards` from the hand, to play it for its price.
    Play,
    /// A standard project. `projects` are those that the player can use, but all are shown.
    Project,
    /// `most` resources of any kinds.
    Resources,
    /// A delegate of some side in some party: `spaces` has a bit for each, `turmoil::SIDES` in a row for each party.
    Delegate,
}

/// What to do with the answer.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Reaction {
    Go(Step),
    /// The tag of the choice is a place in `Behavior::or`.
    Or(Part),
    /// So many of the resource that is the tag of the choice.
    Gain(u8),
    Pay(Then),
    Ocean(bool, Then),
    /// This player places the ocean.
    OceanFor(u8),
    City(bool, Then),
    Greenery(bool, Then),
    Tile(u8, Card, Then),
    Tiles(u8, Step),
    /// The tag of the choice is a resource.
    AnyStock,
    AddTo(u8),
    /// The tag of the choice is a player.
    RemovePlants(u8),
    Decrease(u8, u8, Then),
    RemoveFrom(Store, u8, Whose, Then),
    Choose(Drawn, bool),
    ChooseOne,
    Research(Drawn),
    DiscardCards(Then),
    BuildColony(Then),
    SpendHeat(Then),
    /// The tag of the choice is the number of steps.
    RaiseMarker(u8),
    Play,
    Project(Then),
    /// One of these preludes is played and the others are discarded. True: they lie on the table and one is played again.
    Prelude(Drawn, bool),
    /// Merger: one of these corporations comes into play and the others are discarded.
    Merge(Drawn),
    /// The tag of the choice is a parameter, which goes up one step.
    WorldGovernment,
    /// So many delegates. The tag of the choice is a party.
    Delegates(u8),
    RemoveOcean,
    LoseFloaters,
    Split,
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
    /// Bits by the place in `Setup::projects`.
    pub projects: u8,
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
        projects: 0,
        least: 1,
        most: 1,
        reaction: Reaction::Play,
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
        /// Project cards to buy, and two preludes in games with them.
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
    /// The policy of the ruling party.
    Policy,
    /// A delegate to this party.
    Delegate(Party),
    /// The delegate of this side in this party.
    Remove(Party, u8),
    EndTurn,
    // Also `Waiting::FirstAction`
    Pass,
    /// By its place in `Player::first_actions`.
    FirstAction(u8),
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
    /// By its place in `Question::choices`, with the card, player, space or number that it needs.
    Option(u8, u16),
    /// The same for an option that has to be paid.
    PaidOption(u8, Payment),
    /// So many of each resource.
    Units([u8; 6]),
    // `Waiting::FinalGreenery` has `Space` and this
    NoGreenery,
}

impl Answer {
    /// Whether it is the same thing to do, whatever is paid for it.
    pub fn is_same(&self, other: &Answer) -> bool {
        match (self, other) {
            (Answer::Play(one, _), Answer::Play(other, _)) => one == other,
            (Answer::Project(one, _), Answer::Project(other, _)) => one == other,
            _ => self == other,
        }
    }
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
            Act::AnyStock => Priority::Default,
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
            | Act::AddHere { .. }
            | Act::Fizzled(_)
            | Act::Rating { .. }
            | Act::Delegates { .. }
            | Act::RemoveOcean
            | Act::LoseFloaters
            | Act::Split { .. } => Priority::Default,
            Act::Phase(_) => Priority::BackOfTheLine,
        }
    }
}
