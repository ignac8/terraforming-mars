//! Thinking about one question: play-outs of the best few answers.
//!
//! No clock and no threads here. The limit is counted as work, and `time_left` can end it from outside. Several threads can think about the same
//! question: each has its own deals, and what they have found is added up again and again, see `Together`.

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
    pub const USUAL: Plan = Plan { work: 1_000_000, ideas: 12, deals: 12, drop: 3.5, little: 0.003, trust: 1.0 };
}

/// Deals that every answer gets before one can be out, or better than the bot's own.
const FIRST_DEALS: usize = 8;

/// The threads that think about the same question, as one of them sees it.
pub struct Together<'a> {
    /// The number of this thread. Each needs another one, from 0.
    pub number: u32,
    /// About how many there are.
    pub count: usize,
    /// Tells the others what this thread has found so far and adds to it what they have.
    pub add_up: &'a mut dyn FnMut(&mut [f64]),
    /// What time it is, in the unit of `time_left`. Needed where the end can move while the bot thinks.
    pub clock: Option<&'a dyn Fn() -> f64>,
}

/// Sums over deals, so that those of several threads can be added up. In one list, because they go from one thread to the other.
#[derive(Clone)]
struct Sums {
    answers: usize,
    /// The work and the deals. For each answer its play-outs, their worths and how often it wasn't allowed. For each two answers the deals that
    /// both have played, and how far the first is ahead there, as it is and squared.
    all: Vec<f64>,
}

impl Sums {
    const WORK: usize = 0;
    const DEALS: usize = 1;

    fn new(answers: usize) -> Sums {
        Sums { answers, all: vec![0.0; 2 + 3 * answers + 3 * answers * answers] }
    }

    fn of(&self, answer: usize) -> usize {
        2 + 3 * answer
    }

    fn pair(&self, one: usize, other: usize) -> usize {
        2 + 3 * self.answers + 3 * (one * self.answers + other)
    }

    /// Adds a deal: what came of these answers.
    fn add(&mut self, worths: &[(usize, Option<f64>)]) {
        self.all[Sums::DEALS] += 1.0;
        for &(one, worth) in worths {
            let at = self.of(one);
            let Some(worth) = worth else {
                self.all[at + 2] += 1.0;
                continue;
            };
            self.all[at] += 1.0;
            self.all[at + 1] += worth;
            for &(other, than) in worths {
                if let Some(than) = than {
                    let at = self.pair(one, other);
                    self.all[at] += 1.0;
                    self.all[at + 1] += worth - than;
                    self.all[at + 2] += (worth - than).powi(2);
                }
            }
        }
    }

    fn play_outs(&self, answer: usize) -> usize {
        self.all[self.of(answer)] as usize
    }

    fn mean(&self, answer: usize) -> f64 {
        self.all[self.of(answer) + 1] / self.all[self.of(answer)].max(1.0)
    }

    fn is_allowed(&self, answer: usize) -> bool {
        self.all[self.of(answer) + 2] == 0.0
    }

    /// The best of these answers, among those with enough deals if there are any.
    fn best_of(&self, among: &[usize]) -> Option<usize> {
        let better = |a, b| if self.mean(b) > self.mean(a) { b } else { a };
        let tried = among.iter().copied().filter(|&one| self.play_outs(one) >= FIRST_DEALS).reduce(better);
        tried.or_else(|| among.iter().copied().reduce(better))
    }

    /// How far the first is ahead of the second over the deals that both have played, and the standard error of that. `None` after too few.
    fn ahead(&self, one: usize, other: usize) -> Option<(f64, f64)> {
        let (ahead, error, deals) = self.ahead_so_far(one, other);
        (deals >= FIRST_DEALS as f64).then_some((ahead, error))
    }

    fn ahead_so_far(&self, one: usize, other: usize) -> (f64, f64, f64) {
        let at = self.pair(one, other);
        let (deals, sum, squares) = (self.all[at], self.all[at + 1], self.all[at + 2]);
        let mean = sum / deals.max(1.0);
        let spread = (squares - sum * mean).max(0.0) / (deals - 1.0).max(1.0);
        (mean, (spread / deals.max(1.0)).sqrt(), deals)
    }
}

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
    think_together(bot, sight, plan, seed, time_left, &mut Together { number: 0, count: 1, add_up: &mut |_| {}, clock: None })
}

/// As `think`, with other threads. All get the same `seed` and `plan`, whose work is for all of them. The thought of the first that ends counts,
/// and it contains what the others have found until then.
pub fn think_together(
    bot: &Bot,
    sight: &Sight,
    plan: &Plan,
    seed: u32,
    time_left: &mut dyn FnMut(usize) -> f64,
    together: &mut Together,
) -> Result<Thought, Why> {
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

    if together.number > 0 {
        // The answers are the same in all threads, the deals are not
        rng = Rng::Mulberry(seed ^ together.number.wrapping_mul(0x9e37_79b9));
    }
    let threads = together.count.max(1);
    let mut own = Sums::new(answers.len());
    let mut all = own.clone();
    (together.add_up)(&mut all.all);
    let mut still: Vec<usize> = (0..answers.len()).collect();
    let (mut work, mut play_outs, mut next_look) = (0, 0, FIRST_DEALS);
    let (start, since) = (time_left(0), together.clock.map(|clock| clock()));
    while still.len() > 1 && (all.all[Sums::WORK] < plan.work as f64 || all.all[Sums::DEALS] < 2.0) {
        let left = time_left(work);
        if left <= 0.0 {
            break;
        }
        let missing = FIRST_DEALS as f64 - all.all[Sums::DEALS];
        if left.is_finite() && play_outs > 0 && missing > 0.0 {
            let spent = together.clock.zip(since).map_or(start - left, |(clock, since)| clock() - since);
            let each = spent / play_outs as f64;
            let enough_for = left * threads as f64 / (each * missing);
            if enough_for < 2.0 {
                break;
            }
            still.truncate(enough_for as usize);
        }
        let is_first = play_outs == 0;
        play_outs += still.len();
        // The same deal for all answers
        let table = sight.imagine(&mut rng);
        let worths: Vec<_> = still.iter().map(|&i| (i, play_out(bot, p, table, &answers[i], &mut work))).collect();
        own.add(&worths);
        own.all[Sums::WORK] = work as f64;
        all.clone_from(&own);
        (together.add_up)(&mut all.all);
        still.retain(|&i| all.is_allowed(i));
        if is_first && plan.deals > 0 {
            let each = (work / still.len().max(1)).max(1);
            still.truncate((plan.work / (each * plan.deals)).max(2));
        }
        let deals = all.all[Sums::DEALS] as usize;
        if deals >= next_look {
            next_look = deals + 4 * threads;
            let Some(best) = all.best_of(&still) else { break };
            still.retain(|&i| i == best || !all.ahead(i, best).is_some_and(|(ahead, error)| ahead + plan.drop * error < plan.little));
        }
    }
    let best = all.best_of(&still).unwrap_or(0);
    // The bot's own answer, unless another one is ahead by enough, and not by luck in a few deals
    let is_better = all.ahead(best, 0).is_some_and(|(ahead, error)| ahead > plan.trust * error);
    thought.chosen = if !all.is_allowed(0) || is_better { best } else { 0 };
    thought.work = all.all[Sums::WORK] as usize;
    for (i, tried) in thought.tried.iter_mut().enumerate().filter(|&(i, _)| all.is_allowed(i)) {
        (tried.worth, tried.deals) = (all.mean(i), all.play_outs(i));
        (tried.ahead, tried.error, _) = all.ahead_so_far(i, 0);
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
