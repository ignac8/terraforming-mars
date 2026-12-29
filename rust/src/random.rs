//! A player who answers at random with what is allowed: to measure speed and as an example of how to drive a game.

use crate::data::card::SOIL_ENRICHMENT;
use crate::def::*;
use crate::jobs::*;
use crate::preludes::PRELUDES_EACH;
use crate::rng::Rng;
use crate::rules::Budget;
use crate::state::*;
use crate::turmoil::SIDES;

fn one_of(rng: &mut Rng, set: Spaces) -> u8 {
    let at = rng.below(set.count_ones() as usize);
    bits(set).nth(at).unwrap_or(0)
}

fn one_card(rng: &mut Rng, cards: &CardSet) -> Card {
    let at = rng.below(cards.len());
    cards.iter().nth(at).unwrap_or(Card::NONE)
}

fn some_cards(rng: &mut Rng, mut cards: CardSet, count: usize) -> CardSet {
    let mut taken = CardSet::EMPTY;
    for _ in 0..count.min(cards.len()) {
        let card = one_card(rng, &cards);
        cards.remove(card);
        taken.add(card);
    }
    taken
}

/// Pays with metal first, then with money, then with heat.
pub fn simple_payment(g: &Game, p: P, budget: &Budget) -> Payment {
    let player = &g.players[p];
    let mut left = budget.cost;
    let mut take = |unit: usize, value: i16| {
        let amount = (left / value).min(player.stock[unit] - budget.reserved[unit]).max(0);
        left -= amount * value;
        amount as u16
    };
    let mut payment = Payment::default();
    let (steel, titanium) = (budget.takes(source::STEEL), budget.takes(source::TITANIUM));
    if steel {
        payment[source::STEEL] = take(STEEL, player.steel_value as i16);
    }
    if titanium {
        payment[source::TITANIUM] = take(TITANIUM, player.titanium_value as i16);
    }
    payment[source::MONEY] = take(MONEY, 1);
    if player.heat_is_money {
        payment[source::HEAT] = (left.max(0)).min(g.available_heat(p) - budget.reserved[HEAT]) as u16;
        left -= payment[source::HEAT] as i16;
    }
    // Not enough money for the rest: one more metal than would fit
    for (allowed, source, unit, value) in [(steel, source::STEEL, STEEL, player.steel_value), (titanium, source::TITANIUM, TITANIUM, player.titanium_value)] {
        while allowed && left > 0 && (payment[source] as i16) < player.stock[unit] {
            payment[source] += 1;
            left -= value as i16;
        }
    }
    if budget.takes_more() {
        let mut round_up = |there: i16, value: i16| {
            let amount = ((left + value - 1) / value).clamp(0, there.max(0));
            left -= amount * value;
            amount as u16
        };
        for (source, card, value) in source::on_cards().filter(|&(source, ..)| budget.takes(source)) {
            payment[source] = round_up(g.stored_to_pay(p, card, budget) as i16, value);
        }
        if budget.takes(source::PLANTS) {
            payment[source::PLANTS] = round_up(player.stock[PLANTS], source::PLANT_VALUE);
        }
    }
    payment
}

fn one_place(rng: &mut Rng, q: &Question) -> u8 {
    let place = rng.below(q.places().count());
    q.places().nth(place).unwrap_or(0)
}

fn play_one(g: &Game, p: P, rng: &mut Rng, cards: &CardSet) -> Answer {
    let card = one_card(rng, cards);
    Answer::Play(card, simple_payment(g, p, &g.budget(p, card, &g.discounts(p))))
}

fn do_one_project(g: &Game, p: P, rng: &mut Rng, projects: u8) -> Answer {
    let i = one_of(rng, projects as Spaces);
    let (project, printed) = g.setup.projects()[i as usize];
    Answer::Project(i, simple_payment(g, p, &g.project_budget(p, project, printed)))
}

/// An allowed answer for a player who is asked something.
pub fn random_answer(g: &Game, p: P, rng: &mut Rng) -> Answer {
    match g.waiting[p] {
        Waiting::Start => {
            let corporations = g.corporations(p);
            let written: CardSet = corporations.iter().copied().filter(|&card| crate::cards::is_written(card)).collect();
            let corporation = if written.is_empty() { corporations[0] } else { one_card(rng, &written) };
            let most = (g.def(corporation).start_money as i16 / g.def(corporation).card_price as i16).min(10) as usize;
            let count = rng.below(most + 1);
            let mut cards = some_cards(rng, g.cards(Zone::Drafted, p).collect(), count);
            some_cards(rng, g.cards(Zone::Preludes, p).filter(|&card| crate::cards::is_written(card)).collect(), PRELUDES_EACH)
                .iter()
                .for_each(|card| cards.add(card));
            Answer::Start { corporation, cards }
        }
        Waiting::Draft | Waiting::DraftAgain => Answer::Cards(some_cards(rng, g.cards(Zone::Pack, p).collect(), 1)),
        Waiting::Prelude => Answer::Cards(some_cards(rng, g.cards(Zone::Preludes, p).collect(), 1)),
        Waiting::FirstAction => Answer::FirstAction(rng.below(g.first_actions(p).count()) as u8),
        Waiting::FinalGreenery => Answer::Space(one_of(rng, g.spaces_for(p, Place::Greenery, None))),
        Waiting::Menu | Waiting::No => action(g, p, rng),
        Waiting::Question(place) => {
            let q = &g.questions[place as usize];
            let amount = |rng: &mut Rng| q.least as u16 + rng.below((q.most - q.least as u16) as usize + 1) as u16;
            match q.ask {
                Ask::Cards => {
                    let most = (q.most as usize).min(q.cards.len());
                    let least = (q.least as usize).min(most);
                    let count = least + rng.below(most - least + 1);
                    Answer::Cards(some_cards(rng, q.cards, count))
                }
                Ask::Space => Answer::Space(one_place(rng, q)),
                Ask::Colony => Answer::Colony(one_of(rng, q.spaces)),
                Ask::Amount => Answer::Amount(amount(rng)),
                Ask::Player => Answer::Player(one_of(rng, q.players as Spaces)),
                Ask::Pay => Answer::Pay(simple_payment(g, p, &g.bill(q))),
                Ask::Heat => {
                    let ways: Vec<_> = q.ways_to_spend_heat().collect();
                    Answer::Heats(ways[rng.below(ways.len())])
                }
                Ask::Resources => {
                    let mut units = [0; 6];
                    (0..q.most).for_each(|_| units[rng.below(6)] += 1);
                    Answer::Units(units)
                }
                Ask::Options => {
                    let option = rng.below(q.choices().len());
                    let detail = match q.choices()[option].pick {
                        Pick::Pay => return Answer::PaidOption(option as u8, simple_payment(g, p, &g.bill(q))),
                        Pick::Nothing | Pick::OnlyCardOf(_) => 0,
                        pick @ (Pick::Card | Pick::CardOf(_) | Pick::Hosted | Pick::NotHosted) => one_card(rng, &q.cards_of(g, pick)).0,
                        Pick::Player => one_of(rng, q.players as Spaces) as u16,
                        Pick::Space => one_place(rng, q) as u16,
                        Pick::Amount => amount(rng),
                    };
                    Answer::Option(option as u8, detail)
                }
                Ask::Play => play_one(g, p, rng, &q.cards),
                Ask::Project => do_one_project(g, p, rng, q.projects),
                Ask::Delegate => {
                    let bit = one_of(rng, q.spaces);
                    Answer::Remove(Party::ALL[bit as usize / SIDES], bit % SIDES as u8)
                }
            }
        }
    }
}

fn action(g: &Game, p: P, rng: &mut Rng) -> Answer {
    let mut menu = g.menu(p);
    if menu.cards.has(SOIL_ENRICHMENT) && !g.is_payable(p, SOIL_ENRICHMENT, &g.discounts(p)) {
        menu.cards.remove(SOIL_ENRICHMENT);
    }
    let claimable = bits(menu.milestones)
        .filter(|&i| g.reaches(p, g.goals().milestones[i as usize]) && g.can_pay(p, g.milestone_cost(p)))
        .fold(0, |sum: Spaces, i| sum | 1 << i);
    let weights = [
        12 * (claimable != 0) as usize,
        10 * (menu.greenery != 0) as usize,
        6 * menu.heat as usize,
        12 * !menu.actions.is_empty() as usize,
        18 * !menu.cards.is_empty() as usize,
        menu.end_turn as usize,
        2 * (menu.awards != 0) as usize,
        3 * (menu.projects != 0) as usize,
        menu.sell as usize,
        12 * (menu.trades.tiles != 0) as usize,
        4 * menu.delegate as usize,
        4 * menu.policy as usize,
        menu.pass as usize,
    ];
    let mut at = rng.below(weights.iter().sum());
    let kind = weights.iter().position(|&weight| {
        let here = at < weight;
        at = at.saturating_sub(weight);
        here
    });
    match kind {
        Some(0) => Answer::Milestone(one_of(rng, claimable)),
        Some(1) => Answer::Greenery(one_of(rng, menu.greenery)),
        Some(2) => Answer::Heat,
        Some(3) => Answer::Action(one_card(rng, &menu.actions)),
        Some(4) => play_one(g, p, rng, &menu.cards),
        Some(5) => Answer::EndTurn,
        Some(6) => Answer::Award(one_of(rng, menu.awards as Spaces)),
        Some(7) => do_one_project(g, p, rng, menu.projects),
        Some(8) => Answer::Sell(some_cards(rng, g.cards(Zone::Hand, p).collect(), 1)),
        Some(9) => Answer::Trade(one_of(rng, menu.trades.fees as Spaces), one_of(rng, menu.trades.tiles as Spaces)),
        Some(10) => Answer::Delegate(Party::ALL[rng.below(Party::COUNT)]),
        Some(11) => Answer::Policy,
        _ => Answer::Pass,
    }
}

/// Plays a game to its end, or for `most` answers. Returns the last state and how many answers there were.
pub fn play(mut g: Game, rng: &mut Rng, most: usize) -> Result<(Game, usize), (Game, Answer, Refused)> {
    for answers in 0..most {
        let Some(p) = g.next_player() else { return Ok((g, answers)) };
        let answer = random_answer(&g, p, rng);
        g.answer_or_break(p, &answer).map_err(|why| (g, answer, why))?;
    }
    Ok((g, most))
}
