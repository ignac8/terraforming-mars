//! The course of a game: dealing, drafting, buying, turns, production, the end.

use std::ops::Range;

use crate::cards::code;
use crate::cards::promo::supercapacitors;
use crate::data::card::{PRESERVATION_PROGRAM, PRISTAR, SUITABLE_INFRASTRUCTURE, SUPERCAPACITORS, VITOR};
use crate::data::*;
use crate::def::*;
use crate::jobs::*;
use crate::preludes::PRELUDES_EACH;
use crate::rng::Rng;
use crate::rules::GOALS;
use crate::state::*;

impl Game {
    /// Shuffles and deals like the game does with the same random numbers. `banned` cards aren't in the decks.
    pub fn start(setup: Setup, rng: Rng, banned: &CardSet) -> Result<Game, Refused> {
        if !setup.has_enough_corporations() {
            return Err(Refused::Broken("not enough corporations"));
        }
        let is_there = |card: &Card| !banned.has(*card) && setup.has(*card);
        let mut g = Game::empty(setup, rng);
        for card in Card::projects().filter(is_there) {
            g.deck[g.deck_end as usize] = card;
            g.deck_end += 1;
        }
        let count = g.deck_end as usize;
        g.rng.shuffle(&mut g.deck[..count]);

        let mut corporations = [Card::NONE; PRINTED + TOURNAMENT];
        let mut left = 0;
        let of_tournament = Card::tournament_corporations().filter(|_| setup.tournament);
        for card in setup.printed_corporations().chain(of_tournament).filter(is_there) {
            corporations[left] = card;
            left += 1;
        }
        g.rng.shuffle(&mut corporations[..left]);
        g.shuffle_preludes(banned)?;
        for _ in 0..OTHER_SHUFFLED {
            g.rng.word();
        }
        if g.has_colonies() {
            g.deal_colonies()?;
        }
        g.start_turmoil()?;
        if setup.tournament {
            let mut pool = [Card::NONE; TOURNAMENT];
            pool.iter_mut().zip(Card::tournament_corporations()).for_each(|(place, card)| *place = card);
            g.rng.shuffle(&mut pool);
            g.offered[..Setup::TOURNAMENT_POOL].copy_from_slice(&pool[..Setup::TOURNAMENT_POOL]);
        }
        for p in g.in_order() {
            if !setup.tournament {
                for place in g.offered_to(p) {
                    left = left.checked_sub(1).ok_or(Refused::Broken("not enough corporations"))?;
                    g.offered[place] = corporations[left];
                }
            }
            if !setup.initial_draft {
                for _ in 0..10 {
                    let card = g.draw_top().ok_or(Refused::Broken("not enough cards"))?;
                    g.put(Zone::Drafted, p, card);
                }
            }
            g.deal_preludes(p);
        }
        if !setup.tournament {
            corporations[..left].iter().try_for_each(|&card| g.stack_corporation(card))?;
        }
        if setup.initial_draft {
            g.phase = Phase::InitialDrafting;
            g.start_draft()?;
        } else {
            g.choose_first_cards();
        }
        Ok(g)
    }

    /// The corporations that the player can choose from.
    pub fn corporations(&self, p: P) -> &[Card] {
        &self.offered[self.offered_to(p)]
    }

    /// The places in `offered` of the corporations that the player can choose from: own ones, or the same for all in a tournament.
    pub fn offered_to(&self, p: P) -> Range<usize> {
        let each = self.setup.corporations as usize;
        if self.setup.tournament { 0..Setup::TOURNAMENT_POOL } else { each * p..each * (p + 1) }
    }

    fn choose_first_cards(&mut self) {
        self.phase = Phase::Research;
        for p in self.seats() {
            self.waiting[p] = Waiting::Start;
            self.cont[p] = Cont::Nothing;
        }
    }

    pub(crate) fn chose_first_cards(&mut self, p: P, corporation: Card, cards: &CardSet) -> Done {
        let def = self.def(corporation);
        let bought = cards.iter().filter(|card| card.is_project()).count();
        if bought as i16 * def.card_price as i16 > def.start_money as i16 {
            return Err(Refused::NoMoney);
        }
        if self.setup.preludes > 0 && cards.len() - bought != PRELUDES_EACH {
            return Err(Refused::NotAllowed);
        }
        let mut at = self.cards(Zone::Drafted, p).next();
        while let Some(card) = at {
            self.take(Zone::Drafted, p, card);
            if cards.has(card) {
                self.put(Zone::Hand, p, card);
            } else {
                self.discard(card);
            }
            at = self.cards(Zone::Drafted, p).next();
        }
        if !self.setup.tournament {
            for place in self.offered_to(p).filter(|&place| self.offered[place] != corporation).collect::<Vec<_>>() {
                self.discard_corporation(self.offered[place])?;
            }
        }
        self.keep_preludes(p, cards)?;
        self.players[p].picked = corporation;
        if self.seats().all(|p| self.players[p].picked != Card::NONE) {
            for p in self.in_order() {
                self.play_corporation(p, self.players[p].picked)?;
            }
        }
        Ok(())
    }

    fn play_corporation(&mut self, p: P, card: Card) -> Done {
        self.start_effects(p, card)?;
        self.finish_research(p)
    }

    /// The corporation comes into play. What it asks waits.
    pub(crate) fn start_effects(&mut self, p: P, card: Card) -> Done {
        if !crate::cards::is_written(card) {
            return Err(Refused::NotWritten(card));
        }
        let def = self.def(card);
        let is_first = self.players[p].corporation == Card::NONE;
        self.wake_tiles(def.store);
        // Its own effects already see it on the table
        if is_first {
            self.players[p].corporation = card;
        } else {
            self.put(Zone::Table, p, card);
            self.on_card[card.0 as usize] = 0;
        }
        self.players[p].played.add(card);
        for (count, more) in self.players[p].tags.iter_mut().zip(def.tags) {
            *count += more;
        }
        // Merger comes when the cards in the hand are paid already
        let bought = if is_first { self.len(Zone::Hand, p) as i16 * def.card_price as i16 } else { 0 };
        self.add_stock(p, MONEY, def.start_money as i16);
        self.add_stock(p, MONEY, -bought);
        if def.behavior.is_some() {
            self.execute(p, Part::of(card, Which::Play))?;
        }
        if let Some(play) = code(card).play {
            let question = play(self, p, card)?;
            self.ask_if_any(p, question)?;
        }
        if def.first.is_some() || code(card).first.is_some() {
            let place = self.first_actions(p).count();
            *self.players[p].first_actions.get_mut(place).ok_or(Refused::Full)? = card;
        }
        self.tell_card_played(p, card)
    }

    // Drafts. All pick at the same time.

    pub(crate) fn passes_up(&self) -> bool {
        match self.phase {
            Phase::InitialDrafting => !self.setup.tournament && self.initial_draft != 2,
            _ => self.generation % 2 == 0,
        }
    }

    fn start_draft(&mut self) -> Done {
        if self.draft_round == 1 && self.drafts_preludes() {
            self.pack_preludes();
        } else if self.draft_round == 1 {
            let count = if self.phase == Phase::InitialDrafting {
                if self.setup.tournament { 10 } else { 5 }
            } else {
                // With a short deck everybody gets the same smaller number of cards
                let there = self.draw_pile().len() + self.discard_pile().len();
                let count = (there / self.count()).min(4);
                if count == 0 {
                    return self.start_research();
                }
                count
            };
            for p in self.seats() {
                for _ in 0..count {
                    if let Some(card) = self.draw_bottom() {
                        self.put(Zone::Pack, p, card);
                    }
                }
            }
        } else {
            self.pass_packs(self.passes_up());
        }
        for p in self.seats() {
            self.players[p].to_draft = true;
            self.waiting[p] = Waiting::Draft;
            self.cont[p] = Cont::Nothing;
        }
        Ok(())
    }

    pub(crate) fn drafted(&mut self, p: P, card: Card, again: bool) -> Done {
        let picks = self.picks();
        if again {
            let last = self.last_drafted(p).ok_or(Refused::Broken("nothing drafted"))?;
            self.take(picks, p, last);
            self.put(Zone::Pack, p, last);
        }
        self.take(Zone::Pack, p, card);
        self.put(picks, p, card);
        self.players[p].to_draft = false;
        if self.seats().any(|p| self.players[p].to_draft) {
            self.waiting[p] = Waiting::DraftAgain;
            return Ok(());
        }
        self.waiting = [Waiting::No; PLAYERS];
        if self.len(Zone::Pack, p) > 1 {
            self.draft_round += 1;
            return self.start_draft();
        }
        self.pass_packs(self.passes_up());
        for p in self.seats() {
            let last = self.cards(Zone::Pack, p).next();
            if let Some(card) = last {
                self.clear(Zone::Pack, p);
                self.put(picks, p, card);
            }
        }
        if self.phase != Phase::InitialDrafting {
            return self.start_research();
        }
        self.initial_draft += 1;
        if picks == Zone::Preludes {
            self.choose_first_cards();
            return Ok(());
        }
        self.draft_round = 1;
        if self.setup.tournament {
            self.initial_draft = 3;
        }
        if self.initial_draft == 2 || self.drafts_preludes() && self.setup.prelude_draft {
            return self.start_draft();
        }
        self.choose_first_cards();
        Ok(())
    }

    /// The last picked card.
    pub fn last_drafted(&self, p: P) -> Option<Card> {
        self.cards(self.picks(), p).last()
    }

    // Buying

    fn start_research(&mut self) -> Done {
        self.phase = Phase::Research;
        self.researched = 0;
        for p in self.seats() {
            if !self.setup.draft {
                for _ in 0..4 {
                    if let Some(card) = self.draw_bottom() {
                        self.put(Zone::Drafted, p, card);
                    }
                }
            }
            let drawn = Drawn::of(self.cards(Zone::Drafted, p))?;
            self.clear(Zone::Drafted, p);
            let question = self.choose(p, drawn, 0, true, Reaction::Research(drawn));
            let place = self.keep_question(question)?;
            self.waiting[p] = Waiting::Question(place);
            self.cont[p] = Cont::Nothing;
        }
        Ok(())
    }

    /// The player has bought cards, or played the corporation. Only one at a time places tiles that came with it.
    pub(crate) fn finish_research(&mut self, p: P) -> Done {
        let places = |job: &Job| {
            job.player as P == p && matches!(job.act, Act::Ocean { .. } | Act::City { .. } | Act::Greenery { .. } | Act::Tile { .. } | Act::Tiles { .. })
        };
        if self.jobs[..self.jobs_count as usize].iter().any(places) {
            if self.placer.is_some() {
                self.waiting_placers[self.waiting_placers_count as usize] = p as u8;
                self.waiting_placers_count += 1;
                return Ok(());
            }
            self.placer = Some(p as u8);
        }
        self.go_on(Cont::PartDone(p as u8))
    }

    // Turns

    /// Does all jobs and then goes on, until somebody has to answer or the game is over.
    pub(crate) fn go_on(&mut self, mut cont: Cont) -> Done {
        loop {
            let only = match cont {
                Cont::Nothing => return Ok(()),
                // Other jobs wait until all owners have their bonuses
                Cont::Bonuses(player) => {
                    cont = self.go_on_with_bonuses(player)?;
                    continue;
                }
                Cont::PartDone(p) => Some(p),
                _ => None,
            };
            while let Some(job) = self.next_job(only) {
                let p = job.player as P;
                if let Act::OwnersBonus { tile } = job.act {
                    if self.start_bonuses(tile, cont)? {
                        return Ok(());
                    }
                    continue;
                }
                if let Some(question) = self.run(p, job.act)? {
                    if self.waiting[p] != Waiting::No {
                        return Err(Refused::Broken("two questions for one player"));
                    }
                    self.waiting[p] = Waiting::Question(self.keep_question(question)?);
                    self.cont[p] = cont;
                    return Ok(());
                }
            }
            cont = self.step(cont)?;
        }
    }

    fn step(&mut self, cont: Cont) -> Result<Cont, Refused> {
        match cont {
            // The bonuses of owners are never the step after all jobs: see `go_on`
            Cont::Nothing | Cont::Bonuses(_) => {}
            Cont::ActionDone(p, head_start) => return Ok(self.finish_action(p, head_start)),
            Cont::FirstActionDone(p, head_start) => {
                // The first actions of all corporations together are one action. Who passes instead of one still has it.
                return Ok(if self.first_actions(p as P).next().is_some() { Cont::TakeAction(p) } else { self.finish_action(p, head_start) });
            }
            Cont::TakeAction(seat) => {
                let p = seat as P;
                let head_start = self.has_head_start(p);
                if !head_start {
                    if HAS_EXPANSIONS && self.len(Zone::Preludes, p) > 0 {
                        self.phase = Phase::Preludes;
                        self.waiting[p] = Waiting::Prelude;
                        self.cont[p] = Cont::PreludeDone(seat);
                        return Ok(Cont::Nothing);
                    }
                    self.phase = Phase::Action;
                    if self.passed >> p & 1 == 1 || !self.others_have_passed(p) && self.players[p].actions >= 2 {
                        self.players[p].actions = 0;
                        return Ok(Cont::TurnDone);
                    }
                }
                // With fewer awards than that the game would ask for one without any left, but it deals at least five
                if self.awards_count == GOALS.min(self.goals().awards.len() as u8) {
                    self.players[p].drop_first_action(VITOR);
                }
                if self.first_actions(p).next().is_some() {
                    self.waiting[p] = Waiting::FirstAction;
                    self.cont[p] = Cont::FirstActionDone(seat, head_start);
                } else if head_start && self.menu(p).is_empty() {
                    return Ok(self.use_head_start(seat));
                } else {
                    self.waiting[p] = Waiting::Menu;
                    self.cont[p] = Cont::ActionDone(seat, head_start);
                }
            }
            Cont::PreludeDone(p) => {
                self.count_action(p as P);
                return Ok(if self.is_done_with_preludes(p as P) { Cont::TurnDone } else { Cont::TakeAction(p) });
            }
            Cont::TurnDone => {
                if self.passed.count_ones() as usize == self.count() {
                    return self.produce();
                }
                self.active = self.after(self.active as P) as u8;
                if self.passed >> self.active & 1 == 1 {
                    return Ok(Cont::TurnDone);
                }
                return Ok(self.start_turn(self.active));
            }
            Cont::Between(at) => {
                let step = BETWEEN[at as usize];
                match step {
                    Between::FinalGreeneries if self.is_terraformed() => return Ok(self.next_final_greenery()),
                    Between::FinalGreeneries => {
                        self.return_fleets();
                        self.phase = Phase::Solar;
                    }
                    Between::WorldGovernment if self.setup.world_government => {
                        self.ask_world_government()?;
                        return Ok(Cont::Nothing);
                    }
                    Between::WorldGovernment => {}
                    Between::Colonies => self.tidy_colonies(),
                    Between::GlobalEvent => self.turmoil_phase()?,
                    Between::NewGovernment => self.new_government()?,
                    Between::EndOfTurmoil => self.end_turmoil_phase(),
                    Between::NextGeneration => {
                        self.start_generation()?;
                        return Ok(Cont::Nothing);
                    }
                }
                return Ok(step.done());
            }
            Cont::PartDone(p) => {
                if self.placer == Some(p) {
                    self.placer = None;
                    if self.waiting_placers_count > 0 {
                        let next = self.waiting_placers[0];
                        self.waiting_placers.rotate_left(1);
                        self.waiting_placers_count -= 1;
                        self.finish_research(next as P)?;
                    }
                }
                self.researched |= 1 << p;
                if self.researched.count_ones() as usize == self.count() {
                    self.researched = 0;
                    return Ok(self.all_are_done());
                }
            }
            Cont::FinalGreenery(p) => {
                if self.can_place_final_greenery(p as P) {
                    self.waiting[p as usize] = Waiting::FinalGreenery;
                    self.cont[p as usize] = Cont::Nothing;
                } else {
                    self.done |= 1 << p;
                    return Ok(self.next_final_greenery());
                }
            }
        }
        Ok(Cont::Nothing)
    }

    /// How the game goes on after a part that everybody did at the same time. So far that is only buying cards.
    fn all_are_done(&mut self) -> Cont {
        self.phase = Phase::Action;
        self.passed = 0;
        self.start_turn(self.first)
    }

    /// Asks the first player of the generation that has just ended.
    pub(crate) fn ask_world_government(&mut self) -> Done {
        let p = self.first as P;
        let question = self.world_government(p, Reaction::WorldGovernment);
        self.waiting[p] = Waiting::Question(self.keep_question(question)?);
        self.cont[p] = Between::WorldGovernment.done();
        Ok(())
    }

    fn start_generation(&mut self) -> Done {
        self.phase = Phase::Between;
        self.generation += 1;
        self.first = self.after(self.first as P) as u8;
        for player in &mut self.players {
            (player.raised_rating, player.raised_in_action) = (false, false);
            player.loses_step |= HAS_EXPANSIONS && player.played.has(PRESERVATION_PROGRAM);
        }
        if self.setup.draft {
            self.phase = Phase::Drafting;
            self.draft_round = 1;
            self.start_draft()
        } else {
            self.start_research()
        }
    }

    /// Counts the action that the player has just taken.
    fn count_action(&mut self, p: P) {
        self.players[p].actions += 1;
        self.action_is_over();
    }

    /// What cards remember only during one action is over.
    fn action_is_over(&mut self) {
        if HAS_EXPANSIONS {
            self.on_card[SUITABLE_INFRASTRUCTURE.0 as usize] = 0;
        }
    }

    /// `head_start`: the action was one that Head Start gives, which doesn't count for the turn.
    fn finish_action(&mut self, p: u8, head_start: bool) -> Cont {
        if head_start {
            self.action_is_over();
            return self.use_head_start(p);
        }
        self.count_action(p as P);
        Cont::TakeAction(p)
    }

    fn start_turn(&mut self, p: u8) -> Cont {
        self.active = p;
        self.players[p as usize].actions = 0;
        Cont::TakeAction(p)
    }

    pub fn others_have_passed(&self, p: P) -> bool {
        self.passed.count_ones() as usize == self.count() - 1 && self.passed >> p & 1 == 0
    }

    fn produce(&mut self) -> Result<Cont, Refused> {
        self.phase = Phase::Production;
        self.passed = 0;
        self.governments.iter_mut().for_each(|government| government.policy_used = 0);
        self.plants_removed = false;
        for p in self.seats() {
            self.players[p].used = CardSet::EMPTY;
            self.players[p].attackers = 0;
            let energy = self.players[p].stock[ENERGY];
            if energy > 0 && self.has(p, SUPERCAPACITORS) {
                self.ask_later(p, Priority::Default, supercapacitors(energy))?;
            } else {
                self.finish_production(p, energy)?;
            }
        }
        Ok(Cont::Between(0))
    }

    /// The player gets heat for this much energy, then all that they produce.
    pub(crate) fn finish_production(&mut self, p: P, energy: i16) -> Done {
        let player = &mut self.players[p];
        player.stock[ENERGY] -= energy;
        // Saturating: from an impossible table a play-out can go on until nothing more fits in
        player.stock[HEAT] = player.stock[HEAT].saturating_add(energy);
        for unit in 0..6 {
            player.stock[unit] = player.stock[unit].saturating_add(player.production[unit]);
        }
        // A negative income takes only the M€ that are there
        player.stock[MONEY] = player.stock[MONEY].saturating_add(player.rating).max(0);
        if self.turmoil().is_some() && !self.players[p].raised_rating && self.has(p, PRISTAR) {
            self.add_stock(p, MONEY, 6);
            self.add_to_card(p, PRISTAR, 1)?;
        }
        Ok(())
    }

    // The end

    fn can_place_final_greenery(&self, p: P) -> bool {
        let player = &self.players[p];
        self.done >> p & 1 == 0 && player.stock[PLANTS] >= player.greenery_cost as i16 && self.spaces_for(p, Place::Greenery, None) != 0
    }

    pub(crate) fn next_final_greenery(&mut self) -> Cont {
        for p in self.in_order() {
            if self.can_place_final_greenery(p) {
                self.active = p as u8;
                return Cont::FinalGreenery(p as u8);
            }
            self.done |= 1 << p;
        }
        self.phase = Phase::End;
        Cont::Nothing
    }

    pub fn is_over(&self) -> bool {
        self.phase == Phase::End
    }
}
