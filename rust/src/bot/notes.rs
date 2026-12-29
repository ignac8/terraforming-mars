//! What a view has worked out, and how long it stays true.
//!
//! Making these notes is most of a bot's work. Over a draft nothing on the table changes, so the notes of a seat are used again for each of
//! its picks, for the purchases after them, and by everybody who asks what a pack would bring this seat.

use std::cell::{Cell, OnceCell, RefCell};

use super::goals::{Goals, KNOWN};
use super::pace::PLAYS;
use super::touch::Touch;
use super::view::Prices;
use super::worth::SPECIAL;
use crate::def::*;
use crate::rules::Discounts;
use crate::state::*;

/// Half generations that prices are kept for. A game never has this many left: `Mind` checks the number for its length.
pub const TIMES: usize = 40;
/// All cards of one player: every project card and a corporation.
const MOST_CARDS: usize = crate::data::PROJECTS + 1;
const CARD_NUMBERS: usize = crate::data::ROWS[0].len();

/// Cards in order.
#[derive(Clone)]
pub struct List {
    cards: [Card; MOST_CARDS],
    count: usize,
}

impl std::ops::Deref for List {
    type Target = [Card];
    fn deref(&self) -> &[Card] {
        &self.cards[..self.count]
    }
}

impl List {
    const EMPTY: List = List { cards: [Card::NONE; MOST_CARDS], count: 0 };

    fn fill(&mut self, cards: impl Iterator<Item = Card>) {
        self.count = 0;
        for card in cards {
            self.cards[self.count] = card;
            self.count += 1;
        }
    }
}

/// Worths of cards at some time, found by the card.
pub struct Kept {
    /// The place of the last entry of each card, from 1, or 0.
    last: [Cell<u16>; CARD_NUMBERS],
    entries: RefCell<Vec<(u8, u16, f64)>>,
}

impl Kept {
    fn new() -> Kept {
        Kept { last: [const { Cell::new(0) }; CARD_NUMBERS], entries: RefCell::default() }
    }

    fn clear(&mut self) {
        self.last = [const { Cell::new(0) }; CARD_NUMBERS];
        self.entries.get_mut().clear();
    }

    pub fn get(&self, card: Card, time: u8) -> Option<f64> {
        let entries = self.entries.borrow();
        let mut at = self.last[card.0 as usize].get();
        while at > 0 {
            let (other, before, value) = entries[at as usize - 1];
            if other == time {
                return Some(value);
            }
            at = before;
        }
        None
    }

    pub fn set(&self, card: Card, time: u8, value: f64) {
        let mut entries = self.entries.borrow_mut();
        entries.push((time, self.last[card.0 as usize].get(), value));
        self.last[card.0 as usize].set(entries.len() as u16);
    }
}

/// All that the worths of a seat depend on, but for the cards in its hand.
///
/// The M€ of others are left out, since no worth looks at them.
#[derive(Clone, PartialEq)]
struct Table {
    setup: Setup,
    seat: P,
    over: bool,
    generation: u8,
    levels: [i8; Parameter::COUNT],
    goals: ([(u8, u8); 3], u8, [(u8, u8); 3], u8),
    spaces: [Spaces; 4],
    owned: [Spaces; PLAYERS],
    tile: [u8; SPACES],
    tile_card: [Card; SPACES],
    off_mars: [Option<u8>; OFF_MARS_CITIES],
    on_card: [u8; CARDS],
    players: [Player; PLAYERS],
    /// The order in which cards were played, made one number.
    order: u64,
    /// Cards in the deck and in each hand.
    counts: (usize, [usize; PLAYERS]),
}

impl Table {
    fn new(g: &Game, p: P) -> Table {
        let mut players = g.players;
        let counts_money = ALL_MAPS && g.goals().awards.contains(&Award::Collector);
        for (seat, player) in players.iter_mut().enumerate() {
            player.to_draft = false;
            if seat != p {
                player.stock[MONEY] = (counts_money && player.stock[MONEY] > 0) as i16;
            }
        }
        let mut order = 0u64;
        for seat in g.seats() {
            for card in g.cards(Zone::Table, seat) {
                order = (order ^ (card.0 as u64 + 1)).wrapping_mul(0x100000001b3).rotate_left(23);
            }
        }
        Table {
            setup: g.setup,
            seat: p,
            over: g.phase == Phase::End || g.phase == Phase::Production,
            generation: g.generation,
            levels: g.levels,
            goals: (g.milestones, g.milestones_count, g.awards, g.awards_count),
            spaces: [g.tiles, g.oceans, g.cities, g.greeneries],
            owned: g.owned,
            tile: g.tile,
            tile_card: g.tile_card,
            off_mars: g.off_mars,
            on_card: g.on_card,
            players,
            order,
            counts: (g.draw_pile().len(), std::array::from_fn(|p| if p < g.count() { g.len(Zone::Hand, p) } else { 0 })),
        }
    }
}

pub struct Notes {
    /// What these notes are about, if they may be used again.
    about: Option<Table>,
    pub hand: List,
    pub table: List,
    /// Cards in play that pay for cards or count tags, and those whose action takes energy.
    pub paying_cards: List,
    /// What any of `paying_cards` look at, see `touch`.
    pub payers_look_at: Touch,
    pub hungry_cards: List,
    pub prices: [OnceCell<Prices>; TIMES],
    /// The times that have prices, as bits. Only these have to be cleared.
    pub priced: Cell<u64>,
    pub discounts: OnceCell<Discounts>,
    pub spots: [Cell<Option<f64>>; 6],
    pub goals: OnceCell<Goals>,
    /// For the goals: which worths were asked for before, as bits, and the worths.
    pub asked: [Cell<u64>; KNOWN.div_ceil(64)],
    pub known: [Cell<f64>; KNOWN],
    pub places: OnceCell<[f64; 5]>,
    pub leaning: [Cell<Option<f64>>; PLAYS],
    pub handful: [Cell<Option<f64>>; PLAYS],
    /// For each tag and then for energy: the worth of what is missing for the best card and how much that is.
    pub missing: [Cell<Option<(f64, f64)>>; tag::COUNT + 1],
    /// What cards in the hand wait for, as bits by the places in `missing`. For anything else there is no best card.
    pub waited_for: u32,
    /// Entries of `missing` that are being worked out, as bits. Meanwhile they hold 0, so nothing else may be kept.
    pub searching: Cell<u32>,
    /// Two cards wait for each other: then their worths depend on which was asked for first, and count for one question only.
    pub in_a_ring: Cell<bool>,
    pub gains: Kept,
    pub potentials: Kept,
}

impl Notes {
    pub fn new() -> Box<Notes> {
        Box::new(Notes {
            about: None,
            hand: List::EMPTY,
            table: List::EMPTY,
            paying_cards: List::EMPTY,
            payers_look_at: 0,
            hungry_cards: List::EMPTY,
            prices: [const { OnceCell::new() }; TIMES],
            priced: Cell::new(0),
            discounts: OnceCell::new(),
            spots: [const { Cell::new(None) }; 6],
            goals: OnceCell::new(),
            asked: [const { Cell::new(0) }; KNOWN.div_ceil(64)],
            known: [const { Cell::new(0.0) }; KNOWN],
            places: OnceCell::new(),
            leaning: [const { Cell::new(None) }; PLAYS],
            handful: [const { Cell::new(None) }; PLAYS],
            missing: [const { Cell::new(None) }; tag::COUNT + 1],
            waited_for: 0,
            searching: Cell::new(0),
            in_a_ring: Cell::new(false),
            gains: Kept::new(),
            potentials: Kept::new(),
        })
    }

    /// Starts again for a seat. `blind`: without the cards in its hand.
    pub fn start(&mut self, g: &Game, p: P, blind: bool) {
        self.about = None;
        let special = &SPECIAL[g.setup.rebalance as usize];
        self.hand.fill(g.cards(Zone::Hand, p).filter(|_| !blind));
        self.table.fill(g.table(p));
        self.paying_cards.fill(self.table.iter().copied().filter(|&card| special.paying.has(card)));
        self.payers_look_at = self.paying_cards.iter().fold(0, |sum, card| sum | special.looks_at[card.0 as usize]);
        self.hungry_cards.fill(self.table.iter().copied().filter(|&card| special.hungry.has(card)));
        self.waited_for = self.hand.iter().fold(0, |sum, &card| sum | special.waits_for[card.0 as usize]);
        bits(self.priced.replace(0)).for_each(|time| self.prices[time as usize] = OnceCell::new());
        self.discounts = OnceCell::new();
        self.spots = [const { Cell::new(None) }; 6];
        self.goals = OnceCell::new();
        self.asked = [const { Cell::new(0) }; KNOWN.div_ceil(64)];
        self.places = OnceCell::new();
        self.leaning = [const { Cell::new(None) }; PLAYS];
        self.handful = [const { Cell::new(None) }; PLAYS];
        self.forget_cards();
    }

    /// Everything that can depend on which card was asked for first.
    fn forget_cards(&mut self) {
        self.missing = [const { Cell::new(None) }; tag::COUNT + 1];
        self.searching.set(0);
        self.in_a_ring.set(false);
        self.gains.clear();
        self.potentials.clear();
    }

    /// The same for a question of a draft or of the purchases after it: what is still true stays.
    pub fn go_on(&mut self, g: &Game, p: P, blind: bool) {
        let table = Table::new(g, p);
        let same = self.about.as_ref() == Some(&table) && (blind || g.cards(Zone::Hand, p).eq(self.hand.iter().copied()));
        if !same {
            self.start(g, p, blind);
            self.about = Some(table);
        } else if self.in_a_ring.get() {
            self.forget_cards();
        }
    }
}
