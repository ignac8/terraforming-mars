//! What a player can do and what an answer does.

use crate::cards::code;
use crate::colonies::{Fee, Trades};
use crate::def::*;
use crate::jobs::*;
use crate::rules::{Budget, GOALS};
use crate::state::*;
use crate::turmoil::SIDES;

/// What a player can do in a turn.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Menu {
    /// Bits by the place in `Setup::goals`. In a tournament game all that nobody has, whether or not the player can claim them.
    pub milestones: u8,
    /// Spaces for a greenery from plants.
    pub greenery: Spaces,
    pub heat: bool,
    pub actions: CardSet,
    pub cards: CardSet,
    pub trades: Trades,
    pub end_turn: bool,
    /// Not with an action that Head Start gives.
    pub pass: bool,
    /// Bits by the place in `Setup::goals`.
    pub awards: u8,
    /// Bits by the place in `Setup::projects`.
    pub projects: u8,
    /// Whether there is something to sell.
    pub sell: bool,
    /// Whether a delegate can be sent to any party.
    pub delegate: bool,
    /// Whether the policy of the ruling party can be used.
    pub policy: bool,
}

impl Menu {
    /// Whether there is nothing to do but to pass.
    pub fn is_empty(&self) -> bool {
        let goals = self.milestones | self.awards;
        goals | self.projects == 0
            && self.greenery == 0
            && !self.heat
            && !self.sell
            && !self.delegate
            && !self.policy
            && self.actions.is_empty()
            && self.cards.is_empty()
    }
}

impl Game {
    /// What the player whose turn it is can do.
    pub fn menu(&self, p: P) -> Menu {
        let player = &self.players[p];
        let set = |count: usize, test: &dyn Fn(u8) -> bool| (0..count as u8).filter(|&i| test(i)).fold(0, |sum, i| sum | 1 << i);
        let can_claim = self.milestones_count < GOALS && (self.setup.tournament || self.can_pay(p, self.milestone_cost(p)));
        let barred = &self.barred;
        let must_act = self.has_head_start(p);
        let mut menu = Menu {
            milestones: if can_claim { set(self.goals().milestones.len(), &|i| self.may_claim(p, i)) } else { 0 },
            greenery: if self.can_convert_plants(p) { self.spaces_for_greenery(p, Place::Greenery) } else { 0 },
            heat: self.can_convert_heat(p),
            actions: self.usable_actions(p),
            cards: self.playable_cards(p),
            trades: self.trades(p),
            end_turn: player.actions > 0 && !self.others_have_passed(p) && !must_act,
            pass: !must_act,
            awards: if self.awards_count < GOALS && self.can_pay(p, self.award_cost(p)) { set(self.goals().awards.len(), &|i| !self.is_funded(i)) } else { 0 },
            projects: self.usable_projects(p),
            sell: self.len(Zone::Hand, p) > 0 && !self.is_short(p),
            delegate: self.can_send_delegate(p),
            policy: self.can_use_policy(p),
        };
        if *barred != Barred::default() {
            barred.cards.iter().for_each(|card| menu.cards.remove(card));
            barred.actions.iter().for_each(|card| menu.actions.remove(card));
            menu.projects &= !barred.projects;
            menu.milestones &= !barred.milestones;
            menu.awards &= !barred.awards;
            menu.greenery *= !barred.greenery as Spaces;
            menu.heat &= !barred.heat;
            if barred.trade {
                menu.trades = Trades::default();
            }
        }
        menu
    }

    /// Whether the player has the plants for a greenery, and the M€ for the Reds.
    fn can_convert_plants(&self, p: P) -> bool {
        let player = &self.players[p];
        let reds = self.reds_cost(p, &Raises::one(Parameter::Oxygen));
        player.stock[PLANTS] >= player.greenery_cost as i16 && (reds == 0 || self.can_afford(p, &Budget { reds, ..Budget::default() }))
    }

    fn can_convert_heat(&self, p: P) -> bool {
        let mut reserved = [0; 6];
        reserved[HEAT] = 8;
        self.can_afford(p, &Budget { reds: self.reds_cost(p, &Raises::one(Parameter::Temperature)), reserved, ..Budget::default() })
    }

    fn may_claim(&self, p: P, milestone: u8) -> bool {
        !self.is_claimed(milestone) && (self.setup.tournament || self.reaches(p, self.goals().milestones[milestone as usize]))
    }

    /// One of the first actions of the player's corporations, by `pick` from how many are possible, or to pass if none is.
    ///
    /// Arcadian Communities needs a free area, and without one the game refuses its action. During Head Start nobody can pass.
    pub fn take_first_action(&self, p: P, pick: impl FnOnce(usize) -> usize) -> Answer {
        let is_possible = |&which: &u8| !matches!({ *self }.answer_or_break(p, &Answer::FirstAction(which)), Err(Refused::NoSpace));
        let possible: Vec<u8> = (0..self.first_actions(p).count() as u8).filter(is_possible).collect();
        match possible[..] {
            [] if self.has_head_start(p) => Answer::FirstAction(0),
            [] => Answer::Pass,
            _ => Answer::FirstAction(possible[pick(possible.len())]),
        }
    }

    /// The first player in the order of this generation who has to answer. Another pick in a draft isn't necessary.
    pub fn next_player(&self) -> Option<P> {
        self.in_order().find(|&p| !matches!(self.waiting[p], Waiting::No | Waiting::DraftAgain))
    }

    pub fn question(&self, p: P) -> Option<&Question> {
        match self.waiting[p] {
            Waiting::Question(place) => Some(&self.questions[place as usize]),
            _ => None,
        }
    }

    /// Answers for a player. After a refused answer the state is as before.
    pub fn answer(&mut self, p: P, answer: &Answer) -> Done {
        let before = *self;
        let result = self.answer_or_break(p, answer);
        if result.is_err() {
            *self = before;
        }
        result
    }

    /// As `answer`, but a refused answer leaves a broken state. For those who only give allowed answers.
    pub fn answer_or_break(&mut self, p: P, answer: &Answer) -> Done {
        let waiting = std::mem::replace(&mut self.waiting[p], Waiting::No);
        let cont = std::mem::replace(&mut self.cont[p], Cont::Nothing);
        match (waiting, answer) {
            (Waiting::Start, &Answer::Start { corporation, cards }) => {
                let dealt: CardSet = self.cards(Zone::Drafted, p).chain(self.cards(Zone::Preludes, p)).collect();
                allow(self.corporations(p).contains(&corporation) && cards.is_within(&dealt))?;
                self.chose_first_cards(p, corporation, &cards)?;
            }
            (Waiting::Draft | Waiting::DraftAgain, Answer::Cards(cards)) => {
                let card = cards.first().ok_or(Refused::NotAllowed)?;
                allow(cards.len() == 1 && self.holds(Zone::Pack, p, card))?;
                self.drafted(p, card, waiting == Waiting::DraftAgain)?;
            }
            (Waiting::Prelude, Answer::Cards(cards)) => {
                let card = cards.first().ok_or(Refused::NotAllowed)?;
                allow(cards.len() == 1 && self.holds(Zone::Preludes, p, card))?;
                self.play_prelude(p, card)?;
            }
            (Waiting::FirstAction, &Answer::FirstAction(which)) => {
                let corporation = self.first_actions(p).nth(which as usize).ok_or(Refused::NotAllowed)?;
                if self.def(corporation).first.is_some() {
                    self.execute(p, Part::of(corporation, Which::First))?;
                }
                if let Some(first) = code(corporation).first {
                    let question = first(self, p, corporation)?;
                    self.ask_if_any(p, question)?;
                }
                self.players[p].drop_first_action(corporation);
            }
            (Waiting::FirstAction | Waiting::Menu, Answer::Pass) => {
                allow(!self.has_head_start(p))?;
                self.passed |= 1 << p;
                self.players[p].last_played = Card::NONE;
            }
            (Waiting::Menu, _) => self.act(p, answer)?,
            (Waiting::FinalGreenery, &Answer::Space(space)) => {
                allow(has(self.spaces_for(p, Place::Greenery, None), space))?;
                self.add_greenery(p, space, true, false)?;
                self.add_stock(p, PLANTS, -(self.players[p].greenery_cost as i16));
                return self.go_on(Cont::FinalGreenery(p as u8));
            }
            (Waiting::FinalGreenery, Answer::NoGreenery) => {
                self.done |= 1 << p;
                let next = self.next_final_greenery();
                return self.go_on(next);
            }
            (Waiting::Question(place), _) => {
                let question = self.drop_question(place);
                let (reply, payment) = self.check(p, &question, answer)?;
                self.react(p, &question, &reply, &payment)?;
            }
            _ => return Err(Refused::NotAsked),
        }
        self.go_on(cont)
    }

    fn act(&mut self, p: P, answer: &Answer) -> Done {
        match *answer {
            Answer::Greenery(space) => {
                let cost = self.players[p].greenery_cost as i16;
                allow(self.can_convert_plants(p) && has(self.spaces_for_greenery(p, Place::Greenery), space))?;
                self.add_greenery(p, space, true, true)?;
                self.add_stock(p, PLANTS, -cost);
            }
            Answer::Heat => {
                allow(self.can_convert_heat(p))?;
                self.spend_heat(p, 8, Then::BonusTemperature)?;
            }
            Answer::Action(card) => {
                allow(card != Card::NONE && self.can_use(p, card))?;
                self.use_action(p, card)?;
            }
            Answer::Play(card, payment) => {
                let discounts = self.discounts(p);
                allow((self.holds(Zone::Hand, p, card) || self.holds(Zone::Hosted, p, card)) && self.can_play(p, card, &discounts))?;
                if !self.pays_for(p, card, &payment, &discounts) {
                    return Err(Refused::Payment);
                }
                self.pay_and_play(p, card, &payment)?;
            }
            Answer::Milestone(milestone) => {
                allow((milestone as usize) < self.goals().milestones.len() && self.milestones_count < GOALS && !self.is_claimed(milestone))?;
                let which = self.goals().milestones[milestone as usize];
                allow(self.reaches(p, which) && self.can_pay(p, self.milestone_cost(p)))?;
                self.defer(p, Act::Pay { amount: self.claim_cost(p, which) as u16, steel: false, titanium: false, then: Then::Milestone(milestone) })?;
            }
            Answer::Award(award) => {
                let cost = self.award_cost(p);
                allow((award as usize) < self.goals().awards.len() && self.awards_count < GOALS && !self.is_funded(award) && self.can_pay(p, cost))?;
                self.defer(p, Act::Pay { amount: cost as u16, steel: false, titanium: false, then: Then::Nothing })?;
                self.awards[self.awards_count as usize] = (award, p as u8);
                self.awards_count += 1;
            }
            Answer::Project(project, payment) => {
                let &(project, printed) = self.setup.projects().get(project as usize).ok_or(Refused::NotAllowed)?;
                allow(self.can_do_project(p, project, printed))?;
                if !self.is_enough(p, &payment, &self.project_budget(p, project, printed)) {
                    return Err(Refused::Payment);
                }
                self.pay(p, &payment)?;
                self.do_project(p, project)?;
            }
            Answer::Trade(fee, tile) => {
                let trades = self.trades(p);
                let &(kind, _) = Fee::ALL.get(fee as usize).ok_or(Refused::NotAllowed)?;
                allow(trades.fees >> fee & 1 == 1 && has(trades.tiles as Spaces, tile))?;
                self.pay_and_trade(p, kind, tile)?;
            }
            Answer::Sell(cards) => {
                let hand: CardSet = self.cards(Zone::Hand, p).collect();
                allow(!cards.is_empty() && cards.is_within(&hand) && !self.is_short(p))?;
                self.add_stock(p, MONEY, cards.len() as i16);
                self.discard_from_hand(p, |card| cards.has(card));
            }
            Answer::Policy => {
                allow(self.can_use_policy(p))?;
                self.use_policy(p)?;
            }
            Answer::Delegate(party) => {
                allow(self.can_send_delegate(p))?;
                self.send_from_menu(p, party)?;
            }
            Answer::EndTurn => {
                allow(self.players[p].actions > 0 && !self.others_have_passed(p) && !self.has_head_start(p))?;
                self.players[p].actions = 2;
            }
            _ => return Err(Refused::NotAllowed),
        }
        Ok(())
    }

    /// Checks an answer to a question and says what it means.
    fn check(&self, p: P, q: &Question, answer: &Answer) -> Result<(Reply, Payment), Refused> {
        let mut reply = Reply::NONE;
        let mut payment = Payment::default();
        match (q.ask, answer) {
            (Ask::Cards, Answer::Cards(cards)) => {
                allow(cards.is_within(&q.cards) && cards.len() >= q.least as usize && cards.len() <= q.most as usize)?;
                reply.cards = *cards;
                reply.card = cards.first().unwrap_or(Card::NONE);
            }
            (Ask::Space, &Answer::Space(space)) => {
                allow(q.places().any(|place| place == space))?;
                reply.space = space;
            }
            (Ask::Colony, &Answer::Colony(tile)) => {
                allow(has(q.spaces, tile))?;
                reply.space = tile;
            }
            (Ask::Heat, &Answer::Heats(paid)) => {
                allow(q.is_right_heat(paid))?;
                (reply.amount, reply.tag) = (paid[0], paid[1] as u8);
            }
            (Ask::Amount, &Answer::Amount(amount)) => {
                allow(amount >= q.least as u16 && amount <= q.most)?;
                reply.amount = amount;
            }
            (Ask::Player, &Answer::Player(player)) => {
                allow(has(q.players as Spaces, player))?;
                reply.player = player;
            }
            (Ask::Delegate, &Answer::Remove(party, side)) => {
                reply.tag = party as u8 * SIDES as u8 + side;
                allow((side as usize) < SIDES && has(q.spaces, reply.tag))?;
            }
            (Ask::Pay, Answer::Pay(paid)) => {
                if !self.is_enough(p, paid, &self.bill(q)) {
                    return Err(Refused::Payment);
                }
                payment = *paid;
            }
            (Ask::Options, &Answer::PaidOption(option, paid)) => {
                let choice = q.choices().get(option as usize).ok_or(Refused::NotAllowed)?;
                allow(choice.pick == Pick::Pay)?;
                if !self.is_enough(p, &paid, &self.bill(q)) {
                    return Err(Refused::Payment);
                }
                (reply.tag, payment) = (choice.tag, paid);
            }
            (Ask::Resources, &Answer::Units(units)) => {
                allow(units.iter().map(|&count| count as u16).sum::<u16>() == q.most)?;
                reply.units = units;
            }
            (Ask::Options, &Answer::Option(option, detail)) => {
                let choice = q.choices().get(option as usize).ok_or(Refused::NotAllowed)?;
                reply.tag = choice.tag;
                match choice.pick {
                    Pick::Nothing => {}
                    Pick::OnlyCardOf(_) => reply.card = q.cards_of(self, choice.pick).first().ok_or(Refused::Broken("no card for an option"))?,
                    Pick::Pay => return Err(Refused::NotAllowed),
                    Pick::Card | Pick::CardOf(_) | Pick::Hosted | Pick::NotHosted => {
                        reply.card = Card(detail);
                        allow(reply.card != Card::NONE && q.cards_of(self, choice.pick).has(reply.card))?;
                    }
                    Pick::Player => {
                        reply.player = u8::try_from(detail).unwrap_or(u8::MAX);
                        allow(has(q.players as Spaces, reply.player))?;
                    }
                    Pick::Space => {
                        reply.space = u8::try_from(detail).unwrap_or(u8::MAX);
                        allow(q.places().any(|place| place == reply.space))?;
                    }
                    Pick::Amount => {
                        reply.amount = detail;
                        allow(detail >= q.least as u16 && detail <= q.most)?;
                    }
                }
            }
            (Ask::Play, &Answer::Play(card, paid)) => {
                allow(q.cards.has(card))?;
                if !self.pays_for(p, card, &paid, &self.discounts(p)) {
                    return Err(Refused::Payment);
                }
                (reply.card, payment) = (card, paid);
            }
            (Ask::Project, &Answer::Project(place, paid)) => {
                let &(project, printed) = self.setup.projects().get(place as usize).ok_or(Refused::NotAllowed)?;
                allow(self.can_do_project(p, project, printed))?;
                if !self.is_enough(p, &paid, &self.project_budget(p, project, printed)) {
                    return Err(Refused::Payment);
                }
                (reply.tag, payment) = (place, paid);
            }
            _ => return Err(Refused::NotAllowed),
        }
        Ok((reply, payment))
    }
}

fn allow(allowed: bool) -> Done {
    if allowed { Ok(()) } else { Err(Refused::NotAllowed) }
}
