//! Thinking about one question: play-outs of the best few answers.
//!
//! No clock and no threads here. The limit is counted as work, and `time_left` can end it from outside.

use super::ideas::ideas;
use super::sight::{Odd, Sight};
use crate::bot::{Bot, NoAnswer};
use crate::jobs::*;
use crate::rng::Rng;
use crate::state::*;

/// What a game that is over is worth to a player: the chance to win that such a lead has if the other cards had fallen a little differently.
/// Points count, but around an equal game they count most.
fn worth(g: &Game, p: P) -> f64 {
    /// The lead with a chance of 73%.
    const LEAD: f64 = 8.0;
    let ahead = (g.points(p) - g.others(p).map(|other| g.points(other)).max().unwrap_or(0)) as f64;
    1.0 / (1.0 + (-ahead / LEAD).exp())
}

/// How a player thinks.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Plan {
    /// Answers of bots in play-outs for one question. Less than a tenth of a millisecond each.
    pub work: usize,
    /// How many answers to try.
    pub ideas: usize,
    /// Every answer should get so many deals. If the work isn't enough for that, fewer answers are tried.
    pub deals: usize,
    /// An answer is out as soon as it is behind the best one by so many standard errors.
    pub drop: f64,
    /// An answer is also out if it can't be better than the best one by more than this, with `drop` standard errors in its favour. That
    /// saves time where nothing depends on the answer.
    pub little: f64,
    /// Another answer than the bot's has to be ahead of it by so many standard errors.
    pub trust: f64,
}

impl Plan {
    pub const USUAL: Plan = Plan { work: 500_000, ideas: 6, deals: 12, drop: 2.5, little: 0.003, trust: 1.5 };
}

/// Deals that every answer gets before one can be out, or better than the bot's own.
const FIRST_DEALS: usize = 8;

/// An answer that was tried.
#[derive(Clone, Copy, Debug)]
pub struct Tried {
    pub answer: Answer,
    /// The mean over its play-outs.
    pub worth: f64,
    pub deals: usize,
    /// How far it is ahead of the bot's own answer on the same deals, and the standard error of that.
    pub ahead: f64,
    pub error: f64,
}

/// What thinking about one question has come to.
#[derive(Clone, Debug, Default)]
pub struct Thought {
    /// The first is the bot's own answer.
    pub tried: Vec<Tried>,
    pub chosen: usize,
    pub work: usize,
}

/// Why there is no answer.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Why {
    /// No game can be like this.
    Odd(Odd),
    /// The bot itself doesn't know one.
    Bot(NoAnswer),
}

impl From<Odd> for Why {
    fn from(odd: Odd) -> Why {
        Why::Odd(odd)
    }
}

impl From<NoAnswer> for Why {
    fn from(why: NoAnswer) -> Why {
        Why::Bot(why)
    }
}

/// Thinks about the question that the seat is asked. The same input gives the same thought, on every computer.
///
/// `bot` proposes the answers and plays all seats in the play-outs. It has to know which cards were used last (`used`).
/// `time_left` is asked before each deal, with the work done so far: how much there is in any unit, infinite without a limit. What is known at
/// the end decides. When time is short, fewer answers are tried, so that they get their first deals. When it isn't enough for two, the rest of it
/// isn't used.
pub fn think(bot: &Bot, sight: &Sight, plan: &Plan, seed: u32, time_left: &mut dyn FnMut(usize) -> f64) -> Result<Thought, Why> {
    sight.check()?;
    let p = sight.seat.p;
    let mut rng = Rng::Mulberry(seed);
    let copy = sight.imagine(&mut rng);
    let answers = ideas(bot, &copy, p, plan.ideas)?;
    let tried = answers.iter().map(|&answer| Tried { answer, worth: 0.0, deals: 0, ahead: 0.0, error: 0.0 }).collect();
    let mut thought = Thought { tried, chosen: 0, work: 0 };
    if answers.len() < 2 {
        return Ok(thought);
    }

    let mut worths: Vec<Vec<f64>> = vec![Vec::new(); answers.len()];
    let mut still: Vec<usize> = (0..answers.len()).collect();
    let (mut work, mut deals, mut play_outs) = (0, 0, 0);
    let start = time_left(0);
    while still.len() > 1 && (work < plan.work || deals < 2) {
        let left = time_left(work);
        if left <= 0.0 {
            break;
        }
        if left.is_finite() && (1..FIRST_DEALS).contains(&deals) {
            let each = (start - left) / play_outs as f64;
            let enough_for = left / (each * (FIRST_DEALS - deals) as f64);
            if enough_for < 2.0 {
                break;
            }
            still.truncate(enough_for as usize);
        }
        play_outs += still.len();
        // The same deal for all answers
        let table = sight.imagine(&mut rng);
        still.retain(|&i| match play_out(bot, p, table, &answers[i], &mut work) {
            Some(worth) => {
                worths[i].push(worth);
                true
            }
            None => {
                worths[i].clear();
                false
            }
        });
        deals += 1;
        if deals == 1 && plan.deals > 0 {
            let each = (work / still.len().max(1)).max(1);
            still.truncate((plan.work / (each * plan.deals)).max(2));
        }
        if deals >= FIRST_DEALS && deals % 4 == 0 {
            let Some(best) = best_of(&still, &worths) else { break };
            still.retain(|&i| i == best || !is_out(&worths[i], &worths[best], plan));
        }
    }
    let best = best_of(&still, &worths).unwrap_or(0);
    // The bot's own answer, unless another one is ahead by enough, and not by luck in a few deals
    let is_better = deals >= FIRST_DEALS && is_behind(&worths[0], &worths[best], plan.trust);
    thought.chosen = if worths[0].is_empty() || is_better { best } else { 0 };
    thought.work = work;
    for (tried, one) in thought.tried.iter_mut().zip(&worths) {
        (tried.worth, tried.deals) = (mean(one), one.len());
        (tried.ahead, tried.error) = ahead(one, &worths[0]);
    }
    Ok(thought)
}

/// More answers than any game of bots needs: a play-out that goes on longer is broken.
const MOST_ANSWERS: usize = 5000;

/// What comes of the game after this answer, with bots in all seats. `None`: the answer isn't allowed, or a bot has none.
fn play_out(bot: &Bot, me: P, mut g: Game, answer: &Answer, work: &mut usize) -> Option<f64> {
    let mut bot = bot.for_a_copy();
    used(&mut bot, me, answer);
    g.answer(me, answer).ok()?;
    *work += 1;
    for _ in 0..MOST_ANSWERS {
        let Some(p) = g.next_player() else { return g.is_over().then(|| worth(&g, me)) };
        let answer = bot.answer(&g, p).ok()?;
        g.answer(p, &answer).ok()?;
        *work += 1;
    }
    None
}

/// Tells the bot which card a player has used.
fn used(bot: &mut Bot, p: P, answer: &Answer) {
    match *answer {
        Answer::Action(card) | Answer::Play(card, _) => bot.used(p, card),
        Answer::Project(..) => bot.used(p, crate::def::Card::NONE),
        _ => {}
    }
}

fn mean(worths: &[f64]) -> f64 {
    worths.iter().sum::<f64>() / worths.len().max(1) as f64
}

fn best_of(among: &[usize], worths: &[Vec<f64>]) -> Option<usize> {
    among.iter().copied().reduce(|a, b| if mean(&worths[b]) > mean(&worths[a]) { b } else { a })
}

/// How far the first is ahead of the second over the deals that both have played, and the standard error of that.
fn ahead(one: &[f64], other: &[f64]) -> (f64, f64) {
    let count = one.len().min(other.len()) as f64;
    let ahead: Vec<f64> = one.iter().zip(other).map(|(one, other)| one - other).collect();
    let middle = mean(&ahead);
    let spread = ahead.iter().map(|value| (value - middle).powi(2)).sum::<f64>() / (count - 1.0).max(1.0);
    (middle, (spread / count.max(1.0)).sqrt())
}

/// Whether there is no hope that this answer is better than the best one by more than a little.
fn is_out(one: &[f64], best: &[f64], plan: &Plan) -> bool {
    let (ahead, error) = ahead(one, best);
    ahead + plan.drop * error < plan.little
}

/// Whether the first is behind the second by more than so many standard errors.
fn is_behind(one: &[f64], other: &[f64], errors: f64) -> bool {
    let (ahead, error) = ahead(one, other);
    -ahead > errors * error
}
