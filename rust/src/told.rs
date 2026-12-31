//! A game as the site tells it to the seat of a bot, made into a state again.
//!
//! The words hold only what that seat can see. All other cards get places in the order of their numbers, so how they really lie can't have
//! an influence. A question in the middle of an effect can't be read from a state: then the last whole question before it is read, and the
//! answers since then are given again. Every state on the way is still the one that the site tells, only what waits is taken from here.

use std::collections::{BTreeMap, BTreeSet, HashMap};

use crate::ahead::seat::{drawn_cards, drawn_in};
use crate::ahead::sight::is_about_the_hand;
use crate::ahead::{Seat, Sight};
use crate::cards::promo;
use crate::colonies::{Giving, Tile, Trader};
use crate::data::event::CORROSIVE_RAIN;
use crate::data::{COLONIES, EVENTS};
use crate::def::*;
use crate::jobs::*;
use crate::preludes::Pile;
use crate::random::random_answer;
use crate::recall::{Heard, Recall};
use crate::rng::Rng;
use crate::state::*;
use crate::turmoil::{NEUTRAL, NOBODY, SIDES, Turmoil};
use crate::words::{Named, numbers, parse_answer, parse_tiles};

/// A question to the seat, with what it saw at that moment.
#[derive(Default, Debug)]
struct Step<'a> {
    /// Cards that the seat has drawn since the question before, in that order.
    drawn: Vec<Card>,
    state: &'a str,
    question: &'a str,
    /// The cards or corporations of the question as the game lists them.
    offer: Vec<Card>,
    answer: Option<&'a str>,
}

impl Step<'_> {
    /// Spaces with a tile.
    fn tiles(&self) -> Spaces {
        let tiles = self.state.split(' ').find_map(|field| field.strip_prefix("tiles=")).unwrap_or("");
        let spaces = tiles.split(';').filter_map(|tile| tile.split(':').next()?.parse::<u32>().ok());
        spaces.fold(0, |sum, space| sum | Spaces::checked_shl(1, space).unwrap_or(0))
    }

    /// The resources of a player.
    fn stock(&self, p: P) -> Option<[i16; 6]> {
        let name = format!("{p}.stock=");
        let stock = self.state.split(' ').find_map(|field| field.strip_prefix(name.as_str()))?;
        numbers(stock).try_into().ok()
    }
}

/// All that the site tells for one answer.
#[derive(Debug)]
pub struct Told<'a> {
    pub setup: Setup,
    pub seat: P,
    /// Seats of bots, as bits.
    pub bots: u8,
    /// Cards that this game doesn't have.
    banned: CardSet,
    /// What the seat remembers from the question before.
    pub memory: Recall,
    /// Without it the seat only remembers cards.
    pub heard: Heard,
    /// Cards that the seat has drawn since then and that were discarded at once.
    opened: CardSet,
    /// How often the discard pile has become the deck.
    shuffles: u16,
    steps: Vec<Step<'a>>,
}

fn cards(text: &str) -> Vec<Card> {
    numbers(text).into_iter().map(Card).collect()
}

fn flags(text: &str) -> u8 {
    text.bytes().enumerate().fold(0, |sum, (i, flag)| sum | ((flag == b'1') as u8) << i)
}

/// The bits of these spaces, `-` for none.
fn spaces(text: &str) -> Option<Spaces> {
    let all = text.split(',').filter(|space| !matches!(*space, "" | "-"));
    all.map(|space| space.parse().ok().filter(|&space: &usize| space < SPACES)).try_fold(0, |sum, space| Some(sum | 1 << space?))
}

/// Cards that the seat has drawn or bought and that wait for a choice or a payment.
pub fn waiting_cards(g: &Game, p: P) -> CardSet {
    drawn_cards(g).into_iter().filter(|&(owner, _)| owner == p).map(|(_, card)| card).collect()
}

/// `Refused` in words.
fn why<T>(what: &str, result: Result<T, Refused>) -> Result<T, String> {
    result.map_err(|refused| format!("{what}: {refused:?}"))
}

impl Step<'_> {
    /// Who has to answer something at that moment, as bits.
    fn asked(&self) -> Result<u8, String> {
        self.state.split(' ').find_map(|field| field.strip_prefix("asked=")).map(flags).ok_or("nothing says who is asked".into())
    }
}

impl<'a> Told<'a> {
    pub fn parse(text: &'a str) -> Result<Told<'a>, String> {
        let mut told: Option<Told> = None;
        for line in text.lines() {
            let (kind, rest) = line.split_once(' ').unwrap_or((line, ""));
            let Some(told) = &mut told else {
                if kind != "setup" {
                    return Err("no setup".into());
                }
                told = Some(Told::setup(rest)?);
                continue;
            };
            match kind {
                "memory" => told.memory = Recall::parse(rest),
                "bought" => rest.split(',').zip(&mut told.heard.bought).for_each(|(text, count)| *count = text.parse().ok()),
                "thrown" => rest.split(',').zip(&mut told.heard.thrown).for_each(|(text, count)| *count = text.parse().unwrap_or(0)),
                // Nobody remembers other cards than projects
                "opened" => told.opened = cards(rest).into_iter().filter(|card| card.is_project()).collect(),
                "shuffled" => told.shuffles = rest.parse().map_err(|_| "shuffled is no number")?,
                "drawn" => told.steps.push(Step { drawn: cards(rest), ..Step::default() }),
                "state" => {
                    if told.steps.last().is_none_or(|step| !step.state.is_empty()) {
                        told.steps.push(Step::default());
                    }
                    told.last()?.state = rest;
                }
                "ask" => {
                    let (question, offer) = rest.split_once(" offer ").ok_or("no offer")?;
                    let step = told.last()?;
                    (step.question, step.offer) = (question, cards(offer));
                }
                "answer" => told.last()?.answer = Some(rest),
                _ => return Err(format!("unknown line {kind}")),
            }
        }
        told.filter(|told| told.steps.iter().all(|step| !step.state.is_empty() && !step.question.is_empty()) && !told.steps.is_empty())
            .ok_or("nothing asked".into())
    }

    fn setup(text: &str) -> Result<Told<'a>, String> {
        let mut words = Named::parse(text)?;
        let setup = words.setup()?;
        let seat = words.number("seat")?;
        let told = Told {
            setup,
            seat,
            bots: flags(words.take("bots")?),
            // Also those that such games don't have
            banned: (0..NUMBERS as u16)
                .map(Card)
                .filter(|&card| !setup.has(card))
                .chain(numbers(words.take("banned")?).into_iter().filter_map(Card::numbered))
                .collect(),
            memory: Recall::default(),
            heard: Heard::default(),
            opened: CardSet::EMPTY,
            shuffles: 0,
            steps: Vec::new(),
        };
        words.end()?;
        if seat < setup.players as usize { Ok(told) } else { Err(format!("no seat {seat}")) }
    }

    fn last(&mut self) -> Result<&mut Step<'a>, String> {
        self.steps.last_mut().ok_or("a line without a state".into())
    }

    /// The question that has to be answered now, in the words of the site.
    pub fn question(&self) -> &str {
        self.steps.last().map_or("", |step| step.question)
    }

    /// The card that the seat used in this turn before the question: the options that follow are about it.
    pub fn used(&self) -> Option<Card> {
        self.steps.iter().rev().filter_map(|step| parse_answer(step.answer?)).find_map(|answer| match answer {
            Answer::Play(card, _) | Answer::Action(card) => Some(card),
            Answer::Project(..) => Some(Card::NONE),
            _ => None,
        })
    }

    /// The game with everything that waits. Its words are the same as those of the site, or this is an error.
    pub fn game(&self) -> Result<Game, String> {
        let (game, differences) = self.game_apart_from()?;
        if differences.is_empty() { Ok(game) } else { Err(differences.join(", ")) }
    }

    /// As `game`, but parts of a turn that the site has in another way are only left out. They are the second value, in words.
    pub fn game_apart_from(&self) -> Result<(Game, Vec<String>), String> {
        let p = self.seat;
        let mut game: Option<Game> = None;
        let mut differences = Vec::new();
        for (i, step) in self.steps.iter().enumerate() {
            let answer = if i == 0 { None } else { Some(self.steps[i - 1].answer.and_then(parse_answer).ok_or("no answer between two questions")?) };
            let mut now = match (game, answer) {
                (Some(_), Some(Answer::Start { .. })) => {
                    let mut now = self.read(step, CardSet::EMPTY)?;
                    now.wait_for_start(p)?;
                    now
                }
                (Some(mut then), Some(answer)) => {
                    then.stack(p, &step.drawn);
                    why("an answer that the site took", then.answer(p, &answer))?;
                    then.skip_others(p, step)?;
                    let mut now = self.read(step, waiting_cards(&then, p))?;
                    now.wait_like(p, &then)?;
                    now.others_wait_like(p, &then, step.asked()?)?;
                    now.barred = then.barred;
                    now
                }
                _ => {
                    let mut now = self.read(step, CardSet::EMPTY)?;
                    now.wait_for_whole(p, step)?;
                    now
                }
            };
            differences.extend(now.compare(p, step)?);
            game = Some(now);
        }
        differences.sort();
        differences.dedup();
        game.map(|game| (game, differences)).ok_or("nothing asked".into())
    }

    /// What the seat remembers at this question, to be kept for the next one.
    pub fn look(&self, game: &Game) -> Recall {
        let mut memory = self.memory.clone();
        memory.look(game, self.seat, waiting_cards(game, self.seat), self.opened, self.shuffles, &self.heard);
        memory
    }

    /// What the seat sees in this game and remembers, for thinking ahead.
    pub fn sight(&self, game: &Game, memory: &Recall) -> Sight {
        let p = self.seat;
        let with = |seat: Seat| {
            // In a tournament others can have discarded cards that nobody knows of yet
            let mut seen = self.seen(game, waiting_cards(game, p));
            let discarded = seat.discarded;
            let mut sight = Sight::new(&Seat { discarded: CardSet::EMPTY, ..seat }, game);
            for card in discarded.iter().filter(|&card| !seen.has(card)).collect::<Vec<_>>() {
                sight.seat.discarded.add(card);
                sight.open.discard(card);
                seen.add(card);
            }
            sight.hidden = Card::projects().filter(|&card| !seen.has(card)).collect();
            sight.hidden_preludes = if self.setup.draws_preludes() { Card::preludes().filter(|&card| !seen.has(card)).collect() } else { CardSet::EMPTY };
            // A pack with a card that the bot doesn't know is smaller here than those of others, but a draft needs equal ones
            for (zone, counts) in [(Zone::Pack, &mut sight.packs), (Zone::Drafted, &mut sight.drafted)] {
                let own = sight.open.len(zone, p) as u8;
                counts.iter_mut().for_each(|count| *count = own.min(*count));
            }
            sight
        };
        let sight = with(memory.seat(game, p, &self.banned));
        // A memory that can't be right is worse than none
        if sight.check().is_ok() { sight } else { with(Seat::new(game, p, &self.banned)) }
    }

    /// The state without what waits. `waiting` are cards of the seat that aren't in its hand yet.
    fn read(&self, step: &Step, waiting: CardSet) -> Result<Game, String> {
        let fields: HashMap<&str, &str> = step.state.split(' ').filter_map(|field| field.split_once('=')).collect();
        let field = |name: &str| fields.get(name).copied().ok_or(format!("no {name}"));
        let number = |name: &str| field(name)?.parse::<i16>().map_err(|_| format!("{name} is no number"));
        let mut g = Game::empty(self.setup, Rng::Mulberry(0));
        g.phase = match field("phase")? {
            "research" => Phase::Research,
            "drafting" => Phase::Drafting,
            "initial_drafting" => Phase::InitialDrafting,
            "preludes" => Phase::Preludes,
            "action" => Phase::Action,
            "solar" => Phase::Solar,
            "production" => Phase::Production,
            other => return Err(format!("nobody is asked in the phase {other}")),
        };
        g.generation = number("generation")? as u8;
        g.levels[Parameter::Temperature as usize] = number("temperature")? as i8;
        g.levels[Parameter::Oxygen as usize] = number("oxygen")? as i8;
        if g.has_venus() {
            g.levels[Parameter::Venus as usize] = number("venus")? as i8;
        }
        (g.first, g.active) = (number("first")? as u8, number("active")? as u8);
        g.setup.first = g.first;
        g.passed = flags(field("passed")?);
        let asked = flags(field("asked")?);
        let &[round, iteration] = &numbers::<u8>(field("draft")?)[..] else { return Err("no draft".into()) };
        (g.draft_round, g.initial_draft) = (round, iteration);
        for (name, goals, count) in [("milestones", &mut g.milestones, &mut g.milestones_count), ("awards", &mut g.awards, &mut g.awards_count)] {
            for goal in field(name)?.split(',').filter(|goal| !goal.is_empty()) {
                let (which, by) = goal.split_once(':').ok_or("no goal")?;
                *goals.get_mut(*count as usize).ok_or("too many goals")? = (which.parse().map_err(|_| "no goal")?, by.parse().map_err(|_| "no goal")?);
                *count += 1;
            }
        }
        if g.has_promo() {
            g.plants_removed = field("removed")? == "1";
            g.nomads = spaces(field("nomads")?).ok_or("no space of nomads")?;
        }
        for tile in field("tiles")?.split(';').filter(|tile| !tile.is_empty()) {
            g.read_tile(tile).ok_or(format!("no tile: {tile}"))?;
        }
        if g.has_colonies() {
            let tiles = parse_tiles(field("colonies")?).ok_or("no colony tiles")?;
            *g.colonies_mut().ok_or("no room for colonies")? = tiles;
        }
        if g.has_promo() {
            for city in numbers::<u8>(field("cathedrals")?) {
                g.add_cathedral(city).ok_or("no city for a cathedral")?;
            }
        }
        if g.has_turmoil() {
            g.read_government(&field).ok_or("no government")?;
        }
        // Whom others wait for
        match g.phase {
            Phase::Research if g.generation > 1 => g.researched = !asked & (1 << g.count()) - 1,
            Phase::Production => g.done = g.in_order().take_while(|&p| p as u8 != g.active).fold(0, |sum, p| sum | 1 << p),
            _ => {}
        }

        let mut hidden = Vec::new();
        for p in g.seats() {
            let field = |name: &str| field(&format!("{p}.{name}"));
            g.read_player(p, &field).map_err(|what| format!("player {p}: {what}"))?;
            if p == self.seat {
                let places = g.offered_to(p);
                let offered = cards(field("offered")?);
                if offered.len() > places.len() {
                    return Err("too many corporations".into());
                }
                places.zip(offered).for_each(|(place, card)| g.offered[place] = card);
            }
            for (zone, name) in [(Zone::Hand, "hand"), (Zone::Drafted, "drafted"), (Zone::Pack, "pack"), (Zone::Preludes, "preludes")] {
                if zone == Zone::Preludes && self.setup.preludes == 0 {
                    continue;
                }
                match field(name)?.strip_prefix('#') {
                    Some(count) => hidden.push((zone, p, count.parse::<usize>().map_err(|_| "no number of cards")?)),
                    None => cards(field(name)?).into_iter().for_each(|card| g.put(zone, p, card)),
                }
            }
        }
        if g.phase == Phase::Research && g.generation == 1 && g.players[self.seat].corporation != Card::NONE {
            // The seat can't see whether others still place or choose something for their corporations: as if they were done
            g.researched = !(1 << self.seat) & ((1 << g.count()) - 1);
        }
        for p in g.seats() {
            let still = asked >> p & 1 == 1;
            match g.phase {
                Phase::Drafting | Phase::InitialDrafting => {
                    g.players[p].to_draft = still;
                    g.waiting[p] = if still { Waiting::Draft } else { Waiting::DraftAgain };
                }
                Phase::Research if g.generation == 1 && still && g.players[p].corporation == Card::NONE => g.waiting[p] = Waiting::Start,
                _ => {}
            }
        }
        // Of the discarded ones nothing has to be told: they are what is left
        let deck = |used: bool, name: &str| match used {
            true => field(name)?.parse::<u8>().map_err(|_| format!("no number of {name}")),
            false => Ok(0),
        };
        let small = (deck(self.setup.draws_preludes(), "preludes")?, deck(self.setup.draws_corporations(), "corporations")?);
        self.hide(&mut g, waiting, step, &hidden, (number("deck")? as usize, number("discards")? as usize), small, asked)?;
        Ok(g)
    }

    /// Cards that can't be anywhere else, because the seat sees them or this game doesn't have them.
    fn seen(&self, g: &Game, waiting: CardSet) -> CardSet {
        let mut seen = self.banned;
        for owner in g.seats() {
            g.cards(Zone::Hosted, owner).for_each(|card| seen.add(card));
        }
        for zone in [Zone::Hand, Zone::Drafted, Zone::Pack, Zone::Preludes] {
            g.cards(zone, self.seat).for_each(|card| seen.add(card));
        }
        for q in g.seats() {
            g.players[q].played.iter().for_each(|card| seen.add(card));
        }
        waiting.iter().for_each(|card| seen.add(card));
        seen
    }

    /// Puts all cards that the seat can't see somewhere, in the order of their numbers.
    fn hide(
        &self,
        g: &mut Game,
        waiting: CardSet,
        step: &Step,
        hidden: &[(Zone, P, usize)],
        (deck, discards): (usize, usize),
        (prelude_deck, corporation_deck): (u8, u8),
        asked: u8,
    ) -> Result<(), String> {
        let p = self.seat;
        let mut seen = self.seen(g, waiting);
        g.corporations(p).iter().chain(&step.offer).filter(|&&card| card != Card::NONE).for_each(|&card| seen.add(card));
        let mut others = Card::projects().filter(|&card| !seen.has(card));
        let mut other = || others.next().ok_or(String::from("more cards than there are"));
        let mut other_preludes = Card::preludes().filter(|&card| !seen.has(card));
        for &(zone, q, count) in hidden {
            for _ in 0..count {
                let of_preludes = zone == Zone::Preludes || zone == Zone::Pack && g.drafts_preludes();
                g.put(zone, q, if of_preludes { other_preludes.next().ok_or("more preludes than there are")? } else { other()? });
            }
        }
        if self.setup.draws_preludes() {
            g.fill_preludes(other_preludes.collect(), prelude_deck);
        }
        for i in 0..deck {
            g.deck[i] = other()?;
        }
        g.deck_end = deck as u16;
        for _ in 0..discards {
            let card = other()?;
            g.discard(card);
        }
        if g.phase == Phase::Research && g.generation > 1 {
            // What others still have to buy from is what is left. If the deck ran out, the first seats got more.
            let mut left: Vec<Card> = others.collect();
            let mut buyers = g.others(p).filter(|&q| asked >> q & 1 == 1).count();
            for q in g.seats().filter(|&q| asked >> q & 1 == 1) {
                if q != p {
                    let count = left.len().div_ceil(buyers).min(4);
                    buyers -= 1;
                    let drawn = left.drain(..count).collect::<Vec<_>>();
                    g.offer_cards(q, &drawn)?;
                } else if step.question.starts_with("buy") {
                    g.offer_cards(p, &step.offer)?;
                }
            }
        }
        // Corporations that others could choose from
        let mut others = self.setup.printed_corporations().filter(|card| !seen.has(*card));
        for q in g.others(p) {
            if !self.setup.tournament && g.players[q].corporation == Card::NONE {
                for place in g.offered_to(q) {
                    g.offered[place] = others.next().unwrap_or(Card::NONE);
                }
            }
        }
        if self.setup.draws_corporations() {
            g.fill_corporations(others.collect(), corporation_deck);
        }
        Ok(())
    }
}

impl Game {
    /// `SPACE:TILE:OWNER:CARD`, each but the first `-` if there is none.
    fn read_tile(&mut self, text: &str) -> Option<()> {
        let mut parts = text.split(':');
        let space: u8 = parts.next()?.parse().ok()?;
        if let Some(place) = space.checked_sub(OFF_MARS) {
            let owner = parts.nth(1)?.parse().ok().filter(|&owner: &u8| (owner as usize) < self.count())?;
            *self.off_mars.get_mut(place as usize)? = Some(owner);
            return Some(());
        }
        if space as usize >= SPACES {
            return None;
        }
        let bit: Spaces = 1 << space;
        let tile = parts.next()?;
        if tile != "-" {
            self.tiles |= bit;
            self.tile[space as usize] = tile.parse().ok()?;
            match self.tile[space as usize] {
                tile::OCEAN => self.oceans |= bit,
                tile::CITY | tile::CAPITAL => self.cities |= bit,
                tile::GREENERY => self.greeneries |= bit,
                _ => {}
            }
        }
        let owner = parts.next()?;
        if owner != "-" {
            *self.owned.get_mut(owner.parse::<usize>().ok()?)? |= bit;
        }
        let card = parts.next()?;
        if card != "-" {
            self.tile_card[space as usize] = Card(card.parse().ok()?);
        }
        (self.steps_left(Parameter::Oceans) >= 0).then_some(())
    }

    fn read_player<'b>(&mut self, p: P, field: &dyn Fn(&str) -> Result<&'b str, String>) -> Result<(), String> {
        fn exact<const N: usize>(numbers: Vec<i16>) -> Result<[i16; N], String> {
            numbers.try_into().map_err(|_| "wrong number of numbers".into())
        }
        let card = |text: &str| if text == "-" { Ok(Card::NONE) } else { text.parse().map(Card).map_err(|_| String::from("no card")) };
        let mut player = Player { stock: exact(numbers(field("stock")?))?, production: exact(numbers(field("production")?))?, ..Player::NEW };
        let [rating, raised] = exact(numbers(field("rating")?))?;
        if self.has_preludes() {
            let [in_action, loses_step] = exact(numbers(field("raised")?))?;
            (player.raised_in_action, player.loses_step) = (in_action == 1, loses_step == 1);
        }
        (player.rating, player.raised_rating) = (rating, raised == 1);
        let [steel, titanium, greenery, heat] = exact(numbers(field("values")?))?;
        (player.steel_value, player.titanium_value, player.greenery_cost) = (steel as u8, titanium as u8, greenery as u8);
        player.heat_is_money = heat == 1;
        player.used = cards(field("used")?).into_iter().collect();
        let mut tags: Vec<i16> = numbers(field("tags")?);
        if self.has_venus()
            && let Some(venus) = player.tags.get_mut(tag::VENUS)
        {
            *venus = tags.pop().ok_or("no tags")? as u8;
        }
        let tags: [i16; tag::EVENT] = exact(tags)?;
        (0..tag::EVENT).for_each(|tag| player.tags[tag] = tags[tag] as u8);
        player.events = field("events")?.parse().map_err(|_| "no number of events")?;
        player.steps = exact(numbers(field("steps")?))?.map(|steps: i16| steps as u8);
        player.picked = card(field("picked")?)?;
        player.last_played = card(field("last")?)?;
        let (actions, first) = field("actions")?.split_once(',').unwrap_or((field("actions")?, ""));
        player.actions = actions.parse().map_err(|_| "no number of actions")?;
        let first = cards(first);
        player.first_actions.get_mut(..first.len()).ok_or("too many first actions")?.copy_from_slice(&first);
        if field("corporation")? != "-" {
            let &[corporation, stored] = &numbers::<u16>(&field("corporation")?.replace(':', " "))[..] else { return Err("no corporation".into()) };
            player.corporation = Card(corporation);
            player.on_corporation = stored.try_into().map_err(|_| "too much on a card")?;
            player.played.add(player.corporation);
        }
        for played in field("table")?.split(',').filter(|played| !played.is_empty()) {
            let &[id, stored] = &numbers::<u16>(&played.replace(':', " "))[..] else { return Err("no played card".into()) };
            if Card::numbered(id).is_none() {
                return Err("a corporation among the projects".into());
            }
            player.played.add(Card(id));
            self.put(Zone::Table, p, Card(id));
            self.on_card[id as usize] = stored.try_into().map_err(|_| "too much on a card")?;
        }
        if self.has_promo() {
            for hosted in field("hosted")?.split(',').filter(|hosted| !hosted.is_empty()) {
                let &[id, stored] = &numbers::<u16>(&hosted.replace(':', " "))[..] else { return Err("no hosted card".into()) };
                if !Card(id).is_project() {
                    return Err("a corporation with robots".into());
                }
                self.put(Zone::Hosted, p, Card(id));
                self.on_card[id as usize] = stored.try_into().map_err(|_| "too much on a card")?;
            }
            player.attackers = flags(field("attackers")?);
            player.is_disabled = field("disabled")? == "1";
        }
        self.players[p] = player;
        if let Some(colonies) = self.colonies_mut() {
            let [fleets, used, offset, discount] = exact(numbers(field("trading")?))?.map(|number: i16| number as u8);
            colonies.traders[p] = Trader { fleets, used, offset, discount };
        }
        Ok(())
    }

    /// Cards that this player can buy now.
    fn offer_cards(&mut self, p: P, cards: &[Card]) -> Result<(), String> {
        let drawn = why("cards to buy", Drawn::of(cards.iter().copied()))?;
        let question = self.choose(p, drawn, 0, true, Reaction::Research(drawn));
        self.waiting[p] = Waiting::Question(why("questions", self.keep_question(question))?);
        self.cont[p] = Cont::Nothing;
        Ok(())
    }

    /// The words of `describe_government`. Events that aren't open or over are in the deck in the order of their numbers.
    fn read_government<'b>(&mut self, field: &dyn Fn(&str) -> Result<&'b str, String>) -> Option<()> {
        let players = self.count();
        let side = |text: &str| match text {
            "n" => Some(NEUTRAL),
            "-" => Some(NOBODY),
            seat => seat.parse().ok().filter(|&seat: &u8| (seat as usize) < players),
        };
        let counts = |text: &str| -> Option<[u8; SIDES]> {
            let found: Vec<u8> = numbers(text);
            let mut sides = [0; SIDES];
            sides[..players].copy_from_slice(found.get(..players)?);
            sides[NEUTRAL as usize] = *found.get(players)?;
            Some(sides)
        };
        let party = |text: &str| Party::ALL.get(text.parse::<usize>().ok()?).copied();
        let mut government = Turmoil::START;
        let words = field("government").ok()?.split(',').collect::<Vec<_>>();
        let &[ruling, dominant, chairman] = &words[..] else { return None };
        (government.ruling, government.dominant) = (party(ruling)?, party(dominant)?);
        government.chairman = side(chairman).filter(|&side| side != NOBODY)?;
        let parties = field("parties").ok()?.split(';').collect::<Vec<_>>();
        for (i, words) in <[&str; Party::COUNT]>::try_from(parties).ok()?.into_iter().enumerate() {
            let (leader, delegates) = words.split_once(':')?;
            (government.leaders[i], government.delegates[i]) = (side(leader)?, counts(delegates)?);
        }
        government.reserve = counts(field("reserve").ok()?)?;
        let bonus: Vec<u8> = numbers(field("influence").ok()?);
        government.bonus[..players].copy_from_slice(bonus.get(..players)?);
        (government.sent, government.policy_used) = (flags(field("sent").ok()?), flags(field("policy").ok()?));
        government.is_phase = field("turmoil").ok()? == "1";
        let event =
            |text: &str| if text == "-" { Some(Event::NONE) } else { text.parse().ok().filter(|&event: &u8| (event as usize) < EVENTS.len()).map(Event) };
        let open = field("events").ok()?.split(',').map(event).collect::<Option<Vec<_>>>()?;
        let &[current, coming, distant] = &open[..] else { return None };
        (government.current, government.coming, government.distant) = (current, coming, distant);
        let past: Vec<u8> = numbers(field("past").ok()?);
        let hidden: Vec<u8> =
            Turmoil::events_of(self.setup.modules).filter(|event| !open.contains(event) && !past.contains(&event.0)).map(|event| event.0).collect();
        let deck = hidden.len() as u8;
        government.events = Pile::of(hidden.into_iter().chain(past), deck);
        *self.governments.first_mut()? = government;
        Some(())
    }

    /// The question follows from the state alone.
    fn wait_for_whole(&mut self, p: P, step: &Step) -> Result<(), String> {
        let kind = step.question.split([' ', '[']).next().unwrap_or("");
        if kind == "government" {
            return if self.first as P == p {
                why("the World Government", self.ask_world_government())
            } else {
                Err("another player is the World Government".into())
            };
        }
        if let Some(question) = step.question.strip_prefix("event ") {
            let place = BETWEEN.iter().position(|&step| step == Between::NewGovernment).ok_or("no government")?;
            let then = Cont::Between(place as u8);
            // A card asks because of the ocean of an event
            if question.starts_with("or(") && self.turmoil().is_none_or(|government| government.current != CORROSIVE_RAIN) {
                let asked = self.of_another(p, question).ok_or("a question that no card asks")?;
                self.waiting[p] = Waiting::Question(why("questions", self.keep_question(asked))?);
                self.cont[p] = then;
                return Ok(());
            }
            why("an event", self.wait_for_event(p, question.split([' ', '[']).next().unwrap_or("")))?;
            return why("an event", self.go_on(then));
        }
        self.waiting[p] = match kind {
            "start" => Waiting::Start,
            "draft" => Waiting::Draft,
            "again" => Waiting::DraftAgain,
            // Already asked along with the others
            "buy" => self.waiting[p],
            "prelude" => Waiting::Prelude,
            "first" => Waiting::FirstAction,
            "menu" => Waiting::Menu,
            "last" => Waiting::FinalGreenery,
            "cards" if self.has_colonies() && matches!(self.phase, Phase::Action | Phase::Preludes) && self.active as P != p => {
                return self.wait_for_bonus(p, step);
            }
            _ => {
                let question = self.of_another(p, step.question).ok_or("a question in the middle of an effect without what came before")?;
                Waiting::Question(why("questions", self.keep_question(question))?)
            }
        };
        if kind == "amount" && self.phase == Phase::Production {
            // All produce, nobody places a last greenery yet
            (self.done, self.cont[p]) = (0, Cont::Between(0));
            return Ok(());
        }
        let active = self.active;
        let head_start = self.has_head_start(active as P);
        self.cont[p] = match (kind, self.phase) {
            ("prelude", _) => Cont::PreludeDone(p as u8),
            ("first", _) => Cont::FirstActionDone(p as u8, head_start),
            ("menu", _) => Cont::ActionDone(p as u8, head_start),
            // Somebody is in the middle of a turn. Actions of Head Start come before the next prelude
            (_, phase) if phase == Phase::Action || phase == Phase::Preludes && head_start || self.is_advised() => {
                if phase == Phase::Solar {
                    let before = if head_start { Phase::Preludes } else { Phase::Action };
                    why("the end of an action", self.defer(active as P, Act::Phase(before)))?;
                }
                self.turn_goes_on()
            }
            (_, Phase::Preludes) => Cont::PreludeDone(active),
            (_, Phase::Solar) => Between::WorldGovernment.done(),
            (_, Phase::Production) if matches!(self.waiting[p], Waiting::Question(_)) => Cont::FinalGreenery(active),
            _ => Cont::Nothing,
        };
        Ok(())
    }

    /// What a card asks this player because of something that another one has done, or in the production phase.
    ///
    /// What else waits in the turn of the other one stays unknown.
    fn of_another(&self, p: P, question: &str) -> Option<Question> {
        let numbers: Vec<u16> = numbers(&question.replace(['[', ']', '(', '|'], " "));
        let first = numbers.first().copied().unwrap_or(0);
        promo::asked_by_another(self, p, question.split([' ', '[', '(']).next()?, first)
    }

    /// Lets others answer something, until this player is asked again. What the site tells next has their real answers.
    ///
    /// What they did can decide what is asked next, so tiles and resources of their choice are those of `next`.
    fn skip_others(&mut self, p: P, next: &Step) -> Result<(), String> {
        let tiles = next.tiles();
        let mut rng = Rng::Mulberry(0);
        while self.phase != Phase::Research && self.waiting[p] == Waiting::No {
            let Some(other) = self.others(p).find(|&other| matches!(self.waiting[other], Waiting::Question(_))) else { break };
            let Waiting::Question(place) = self.waiting[other] else { break };
            let question = &self.questions[place as usize];
            let placed = question.spaces & tiles & !self.tiles;
            let gained = next.stock(other).map(|stock| std::array::from_fn(|unit| (stock[unit] - self.players[other].stock[unit]).max(0) as u8));
            let answer = match (question.ask, gained) {
                (Ask::Space, _) if placed != 0 => Answer::Space(placed.trailing_zeros() as u8),
                (Ask::Resources, Some(gained)) if gained.iter().map(|&count| count as u16).sum::<u16>() == question.most => Answer::Units(gained),
                _ => random_answer(self, other, &mut rng),
            };
            why("an answer of another player", self.answer(other, &answer))?;
        }
        Ok(())
    }

    /// All have chosen their first cards, and the corporation of this player asks something.
    fn wait_for_start(&mut self, p: P) -> Result<(), String> {
        let mut scratch = *self;
        scratch.players[p] = Player { stock: [self.players[p].stock[MONEY].max(0) + 100, 0, 0, 0, 0, 0], ..Player::NEW };
        scratch.jobs_count = 0;
        why("the corporation", scratch.start_effects(p, self.players[p].corporation))?;
        let mut then = *self;
        then.placer = Some(p as u8);
        why("the start", then.take_jobs(p, &scratch))?;
        why("the start", then.go_on(Cont::PartDone(p as u8)))?;
        self.placer = Some(p as u8);
        self.wait_like(p, &then)
    }

    /// Takes over what waits for this player from the same game played from the last question on.
    fn wait_like(&mut self, p: P, then: &Game) -> Result<(), String> {
        let Waiting::Question(place) = then.waiting[p] else { return Err(format!("no question in the middle, but {:?}", then.waiting[p])) };
        let mut question = then.questions[place as usize];
        if self.has_colonies() && is_about_the_hand(&question.reaction) {
            // Others may have drawn cards too, before or after
            question.cards = self.cards(Zone::Hand, p).collect();
        }
        self.waiting[p] = Waiting::Question(why("questions", self.keep_question(question))?);
        self.cont[p] = then.cont[p];
        then.cards(Zone::Drawn, p).for_each(|card| self.put(Zone::Drawn, p, card));
        why("jobs", self.take_jobs(p, then))
    }

    /// How the turn goes on after what its player does now.
    fn turn_goes_on(&self) -> Cont {
        let (active, head_start) = (self.active, self.has_head_start(self.active as P));
        let is_first = self.first_actions(active as P).next().is_some();
        if is_first { Cont::FirstActionDone(active, head_start) } else { Cont::ActionDone(active, head_start) }
    }

    /// Another player trades with a colony tile, and this one gets a bonus for a colony there: resources for a card, or a card for a discarded one.
    ///
    /// The seat sees the tile and who else still chooses, and it can work out what they are asked. How many more bonuses somebody gets isn't told:
    /// here it is the last one.
    fn wait_for_bonus(&mut self, p: P, step: &Step) -> Result<(), String> {
        let first = step.offer.first().ok_or("nothing to choose from")?;
        let active = self.active;
        let turn = self.turn_goes_on();
        if self.holds(Zone::Hand, p, *first) {
            let question = Question::cards(self.cards(Zone::Hand, p).collect(), 1, 1, Reaction::DiscardCards(Then::Nothing));
            self.waiting[p] = Waiting::Question(why("questions", self.keep_question(question))?);
            self.cont[p] = turn;
            return Ok(());
        }
        let gives = |tile: &&Tile| matches!(tile.printed().owner.0, Benefit::Add(store) if self.def(*first).store == Some(store));
        let fits = |tile: &&Tile| tile.visitor == Some(active) && tile.colonies_of(p) > 0 && gives(tile);
        let tile = *self.colony_tiles().iter().find(fits).ok_or("a question that no colony asks")?;
        let (Benefit::Add(store), count) = tile.printed().owner else { return Err("no resources".into()) };
        self.colonies_mut().ok_or("no colonies")?.giving = Giving { tile: tile.number, then: turn, ..Giving::NONE };
        for q in bits(step.asked()?) {
            let question = Question::cards(self.cards_to_add(q as P, Some(store), 0), 1, 1, Reaction::AddTo(count));
            self.waiting[q as usize] = Waiting::Question(why("questions", self.keep_question(question))?);
            self.cont[q as usize] = Cont::Bonuses(q);
        }
        why("the marker", self.defer(active as P, Act::LowerMarker { tile: tile.number }))
    }

    /// Takes over what others are asked at the same time as this player, if they haven't answered yet.
    fn others_wait_like(&mut self, p: P, then: &Game, asked: u8) -> Result<(), String> {
        if !matches!(self.phase, Phase::Action | Phase::Preludes) {
            return Ok(());
        }
        if let (Some(ours), Some(theirs)) = (self.colonies_mut(), then.colonies()) {
            ours.giving = theirs.giving;
        }
        for other in self.others(p) {
            let is_asked = asked >> other & 1 == 1;
            if is_asked {
                let Waiting::Question(place) = then.waiting[other] else { return Err(format!("player {other} is asked something else")) };
                self.waiting[other] = Waiting::Question(why("questions", self.keep_question(then.questions[place as usize]))?);
                self.cont[other] = then.cont[other];
            }
            if then.cont[other] == Cont::Bonuses(other as u8)
                && let Some(giving) = then.colonies().map(|colonies| colonies.giving)
                && let (Benefit::Add(store), count) = COLONIES[giving.tile as usize].owner
            {
                // Some may have come since then: they lie on cards for everybody to see
                let mut come = 0;
                for card in self.cards_to_add(other, Some(store), 0).iter() {
                    let bonuses = self.stored(other, card).saturating_sub(then.stored(other, card)) / count;
                    why("what waits for others", (0..bonuses).try_for_each(|_| self.tell_resource_added(other, card, count)))?;
                    come += bonuses;
                }
                if let Some(ours) = self.colonies_mut() {
                    ours.giving.left[other] = if is_asked { giving.left[other].saturating_sub(come) } else { 0 };
                }
            }
        }
        Ok(())
    }

    /// Jobs of this player, or all in a turn: other cards in play react to it too.
    fn take_jobs(&mut self, p: P, from: &Game) -> Done {
        for job in &from.jobs[..from.jobs_count as usize] {
            if job.player as P == p || self.is_turn() {
                let act = match job.act {
                    Act::Ask(place) => Act::Ask(self.keep_question(from.questions[place as usize])?),
                    act => act,
                };
                self.later(job.player as P, job.priority, act)?;
            }
        }
        Ok(())
    }

    /// Puts cards on top of the deck, the first to be drawn uppermost, wherever they are hidden now.
    fn stack(&mut self, p: P, drawn: &[Card]) {
        drawn.iter().rev().filter(|card| !card.is_project()).for_each(|&card| self.stack_small(p, card, drawn));
        let drawn: Vec<Card> = drawn.iter().copied().filter(|card| card.is_project()).collect();
        let mut deck: Vec<Card> = self.draw_pile().to_vec();
        for &card in &drawn {
            if let Some(at) = deck.iter().position(|&other| other == card) {
                deck.remove(at);
                continue;
            }
            // Another card takes its place
            let mut instead = |g: &mut Game| {
                let spare = if deck.is_empty() { None } else { Some(deck.remove(0)) };
                spare.or_else(|| {
                    let at = g.discards[..g.discards_count as usize].iter().position(|other| !drawn.contains(other))?;
                    let card = g.discards[at];
                    g.discards.copy_within(at + 1..g.discards_count as usize, at);
                    g.discards_count -= 1;
                    Some(card)
                })
            };
            if let Some(at) = self.discard_pile().iter().position(|&other| other == card) {
                self.discards.copy_within(at + 1..self.discards_count as usize, at);
                self.discards_count -= 1;
                continue;
            }
            let places = self.others(p).flat_map(|q| [(Zone::Hand, q), (Zone::Drafted, q), (Zone::Pack, q)]);
            let holder = places.into_iter().find(|&(zone, q)| self.take(zone, q, card));
            // It can also be one of those that lie nowhere here, as nobody tells which events were played. One card less is hidden then too, which
            // matters when the deck runs out
            let other = instead(self);
            if let Some(((zone, q), other)) = holder.zip(other) {
                self.put(zone, q, other);
            }
        }
        deck.extend(drawn.iter().rev());
        self.deck[..deck.len()].copy_from_slice(&deck);
        (self.deck_start, self.deck_end) = (0, deck.len() as u16);
    }

    /// Compares the words of this state and its question with those of the site.
    ///
    /// The bot can do without some of it. That is left out from now on and returned in words, all else is an error.
    fn compare(&mut self, p: P, step: &Step) -> Result<Vec<String>, String> {
        let mut differences = Vec::new();
        let ours = self.describe(Some(p));
        if ours != step.state {
            let apart = |(a, b): &(&str, &str)| a != b && !is_points(a);
            if ours.split(' ').count() != step.state.split(' ').count() || step.state.split(' ').zip(ours.split(' ')).any(|pair| apart(&pair)) {
                return Err(difference(step.state, &ours));
            }
            differences.push("points".into());
        }
        let ours = self.describe_question(p).unwrap_or_default();
        if ours != step.question {
            match self.waiting[p] {
                Waiting::Menu => differences.extend(self.bar(step.question, &ours)?),
                Waiting::Question(place) => {
                    // The site leaves out cards that the bot doesn't know, but some other card is here in their place
                    let mut question = self.questions[place as usize];
                    let there: CardSet = match question.ask {
                        Ask::Cards => step.offer.iter().copied().collect(),
                        _ => self.cards(Zone::Hand, p).chain(self.players.iter().flat_map(|player| player.played.iter())).collect(),
                    };
                    question.cards = question.cards.iter().filter(|&card| there.has(card)).collect();
                    if question.ask == Ask::Cards {
                        question.most = question.most.min(question.cards.len() as u16);
                        if let Some(drawn) = drawn_in(&mut question.reaction) {
                            *drawn = why("cards to choose from", Drawn::of(drawn.iter().filter(|&card| there.has(card))))?;
                        }
                    }
                    self.questions[place as usize] = question;
                    if self.describe_question(p).unwrap_or_default() != step.question {
                        return Err(format!("question: {}", difference(step.question, &ours)));
                    }
                    differences.push("cards".into());
                }
                _ => return Err(format!("question: {}", difference(step.question, &ours))),
            }
        }
        Ok(differences)
    }

    /// Leaves out what differs between the menu of the site and ours, and returns it in words.
    fn bar(&mut self, site: &str, ours: &str) -> Result<Vec<String>, String> {
        let entries = |menu| -> BTreeMap<_, _> { str::split(menu, ' ').map(|entry| entry.split_once('=').unwrap_or((entry, ""))).collect() };
        let (theirs, own) = (entries(site), entries(ours));
        let names: BTreeSet<&str> = theirs.keys().chain(own.keys()).copied().collect();
        let mut differences = Vec::new();
        for name in names.into_iter().filter(|name| theirs.get(name) != own.get(name)) {
            let [a, b] = [&theirs, &own].map(|entries| entries.get(name).map_or(Vec::new(), |list| list.split(',').collect()));
            // Cards and what they cost, `x` if they can't be played now
            let mut cards = || -> Option<CardSet> {
                let [a, b] = [&a, &b].map(|list| list.iter().filter(|one| !one.is_empty() && !one.ends_with(":x")).collect::<BTreeSet<_>>());
                let numbers = a.symmetric_difference(&b).map(|one| one.split(':').next()?.parse().ok().map(Card));
                let cards = numbers.collect::<Option<CardSet>>()?;
                differences.extend(cards.iter().map(|card| format!("{name} {}", card.0)));
                Some(cards)
            };
            // Milestones and awards by their places
            let places =
                || a.iter().chain(&b).filter(|one| a.contains(one) != b.contains(one)).filter_map(|one| one.parse::<u8>().ok()).fold(0, |sum, i| sum | 1 << i);
            let barred = &mut self.barred;
            match name {
                "play" => barred.cards = cards().ok_or("no list of cards")?,
                "action" => barred.actions = cards().ok_or("no list of actions")?,
                "project" if a.len() == b.len() => {
                    let apart = (0..a.len()).filter(|&i| a[i] != b[i]);
                    apart.for_each(|i| {
                        barred.projects |= 1 << i;
                        differences.push(format!("project {i}"));
                    });
                    continue;
                }
                "claim" => barred.milestones = places(),
                "award" => barred.awards = places(),
                "greenery" => barred.greenery = true,
                "heat" => barred.heat = true,
                "trade" => barred.trade = true,
                _ => return Err(format!("question: {}", difference(site, ours))),
            }
            if !matches!(name, "play" | "action") {
                differences.push(name.into());
            }
        }
        Ok(differences)
    }
}

/// Whether a word of a state tells how many points a player has.
fn is_points(word: &str) -> bool {
    word.contains(".points=")
}

/// The first word that differs.
pub fn difference(game: &str, ours: &str) -> String {
    for (a, b) in game.split(' ').zip(ours.split(' ')) {
        if a != b {
            return format!("the game has {a}, we have {b}");
        }
    }
    format!("the game has {game}, we have {ours}")
}
