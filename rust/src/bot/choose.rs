//! The bot's answer to a question.
//!
//! It weighs every option from the table as it is. No move is played out.

use std::cell::{Cell, OnceCell};
use std::cmp::Ordering;
use std::rc::Rc;

use super::colonies;
use super::handover::Handover;
use super::learned::Mind;
use super::math::exp;
use super::notes::Notes;
use super::preludes::{best_merger, best_preludes, option_of_prelude, prelude_worth_buying};
use super::view::{Powers, Prices, TileKind, View};
use super::worth::{IN_DRAFT, Only, PARTS, is_tournament};
use super::{promo, venus};
use crate::colonies::Fee;
use crate::data::card::*;
use crate::def::*;
use crate::events::RAIN_MONEY;
use crate::jobs::*;
use crate::preludes::PRELUDES_EACH;
use crate::random::simple_payment;
use crate::rules::{Budget, GOALS};
use crate::state::*;
use crate::turmoil::{DELEGATE_COST, POLICY_COST, SIDES};

/// Hired Raiders and Sabotage word an option as the victim times this plus the resource.
const UNITS: usize = 6;

/// Why the bot has no answer.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum NoAnswer {
    NotAsked,
    /// A question or an option of this card that nobody has written a rule for.
    NoRule(Card),
    /// A question without anything to choose from.
    Nothing,
}

type Answered = Result<Answer, NoAnswer>;

/// Something to do in a turn, and what the bot thinks of it.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Idea {
    pub answer: Answer,
    /// The card that it uses, for `Bot::used`.
    pub card: Card,
    /// Against others of the same kind: as `Bot` compares them if `wanted`, otherwise what is missing, in M€.
    pub score: f64,
    /// Whether the bot would do it if there was nothing better.
    pub wanted: bool,
}

/// The bots of one game. Another game needs a new one, and so does a copy of the game: see `for_a_copy`.
pub struct Bot<'a> {
    pub mind: &'a Mind,
    /// Seats that bots play, as bits: they don't take each other's corporations.
    pub seats: u8,
    /// The card that each player used last: the options that follow are about it.
    last: [Card; PLAYERS],
    powers: Rc<Powers>,
    before: Option<Rc<Before>>,
    /// In play-outs the seat that thinks. The others hit who makes most, as they always did.
    pub thinks: Option<P>,
    /// Notes for the next question: of each seat in a draft, the same without its hand, and one for all other questions.
    own: [Option<Box<Notes>>; PLAYERS],
    blind: [Option<Box<Notes>>; PLAYERS],
    spare: Option<Box<Notes>>,
    /// Everything that the bot could do in the last turn that it was asked about, if somebody wants to think about it.
    pub ideas: Option<Vec<Idea>>,
}

/// The best option so far.
struct Best<'a> {
    /// Milestones in danger, see `Weights::finish`: the deed that reaches one goes first.
    in_danger: u8,
    g: &'a Game,
    p: P,
    /// Only what is better than this counts at all.
    least: f64,
    score: f64,
    answer: Option<Answer>,
    card: Card,
}

impl Best<'_> {
    /// `score`, and what the deed that reaches a milestone in danger has more.
    fn with_danger(&self, score: f64, answer: &Answer) -> f64 {
        let is_first =
            self.in_danger != 0 && score > self.least && !matches!(answer, Answer::Milestone(_)) && reaches_one(self.g, self.p, self.in_danger, answer);
        score + if is_first { 500.0 } else { 0.0 }
    }

    fn offer(&mut self, score: f64, answer: Answer, card: Card) {
        let score = self.with_danger(score, &answer);
        if score > self.score {
            (self.score, self.answer, self.card) = (score, Some(answer), card);
        }
    }
}

/// Whether the player reaches one of these milestones with this answer and can pay for the claim then. A tile goes to the first allowed space.
fn reaches_one(g: &Game, p: P, milestones: u8, answer: &Answer) -> bool {
    let mut copy = *g;
    let mut done = copy.answer_or_break(p, answer).is_ok();
    for _ in 0..4 {
        match copy.question(p) {
            Some(question) if done && question.ask == Ask::Space && question.spaces != 0 => {
                done = copy.answer_or_break(p, &Answer::Space(question.spaces.trailing_zeros() as u8)).is_ok();
            }
            _ => break,
        }
    }
    let is_claimable = |milestone: Milestone| copy.can_pay(p, copy.claim_cost(p, milestone)) && copy.reaches(p, milestone);
    done && bits(milestones).any(|i| is_claimable(copy.goals().milestones[i as usize]))
}

/// How good it is to do something now: what it brings after its price, and what waiting for a generation would lose, both
/// against the size of the bill, because money is what runs out.
fn rate(view: &View, now: f64, later: f64, bill: f64) -> f64 {
    let w = view.w;
    if now - bill <= 0.0 {
        return -1.0;
    }
    let kept = view.keep(view.remaining, (view.remaining - 1.0).max(0.0)) * (1.0 - view.last);
    if w.wait * kept * (later - bill) > now - bill {
        return -1.0; // better in the next generation, with its bill
    }
    let loss = now - kept * later;
    (w.net * (now - w.dear_play * bill) + w.urgent * loss.max(0.0)) / view.powers.bills.get(w.density_base + bill, |bill| bill.powf(w.density))
}

/// What a payment costs the player, in M€.
pub(super) fn price_of(payment: &Payment, p: &Prices) -> f64 {
    payment[source::MONEY] as f64 * p.stock[MONEY]
        + payment[source::STEEL] as f64 * p.stock[STEEL]
        + payment[source::TITANIUM] as f64 * p.stock[TITANIUM]
        + payment[source::HEAT] as f64 * p.stock[HEAT]
        + if HAS_EXPANSIONS { (payment[source::MICROBES] + payment[source::SCIENCE]) as f64 * p.stock[MONEY] } else { 0.0 }
}

/// What a payment costs with what it does for awards.
pub(super) fn full_price(view: &View, payment: &Payment) -> f64 {
    let price = price_of(payment, view.now());
    if view.w.stock_goal == 0.0 || payment[source::STEEL] + payment[source::TITANIUM] + payment[source::HEAT] == 0 {
        return price;
    }
    let change = [0, -(payment[source::STEEL] as i16), -(payment[source::TITANIUM] as i16), 0, 0, -(payment[source::HEAT] as i16)];
    price - view.w.stock_goal * view.goals().stock(view, change)
}

/// How much it helps to hurt this opponent: the one in front more, see `Weights::lead`.
pub(super) fn rival(view: &View, other: P) -> f64 {
    let player = &view.g.players[other];
    let income = (player.rating + player.production[MONEY]) as f64 + 2.0 * player.production[TITANIUM] as f64 + 1.5 * player.production[PLANTS] as f64;
    if view.lead == 0.0 { income } else { view.g.points(other) as f64 + view.remaining * income / view.lead }
}

/// What that adds to the worth of an attack.
pub(super) fn in_front(view: &View, other: P) -> f64 {
    let more = if view.lead == 0.0 { 1.0 } else { 1.0 + view.w.lead_more };
    0.01 * more * rival(view, other)
}

/// The metal (steel, titanium) that the player needs for the lead in a funded award, in what is probably the last generation.
fn metal_for_awards(view: &View) -> [i16; 2] {
    let (g, me) = (view.g, view.me());
    let mut keep = [0, 0];
    if view.left[0] + view.left[1] + view.left[2] > (g.count() as f64 + 1.0).max(3.0) {
        return keep;
    }
    for &(award, _) in &g.awards[..g.awards_count as usize] {
        let award = g.goals().awards[award as usize];
        if !matches!(award, Award::Miner | Award::Industrialist) {
            continue;
        }
        let own = g.award_score(view.p, award);
        let best = g.others(view.p).map(|other| g.award_score(other, award)).max().unwrap_or(0).max(0);
        if own < best {
            continue;
        }
        let steel = me.stock[STEEL];
        let titanium = if award == Award::Miner { me.stock[TITANIUM] } else { 0 };
        let kept = (steel + titanium - (own - best - 1).max(0)).max(0);
        // Titanium pays more, so it goes first
        keep[0] = keep[0].max(steel.min(kept));
        keep[1] = keep[1].max(kept - steel.min(kept));
    }
    keep
}

/// Pays with titanium and steel where that is allowed, then with M€ and heat, and only then with metal that an award needs. If
/// that leaves a rest, one more unit of metal covers it.
pub(super) fn pay_for(view: &View, budget: &Budget) -> Payment {
    let me = view.me();
    let (steel, titanium) = (budget.takes(source::STEEL), budget.takes(source::TITANIUM));
    let metals = [(TITANIUM, titanium, me.titanium_value as i16), (STEEL, steel, me.steel_value as i16)];
    let metals = metals.iter().filter(|metal| metal.1);
    let keep = if titanium || steel { metal_for_awards(view) } else { [0, 0] };
    let mut paid = [0i16; 6];
    let mut rest = budget.cost;
    let mut payment = from_cards(view, budget, &mut rest);
    let mut spend = |paid: &mut [i16; 6], unit: usize, available: i16, value: i16| {
        let count = (available - paid[unit]).min(rest.div_euclid(value));
        if count > 0 {
            paid[unit] += count;
            rest -= count * value;
        }
    };
    for &(unit, _, value) in metals.clone() {
        spend(&mut paid, unit, me.stock[unit] - keep[unit - 1], value);
    }
    spend(&mut paid, MONEY, me.stock[MONEY], 1);
    if me.heat_is_money {
        spend(&mut paid, HEAT, view.g.available_heat(view.p), 1);
    }
    for &(unit, _, value) in metals.clone() {
        spend(&mut paid, unit, me.stock[unit], value);
    }
    if rest > 0
        && let Some(&(unit, ..)) = metals.clone().find(|&&(unit, ..)| me.stock[unit] > paid[unit])
    {
        paid[unit] += 1;
        rest = 0;
    }
    source::UNITS.into_iter().enumerate().for_each(|(source, unit)| payment[source] = paid[unit] as u16);
    with_the_last(view, budget, payment, rest)
}

/// What resources on cards pay without giving too much, and takes it off the price.
fn from_cards(view: &View, budget: &Budget, rest: &mut i16) -> Payment {
    let mut payment = Payment::default();
    if budget.takes_more() {
        for (source, card, value) in source::on_cards().filter(|&(source, ..)| budget.takes(source)) {
            let count = (view.g.stored_to_pay(view.p, card, budget) as i16).min(*rest / value).max(0);
            *rest -= count * value;
            payment[source] = count as u16;
        }
    }
    payment
}

/// Pays the `rest` with resources on cards and plants, even if that is a little more.
fn with_the_last(view: &View, budget: &Budget, mut payment: Payment, mut rest: i16) -> Payment {
    if !budget.takes_more() {
        return payment;
    }
    for (source, card, value) in source::on_cards().filter(|&(source, ..)| budget.takes(source)) {
        if rest > 0 {
            let more = (rest as u16).div_ceil(value as u16).min(view.g.stored_to_pay(view.p, card, budget) as u16 - payment[source]);
            payment[source] += more;
            rest -= value * more as i16;
        }
    }
    if budget.takes(source::PLANTS) && rest > 0 {
        payment[source::PLANTS] = (rest as u16).div_ceil(source::PLANT_VALUE as u16);
    }
    payment
}

/// The same for a card. If that leaves too few M€ for the space of its tile, metal pays as much as it can.
pub(super) fn pay_for_card(view: &View, card: Card) -> Payment {
    let (g, p, me) = (view.g, view.p, view.me());
    let budget = g.budget(p, card, view.discounts());
    let paid = pay_for(view, &budget);
    if g.pays_for(p, card, &paid, view.discounts()) {
        return paid;
    }
    let mut rest = budget.cost;
    let mut payment = from_cards(view, &budget, &mut rest);
    let mut metal = |allowed: bool, unit: usize, value: u8| {
        let count = if allowed { (rest.max(0) as u16).div_ceil(value as u16).min(me.stock[unit].max(0) as u16) } else { 0 };
        rest -= count as i16 * value as i16;
        count
    };
    payment[source::TITANIUM] = metal(budget.takes(source::TITANIUM), TITANIUM, me.titanium_value);
    payment[source::STEEL] = metal(budget.takes(source::STEEL), STEEL, me.steel_value);
    let money = rest.clamp(0, me.stock[MONEY].max(0)) as u16;
    let heat = if me.heat_is_money { (rest - money as i16).max(0) as u16 } else { 0 };
    (payment[source::MONEY], payment[source::HEAT]) = (money, heat);
    with_the_last(view, &budget, payment, rest - (money + heat) as i16)
}

/// The highest `most` of these, in their order where they are equal.
pub(super) fn best_of(mut cards: Vec<(Card, f64)>, most: usize) -> Vec<(Card, f64)> {
    // Not `total_cmp`: 0 and -0 are equal here
    cards.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(Ordering::Equal));
    cards.truncate(most);
    cards
}

pub(super) fn set(cards: &[(Card, f64)]) -> CardSet {
    cards.iter().map(|&(card, _)| card).collect()
}

impl<'a> Bot<'a> {
    pub fn new(mind: &'a Mind, seats: u8) -> Bot<'a> {
        Bot::with_powers(mind, seats, Rc::new(Powers::new(mind)))
    }

    fn with_powers(mind: &'a Mind, seats: u8, powers: Rc<Powers>) -> Bot<'a> {
        Bot {
            mind,
            seats,
            last: [Card::NONE; PLAYERS],
            powers,
            before: None,
            thinks: None,
            own: Default::default(),
            blind: Default::default(),
            spare: None,
            ideas: None,
        }
    }

    /// The same bot for a copy of the game. It knows which cards were used last, but starts without
    /// notes: they are about another table.
    pub fn for_a_copy(&self) -> Bot<'a> {
        let bot = Bot::with_powers(self.mind, self.seats, self.powers.clone());
        Bot { last: self.last, thinks: self.thinks, before: self.before.clone(), ..bot }
    }

    /// Tells which card a player really used, if the answer wasn't this bot's. `Card::NONE`: a standard project.
    pub fn used(&mut self, p: P, card: Card) {
        self.last[p] = card;
    }

    fn idea(&mut self, answer: Answer, card: Card, score: f64, wanted: bool) {
        if let Some(ideas) = &mut self.ideas {
            ideas.push(Idea { answer, card, score, wanted });
        }
    }

    /// What the bot answers. The state stays as it is.
    pub fn answer(&mut self, g: &Game, p: P) -> Answered {
        let powers = self.powers.clone();
        // Over a draft and the purchases after it the table stays as it is
        let drafting = matches!(g.phase, Phase::Drafting | Phase::Research) && g.waiting[p] != Waiting::Menu;
        let place = if drafting { &mut self.own[p] } else { &mut self.spare };
        let mut notes = place.take().unwrap_or_else(Notes::new);
        if drafting {
            notes.go_on(g, p, false)
        } else {
            notes.start(g, p, false)
        }
        let mut view = View::with(g, p, self.mind, &powers, notes);
        if self.thinks.is_some_and(|thinks| thinks != p) {
            view.lead = 0.0;
        }
        let answer = self.answer_with(&view);
        *(if drafting { &mut self.own[p] } else { &mut self.spare }) = Some(view.notes);
        answer
    }

    fn answer_with(&mut self, view: &View) -> Answered {
        let (g, p) = (view.g, view.p);
        match g.waiting[p] {
            Waiting::No => Err(NoAnswer::NotAsked),
            Waiting::Start => self.first_cards(view),
            Waiting::Draft | Waiting::DraftAgain => {
                let pack = g.cards(Zone::Pack, p).collect();
                if g.phase == Phase::InitialDrafting {
                    return self.first_draft(view, pack);
                }
                if (view.w.deny != 0.0 || view.w.deny_other != 0.0) && pack.len() > 1 {
                    return self.pick_and_pass(view, pack);
                }
                let more = |card: Card| view.mind.more_in_draft(card, view.remaining);
                let found = self.best(&pack, 1, |card| or_closest(view, card, view.potential(card)) + more(card));
                Ok(Answer::Cards(set(&found)))
            }
            Waiting::Prelude => {
                let preludes: Vec<Card> = g.cards(Zone::Preludes, p).collect();
                Ok(Answer::Cards(best_preludes(view, preludes, 1)))
            }
            Waiting::FirstAction => Ok(g.take_first_action(p, |_| 0)),
            Waiting::Menu => Ok(self.action(view)),
            Waiting::FinalGreenery => {
                let (space, worth) = view.choose(g.spaces_for(p, Place::Greenery, None), TileKind::Greenery).ok_or(NoAnswer::Nothing)?;
                Ok(if 0.0 > worth + view.now().vp { Answer::NoGreenery } else { Answer::Space(space) })
            }
            Waiting::Question(place) => self.question(view, &g.questions[place as usize]),
        }
    }

    /// What it would be worth to the player to have each of these cards.
    pub fn worths(&self, g: &Game, p: P, cards: &CardSet) -> Vec<(Card, f64)> {
        let view = View::new(g, p, self.mind, &self.powers);
        cards.iter().map(|card| (card, view.potential(card))).collect()
    }

    /// What the card of this answer is worth to the player, in M€: its price and `View::parts_of_gain`. Only for a card to play and a card picked
    /// in a draft, for which it is what the card brings when it can be played. Only to tell people.
    pub fn worth_of_card(&self, g: &Game, p: P, answer: &Answer) -> Option<(Card, f64, [f64; PARTS.len()])> {
        let view = View::new(g, p, self.mind, &self.powers);
        match *answer {
            Answer::Play(card, payment) => Some((card, price_of(&payment, view.now()), view.parts_of_gain(card, 0.0))),
            Answer::Cards(cards) if matches!(g.waiting[p], Waiting::Draft | Waiting::DraftAgain) => {
                let card = cards.first()?;
                let mut parts = view.parts_of_gain(card, view.delay(card)?);
                if g.phase != Phase::InitialDrafting {
                    parts[IN_DRAFT] = view.mind.more_in_draft(card, view.remaining);
                }
                Some((card, g.card_cost(p, card) as f64, parts))
            }
            _ => None,
        }
    }

    /// What is known about cards before the game.
    fn before(&mut self, g: &Game) -> Rc<Before> {
        match &self.before {
            Some(before) if before.counts == Before::counts(g) => before.clone(),
            _ => self.before.insert(Rc::new(Before::new(g))).clone(),
        }
    }

    /// What it is worth to start with a corporation and the best of the drafted cards for it.
    fn weigh_corporation(&mut self, view: &View, before: &Before, corporation: Card) -> (f64, CardSet) {
        let (g, w) = (view.g, view.w);
        let def = g.def(corporation);
        let price = def.card_price as f64;
        let worth = with(view, before, corporation, |worth_of| {
            let cards = g.cards(Zone::Drafted, view.p).map(|card| (card, worth_of(card) - w.dear_buy * price - w.buy_margin));
            cards.filter(|one| one.1 > 0.0).collect()
        });
        // This one has to discard 3 cards at the start, but only if there are any
        let unmi = corporation == UNITED_NATIONS_MARS_INITIATIVE_TOURNAMENT;
        let most = if unmi { 0 } else { ((def.start_money as f64 - 12.0).max(0.0) / price).floor() as usize };
        let cards = best_of(worth, most.min(10));
        let learned = w.corp * self.mind.corps[corporation.place()];
        let score = def.start_money as f64
            + before.get(view.p, Some(corporation), None, || view.gain(corporation, 0.0))
            + learned
            + cards.iter().fold(0.0, |sum, one| sum + one.1);
        (score, set(&cards))
    }

    /// The best corporation for the cards drafted so far, and those of them to buy with it.
    fn best_corporation(&mut self, view: &View, before: &Before) -> Option<(Card, CardSet)> {
        let g = view.g;
        let dealt = g.corporations(view.p);
        let taken = |card: Card| g.others(view.p).any(|other| self.seats >> other & 1 == 1 && g.players[other].picked == card);
        let free: Vec<Card> = dealt.iter().copied().filter(|&card| !taken(card)).collect();
        let mut best: Option<(f64, Card, CardSet)> = None;
        for &corporation in if free.is_empty() { dealt } else { &free } {
            let (score, cards) = self.weigh_corporation(view, before, corporation);
            if best.is_none_or(|(most, ..)| score > most) {
                best = Some((score, corporation, cards));
            }
        }
        best.map(|(_, corporation, cards)| (corporation, cards))
    }

    fn first_cards(&mut self, view: &View) -> Answered {
        let before = self.before(view.g);
        let (corporation, mut cards) = self.best_corporation(view, &before).ok_or(NoAnswer::Nothing)?;
        if view.g.setup.preludes > 0 {
            best_preludes(view, view.g.cards(Zone::Preludes, view.p).collect(), PRELUDES_EACH).iter().for_each(|card| cards.add(card));
        }
        Ok(Answer::Start { corporation, cards })
    }

    /// A card of a pack before the game: for the corporation that suits the cards so far best, as those are dealt before.
    fn first_draft(&mut self, view: &View, cards: Vec<Card>) -> Answered {
        if view.g.drafts_preludes() {
            return Ok(Answer::Cards(best_preludes(view, cards, 1)));
        }
        let before = self.before(view.g);
        let (corporation, _) = self.best_corporation(view, &before).ok_or(NoAnswer::Nothing)?;
        let deny = view.w.first_deny;
        // Nobody has chosen a corporation yet, so it is what the cards would bring without one
        let handover = (deny != 0.0 && cards.len() > 1).then(|| Handover::new(view, &cards, &mut self.blind));
        let given = |card: Card| match (&handover, cards.iter().position(|&other| other == card)) {
            (Some(handover), Some(place)) => deny * handover.given(view, place),
            _ => 0.0,
        };
        let found = with(view, &before, corporation, |worth_of| self.best(&cards, 1, |card| or_closest(view, card, worth_of(card)) - given(card)));
        Ok(Answer::Cards(set(&found)))
    }

    fn action(&mut self, view: &View) -> Answer {
        let (g, p, me, w) = (view.g, view.p, view.me(), view.w);
        let menu = g.menu(p);
        let (now, next) = (view.now(), view.prices(1.0));
        let money = now.stock[MONEY];
        let in_danger = match w.finish {
            finish if finish <= 0.0 || g.milestones_count >= GOALS => 0,
            finish if finish < 2.0 => view.goals().in_danger(g, p),
            _ => view.goals().in_open_danger(g, p),
        };
        let mut best = Best { in_danger, g, p, least: w.pass_at, score: w.pass_at, answer: None, card: Card::NONE };

        let can_claim = |i: u8| g.reaches(p, g.goals().milestones[i as usize]) && g.can_pay(p, g.milestone_cost(p));
        let is_worth_it = |i: u8| 5.0 * now.vp > g.claim_cost(p, g.goals().milestones[i as usize]) as f64 * money;
        let claim = bits(menu.milestones).find(|&i| can_claim(i) && is_worth_it(i));
        if self.ideas.is_some() {
            for i in bits(menu.milestones).filter(|&i| can_claim(i)) {
                self.idea(Answer::Milestone(i), Card::NONE, if claim == Some(i) { 1000.0 } else { 0.0 }, claim == Some(i));
            }
        }
        if let Some(milestone) = claim {
            best.offer(1000.0, Answer::Milestone(milestone), Card::NONE);
        }
        if menu.greenery != 0 {
            // Plants into a greenery
            let plants = me.greenery_cost as f64 * 0.1 * now.vp;
            if self.ideas.is_some() {
                let worth = view.greenery(0.0) - plants;
                let mut spaces = menu.greenery;
                for i in 0..3 {
                    let Some((space, _)) = view.choose(spaces, TileKind::Greenery) else { break };
                    self.idea(Answer::Greenery(space), Card::NONE, if worth > 0.0 { 100.0 } else { worth } - 0.01 * i as f64, worth > 0.0);
                    spaces &= !(1 << space);
                }
            }
            if view.greenery(0.0) > plants
                && let Some((space, _)) = view.choose(menu.greenery, TileKind::Greenery)
            {
                best.offer(100.0, Answer::Greenery(space), Card::NONE);
            }
        }
        if menu.heat {
            let bill = if me.heat_is_money { 8.0 * money } else { 0.0 };
            let mut worth = view.raise(now, Parameter::Temperature, 1.0);
            if w.stock_goal > 0.0 {
                worth += w.stock_goal * view.goals().stock(view, [0, 0, 0, 0, 0, -8]);
            }
            let wanted = worth > bill + 1.0;
            let score = if !wanted {
                worth - bill
            } else if me.heat_is_money {
                rate(view, worth, next.temperature, bill)
            } else {
                90.0
            };
            self.idea(Answer::Heat, Card::NONE, score, wanted && score > w.pass_at);
            if wanted {
                best.offer(score, Answer::Heat, Card::NONE);
            }
        }
        for &card in view.table().iter().filter(|&&card| menu.actions.has(card)) {
            let worth = view.use_worth(card, now);
            if worth > 0.05 {
                let spend = g.def(card).action.and_then(|action| action.spend).map_or(0, |spend| spend.units[MONEY]) as f64;
                // Free ones first. One that costs money competes with cards.
                let is_unmi = matches!(card, UNITED_NATIONS_MARS_INITIATIVE | UNITED_NATIONS_MARS_INITIATIVE_TOURNAMENT);
                let competes = if w.rate_cheap > 0.0 { spend > 0.0 || is_unmi } else { spend > 4.0 };
                // The worth of UNMI's action already has its price taken off
                let spend = if spend == 0.0 && competes { 3.0 } else { spend };
                let score = if competes { rate(view, worth + spend * money, 0.42 * worth, spend * money) } else { 50.0 + worth };
                self.idea(Answer::Action(card), card, score, score > w.pass_at);
                best.offer(score, Answer::Action(card), card);
            } else {
                self.idea(Answer::Action(card), card, worth, false);
            }
        }
        let can_play = |card| menu.cards.has(card);
        for &card in view.hand().iter().filter(|&&card| can_play(card)) {
            let payment = pay_for_card(view, card);
            let bill = full_price(view, &payment) + 0.0;
            let worth = view.gain(card, 0.0);
            if worth > bill {
                let later = view.gain(card, 1.0);
                let score = rate(view, worth, later, bill);
                self.idea(Answer::Play(card, payment), card, if score > w.pass_at { score } else { 0.0 }, score > w.pass_at);
                best.offer(score, Answer::Play(card, payment), card);
            } else {
                self.idea(Answer::Play(card, payment), card, worth - bill, false);
            }
        }
        if menu.awards != 0
            && let Some((score, award)) = self.award(view, menu.awards)
        {
            best.offer(score, Answer::Award(award), Card::NONE);
        }
        for i in bits(menu.projects) {
            let (project, printed) = g.setup.projects()[i as usize];
            let payment = pay_for(view, &g.project_budget(p, project, printed));
            let bill = full_price(view, &payment) + w.project_shy;
            let bonus = if g.has(p, STANDARD_TECHNOLOGY) { 3.0 } else { 0.0 } + if printed >= 20 && view.has_played(p, CREDICOR) { 4.0 } else { 0.0 };
            let worth = project_worth(view, project, now, 0.0) + bonus;
            if worth > bill {
                let later = project_worth(view, project, next, 1.0) + bonus;
                let score = rate(view, worth, later, bill);
                self.idea(Answer::Project(i, payment), Card::NONE, if score > w.pass_at { score } else { 0.0 }, score > w.pass_at);
                best.offer(score, Answer::Project(i, payment), PROJECT_CARD);
            } else {
                self.idea(Answer::Project(i, payment), Card::NONE, worth - bill, false);
            }
        }
        for tile in bits(menu.trades.tiles) {
            let ways = bits(menu.trades.fees).map(|fee| (fee, view.worth_of_fee(Fee::ALL[fee as usize].0)));
            let Some((fee, bill)) = ways.reduce(|a, b| if b.1 < a.1 { b } else { a }) else { break };
            let answer = Answer::Trade(fee, tile);
            let worth = view.worth_of_trade(tile);
            let score = if worth > bill { rate(view, worth, view.worth_of_trade_later(tile), bill) } else { worth - bill };
            self.idea(answer, Card::NONE, score, worth > bill && score > w.pass_at);
            if worth > bill {
                best.offer(score, answer, Card::NONE);
            }
        }
        if menu.policy
            && let Some(government) = g.turmoil()
        {
            let bill = POLICY_COST as f64 * money;
            let gain = |then: &Prices| if government.ruling == Party::Scientists { 3.0 * then.card } else { then.production[ENERGY] + then.production[HEAT] };
            let worth = gain(now);
            let score = rate(view, worth, gain(next), bill);
            let wanted = worth > bill && score > w.pass_at;
            self.idea(Answer::Policy, Card::NONE, if wanted { score } else { worth - bill }, wanted);
            if wanted {
                best.offer(score, Answer::Policy, Card::NONE);
            }
        }
        if menu.delegate
            && let (Some((worth, party)), Some(government)) = (view.best_party(), g.turmoil())
        {
            // The free one always goes somewhere
            let is_free = government.sent >> p & 1 == 0;
            let bill = DELEGATE_COST as f64 * money;
            let score = if is_free { 50.0 + worth } else { rate(view, worth, 0.5 * worth, bill) };
            let wanted = (is_free || worth > bill) && score > w.pass_at;
            self.idea(Answer::Delegate(party), Card::NONE, if wanted { score } else { worth - bill }, wanted);
            if wanted {
                best.offer(score, Answer::Delegate(party), Card::NONE);
            }
        }
        if self.ideas.is_some() && menu.sell && !sellable(view).is_empty() {
            self.idea(Answer::Sell(sellable(view)), Card::NONE, 0.0, best.answer.is_none());
        }
        if best.in_danger != 0
            && let Some(ideas) = &mut self.ideas
        {
            ideas.iter_mut().filter(|idea| idea.wanted).for_each(|idea| idea.score = best.with_danger(idea.score, &idea.answer));
        }
        match best.answer {
            Some(answer) => {
                match best.card {
                    Card::NONE => {}
                    PROJECT_CARD => self.last[p] = Card::NONE,
                    card => self.last[p] = card,
                }
                answer
            }
            None => {
                let sold = if menu.sell { sellable(view) } else { CardSet::EMPTY };
                if !sold.is_empty() {
                    Answer::Sell(sold)
                } else if menu.pass {
                    Answer::Pass
                } else {
                    self.least_harm(view, &menu)
                }
            }
        }
    }

    /// The best award to fund, if its expected points are worth its price.
    fn award(&mut self, view: &View, offered: u8) -> Option<(f64, u8)> {
        let (g, w, p) = (view.g, view.w, view.now());
        let cost = g.award_cost(view.p) as f64 * p.stock[MONEY];
        // Two players have no second place
        let second_points = if g.count() == 2 { 0.0 } else { 2.0 };
        let others = 2.0 / view.opponents;
        let mut best: Option<(f64, u8)> = None;
        for i in bits(offered) {
            let award = g.goals().awards[i as usize];
            let own = g.award_score(view.p, award) as f64;
            let mut scores = [f64::NEG_INFINITY; PLAYERS];
            for (score, other) in scores.iter_mut().zip(g.others(view.p)) {
                *score = g.award_score(other, award) as f64;
            }
            scores.sort_by(|a, b| b.total_cmp(a));
            let scores = &scores[..g.count() - 1];
            let spread = view.award_spread(own.max(scores[0]));
            let chance = |margin: f64| 1.0 / (1.0 + exp(-2.5 * margin / spread));
            let first = scores.iter().fold(1.0, |product, other| product * chance(own - other));
            let second = (1.0 - first) * chance(own - scores.get(1).unwrap_or(&0.0));
            let points = 5.0 * first + second_points * second;
            let given = 5.0 + second_points - points;
            let value = (points - w.award_weight * others * given) * p.vp - cost;
            if self.ideas.is_some() {
                let score = if value > 1.0 { rate(view, value + cost, value + cost, cost) } else { value };
                self.idea(Answer::Award(i), Card::NONE, score, value > 1.0 && score > w.pass_at);
            }
            if value > 1.0 && best.is_none_or(|(most, _)| value > most) {
                best = Some((value, i));
            }
        }
        best.map(|(score, award)| (rate(view, score + cost, score + cost, cost), award))
    }

    fn question(&mut self, view: &View, q: &Question) -> Answered {
        Ok(match q.ask {
            Ask::Cards => self.cards(view, q)?.0,
            Ask::Space => {
                let kind = self.tile_kind(view, q);
                let on_mars = view.choose(q.spaces, kind).map(|found| found.0);
                Answer::Space(on_mars.or_else(|| q.places().next()).ok_or(NoAnswer::Nothing)?)
            }
            Ask::Colony => Answer::Colony(view.best_tile(q).ok_or(NoAnswer::Nothing)?),
            Ask::Player => {
                let others = bits(q.players).map(|other| other as P).filter(|&other| other != view.p);
                let ahead = others.reduce(|a, b| if rival(view, b) > rival(view, a) { b } else { a });
                Answer::Player(ahead.or(bits(q.players).next().map(|p| p as P)).ok_or(NoAnswer::Nothing)? as u8)
            }
            Ask::Amount => {
                let stock = &view.now().stock;
                // The rebalanced Power Infrastructure can be worth using although the energy itself is worth more as heat
                let least = match q.reaction {
                    Reaction::Go(Step { card: POWER_INFRASTRUCTURE, .. }) => stock[ENERGY] > stock[MONEY],
                    Reaction::Go(Step { card: ENERGY_MARKET, .. }) => true,
                    _ => false,
                };
                Answer::Amount(if least { q.least as u16 } else { q.most })
            }
            Ask::Pay => {
                let bill = view.g.bill(q);
                // What a milestone wants to be kept
                let keeps = bill.reserved != [0; 6];
                Answer::Pay(if keeps { simple_payment(view.g, view.p, &bill) } else { pay_for(view, &bill) })
            }
            Ask::Heat => {
                let now = view.now();
                let floater = view.resource_worth(STORMCRAFT_INCORPORATED, now);
                let price = |[heat, floaters]: [u16; 2]| heat as f64 * now.stock[HEAT] + floaters as f64 * floater;
                let ways = q.ways_to_spend_heat().reduce(|a, b| if price(b) < price(a) { b } else { a });
                Answer::Heats(ways.ok_or(NoAnswer::Nothing)?)
            }
            Ask::Resources => {
                let stock = &view.now().stock;
                let best = (MONEY..=HEAT).reduce(|a, b| if stock[b] > stock[a] { b } else { a }).unwrap_or(MONEY);
                let mut units = [0; 6];
                units[best] = q.most as u8;
                Answer::Units(units)
            }
            Ask::Options => {
                let mut best: Option<(f64, Answer)> = None;
                let can_pay = !view.g.is_short(view.p);
                for (i, choice) in q.choices().iter().enumerate().filter(|(_, choice)| can_pay || choice.pick != Pick::Pay) {
                    let (score, detail) = self.option(view, q, choice)?;
                    if best.is_none_or(|(most, _)| score > most) {
                        let answer = if choice.pick == Pick::Pay {
                            Answer::PaidOption(i as u8, pay_for(view, &view.g.bill(q)))
                        } else {
                            Answer::Option(i as u8, detail)
                        };
                        best = Some((score, answer));
                    }
                }
                best.ok_or(NoAnswer::Nothing)?.1
            }
            Ask::Play => {
                let bills = q.cards.iter().map(|card| (Answer::Play(card, pay_for_card(view, card)), card));
                let score = |&(answer, card): &(Answer, Card)| match answer {
                    Answer::Play(_, payment) => view.gain(card, 0.0) - price_of(&payment, view.now()),
                    _ => f64::NEG_INFINITY,
                };
                bills.max_by(|a, b| score(a).total_cmp(&score(b))).ok_or(NoAnswer::Nothing)?.0
            }
            Ask::Project => self.best_project(view, q.projects).ok_or(NoAnswer::Nothing)?.1,
            Ask::Delegate => {
                let bit = view.best_delegate_to_remove(q.spaces).ok_or(NoAnswer::Nothing)?;
                Answer::Remove(Party::ALL[bit as usize / SIDES], bit % SIDES as u8)
            }
        })
    }

    /// Which tile a question about spaces means. The game reads it from the title.
    fn tile_kind(&self, view: &View, q: &Question) -> TileKind {
        if q.spaces & !view.g.board().ocean == 0 {
            return TileKind::Ocean;
        }
        match q.reaction {
            Reaction::Ocean(..) => TileKind::Ocean,
            Reaction::City(..) => TileKind::City,
            Reaction::Greenery(..) => TileKind::Greenery,
            Reaction::Tile(_, card, _) => {
                let def = view.g.def(card);
                if let Points::Of(points) = def.points
                    && points.next_to_this
                    && points.cities.is_some()
                {
                    return TileKind::CityNeighbour;
                }
                match card {
                    CAPITAL if self.last[view.p] == CAPITAL && !view.g.is_changed(CAPITAL) => TileKind::OceanNeighbour,
                    CAPITAL => TileKind::City,
                    _ => TileKind::Other,
                }
            }
            _ => TileKind::Other,
        }
    }

    /// The options of the last card, by the number of their titles, and what they are worth.
    fn branch(&self, view: &View, title: u8) -> Option<f64> {
        let last = self.last[view.p];
        if last == Card::NONE {
            return None;
        }
        let (def, p) = (view.g.def(last), view.now());
        for (behavior, titles) in [(def.behavior, view.branches(last, false)), (def.action, view.branches(last, true))] {
            if let Some(at) = titles.iter().position(|&(other, _)| other == title) {
                let branch = &behavior?.or[at];
                let spends_here = branch.spend.is_some_and(|spend| spend.here > 0);
                // A resource on the card that isn't spent now is worth a little less than its share, as the end may come before it is
                let worth = view.effects(last, branch, p, if spends_here { Only::Gains } else { Only::All });
                let lost = branch
                    .spend
                    .filter(|_| view.w.stored_goal > 0.0)
                    .map_or(0.0, |spend| view.w.stored_goal * view.goals().stored(view, def.store, -(spend.here as f64)));
                return Some(lost + if spends_here && worth > 0.0 { worth + 1.0 } else { worth });
            }
        }
        None
    }

    /// What one option is worth, and the card, player or space to choose with it.
    fn option(&mut self, view: &View, q: &Question, choice: &Choice) -> Result<(f64, u16), NoAnswer> {
        let (g, p) = (view.g, view.now());
        let tag = choice.tag;
        // Plants that a player loses
        let plants = |victim: P, most: i16| {
            if victim == view.p && view.w.spare_own > 0.0 {
                return -(g.players[victim].stock[PLANTS].min(most) as f64) * p.stock[PLANTS];
            }
            let front = if victim == view.p { 0.0 } else { in_front(view, victim) };
            g.players[victim].stock[PLANTS].min(most) as f64 * view.hurt * p.stock[PLANTS] + front
        };
        // Resources for the best of these cards
        let add = |store: Store, count: u8| {
            let cards = view.table().iter().filter(|&&card| q.cards_of(g, Pick::CardOf(store)).has(card));
            let mut best: Option<(Card, f64)> = None;
            let only = matches!(choice.pick, Pick::OnlyCardOf(_));
            for &card in cards {
                let worth = view.resource_worth(card, p);
                if best.is_none_or(|(_, most)| worth > most) {
                    best = Some((card, worth));
                }
            }
            // A single card isn't asked for
            best.map(|(card, worth)| (count as f64 * worth, if only { 0 } else { card.0 })).ok_or(NoAnswer::Nothing)
        };
        Ok(match q.reaction {
            Reaction::Or(part) => {
                let (title, usual) = view.branches(part.card, part.which == Which::Action)[tag as usize];
                (self.branch(view, title).unwrap_or(usual), 0)
            }
            Reaction::RemovePlants(count) => (if tag == u8::MAX { 0.0 } else { plants(tag as P, count as i16) }, 0),
            Reaction::Tiles(..) => (1.0, 0),
            Reaction::RaiseMarker(number) => (view.worth_of_income(number, tag), 0),
            Reaction::AnyStock => (p.stock[tag as usize], 0),
            Reaction::Go(step) => match (step.card, choice.pick) {
                (MINING_AREA | MINING_RIGHTS, _) => (1.0, 0),
                (OLYMPUS_CONFERENCE, _) => (if tag == 0 { p.card } else { 0.6 * p.card }, 0),
                (IMPORTED_HYDROGEN, Pick::Nothing) => (3.0 * p.stock[PLANTS], 0),
                (IMPORTED_HYDROGEN, Pick::CardOf(store) | Pick::OnlyCardOf(store)) => add(store, tag)?,
                (VIRUS, Pick::Card) => {
                    let found = self.remove(view, &q.cards, Store::Animal, Whose::All, 1);
                    (found.iter().fold(0.0, |sum, one| sum + one.1), found.first().ok_or(NoAnswer::Nothing)?.0.0)
                }
                // The number of plants is the one from when the card was played
                (VIRUS, _) if tag as usize >= 6 * PLAYERS => (0.0, 0),
                (VIRUS, _) => {
                    let victim = tag as usize % PLAYERS;
                    if victim == view.p && view.w.spare_own > 0.0 {
                        return Ok((-((tag as usize / PLAYERS) as f64) * p.stock[PLANTS], 0));
                    }
                    let front = if victim == view.p { 0.0 } else { in_front(view, victim) };
                    ((tag as usize / PLAYERS) as f64 * view.hurt * p.stock[PLANTS] + front, 0)
                }
                // The tags of the options are those of the cards in src/cards
                (EXTREME_COLD_FUNGUS, Pick::Nothing) => (1.0 * p.stock[PLANTS], 0),
                (EXTREME_COLD_FUNGUS, Pick::CardOf(store) | Pick::OnlyCardOf(store)) => add(store, 2)?,
                (LOCAL_HEAT_TRAPPING, Pick::Nothing) => (4.0 * p.stock[PLANTS], 0),
                (LOCAL_HEAT_TRAPPING, Pick::CardOf(store) | Pick::OnlyCardOf(store)) => add(store, 2)?,
                (LARGE_CONVOY, Pick::Nothing) => (5.0 * p.stock[PLANTS], 0),
                (LARGE_CONVOY, Pick::CardOf(store) | Pick::OnlyCardOf(store)) => add(store, 4)?,
                (ECOTEC | ECOTEC_TOURNAMENT, Pick::Nothing) => (p.stock[PLANTS], 0),
                (ECOTEC | ECOTEC_TOURNAMENT, Pick::CardOf(store) | Pick::OnlyCardOf(store)) => add(store, 1)?,
                (VIRAL_ENHANCERS, _) => (if tag == 0 { view.resource_worth(Card(step.data), p) } else { p.stock[PLANTS] }, 0),
                // Without the new microbe, which goes to this card
                (RECYCLON_TOURNAMENT, _) => (if tag == 0 { p.production[PLANTS] } else { 0.1 }, 0),
                (FACTORUM_TOURNAMENT, _) => (if tag == 0 { p.production[ENERGY] + view.missing_energy(1.0) } else { p.card - 3.0 * p.stock[MONEY] }, 0),
                (MARS_UNIVERSITY, Pick::Card) => {
                    let hand = view.hand().to_vec();
                    let found = self.best(&hand, 1, |card| -view.potential(card));
                    let &(card, value) = found.first().ok_or(NoAnswer::Nothing)?;
                    (p.card + (0.0 + value), card.0)
                }
                (FLOODING, Pick::Player) => {
                    let others = bits(q.players).map(|other| other as P);
                    let ahead = others.reduce(|a, b| if rival(view, b) > rival(view, a) { b } else { a });
                    (1.0, ahead.ok_or(NoAnswer::Nothing)? as u16)
                }
                (HIRED_RAIDERS | SABOTAGE, _) if (tag as usize) < UNITS * PLAYERS => {
                    let (victim, unit) = (&g.players[tag as usize / UNITS], tag as usize % UNITS);
                    let front = in_front(view, tag as usize / UNITS);
                    let had = |most: i16| victim.stock[unit].min(most) as f64;
                    let worth = match (step.card, unit) {
                        (HIRED_RAIDERS, STEEL) => had(2) * (p.stock[STEEL] + view.hurt * p.stock[STEEL]),
                        (HIRED_RAIDERS, _) => had(3) * p.stock[MONEY] * (1.0 + view.hurt),
                        (_, unit) => had([7, 4, 3][unit]) * view.hurt * p.stock[unit],
                    };
                    (worth + front, 0)
                }
                (MARS_UNIVERSITY | FLOODING | HIRED_RAIDERS | SABOTAGE, _) => (0.0, 0),
                (SPECIAL_PERMIT, _) => (4.0 * p.stock[PLANTS] * (1.0 + view.hurt) + in_front(view, tag as usize), 0),
                (RECRUITMENT, _) => (g.turmoil().map_or(0.0, |government| view.party(government, Party::ALL[tag as usize])), 0),
                (card, _) => option_of_prelude(view, q, choice)
                    .or_else(|| promo::option(view, q, step, choice))
                    .or_else(|| colonies::option(view, q, step, choice))
                    .or_else(|| venus::option(view, q, step, choice))
                    .ok_or(NoAnswer::NoRule(card))?,
            },
            Reaction::Gain(count) => (count as f64 * p.stock[tag as usize], 0),
            // Nobody gains by it, and there is no estimate yet for what it does to the length of the game
            Reaction::WorldGovernment if choice.pick == Pick::Space => (0.0, view.choose(q.spaces, TileKind::Ocean).ok_or(NoAnswer::Nothing)?.0 as u16),
            Reaction::WorldGovernment => (0.0, 0),
            Reaction::LoseFloaters if tag == 0 => (-(p.stock[MONEY] * g.players[view.p].stock[MONEY].min(RAIN_MONEY) as f64), 0),
            Reaction::LoseFloaters => {
                let worths = q.cards.iter().map(|card| (view.resource_worth(card, p), card));
                let (worth, card) = worths.min_by(|a, b| a.0.total_cmp(&b.0)).ok_or(NoAnswer::Nothing)?;
                (-2.0 * worth, card.0)
            }
            Reaction::Delegates(_) => (g.turmoil().map_or(0.0, |government| view.party(government, Party::ALL[tag as usize])), 0),
            _ => return Err(NoAnswer::Nothing),
        })
    }

    /// The cards of a question about the player's own, in the order in which the game lists them.
    fn listed(&self, view: &View, cards: &CardSet) -> Vec<Card> {
        view.hand().iter().chain(view.table()).copied().filter(|&card| cards.has(card)).collect()
    }

    /// The best of these by a price, each only once, with a scale for the sum.
    fn best(&mut self, cards: &[Card], most: usize, worth: impl Fn(Card) -> f64) -> Vec<(Card, f64)> {
        let mut values = Vec::with_capacity(cards.len());
        for &card in cards {
            let value = worth(card);
            values.push((card, value));
        }
        best_of(values, most)
    }

    /// Resources to take: from the one in front, never from the player's own card if there is another.
    fn remove(&mut self, view: &View, cards: &CardSet, store: Store, whose: Whose, most: usize) -> Vec<(Card, f64)> {
        let (g, p) = (view.g, view.now());
        // Several players can have the same tournament corporation, and then it is there more than once
        let offered: Vec<(P, Card)> = g.cards_to_take_from(view.p, store, whose, 1).filter(|one| cards.has(one.1)).collect();
        let in_order = g.seats().flat_map(|owner| g.table(owner).map(move |card| (owner, card)));
        let listed: Vec<Card> = in_order.filter(|one| offered.contains(one)).map(|(_, card)| card).collect();
        self.best(&listed, most, |card| {
            let each = view.resource_worth(card, p);
            match g.seats().find(|&owner| g.has(owner, card)) {
                Some(owner) if owner == view.p => -each - 0.5,
                Some(owner) => 0.3 * view.plain_resource_worth(card, p) + in_front(view, owner) + 0.2,
                None => 0.3 * each + 0.01 * 0.0 + 0.2,
            }
        })
    }

    /// The best cards of a pack.
    fn pick(&mut self, view: &View, cards: Vec<Card>, most: usize) -> Result<(Answer, f64), NoAnswer> {
        let found = self.best(&cards, most, |card| or_closest(view, card, view.potential(card)));
        Ok((Answer::Cards(set(&found)), found.iter().fold(0.0, |sum, one| sum + one.1)))
    }

    /// The best card of a pack, less what the rest of it brings the players who get it.
    fn pick_and_pass(&mut self, view: &View, pack: Vec<Card>) -> Answered {
        let handover = Handover::new(view, &pack, &mut self.blind);
        let place = |card: Card| pack.iter().position(|&other| other == card).unwrap_or(0);
        let found = self.best(&pack, 1, |card| {
            or_closest(view, card, view.potential(card)) - handover.given(view, place(card)) + view.mind.more_in_draft(card, view.remaining)
        });
        Ok(Answer::Cards(set(&found)))
    }

    /// Cards to buy, keep, throw away, copy, or put resources on or take them from.
    fn cards(&mut self, view: &View, q: &Question) -> Result<(Answer, f64), NoAnswer> {
        let (g, p) = (view.g, view.now());
        let answer = |found: Vec<(Card, f64)>| Ok((Answer::Cards(set(&found)), 0.0));
        let (drawn, paid) = match q.reaction {
            Reaction::Choose(drawn, paid) => (Some(drawn), paid),
            Reaction::Research(drawn) => (Some(drawn), true),
            _ => (None, false),
        };
        if q.most == 0 {
            return answer(Vec::new());
        }
        let most = (q.least as usize).max(1);
        let listed = drawn.map_or_else(|| self.listed(view, &q.cards), |drawn| drawn.iter().collect());
        let choosing = matches!(g.phase, Phase::Research | Phase::Drafting | Phase::InitialDrafting);
        if choosing && q.least as u16 == q.most && !paid {
            // Also for cards to throw away at the start, where it keeps the worst: a mistake of the game's bot
            return self.pick(view, listed, q.most as usize);
        }
        if paid || g.phase == Phase::Research {
            return answer(self.buy(view, &listed, q.most));
        }
        match q.reaction {
            Reaction::DiscardCards(_) => {
                let found = self.best(&listed, most, |card| -view.potential(card));
                answer(found)
            }
            Reaction::Choose(..) => self.pick(view, listed, q.most as usize),
            Reaction::RemoveFrom(store, _, whose, _) => {
                let found = self.remove(view, &q.cards, store, whose, most);
                answer(found)
            }
            Reaction::AddTo(_) => {
                let found = self.best(&listed, most, |card| view.resource_worth(card, p));
                answer(found)
            }
            Reaction::Go(Step { card: ROBOTIC_WORKFORCE, .. }) => {
                let copied = |card: Card| g.def(card).behavior.map_or(0.0, |b| view.effects(card, b, p, Only::Production));
                let found = self.best(&listed, 1, copied);
                answer(found)
            }
            Reaction::Prelude(..) => Ok((Answer::Cards(best_preludes(view, q.cards.iter().collect(), 1)), 0.0)),
            Reaction::Merge(_) => Ok((Answer::Cards(best_merger(view, &q.cards)), 0.0)),
            Reaction::Go(Step { card: BOARD_OF_DIRECTORS, .. }) => Ok((Answer::Cards(prelude_worth_buying(view, &q.cards)), 0.0)),
            Reaction::ChooseOne => self.pick(view, g.cards(Zone::Drawn, view.p).collect(), 1),
            Reaction::Go(Step { card: CERES_TECH_MARKET, .. }) => {
                let mut found = self.best(&listed, listed.len(), |card| 2.0 * p.stock[MONEY] - view.potential(card));
                // The best one goes in any case
                let good = found.iter().filter(|found| found.1 > 0.0).count();
                found.truncate(good.max(most));
                answer(found)
            }
            Reaction::Go(Step { card: L1_TRADE_TERMINAL, .. }) => {
                let mut found = self.best(&listed, q.most as usize, |card| if card == VERMIN { -1.0 } else { view.resource_worth(card, p) });
                found.retain(|found| found.1 >= 0.0);
                answer(found)
            }
            Reaction::Go(step) => {
                let worths: Option<Vec<_>> = listed.iter().map(|&card| Some((card, promo::card(view, step.card, card)?))).collect();
                let most = if step.card == PUBLIC_PLANS { listed.len() } else { most };
                answer(best_of(worths.ok_or(NoAnswer::NoRule(step.card))?, most))
            }
            _ => Err(NoAnswer::Nothing),
        }
    }

    fn buy(&mut self, view: &View, cards: &[Card], most: u16) -> Vec<(Card, f64)> {
        let (g, w, me, p) = (view.g, view.w, view.me(), view.now());
        let price = g.card_price(view.p) as f64;
        let hand = view.hand();
        let useful = hand.iter().filter(|&&card| view.potential(card) > 2.0).count() as f64;
        let owned = me.stock[MONEY] as f64;
        let least =
            w.dear_buy * price * p.stock[MONEY] + w.buy_margin + w.buy_hand * useful - w.buy_rich * (owned - 25.0).max(0.0) - w.buy_early * view.remaining;
        let planned = hand.iter().fold(0.0, |sum, &card| sum + if view.potential(card) > 2.0 { view.cost(card) as f64 } else { 0.0 });
        let income = (me.rating + me.production[MONEY] + 2 * me.production[STEEL] + 3 * me.production[TITANIUM]) as f64;
        let pressure = w.buy_pressure * (planned / (owned + view.remaining.min(2.0) * income) - 0.5).max(0.0);
        let money = owned - if view.last > 0.9 { 0.0 } else { w.buy_reserve };
        let count = (money / price).floor().min(most as f64).max(0.0) as usize;
        let mut chosen = Vec::new();
        for &card in cards {
            let value = view.potential(card);
            if value > least + pressure * g.def(card).cost as f64 / 10.0 {
                chosen.push((card, value));
            }
        }
        best_of(chosen, count)
    }
}

/// For cards of a pack that aren't worth their price: how close they come to it.
fn or_closest(view: &View, card: Card, worth: f64) -> f64 {
    if worth > 0.0 { worth } else { 0.01 * (view.gain(card, 0.0) - view.g.def(card).cost as f64) }
}

/// Worths before the game, kept over all questions of the first draft and of the start.
///
/// Nobody has a table then. All that a `View` looks at and that still changes are the numbers of cards in the deck and in the
/// hands of those who have chosen their first cards.
struct Before {
    counts: (usize, [usize; PLAYERS]),
    /// For each seat and corporation the worth of each card, and last what the corporation brings. Those without a copy in play
    /// share the first row for the cards.
    worths: Vec<Cell<f64>>,
}

impl Before {
    const ROW: usize = DECK + 1;
    const SEAT: usize = Before::ROW * (PRINTED + TOURNAMENT + 1);

    fn new(g: &Game) -> Before {
        Before { counts: Before::counts(g), worths: vec![Cell::new(f64::NAN); Before::SEAT * g.count()] }
    }

    fn counts(g: &Game) -> (usize, [usize; PLAYERS]) {
        (g.draw_pile().len(), std::array::from_fn(|p| if p < g.count() { g.len(Zone::Hand, p) } else { 0 }))
    }

    /// The worth of a card or, without one, of the corporation: from here if it is known.
    fn get(&self, p: P, corporation: Option<Card>, card: Option<Card>, work_out: impl FnOnce() -> f64) -> f64 {
        let row = corporation.map_or(0, |corporation| corporation.place() + 1);
        let place = &self.worths[p * Before::SEAT + row * Before::ROW + card.map_or(DECK, |card| card.place())];
        if place.get().is_nan() {
            place.set(work_out());
        }
        place.get()
    }
}

/// Tells `then` what each card is worth to a player who starts with this corporation.
fn with<T>(view: &View, before: &Before, corporation: Card, then: impl FnOnce(&dyn Fn(Card) -> f64) -> T) -> T {
    let def = view.g.def(corporation);
    // The learned numbers of the printed corporations belong to cards that are priced without the corporation
    let own = is_tournament(corporation).then_some(corporation);
    let (copy, in_play) = (OnceCell::new(), OnceCell::new());
    let worth_in_play = |card: Card| {
        let copy = copy.get_or_init(|| with_corporation(view.g, view.p, corporation));
        in_play.get_or_init(|| View::new(copy, view.p, view.mind, view.powers)).potential(card)
    };
    let discounts = if own.is_some() { &[] } else { def.discounts };
    then(&|card| {
        let tags = view.tags_of(card);
        let cheaper = discounts.iter().filter(|one| one.tag.is_none_or(|tag| tags.contains(&(tag as u8)))).fold(0.0, |sum, one| sum + one.amount as f64);
        let value = before.get(view.p, own, Some(card), || if own.is_some() { worth_in_play(card) } else { view.potential(card) });
        let shared = tags.iter().filter(|&&tag| def.has(tag as usize)).count() as f64;
        value + if value > 0.0 { 0.8 * cheaper + 0.7 * shared } else { 0.0 }
    })
}

/// Stands for a standard project as the last card used, which has no options.
const PROJECT_CARD: Card = Card(u16::MAX - 1);

pub(super) fn project_worth(view: &View, project: Project, p: &Prices, delay: f64) -> f64 {
    let goal = |unit: usize| if view.w.project_goals > 0.0 { view.w.project_goals * view.goals().production(view, unit, 1.0) } else { 0.0 };
    match project {
        Project::PowerPlant => p.production[ENERGY] + view.gained_too(p, ENERGY, 1.0) + view.missing_energy(1.0) + view.hungry_worth(p, 1.0) + goal(ENERGY),
        Project::Asteroid => view.raise(p, Parameter::Temperature, 1.0),
        Project::Aquifer => view.oceans(p, 1.0),
        Project::Colony => view.best_tile_to_build(view.g.tiles_to_build(view.p, false, &Budget::default()) as Spaces).map_or(0.0, |(_, worth)| worth),
        Project::Greenery => view.greenery(delay),
        Project::City => view.city() + p.production[MONEY] + view.gained_too(p, MONEY, 1.0) + goal(MONEY),
        Project::AirScrapping => view.raise(p, Parameter::Venus, 1.0),
    }
}

/// In the last generation, nothing else to do: cards to sell if that pays for one more project.
fn sellable(view: &View) -> CardSet {
    if view.last < 1.0 {
        return CardSet::EMPTY;
    }
    let (g, p) = (view.g, view.now());
    let money = view.me().stock[MONEY] as i32;
    let greenery = if view.left[1] > 0.0 || view.best_spot(TileKind::Greenery) > -20.0 { view.greenery(0.0) } else { 0.0 };
    let city = if view.best_spot(TileKind::City) > -20.0 { view.city() } else { 0.0 };
    for (cost, worth) in [(23, greenery), (25, city)] {
        if money < cost && money + view.hand().len() as i32 >= cost && worth > 0.5 * p.vp {
            let mut hand = view.hand().to_vec();
            hand.sort_by_key(|&card| g.def(card).cost);
            return hand.into_iter().take((cost - money) as usize).collect();
        }
    }
    CardSet::EMPTY
}

/// The game with a corporation in play and what it declares to start with, without its tiles and cards.
fn with_corporation(g: &Game, p: P, corporation: Card) -> Game {
    let mut copy = *g;
    let def = g.def(corporation);
    let me = &mut copy.players[p];
    me.corporation = corporation;
    me.played.add(corporation);
    (0..tag::COUNT).for_each(|tag| me.tags[tag] += def.tags[tag]);
    if let Some(b) = def.behavior {
        for unit in MONEY..=HEAT {
            if let Some(Count::N(made)) = b.production.map(|production| production[unit]) {
                me.production[unit] += made as i16;
            }
            if let Some(Count::N(given)) = b.stock.map(|stock| stock[unit]) {
                me.stock[unit] += given as i16;
            }
        }
        me.titanium_value += (b.titanium_value != 0) as u8;
        me.greenery_cost -= b.greenery_discount;
    }
    copy
}
