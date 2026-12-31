//! The whole state of a game as one value without pointers, so a copy of it is a plain copy of memory.

use crate::colonies::Colonies;
use crate::data::card::WORLD_GOVERNMENT_ADVISOR;
use crate::data::{BOARDS, DEFS, MODULES, ROWS};
use crate::def::*;
use crate::jobs::{Cont, Job, Question, Waiting};
use crate::preludes::Pile;
use crate::rng::Rng;
use crate::turmoil::Turmoil;

pub use crate::sizes::*;

/// For each level of the card rebalance what each card declares: `DEFS` in the order of `ROWS`. As long as the other tables by card, so one check of the
/// number is enough for all of them.
static BY_LEVEL: [[&Def; NUMBERS]; ROWS.len()] = {
    let mut found = [[&DEFS[0]; NUMBERS]; ROWS.len()];
    let mut level = 0;
    while level < ROWS.len() {
        let mut card = 0;
        while card < NUMBERS {
            found[level][card] = &DEFS[ROWS[level][card] as usize];
            card += 1;
        }
        level += 1;
    }
    found
};

/// A player by seat.
pub type P = usize;

/// Why an answer or an effect was refused. The state is then as before.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Refused {
    /// Nobody asked this player, or for something else.
    NotAsked,
    /// The answer isn't among the allowed ones.
    NotAllowed,
    /// The payment is too small or uses more than there is.
    Payment,
    /// An effect has to be paid and the player can't. The game throws here too.
    NoMoney,
    /// A tile has to be placed and there is no space. The game throws here too.
    NoSpace,
    /// The effect of this card is code in the game and nobody has written it here yet.
    NotWritten(Card),
    /// More at the same time than the state has room for.
    Full,
    /// A state that the rules can't reach.
    Broken(&'static str),
}

pub type Done = Result<(), Refused>;

/// A set of cards, a bit for each.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct CardSet(pub [u64; WORDS]);

impl CardSet {
    pub const EMPTY: CardSet = CardSet([0; WORDS]);

    pub fn add(&mut self, card: Card) {
        self.0[card.0 as usize >> 6] |= 1 << (card.0 & 63);
    }

    pub fn remove(&mut self, card: Card) {
        self.0[card.0 as usize >> 6] &= !(1 << (card.0 & 63));
    }

    /// Whether the card is in it. `Card::NONE` never is, nor a card that this program has no room for.
    pub fn has(&self, card: Card) -> bool {
        (card.0 as usize) < NUMBERS && self.0[card.0 as usize >> 6] >> (card.0 & 63) & 1 == 1
    }

    pub fn len(&self) -> usize {
        self.0.iter().map(|word| word.count_ones() as usize).sum()
    }

    pub fn is_empty(&self) -> bool {
        self.0 == [0; WORDS]
    }

    pub fn is_within(&self, other: &CardSet) -> bool {
        (0..WORDS).all(|i| self.0[i] & !other.0[i] == 0)
    }

    /// The cards that are in both sets.
    pub fn and(&self, other: &CardSet) -> CardSet {
        CardSet(std::array::from_fn(|i| self.0[i] & other.0[i]))
    }

    /// The only card, or the one with the lowest number.
    pub fn first(&self) -> Option<Card> {
        self.iter().next()
    }

    pub fn iter(&self) -> impl Iterator<Item = Card> + use<> {
        let mut words = self.0;
        let mut at = 0;
        std::iter::from_fn(move || {
            while words[at] == 0 {
                if at == WORDS - 1 {
                    return None;
                }
                at += 1;
            }
            let bit = words[at].trailing_zeros() as usize;
            words[at] &= words[at] - 1;
            Some(Card((at << 6 | bit) as u16))
        })
    }
}

impl FromIterator<Card> for CardSet {
    fn from_iter<T: IntoIterator<Item = Card>>(cards: T) -> CardSet {
        let mut set = CardSet::EMPTY;
        cards.into_iter().for_each(|card| set.add(card));
        set
    }
}

/// The places of the bits that are set.
pub fn bits(word: impl Into<Spaces>) -> impl Iterator<Item = u8> {
    let mut word: Spaces = word.into();
    std::iter::from_fn(move || {
        if word == 0 {
            return None;
        }
        let bit = word.trailing_zeros() as u8;
        word &= word - 1;
        Some(bit)
    })
}

/// Whether the space is in the set. A place off Mars never is.
pub fn has(set: Spaces, space: u8) -> bool {
    (space as u32) < Spaces::BITS && set >> space & 1 == 1
}

/// Where a player's cards lie, in an order that matters for later shuffles.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Zone {
    Hand,
    /// Played project cards and preludes, and corporations that came later. The first corporation comes before them.
    Table,
    /// Picked in the draft, or dealt at the start.
    Drafted,
    /// To pick from in the draft.
    Pack,
    /// On Self-Replicating Robots, each with its robots as resources.
    Hosted,
    /// Drawn to keep one of them.
    Drawn,
    /// Dealt or drafted preludes, and once the corporation is chosen those that are still to be played.
    Preludes,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Phase {
    Research,
    Drafting,
    InitialDrafting,
    /// Everybody plays their preludes, before the first action.
    Preludes,
    Action,
    /// Somebody acts for the World Government in the middle of their turn: they raise a parameter but gain nothing from it.
    Solar,
    Production,
    Between,
    End,
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Player {
    pub stock: [i16; 6],
    pub production: [i16; 6],
    pub rating: i16,
    /// Bits of cards whose action was used in this generation.
    pub used: CardSet,
    pub played: CardSet,
    /// Tags of all played cards but events.
    pub tags: [u8; tag::COUNT],
    pub events: u8,
    /// Steps of each parameter that the player has raised.
    pub steps: [u8; Parameter::COUNT],
    pub steel_value: u8,
    pub titanium_value: u8,
    /// Plants for a greenery.
    pub greenery_cost: u8,
    pub corporation: Card,
    /// The corporation chosen at the start, until all have chosen.
    pub picked: Card,
    /// Resources on the corporation. Two players of a tournament game can have the same one.
    pub on_corporation: u8,
    pub last_played: Card,
    pub actions: u8,
    /// Helion.
    pub heat_is_money: bool,
    pub raised_rating: bool,
    /// Whether they did so in this generation while it was a time for actions.
    pub raised_in_action: bool,
    /// Preservation Program: the next step of the rating in a time for actions is lost.
    pub loses_step: bool,
    /// Corporations whose first action is still to be taken, in the order in which they were played.
    pub first_actions: [Card; FIRST_ACTIONS],
    /// Steps by which requirements are easier while the game only looks at what would be possible.
    pub easier: u8,
    /// Whether the player has to pick a card in this round of the draft.
    pub to_draft: bool,
    /// Those who took something from this player in this generation, as bits.
    pub attackers: u8,
    /// Pharmacy Union lies face down.
    pub is_disabled: bool,
}

/// The rules that a game is played with.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Setup {
    pub players: u8,
    /// A place in `data::BOARDS`.
    pub board: u8,
    /// The first player.
    pub first: u8,
    /// Card rebalance 0 to 3.
    pub rebalance: u8,
    pub tournament: bool,
    pub draft: bool,
    /// A draft of the first ten cards.
    pub initial_draft: bool,
    /// How many corporations each player chooses from, unless it is a tournament game.
    pub corporations: u8,
    /// Whose cards are in the decks, as bits of `module`.
    pub modules: u8,
    /// How many preludes each player chooses two from. 0: nobody has any.
    pub preludes: u8,
    /// A draft of these preludes after that of the first ten cards.
    pub prelude_draft: bool,
    /// After each production the first player raises a parameter that nobody gains from.
    pub world_government: bool,
    pub goals: GoalSet,
}

impl Setup {
    /// The simplest game for two: others only name what they have in another way.
    pub const USUAL: Setup = Setup {
        players: 2,
        board: 0,
        first: 0,
        rebalance: 0,
        tournament: false,
        draft: false,
        initial_draft: false,
        corporations: 2,
        modules: 0,
        preludes: 0,
        prelude_draft: false,
        world_government: false,
        goals: BOARDS[0].goals,
    };
    /// Corporations that all players of a tournament game choose from.
    pub const TOURNAMENT_POOL: usize = 5;

    /// The printed corporations of these games in the order of their deck.
    pub fn printed_corporations(self) -> impl Iterator<Item = Card> {
        Card::printed_corporations().filter(move |&card| self.has(card))
    }

    /// Whether preludes can be drawn during the game, even if nobody starts with any. Then only WG Project does that.
    pub fn draws_preludes(&self) -> bool {
        const BOTH: u8 = module::PRELUDE_2 | module::TURMOIL;
        self.preludes > 0 || HAS_EXPANSIONS && self.modules & BOTH == BOTH
    }

    /// Whether corporations can still be drawn later in the game. Only Merger does that.
    pub fn draws_corporations(&self) -> bool {
        HAS_EXPANSIONS && self.modules & module::PROMO != 0 && self.draws_preludes() && !self.tournament
    }

    /// Whether there are enough printed corporations for everybody.
    pub fn has_enough_corporations(&self) -> bool {
        self.tournament || self.corporations > 0 && self.players as usize * self.corporations as usize <= self.printed_corporations().count()
    }

    /// Whether games with these modules have the card. The corporations of a tournament need no module.
    pub fn has(&self, card: Card) -> bool {
        let (needed, without) = MODULES[card.0 as usize];
        needed & !self.modules == 0 && without & self.modules == 0
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Game {
    pub setup: Setup,
    pub rng: Rng,
    pub phase: Phase,
    pub generation: u8,
    /// Each parameter but the oceans, whose place stays 0: `level` counts their tiles.
    pub levels: [i8; Parameter::COUNT],
    pub first: u8,
    pub active: u8,
    /// Bits of players.
    pub passed: u8,
    pub done: u8,
    pub researched: u8,
    pub draft_round: u8,
    pub initial_draft: u8,
    /// The player whose tiles are being placed while others still choose their first cards, and who waits for that.
    pub placer: Option<u8>,
    pub waiting_placers: [u8; PLAYERS],
    pub waiting_placers_count: u8,

    /// Claimed milestones and funded awards: their places in `Setup::goals` and by whom, in order.
    pub milestones: [(u8, u8); 3],
    pub milestones_count: u8,
    pub awards: [(u8, u8); 3],
    pub awards_count: u8,
    /// Whether somebody has lost plants to another player in this generation.
    pub plants_removed: bool,

    // Sets of spaces
    pub tiles: Spaces,
    pub oceans: Spaces,
    pub cities: Spaces,
    pub greeneries: Spaces,
    /// Spaces with a marker of each player: own tiles and claimed land.
    pub owned: [Spaces; PLAYERS],
    pub tile: [u8; SPACES],
    /// The card that placed a tile, where the game remembers it.
    pub tile_card: [Card; SPACES],
    /// Whose the cities off Mars are, as in `data::CITIES_OFF_MARS`.
    pub off_mars: [Option<u8>; OFF_MARS_CITIES],
    /// The space of Mars Nomads.
    pub nomads: Spaces,
    /// Cities with a cathedral of St. Joseph: on Mars, and off Mars as bits by their place.
    pub cathedrals: (Spaces, u8),

    /// The draw pile is `deck[deck_start..deck_end]` with its top at the end.
    pub deck: [Card; DECK],
    pub deck_start: u16,
    pub deck_end: u16,
    pub discards: [Card; DECK],
    pub discards_count: u16,

    /// The next card in the same zone.
    next: [Card; HELD],
    zone_first: [Card; ZONES],
    zone_last: [Card; ZONES],
    zone_len: [u8; ZONES],
    /// Resources on each played project card or prelude. Also free as a memory for cards that need one and collect nothing.
    pub on_card: [u8; HELD],

    pub players: [Player; PLAYERS],
    /// Without a place in the program that has no Colonies. See `Game::colonies`.
    pub(crate) colonies: [Colonies; HAS_EXPANSIONS as usize],

    /// The preludes that nobody has, and the corporations that nobody was offered or has chosen. Tournament games don't note the corporations.
    pub preludes: Pile<PRELUDE_DECK>,
    pub corporation_pile: Pile<CORPORATION_DECK>,

    /// Corporations to choose from, see `offered_to`.
    pub offered: [Card; PRINTED],

    /// Read it with `turmoil`.
    pub(crate) governments: [Turmoil; GOVERNMENTS],

    pub waiting: [Waiting; PLAYERS],
    /// How the game goes on after the answer of each player.
    pub cont: [Cont; PLAYERS],
    pub jobs: [Job; JOBS],
    pub jobs_count: u8,
    pub questions: [Question; QUESTIONS],
    /// Bits of places in `questions` that are taken.
    pub questions_taken: u8,
    /// What the rules here don't know right, so nobody does it.
    pub barred: Barred,
}

/// Parts of a turn that are left out.
#[derive(Clone, Copy, PartialEq, Eq, Default, Debug)]
pub struct Barred {
    /// Cards that aren't played.
    pub cards: CardSet,
    /// Cards whose action isn't used.
    pub actions: CardSet,
    /// Bits by the place in `Setup::projects`.
    pub projects: u8,
    /// Bits by the place in `Setup::goals`.
    pub milestones: u8,
    pub awards: u8,
    pub greenery: bool,
    pub heat: bool,
    pub trade: bool,
}

impl Player {
    /// Leaves out a corporation whose first action is taken or can't be taken any more.
    pub(crate) fn drop_first_action(&mut self, card: Card) {
        if let Some(at) = self.first_actions.iter().position(|&other| other == card) {
            self.first_actions.copy_within(at + 1.., at);
            self.first_actions[FIRST_ACTIONS - 1] = Card::NONE;
        }
    }

    pub const NEW: Player = Player {
        stock: [0; 6],
        production: [0; 6],
        rating: 20,
        used: CardSet::EMPTY,
        played: CardSet::EMPTY,
        tags: [0; tag::COUNT],
        events: 0,
        steps: [0; Parameter::COUNT],
        steel_value: 2,
        titanium_value: 3,
        greenery_cost: 8,
        corporation: Card::NONE,
        picked: Card::NONE,
        on_corporation: 0,
        last_played: Card::NONE,
        actions: 0,
        heat_is_money: false,
        raised_rating: false,
        raised_in_action: false,
        loses_step: false,
        first_actions: [Card::NONE; FIRST_ACTIONS],
        easier: 0,
        to_draft: false,
        attackers: 0,
        is_disabled: false,
    };
}

impl Game {
    /// A table without cards. `Game::start` in `course.rs` deals them.
    pub(crate) fn empty(setup: Setup, rng: Rng) -> Game {
        Game {
            setup,
            rng,
            phase: Phase::Research,
            generation: 1,
            levels: Parameter::START,
            first: setup.first,
            active: setup.first,
            passed: 0,
            done: 0,
            researched: 0,
            draft_round: 1,
            initial_draft: 1,
            placer: None,
            waiting_placers: [0; PLAYERS],
            waiting_placers_count: 0,
            milestones: [(0, 0); 3],
            milestones_count: 0,
            awards: [(0, 0); 3],
            awards_count: 0,
            plants_removed: false,
            tiles: 0,
            oceans: 0,
            cities: 0,
            greeneries: 0,
            owned: [0; PLAYERS],
            tile: [tile::NONE; SPACES],
            tile_card: [Card::NONE; SPACES],
            off_mars: [None; OFF_MARS_CITIES],
            nomads: 0,
            cathedrals: (0, 0),
            deck: [Card::NONE; DECK],
            deck_start: 0,
            deck_end: 0,
            discards: [Card::NONE; DECK],
            discards_count: 0,
            next: [Card::NONE; HELD],
            zone_first: [Card::NONE; ZONES],
            zone_last: [Card::NONE; ZONES],
            zone_len: [0; ZONES],
            on_card: [0; HELD],
            players: [Player::NEW; PLAYERS],
            colonies: [Colonies::NONE; HAS_EXPANSIONS as usize],
            preludes: Pile::new(),
            corporation_pile: Pile::new(),
            offered: [Card::NONE; PRINTED],
            governments: [Turmoil::START; GOVERNMENTS],
            waiting: [Waiting::No; PLAYERS],
            cont: [Cont::Nothing; PLAYERS],
            jobs: [Job::NONE; JOBS],
            jobs_count: 0,
            questions: [Question::NONE; QUESTIONS],
            questions_taken: 0,
            barred: Barred::default(),
        }
    }

    pub fn board(&self) -> &'static Board {
        &BOARDS[self.setup.board as usize]
    }

    /// Whether the game has promo cards.
    pub fn has_promo(&self) -> bool {
        HAS_EXPANSIONS && self.setup.modules & module::PROMO != 0
    }

    /// Whether the game has cards of Prelude or Prelude 2, and with them all that only these bring.
    pub fn has_preludes(&self) -> bool {
        HAS_EXPANSIONS && self.setup.modules & (module::PRELUDE | module::PRELUDE_2) != 0
    }

    pub fn has_colonies(&self) -> bool {
        HAS_EXPANSIONS && self.setup.modules & module::COLONIES != 0
    }

    pub fn goals(&self) -> &GoalSet {
        &self.setup.goals
    }

    pub fn level(&self, what: Parameter) -> i8 {
        if what == Parameter::Oceans { self.oceans.count_ones() as i8 } else { self.levels[what as usize] }
    }

    /// How many steps are left until the parameter is at its highest level.
    pub fn steps_left(&self, what: Parameter) -> i8 {
        what.steps_to(self.board().max[what as usize]) - what.steps_to(self.level(what))
    }

    /// Whether Venus is played with: its level, its standard project and its place among the choices of the World Government.
    pub fn has_venus(&self) -> bool {
        HAS_EXPANSIONS && self.setup.modules & module::VENUS != 0
    }

    /// What the card declares under the rules of this game.
    pub fn def(&self, card: Card) -> &'static Def {
        BY_LEVEL[self.setup.rebalance as usize][card.0 as usize]
    }

    /// Whether this game has the changed copy of the card.
    pub fn is_changed(&self, card: Card) -> bool {
        ROWS[self.setup.rebalance as usize][card.0 as usize] != card.0 as u16
    }

    /// Whether the players take turns, so that only one of them can have something to do.
    pub fn is_turn(&self) -> bool {
        matches!(self.phase, Phase::Preludes | Phase::Action | Phase::Solar)
    }

    /// Whether World Government Advisor acts in the middle of a turn, and not the World Government between two generations.
    pub fn is_advised(&self) -> bool {
        self.phase == Phase::Solar && self.players[self.active as P].used.has(WORLD_GOVERNMENT_ADVISOR)
    }

    /// Whose turn it is. For the World Government the first player acts.
    pub fn acts(&self) -> P {
        (if self.phase == Phase::Solar && !self.is_advised() { self.first } else { self.active }) as P
    }

    pub fn count(&self) -> usize {
        self.setup.players as usize
    }

    /// All seats, in the order of the seats.
    pub fn seats(&self) -> std::ops::Range<P> {
        0..self.count()
    }

    /// All seats, from the first player of this generation on.
    pub fn in_order(&self) -> impl Iterator<Item = P> + use<> {
        let (first, count) = (self.first as usize, self.count());
        (0..count).map(move |i| (first + i) % count)
    }

    pub fn others(&self, p: P) -> impl Iterator<Item = P> + use<> {
        self.seats().filter(move |&other| other != p)
    }

    pub fn after(&self, p: P) -> P {
        (p + 1) % self.count()
    }

    pub fn before(&self, p: P) -> P {
        (p + self.count() - 1) % self.count()
    }

    // Cards of players

    fn zone(zone: Zone, p: P) -> usize {
        zone as usize * PLAYERS + p
    }

    /// Whether this program has the zone. If not, there is never a card in it.
    fn has_zone(zone: Zone) -> bool {
        (zone as usize) < ZONES / PLAYERS
    }

    pub fn cards(&self, zone: Zone, p: P) -> impl Iterator<Item = Card> + '_ {
        let mut at = if Game::has_zone(zone) { self.zone_first[Game::zone(zone, p)] } else { Card::NONE };
        std::iter::from_fn(move || {
            let card = at;
            if card == Card::NONE {
                return None;
            }
            at = self.next[card.0 as usize];
            Some(card)
        })
    }

    pub fn len(&self, zone: Zone, p: P) -> usize {
        if Game::has_zone(zone) { self.zone_len[Game::zone(zone, p)] as usize } else { 0 }
    }

    pub fn holds(&self, zone: Zone, p: P, card: Card) -> bool {
        self.cards(zone, p).any(|other| other == card)
    }

    /// Puts the card behind the others.
    pub fn put(&mut self, zone: Zone, p: P, card: Card) {
        let z = Game::zone(zone, p);
        self.next[card.0 as usize] = Card::NONE;
        let last = self.zone_last[z];
        if last == Card::NONE {
            self.zone_first[z] = card;
        } else {
            self.next[last.0 as usize] = card;
        }
        self.zone_last[z] = card;
        self.zone_len[z] += 1;
    }

    /// Whether the card was there.
    pub fn take(&mut self, zone: Zone, p: P, card: Card) -> bool {
        if !Game::has_zone(zone) {
            return false;
        }
        let z = Game::zone(zone, p);
        let (mut before, mut at) = (Card::NONE, self.zone_first[z]);
        while at != card {
            if at == Card::NONE {
                return false;
            }
            (before, at) = (at, self.next[at.0 as usize]);
        }
        let next = self.next[card.0 as usize];
        if before == Card::NONE {
            self.zone_first[z] = next;
        } else {
            self.next[before.0 as usize] = next;
        }
        if self.zone_last[z] == card {
            self.zone_last[z] = before;
        }
        self.zone_len[z] -= 1;
        true
    }

    /// The card behind this one in the same zone.
    pub(crate) fn after_card(&self, card: Card) -> Option<Card> {
        Some(self.next[card.0 as usize]).filter(|&next| next != Card::NONE)
    }

    pub fn clear(&mut self, zone: Zone, p: P) {
        let z = Game::zone(zone, p);
        self.zone_first[z] = Card::NONE;
        self.zone_last[z] = Card::NONE;
        self.zone_len[z] = 0;
    }

    /// Everybody's packs move one seat on (`up`) or back.
    pub(crate) fn pass_packs(&mut self, up: bool) {
        let from = Game::zone(Zone::Pack, 0);
        let packs = from..from + self.count();
        if up {
            self.zone_first[packs.clone()].rotate_right(1);
            self.zone_last[packs.clone()].rotate_right(1);
            self.zone_len[packs].rotate_right(1);
        } else {
            self.zone_first[packs.clone()].rotate_left(1);
            self.zone_last[packs.clone()].rotate_left(1);
            self.zone_len[packs].rotate_left(1);
        }
    }

    /// Whether the player has played this card or corporation.
    pub fn has(&self, p: P, card: Card) -> bool {
        self.players[p].played.has(card)
    }

    /// The corporation, then all played project cards and preludes in order.
    pub fn table(&self, p: P) -> impl Iterator<Item = Card> + '_ {
        let corporation = self.players[p].corporation;
        (corporation != Card::NONE).then_some(corporation).into_iter().chain(self.cards(Zone::Table, p))
    }

    fn is_first_corporation(&self, p: P, card: Card) -> bool {
        card.0 as usize >= HELD || card == self.players[p].corporation
    }

    /// The corporations whose first action the player still has to take.
    pub fn first_actions(&self, p: P) -> impl Iterator<Item = Card> + use<> {
        self.players[p].first_actions.into_iter().take_while(|&card| card != Card::NONE)
    }

    /// Resources on a card of this player.
    pub fn stored(&self, p: P, card: Card) -> u8 {
        if self.is_first_corporation(p, card) { self.players[p].on_corporation } else { self.on_card[card.0 as usize] }
    }

    pub fn stored_mut(&mut self, p: P, card: Card) -> &mut u8 {
        if self.is_first_corporation(p, card) { &mut self.players[p].on_corporation } else { &mut self.on_card[card.0 as usize] }
    }

    // Cities

    /// Whether this is a space with a city, or a city off Mars that is there.
    pub fn is_city(&self, space: u8) -> bool {
        match space.checked_sub(OFF_MARS) {
            Some(place) => self.off_mars[place as usize].is_some(),
            None => has(self.cities, space),
        }
    }

    /// The city gets a cathedral, if there is one that has none.
    pub fn add_cathedral(&mut self, city: u8) -> Option<()> {
        if !self.is_city(city) {
            return None;
        }
        match city.checked_sub(OFF_MARS) {
            Some(place) => self.cathedrals.1 |= 1 << place,
            None => self.cathedrals.0 |= 1 << city,
        }
        Some(())
    }

    /// How many cities off Mars this player has, or all players together.
    pub fn cities_off_mars(&self, p: Option<P>) -> i16 {
        self.off_mars.iter().flatten().filter(|&&owner| p.is_none_or(|p| owner as P == p)).count() as i16
    }

    // The decks

    pub fn draw_pile(&self) -> &[Card] {
        &self.deck[self.deck_start as usize..self.deck_end as usize]
    }

    pub fn discard_pile(&self) -> &[Card] {
        &self.discards[..self.discards_count as usize]
    }

    pub fn can_draw(&self, count: usize) -> bool {
        self.draw_pile().len() + self.discard_pile().len() >= count
    }

    pub fn discard(&mut self, card: Card) {
        self.discards[self.discards_count as usize] = card;
        self.discards_count += 1;
    }

    fn fill_deck(&mut self) {
        if self.deck_start == self.deck_end && self.discards_count > 0 {
            // When a turn is told again, a card that was discarded and came back can be in a hand already, see `Told::stack`
            let held: CardSet = self.seats().flat_map(|p| self.cards(Zone::Hand, p)).collect();
            let mut count = 0;
            for &card in self.discards[..self.discards_count as usize].iter().filter(|&&card| !held.has(card)) {
                self.deck[count] = card;
                count += 1;
            }
            self.rng.shuffle(&mut self.deck[..count]);
            self.deck_start = 0;
            self.deck_end = count as u16;
            self.discards_count = 0;
        }
    }

    pub fn draw_top(&mut self) -> Option<Card> {
        self.fill_deck();
        if self.deck_start == self.deck_end {
            return None;
        }
        self.deck_end -= 1;
        Some(self.deck[self.deck_end as usize])
    }

    pub fn draw_bottom(&mut self) -> Option<Card> {
        self.fill_deck();
        if self.deck_start == self.deck_end {
            return None;
        }
        self.deck_start += 1;
        Some(self.deck[self.deck_start as usize - 1])
    }

    /// Draws until `count` cards fit `wanted` and discards the others, as the game does for "draw a building card".
    pub fn draw_where(&mut self, count: usize, wanted: impl Fn(&Game, Card) -> bool, mut each: impl FnMut(&mut Game, Card)) {
        let (mut found, mut others) = (0, 0);
        while found < count && others < self.draw_pile().len() + self.discard_pile().len() {
            let Some(card) = self.draw_top() else { return };
            if wanted(self, card) {
                found += 1;
                each(self, card);
            } else {
                others += 1;
                self.discard(card);
            }
        }
    }

    /// The player draws cards into the hand.
    pub fn draw_cards(&mut self, p: P, count: usize) {
        self.draw_where(count, |_, _| true, |g, card| g.put(Zone::Hand, p, card));
    }
}
