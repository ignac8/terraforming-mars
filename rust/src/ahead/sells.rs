//! Selling cards to pay for a milestone, an award or the best wish. The bot itself only sells when the game is as good as over.

use crate::answer::Menu;
use crate::bot::Bot;
use crate::def::*;
use crate::jobs::{Answer, Waiting};
use crate::state::*;

/// More sales than this take too much work from other answers.
const MOST: usize = 2;
/// Larger sales for a wish were never worth it with 3 and more players.
const MOST_FOR_A_WISH: usize = 6;

/// Milestones and the award that a player should think of with so much more money, with their prices. An award only if the bot itself would fund
/// it then: anybody with a hand can sell enough for some award. Whether they are allowed isn't checked.
fn claims(bot: &Bot, g: &Game, p: P, is_near: impl Fn(i16) -> bool) -> Vec<(Answer, i16)> {
    let mut found = Vec::new();
    let (milestone, award) = (g.milestone_cost(p), g.award_cost(p));
    if is_near(milestone) {
        found.extend((0..g.goals().milestones.len() as u8).map(|i| (Answer::Milestone(i), milestone)));
    }
    if is_near(award) {
        let mut rich = *g;
        rich.players[p].stock[MONEY] += award - g.spendable_money(p);
        let mut bot = bot.for_a_copy();
        bot.ideas = Some(Vec::new());
        let asked = bot.answer(&rich, p);
        let ideas = bot.ideas.take().filter(|_| asked.is_ok()).unwrap_or_default();
        let awards = ideas.into_iter().filter(|idea| idea.wanted && matches!(idea.answer, Answer::Award(_)));
        found.extend(awards.max_by(|a, b| a.score.total_cmp(&b.score)).map(|idea| (idea.answer, award)));
    }
    found
}

fn has_turn(g: &Game, p: P) -> bool {
    g.phase == Phase::Action && g.waiting[p] == Waiting::Menu && !g.is_short(p)
}

/// Sales that just pay for a milestone or an award, with the claim that has to follow as the second action of the turn. Only for what can't be
/// paid without a sale and is allowed right after it.
///
/// Sold is what is worth least at first sight. `g` has to be a copy of the game.
pub fn sales(bot: &Bot, g: &Game, p: P) -> Vec<(Answer, Answer)> {
    if !has_turn(g, p) || g.players[p].actions > 0 {
        return Vec::new();
    }
    let hand: CardSet = g.cards(Zone::Hand, p).collect();
    let missing = |cost: i16| cost - g.spendable_money(p);
    let claims = claims(bot, g, p, |cost| (1..=hand.len() as i16).contains(&missing(cost)));
    if claims.is_empty() {
        return Vec::new();
    }
    let mut worths = bot.worths(g, p, &hand);
    worths.sort_by(|a, b| a.1.total_cmp(&b.1));
    let sale = |cost: i16| Answer::Sell(worths.iter().take(missing(cost) as usize).map(|one| one.0).collect());
    let sold = claims.into_iter().map(|(claim, cost)| (sale(cost), claim));
    sold.filter(|(sale, claim)| {
        let mut then = *g;
        then.answer(p, sale).is_ok() && then.waiting[p] == Waiting::Menu && then.answer(p, claim).is_ok()
    })
    .take(MOST)
    .collect()
}

/// The sale that just pays for the card or the project that the bot would like best of all if it had sold its whole hand, with that as the second
/// action of the turn. Never sells what it pays for. `g` has to be a copy of the game.
pub fn wish(bot: &Bot, g: &Game, p: P) -> Option<(Answer, Answer)> {
    let hand: CardSet = g.cards(Zone::Hand, p).collect();
    if !has_turn(g, p) || g.players[p].actions > 0 || hand.is_empty() {
        return None;
    }
    let with = |more: usize| {
        let mut rich = *g;
        rich.players[p].stock[MONEY] += more as i16;
        rich
    };
    // The best first
    let wanted = |g: &Game| {
        let mut bot = bot.for_a_copy();
        bot.ideas = Some(Vec::new());
        let asked = bot.answer(g, p);
        let mut ideas = bot.ideas.take().filter(|_| asked.is_ok()).unwrap_or_default();
        ideas.retain(|idea| idea.wanted);
        ideas.sort_by(|a, b| b.score.total_cmp(&a.score));
        ideas.into_iter().map(|idea| idea.answer).collect::<Vec<_>>()
    };
    let wish = *wanted(&with(hand.len())).first()?;
    let is_paid = |menu: &Menu| match wish {
        Answer::Play(card, _) => menu.cards.has(card),
        Answer::Project(which, _) => menu.projects >> which & 1 == 1,
        // Claims have their own sales, and the rest costs little or no money
        _ => true,
    };
    if is_paid(&g.menu(p)) {
        return None;
    }
    let mut worths = bot.worths(g, p, &hand);
    worths.sort_by(|a, b| a.1.total_cmp(&b.1));
    let spare: Vec<Card> = worths.iter().map(|one| one.0).filter(|&card| !matches!(wish, Answer::Play(own, _) if own == card)).collect();
    let most = if g.count() > 2 { MOST_FOR_A_WISH } else { usize::MAX };
    let count = (1..=spare.len().min(most)).find(|&count| is_paid(&with(count).menu(p)))?;
    let sale = Answer::Sell(spare.into_iter().take(count).collect());
    let mut then = *g;
    then.answer(p, &sale).ok()?;
    // Paid as the bot pays with what it has then
    let next = wanted(&then).into_iter().find(|answer| answer.is_same(&wish))?;
    then.answer(p, &next).is_ok().then_some((sale, next))
}

/// The claim that a sale was probably for: at the second action of a turn the money is exactly its price. Nobody remembers the plan between two
/// actions.
pub fn sold_for(bot: &Bot, g: &Game, p: P) -> Option<Answer> {
    if !has_turn(g, p) || g.players[p].actions != 1 {
        return None;
    }
    let claims = claims(bot, g, p, |cost| cost > 0 && cost == g.spendable_money(p));
    claims.into_iter().map(|one| one.0).find(|claim| { *g }.answer(p, claim).is_ok())
}
