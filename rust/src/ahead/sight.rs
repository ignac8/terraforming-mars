//! The game as one seat sees it, and tables that fit what it sees.
//!
//! A `Sight` has no place for hidden cards: only how many there are. It is all that thinking gets, so how the cards really lie can't
//! have an influence. `Sight::imagine` draws them anew.

use super::seat::{Seat, both, drawn_cards, drawn_for, drawn_in, is_draft, minus, owners};
use crate::cards::is_written;
use crate::colonies::{FLEETS, TILES, Tiles};
use crate::data::card::{MARS_UNIVERSITY, PUBLIC_PLANS};
use crate::data::{BOARDS, COLONIES, ROWS};
use crate::def::*;
use crate::jobs::*;
use crate::rng::Rng;
use crate::rules::GOALS;
use crate::state::*;

/// What is wrong with a sight that no game can have.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Odd(pub &'static str);

#[derive(Clone, PartialEq, Debug)]
pub struct Sight {
    /// Who looks, and what they remember.
    pub seat: Seat,
    /// The open part of the game and the player's own cards. Hands, drafted cards and packs of others are empty here, their cards to
    /// choose from are `Card::NONE`, the deck is empty, and the discard pile has only the cards that the player knows to be there.
    pub open: Game,
    /// How many cards the others hold. The numbers of the player are ignored.
    pub hands: [u8; PLAYERS],
    pub drafted: [u8; PLAYERS],
    pub packs: [u8; PLAYERS],
    pub deck: u16,
    /// How many cards the discard pile has, with those that the player knows.
    pub discards: u16,
    /// All project cards of this game that the player can't see now, wherever they are. Those that aren't with others or in the deck
    /// were discarded face down, or are events that somebody has played: the site doesn't tell which.
    pub hidden: CardSet,
    /// The same of the preludes: how many the others were dealt, have picked or still have to play, and how many are in the deck.
    pub preludes: [u8; PLAYERS],
    pub prelude_deck: u8,
    pub hidden_preludes: CardSet,
    /// How many corporations are in their deck.
    pub corporation_deck: u8,
}

/// Where a hidden card lies.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Place {
    Held(Zone, P),
    /// To choose from: the number of the question, or of the job after all questions, and the place there.
    Drawn(usize, usize),
    Discards,
    Deck,
}

impl Sight {
    /// What a seat sees of the real game.
    pub fn new(seat: &Seat, real: &Game) -> Sight {
        let p = seat.p;
        let mut g = Game::empty(real.setup, Rng::Mulberry(0));
        (g.phase, g.generation, g.levels) = (real.phase, real.generation, real.levels);
        (g.first, g.active, g.passed, g.done, g.researched) = (real.first, real.active, real.passed, real.done, real.researched);
        (g.draft_round, g.initial_draft) = (real.draft_round, real.initial_draft);
        (g.placer, g.waiting_placers, g.waiting_placers_count) = (real.placer, real.waiting_placers, real.waiting_placers_count);
        (g.milestones, g.milestones_count, g.awards, g.awards_count) = (real.milestones, real.milestones_count, real.awards, real.awards_count);
        (g.tiles, g.oceans, g.cities, g.greeneries) = (real.tiles, real.oceans, real.cities, real.greeneries);
        (g.owned, g.tile, g.tile_card, g.off_mars) = (real.owned, real.tile, real.tile_card, real.off_mars);
        (g.plants_removed, g.nomads, g.cathedrals) = (real.plants_removed, real.nomads, real.cathedrals);
        (g.players, g.waiting, g.cont) = (real.players, real.waiting, real.cont);
        (g.offered, g.barred, g.colonies) = (real.offered, real.barred, real.colonies);
        if let Some(government) = real.turmoil() {
            g.governments.fill(government.without_secrets());
        }
        if !real.setup.tournament {
            for other in real.others(p) {
                g.offered[real.offered_to(other)].fill(Card::NONE);
            }
        }
        for zone in [Zone::Hand, Zone::Drafted, Zone::Pack, Zone::Drawn, Zone::Preludes] {
            real.cards(zone, p).for_each(|card| g.put(zone, p, card));
        }
        for owner in real.seats() {
            for zone in [Zone::Table, Zone::Hosted] {
                for card in real.cards(zone, owner) {
                    g.put(zone, owner, card);
                    g.on_card[card.0 as usize] = real.on_card[card.0 as usize];
                }
            }
        }
        let there: CardSet = real.discard_pile().iter().copied().collect();
        both(seat.discarded, there).iter().for_each(|card| g.discard(card));

        let mut hidden = minus(there, seat.discarded);
        real.draw_pile().iter().for_each(|&card| hidden.add(card));
        for other in real.others(p) {
            for zone in [Zone::Hand, Zone::Drafted, Zone::Pack, Zone::Drawn] {
                real.cards(zone, other).filter(|card| card.is_project()).for_each(|card| hidden.add(card));
            }
        }
        let others_preludes = real.others(p).flat_map(|other| real.cards(Zone::Preludes, other).chain(real.cards(Zone::Pack, other)));
        let hidden_preludes = if real.setup.draws_preludes() {
            others_preludes.filter(|card| card.is_prelude()).chain(real.prelude_piles().concat()).collect()
        } else {
            CardSet::EMPTY
        };
        // The cards that others choose from turn into numbers too
        let mut hide = |drawn: &mut Drawn| {
            for (at, card) in drawn.iter().enumerate() {
                hidden.add(card);
                drawn.set(at, Card::NONE);
            }
        };
        g.jobs_count = real.jobs_count;
        for (job, old) in g.jobs.iter_mut().zip(&real.jobs[..real.jobs_count as usize]) {
            *job = *old;
            if job.player as P != p
                && let Some(drawn) = drawn_for(&mut job.act)
            {
                hide(drawn);
            }
        }
        g.questions_taken = real.questions_taken;
        let owners = owners(real);
        for place in bits(real.questions_taken) {
            let question = &mut g.questions[place as usize];
            *question = real.questions[place as usize];
            if owners[place as usize] != Some(p) {
                if let Some(drawn) = drawn_in(&mut question.reaction) {
                    hide(drawn);
                    question.cards = CardSet::EMPTY;
                } else if is_about_the_hand(&question.reaction) {
                    question.cards = CardSet::EMPTY;
                }
            }
        }
        // Whatever else others are asked, it may only name cards that lie open
        for place in bits(real.questions_taken).filter(|&place| owners[place as usize] != Some(p)) {
            let question = &mut g.questions[place as usize];
            question.cards = minus(question.cards, hidden);
        }
        let count = |zone: Zone| std::array::from_fn(|other| if other != p && other < real.count() { real.len(zone, other) as u8 } else { 0 });
        let mut sight = Sight {
            seat: seat.clone(),
            open: g,
            hands: count(Zone::Hand),
            drafted: count(Zone::Drafted),
            packs: count(Zone::Pack),
            deck: real.draw_pile().len() as u16,
            discards: real.discard_pile().len() as u16,
            hidden,
            preludes: count(Zone::Preludes),
            // With promo cards the game has some even if nobody gets any
            prelude_deck: if real.setup.draws_preludes() { real.preludes.draw_pile().len() as u8 } else { 0 },
            hidden_preludes,
            corporation_deck: real.corporation_pile.draw_pile().len() as u8,
        };
        sight.take_back();
        sight
    }

    /// Takes back the answers that others have already given without showing them: in a draft, and before the start.
    pub fn take_back(&mut self) {
        let (g, p) = (&mut self.open, self.seat.p);
        for other in (0..g.count().min(PLAYERS)).filter(|&other| other != p) {
            let picks = if g.drafts_preludes() { &mut self.preludes } else { &mut self.drafted };
            if is_draft(g.phase) && g.waiting[other] == Waiting::DraftAgain && picks[other] > 0 {
                picks[other] -= 1;
                self.packs[other] += 1;
                g.players[other].to_draft = true;
                g.waiting[other] = Waiting::Draft;
            }
            if p < PLAYERS && g.waiting[p] == Waiting::Start {
                self.drafted[other] = g.len(Zone::Drafted, p) as u8;
                self.hands[other] = 0;
                self.preludes[other] = g.len(Zone::Preludes, p) as u8;
                g.players[other].picked = Card::NONE;
                g.waiting[other] = Waiting::Start;
                g.cont[other] = Cont::Nothing;
            }
        }
    }

    /// A table that fits all that the player knows, another one for each state of `rng`. `check` must have found nothing.
    pub fn imagine(&self, rng: &mut Rng) -> Game {
        let (p, seen) = (self.seat.p, &self.seat);
        let mut g = self.open;
        g.rng = Rng::Mulberry(rng.word());

        let mut places: Vec<Place> = Vec::with_capacity(DECK);
        let no_packs = [0; PLAYERS];
        let packs = if g.drafts_preludes() { &no_packs } else { &self.packs };
        for other in g.others(p) {
            for (zone, counts) in [(Zone::Hand, &self.hands), (Zone::Drafted, &self.drafted), (Zone::Pack, packs)] {
                places.extend((0..counts[other]).map(|_| Place::Held(zone, other)));
            }
        }
        for which in 0..QUESTIONS + JOBS {
            let count = self.drawn(which);
            places.extend((0..count).map(|i| Place::Drawn(which, i)));
        }
        places.extend((0..self.deck).map(|_| Place::Deck));
        places.resize(self.hidden.len(), Place::Discards);

        let mut left = self.hidden;
        let mut new = vec![Card::NONE; places.len()];
        // Puts a card on a random one of the free places
        let mut put = |rng: &mut Rng, left: &mut CardSet, card: Card, fits: &dyn Fn(Place) -> bool| {
            let free: Vec<usize> = (0..places.len()).filter(|&i| new[i] == Card::NONE && fits(places[i])).collect();
            if left.has(card) && !free.is_empty() {
                new[free[rng.below(free.len())]] = card;
                left.remove(card);
            }
        };
        for holder in g.others(p).filter(|&other| !seen.packs[other].is_empty()) {
            let mut pack: Vec<Card> = seen.packs[holder].iter().collect();
            rng.shuffle(&mut pack);
            let (there, gone) = pack.split_at((self.packs[holder] as usize).min(pack.len()));
            for &card in there {
                put(rng, &mut left, card, &|place| place == Place::Held(Zone::Pack, holder));
            }
            // One for each player through whose hands the pack has gone
            let mut picker = holder;
            for &card in gone {
                picker = if g.passes_up() { g.before(picker) } else { g.after(picker) };
                put(rng, &mut left, card, &|place| place == Place::Held(Zone::Drafted, picker));
            }
        }
        // What is certain first, so that there is room for it
        let choosing = owners(&self.open);
        for taken in &seen.taken {
            let by = taken.by;
            for card in both(taken.sure(), left).iter() {
                put(rng, &mut left, card, &|place| place == Place::Held(Zone::Hand, by));
            }
            for card in both(taken.never(), left).iter() {
                put(rng, &mut left, card, &|place| place == Place::Discards);
            }
            if taken.held.is_none() {
                for card in both(taken.cards, left).iter() {
                    put(rng, &mut left, card, &|place| match place {
                        Place::Drawn(which, _) => which < QUESTIONS && choosing[which] == Some(by),
                        place => place == Place::Held(Zone::Drafted, by),
                    });
                }
            }
        }
        for card in both(seen.fresh, left).iter() {
            put(rng, &mut left, card, &|place| matches!(place, Place::Held(Zone::Drafted, _)));
        }
        let drafting = is_draft(g.phase);
        for card in both(seen.passed, left).iter() {
            put(rng, &mut left, card, &|place| match place {
                Place::Held(Zone::Hand, _) | Place::Discards | Place::Drawn(..) => true,
                Place::Held(Zone::Drafted, _) => !drafting,
                _ => false,
            });
        }
        let mut rest: Vec<Card> = left.iter().collect();
        rng.shuffle(&mut rest);
        for (&place, card) in places.iter().zip(new) {
            let card = if card == Card::NONE { rest.pop().unwrap_or(Card::NONE) } else { card };
            match place {
                Place::Held(zone, other) => g.put(zone, other, card),
                Place::Discards => g.discard(card),
                Place::Deck => {
                    g.deck[g.deck_end as usize] = card;
                    g.deck_end += 1;
                }
                Place::Drawn(which, i) => {
                    if which < QUESTIONS {
                        g.questions[which].cards.add(card);
                    }
                    let drawn = if which < QUESTIONS { drawn_in(&mut g.questions[which].reaction) } else { drawn_for(&mut g.jobs[which - QUESTIONS].act) };
                    if let Some(drawn) = drawn {
                        drawn.set(i, card);
                    }
                }
            }
        }
        self.leave_out_played(&mut g);
        let owners = owners(&g);
        for place in bits(g.questions_taken).map(|place| place as usize) {
            if let Some(owner) = owners[place].filter(|&owner| owner != p)
                && is_about_the_hand(&g.questions[place].reaction)
            {
                g.questions[place].cards = g.cards(Zone::Hand, owner).collect();
            }
        }

        if g.setup.draws_preludes() {
            self.imagine_preludes(&mut g, rng);
        }
        if g.turmoil().is_some() {
            g.governments.iter_mut().for_each(|government| government.events.shuffle(rng));
        }
        // Corporations: in tournament games all see the same five
        if !g.setup.tournament && g.players[p].corporation == Card::NONE {
            let own = g.corporations(p).to_vec();
            let mut others: Vec<Card> = seen.corporations.iter().filter(|card| !own.contains(card)).collect();
            rng.shuffle(&mut others);
            for other in g.others(p) {
                for (place, &instead) in g.offered_to(other).zip(&own) {
                    g.offered[place] = others.pop().unwrap_or(instead);
                }
            }
            if g.setup.draws_corporations() {
                g.fill_corporations(others, self.corporation_deck);
            }
        } else if g.setup.draws_corporations() {
            let drawn: CardSet = drawn_cards(&g).into_iter().map(|(_, card)| card).filter(|&card| card != Card::NONE).collect();
            let mut others: Vec<Card> = seen.corporations.iter().filter(|&card| !drawn.has(card) && g.seats().all(|seat| !g.has(seat, card))).collect();
            rng.shuffle(&mut others);
            g.fill_corporations(others, self.corporation_deck);
        }
        g
    }

    /// Gives the others preludes that the player can't see. What is left was discarded.
    fn imagine_preludes(&self, g: &mut Game, rng: &mut Rng) {
        let mut left: Vec<Card> = self.hidden_preludes.iter().collect();
        rng.shuffle(&mut left);
        let packs = if g.drafts_preludes() { self.packs } else { [0; PLAYERS] };
        for other in g.others(self.seat.p) {
            for (zone, count) in [(Zone::Pack, packs[other]), (Zone::Preludes, self.preludes[other])] {
                left.drain(..(count as usize).min(left.len())).for_each(|card| g.put(zone, other, card));
            }
        }
        g.fill_preludes(left, self.prelude_deck);
    }

    /// Leaves no more cards on the discard pile than it has. Otherwise the player could draw here where the real game has nothing left.
    ///
    /// The first to go are events, which were played.
    fn leave_out_played(&self, g: &mut Game) {
        let (known, count) = (self.open.discards_count as usize, g.discards_count as usize);
        let more = count.saturating_sub(known.max(self.discards as usize));
        if more == 0 {
            return;
        }
        let guessed = g.discards[known..count].to_vec();
        let (played, others): (Vec<Card>, Vec<Card>) = guessed.into_iter().partition(|&card| g.def(card).kind == Kind::Event);
        g.discards_count = known as u16;
        played.into_iter().chain(others).skip(more).for_each(|card| g.discard(card));
    }

    /// How many hidden cards a question holds, or a job after all questions.
    fn drawn(&self, which: usize) -> usize {
        let mut open;
        let drawn = if which < QUESTIONS {
            open = self.open.questions[which].reaction;
            if self.open.questions_taken >> which & 1 == 1 { drawn_in(&mut open) } else { None }
        } else {
            let mut act = self.open.jobs[which - QUESTIONS].act;
            return if which - QUESTIONS < self.open.jobs_count as usize { drawn_for(&mut act).map_or(0, |drawn| hidden_in(drawn)) } else { 0 };
        };
        drawn.map_or(0, |drawn| hidden_in(drawn))
    }

    /// Looks for what no game can have while this seat is asked, so that nothing breaks later. `think` does this first.
    pub fn check(&self) -> Result<(), Odd> {
        let (g, p) = (&self.open, self.seat.p);
        let sure = |right: bool, what: &'static str| if right { Ok(()) } else { Err(Odd(what)) };
        let players = g.setup.players as usize;
        sure((2..=PLAYERS).contains(&players), "the number of players")?;
        sure(p < players, "the seat")?;
        sure((g.setup.board as usize) < BOARDS.len() && (g.setup.rebalance as usize) < ROWS.len(), "the board or the changed cards")?;
        sure(g.setup.modules == 0 || HAS_EXPANSIONS && (g.setup.modules as usize) < 1 << module::NAMES.len(), "the expansions")?;
        sure(g.setup.has_enough_corporations(), "the number of corporations")?;
        let seats = [g.setup.first, g.first, g.active, g.placer.unwrap_or(0)];
        sure(seats.iter().chain(&g.waiting_placers).all(|&seat| (seat as usize) < players), "a seat")?;
        sure(g.waiting_placers_count as usize <= PLAYERS, "who waits for a tile")?;
        sure([g.passed, g.done, g.researched].iter().all(|&seats| seats >> players == 0), "who has passed")?;
        sure((1..=100).contains(&g.generation), "the generation")?;
        let is_on_track = |what: usize| {
            let (level, what) = (g.levels[what], Parameter::ALL[what]);
            (Parameter::START[what as usize]..=g.board().max[what as usize]).contains(&level) && what.level_after(what.steps_to(level)) == level
        };
        sure((0..Parameter::COUNT).all(is_on_track), "the temperature, the oxygen or Venus")?;
        sure(g.steps_left(Parameter::Oceans) >= 0 && g.draft_round >= 1 && g.draft_round <= 10 && (1..=4).contains(&g.initial_draft), "oceans or drafts")?;

        sure(g.turmoil().is_none_or(|government| government.is_possible(g.setup.players)), "the government")?;

        // The board
        let all: Spaces = (1 << SPACES) - 1;
        let spaces = g.owned.iter().fold(g.tiles, |sum, owned| sum | owned);
        sure(
            (spaces | g.nomads | g.cathedrals.0) & !all == 0
                && g.cathedrals.1 >> OFF_MARS_CITIES == 0
                && g.nomads.count_ones() <= 1
                && (g.oceans | g.cities | g.greeneries) & !g.tiles == 0,
            "a space",
        )?;
        for i in 0..SPACES {
            let kind = g.tile[i];
            sure((g.tiles >> i & 1 == 1) == (kind != tile::NONE) && (kind == tile::NONE || kind < 64), "a tile")?;
            let card = g.tile_card[i];
            sure(card == Card::NONE || (card.0 as usize) < NUMBERS, "the card of a tile")?;
        }
        sure(g.off_mars.iter().flatten().all(|&owner| (owner as usize) < players), "a city off Mars")?;
        let there = g.goals();
        for (goals, count, most) in [(&g.milestones, g.milestones_count, there.milestones.len()), (&g.awards, g.awards_count, there.awards.len())] {
            sure(count <= GOALS && goals.iter().all(|&(which, by)| (which as usize) < most && (by as usize) < players), "a milestone or an award")?;
        }

        // Cards: each at most once
        let is_corporation = |card: Card| (card.0 as usize) < NUMBERS && card.is_corporation() && is_written(card);
        let mut seen = CardSet::EMPTY;
        let mut once = |card: Card| {
            let right = (card.0 as usize) < NUMBERS && !seen.has(card);
            if right {
                seen.add(card);
            }
            right
        };
        for seat in 0..PLAYERS {
            for zone in [Zone::Hand, Zone::Table, Zone::Drafted, Zone::Pack, Zone::Hosted, Zone::Drawn, Zone::Preludes] {
                sure(matches!(zone, Zone::Table | Zone::Hosted) || seat == p || g.len(zone, seat) == 0, "a hidden card is there")?;
                sure(seat < players || g.len(zone, seat) == 0, "cards of nobody")?;
                let mut count = 0;
                for card in g.cards(zone, seat) {
                    let fits = match zone {
                        Zone::Table => true,
                        Zone::Preludes => card.is_prelude(),
                        Zone::Pack => card.is_prelude() == g.drafts_preludes(),
                        Zone::Hand | Zone::Drafted | Zone::Hosted | Zone::Drawn => card.is_project(),
                    };
                    sure(fits && once(card), "a card twice or in a wrong place")?;
                    count += 1;
                }
                sure(count == g.len(zone, seat), "the number of cards")?;
            }
        }
        sure(g.deck_start == 0 && g.deck_end == 0 && g.discards_count as usize <= DECK, "the deck")?;
        sure(g.discard_pile().iter().all(|&card| once(card)), "a discarded card")?;
        let own_drawn = |reaction: &mut Reaction| drawn_in(reaction).map_or(CardSet::EMPTY, |drawn| drawn.iter().filter(|&card| card != Card::NONE).collect());
        let mut own = CardSet::EMPTY;
        for place in bits(g.questions_taken) {
            sure((place as usize) < QUESTIONS, "a question")?;
            own_drawn(&mut g.questions[place as usize].reaction.clone()).iter().for_each(|card| own.add(card));
        }
        sure(g.jobs_count as usize <= JOBS, "jobs")?;
        for job in &g.jobs[..g.jobs_count as usize] {
            sure((job.player as usize) < players, "the player of a job")?;
        }
        sure(own.iter().all(&mut once), "a card to choose from")?;
        sure(self.hidden.iter().all(|card| card.is_project() && once(card)), "a hidden card that is somewhere else")?;
        sure(self.hidden_preludes.iter().all(|card| card.is_prelude() && once(card)), "a hidden prelude that is somewhere else")?;
        let others = (0..players).filter(|&other| other != p);
        let packs = if g.drafts_preludes() { [0; PLAYERS] } else { self.packs };
        let held: usize = others.clone().map(|other| self.hands[other] as usize + self.drafted[other] as usize + packs[other] as usize).sum();
        let preludes: usize = others.map(|other| self.preludes[other] as usize + (self.packs[other] - packs[other]) as usize).sum();
        sure(preludes + self.prelude_deck as usize <= self.hidden_preludes.len(), "fewer hidden preludes than places for them")?;
        sure(self.corporation_deck as usize <= self.seat.corporations.len(), "the deck of corporations")?;
        let drawn: usize = (0..QUESTIONS + JOBS).map(|which| self.drawn(which)).sum();
        sure(held + drawn + self.deck as usize <= self.hidden.len(), "fewer hidden cards than places for them")?;

        // Players
        for seat in 0..players {
            let player = &g.players[seat];
            sure(player.stock.iter().all(|&count| (-50..=5000).contains(&count)), "a stock")?;
            sure(player.production[MONEY] >= -5 && player.production[1..].iter().all(|&count| count >= 0), "a production")?;
            // Turmoil takes a step of the rating in each generation, in a long game down to below 0
            sure(player.production.iter().all(|&count| count <= 1000) && (-100..=1000).contains(&player.rating), "a production or a rating")?;
            sure((1..=8).contains(&player.greenery_cost) && (1..=10).contains(&player.steel_value) && (1..=10).contains(&player.titanium_value), "a price")?;
            sure(player.actions <= 200 && player.events as usize <= DECK && player.tags.iter().all(|&count| count < 200), "actions or tags")?;
            let corporation = player.corporation;
            sure(corporation == Card::NONE || (corporation.0 as usize) < NUMBERS, "a corporation")?;
            let on_table: CardSet = g.table(seat).collect();
            sure(player.played == on_table, "the played cards of a player")?;
            sure(player.last_played == Card::NONE || (player.last_played.0 as usize) < NUMBERS, "the last card")?;
            let before_start = g.generation == 1 && (g.waiting[p] == Waiting::Start || g.phase == Phase::InitialDrafting);
            sure(if before_start { corporation == Card::NONE } else { is_corporation(corporation) }, "a corporation")?;
            sure(player.picked == Card::NONE || is_corporation(player.picked), "a corporation")?;
        }
        if g.players[p].corporation == Card::NONE {
            sure(g.corporations(p).iter().all(|&card| is_corporation(card)), "the corporations to choose from")?;
            sure(self.seat.corporations.iter().all(is_corporation), "the corporations of the game")?;
        }

        if let Some(colonies) = g.colonies() {
            sure(colonies.count as usize <= TILES, "the number of colony tiles")?;
            let mut there: Tiles = 0;
            for tile in colonies.tiles() {
                sure((tile.number as usize) < COLONIES.len() && there >> tile.number & 1 == 0, "a colony tile")?;
                there |= 1 << tile.number;
                sure(tile.count as usize <= Printed::MOST && (tile.count..=Printed::HIGHEST).contains(&tile.marker), "the marker of a colony tile")?;
                sure(tile.owners().iter().chain(&tile.visitor).all(|&owner| (owner as usize) < players), "a colony or a trade fleet of nobody")?;
            }
            sure(colonies.traders.iter().all(|trader| trader.fleets <= FLEETS && trader.used <= FLEETS && trader.discount <= 3), "trade fleets")?;
        }

        // Drafts: all packs have the same size
        let own = |zone: Zone| g.len(zone, p) as u8;
        let (pack, drafted, preludes) = (own(Zone::Pack), own(Zone::Drafted), own(Zone::Preludes));
        let picks = if g.drafts_preludes() { preludes } else { drafted };
        let most = match g.waiting[p] {
            Waiting::Draft if g.phase == Phase::InitialDrafting => 10,
            Waiting::Draft => 4,
            Waiting::Start => 10,
            _ => 0,
        };
        sure(pack as usize + picks as usize <= most, "drafted cards")?;
        for other in (0..players).filter(|&other| other != p) {
            sure(self.packs[other] == pack && self.drafted[other] == drafted, "packs of different sizes")?;
            let same = most == 0 || g.phase == Phase::Drafting || self.preludes[other] == preludes;
            sure(same, "different numbers of preludes")?;
        }

        // What is asked
        for seat in 0..PLAYERS {
            match g.waiting[seat] {
                Waiting::No => {}
                _ if seat >= players => return Err(Odd("a question to nobody")),
                Waiting::Question(place) => sure((place as usize) < QUESTIONS && g.questions_taken >> place & 1 == 1, "a question")?,
                Waiting::Draft | Waiting::DraftAgain => sure(is_draft(g.phase), "a draft")?,
                Waiting::Start => sure(g.phase == Phase::Research && g.generation == 1, "a start")?,
                Waiting::Prelude => sure(g.phase == Phase::Preludes && g.active as usize == seat && g.len(Zone::Preludes, seat) > 0, "a prelude")?,
                Waiting::Menu | Waiting::FirstAction => {
                    let phase = g.phase == Phase::Action || g.phase == Phase::Preludes && g.has_head_start(seat);
                    sure(phase && g.active as usize == seat, "a turn")?
                }
                Waiting::FinalGreenery => {}
            }
        }
        for other in (0..players).filter(|&other| other != p) {
            let fits = match g.waiting[p] {
                Waiting::Start => g.waiting[other] == Waiting::Start,
                Waiting::Draft | Waiting::DraftAgain => g.waiting[other] == Waiting::Draft,
                Waiting::Question(_) if g.phase == Phase::Research => matches!(g.waiting[other], Waiting::No | Waiting::Question(_)),
                // All owners of a colony tile choose at the same time
                Waiting::Question(_) if matches!(g.cont[other], Cont::Bonuses(_)) => matches!(g.waiting[other], Waiting::Question(_)),
                _ => g.waiting[other] == Waiting::No,
            };
            sure(fits, "what the others are asked")?;
        }
        sure(g.waiting[p] != Waiting::No, "nothing is asked")?;
        sure(is_draft(g.phase) == matches!(g.waiting[p], Waiting::Draft | Waiting::DraftAgain), "a draft")?;
        sure(g.phase != Phase::InitialDrafting || g.generation == 1 && g.setup.initial_draft, "the draft before the start")?;
        sure(!matches!(g.phase, Phase::Between | Phase::End), "a phase in which nothing is asked")?;
        sure(g.waiting[p] != Waiting::Draft || pack > 0, "an empty pack")
    }
}

/// Whether a question offers all cards of the player's hand.
pub(crate) fn is_about_the_hand(reaction: &Reaction) -> bool {
    matches!(reaction, Reaction::DiscardCards(_) | Reaction::Go(Step { card: MARS_UNIVERSITY | PUBLIC_PLANS, .. }))
}

/// The cards of a question that are only a number here.
fn hidden_in(drawn: &Drawn) -> usize {
    if drawn.iter().all(|card| card == Card::NONE) { drawn.len() } else { 0 }
}
