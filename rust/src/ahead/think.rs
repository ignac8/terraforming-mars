//! Thinking about one question: play-outs of the best few answers.
//!
//! No clock and no threads here. The limit is counted as work, and `time_left` can end it from outside. Several threads can think about the same
//! question: each has its own deals, and what they have found is added up again and again, see `Together`.

use super::ideas::ideas;
use super::sells::{sales, sold_for};
use super::sight::{Odd, Sight};
use crate::bot::{Bot, NoAnswer};
use crate::def::MONEY;
use crate::jobs::*;
use crate::rng::Rng;
use crate::state::*;

/// What a game that is over is worth to a player: the chance to win that such a lead has if the other cards had fallen a little differently.
/// Points count, but around an equal game they count most.
fn worth(g: &Game, p: P) -> f64 {
    /// The lead with a chance of 73%.
    const LEAD: f64 = 8.0;
    1.0 / (1.0 + (-lead(g, p) / LEAD).exp())
}

/// What decides the place of a player: the points, and the M€ among players with the same points.
fn standing(g: &Game, p: P) -> (i16, i16) {
    (g.points(p), g.players[p].stock[MONEY])
}

/// How many points a player is ahead of the best other one. The M€ decide a tie, so there they are worth up to half a point.
fn lead(g: &Game, p: P) -> f64 {
    let (points, money) = standing(g, p);
    let (best, most) = g.others(p).map(|other| standing(g, other)).max().unwrap_or((0, 0));
    let richer = if points == best { (money - most) as f64 } else { 0.0 };
    (points - best) as f64 + 0.5 * richer / (richer.abs() + 10.0)
}

/// What is noted of a game that is over, to tell people what an answer changes: the points by kind as in `Game::points_by_kind`, and then these.
/// The answer doesn't depend on it.
pub type Facts = [f64; fact::COUNT];

pub mod fact {
    /// The points of the best opponent.
    pub const OPPONENT: usize = 6;
    pub const PLACE: usize = 7;
    pub const GENERATIONS: usize = 8;
    /// The production of M€ at the end.
    pub const INCOME: usize = 9;
    pub const COUNT: usize = 10;
}

fn facts(g: &Game, p: P) -> Facts {
    let mut found = [0.0; fact::COUNT];
    let kinds = g.points_by_kind(p);
    found.iter_mut().zip(kinds).for_each(|(fact, points)| *fact = points as f64);
    found[fact::OPPONENT] = g.others(p).map(|other| g.points(other)).max().unwrap_or(0) as f64;
    found[fact::PLACE] = 1.0 + g.others(p).filter(|&other| standing(g, other) > standing(g, p)).count() as f64;
    found[fact::GENERATIONS] = g.generation as f64;
    found[fact::INCOME] = g.players[p].production[MONEY] as f64;
    found
}

/// What came of one play-out.
#[derive(Clone, Copy)]
struct Outcome {
    worth: f64,
    /// Zeros unless somebody wants to know why.
    facts: Facts,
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
    /// Whether to note what the answers differ in. The thought is the same without it.
    pub why: bool,
    /// How much the player misjudges cards, and who it is: see `Mind::misjudging`. 0: not at all.
    pub misjudge: f64,
    pub person: u32,
    /// Answers to try besides, such as the one that a person gave. With 0 `ideas` they are the only ones.
    pub given: [Option<Answer>; 2],
}

impl Plan {
    pub const USUAL: Plan =
        Plan { work: 1_000_000, ideas: 12, deals: 12, drop: 3.5, little: 0.003, trust: 1.0, why: false, misjudge: 0.0, person: 0, given: [None; 2] };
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
#[derive(Clone, Debug, Default)]
struct Sums {
    answers: usize,
    /// How many `Facts` are in it: all or none.
    facts: usize,
    /// The work and the deals. For each answer its play-outs, their worths, how often it wasn't allowed, and its facts. For each two answers the
    /// deals that both have played, how far the first is ahead there, as it is and squared, and the same two numbers for each fact.
    all: Vec<f64>,
}

impl Sums {
    const WORK: usize = 0;
    const DEALS: usize = 1;

    fn new(answers: usize, why: bool) -> Sums {
        let facts = if why { fact::COUNT } else { 0 };
        Sums { answers, facts, all: vec![0.0; 2 + (3 + facts) * answers + (3 + 2 * facts) * answers * answers] }
    }

    fn of(&self, answer: usize) -> usize {
        2 + (3 + self.facts) * answer
    }

    fn pair(&self, one: usize, other: usize) -> usize {
        self.of(self.answers) + (3 + 2 * self.facts) * (one * self.answers + other)
    }

    /// Adds a deal: what came of these answers.
    fn add(&mut self, outcomes: &[(usize, Option<Outcome>)]) {
        self.all[Sums::DEALS] += 1.0;
        for &(one, outcome) in outcomes {
            let at = self.of(one);
            let Some(Outcome { worth, facts }) = outcome else {
                self.all[at + 2] += 1.0;
                continue;
            };
            self.all[at] += 1.0;
            self.all[at + 1] += worth;
            for (i, fact) in facts[..self.facts].iter().enumerate() {
                self.all[at + 3 + i] += fact;
            }
            for &(other, than) in outcomes {
                if let Some(than) = than {
                    let at = self.pair(one, other);
                    self.all[at] += 1.0;
                    self.all[at + 1] += worth - than.worth;
                    self.all[at + 2] += (worth - than.worth).powi(2);
                    for i in 0..self.facts {
                        let more = facts[i] - than.facts[i];
                        self.all[at + 3 + 2 * i] += more;
                        self.all[at + 4 + 2 * i] += more * more;
                    }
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
        self.mean_of(self.all[self.pair(one, other)], self.pair(one, other) + 1)
    }

    /// How much more of a fact the first has than the second, in the same way.
    fn more_so_far(&self, one: usize, other: usize, fact: usize) -> (f64, f64, f64) {
        self.mean_of(self.all[self.pair(one, other)], self.pair(one, other) + 3 + 2 * fact)
    }

    /// The mean over so many deals and its standard error, from a sum and the sum of squares at this place.
    fn mean_of(&self, deals: f64, at: usize) -> (f64, f64, f64) {
        let (sum, squares) = (self.all[at], self.all[at + 1]);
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

/// Why thinking has ended.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Ended {
    /// There was only one answer to try.
    #[default]
    Alone,
    /// All other answers are out: behind, or no better in any way that matters.
    Sure,
    Work,
    Time,
}

/// What thinking about one question has come to.
#[derive(Clone, Debug, Default)]
pub struct Thought {
    /// The first is the bot's own answer.
    pub tried: Vec<Tried>,
    pub chosen: usize,
    pub work: usize,
    pub ended: Ended,
    sums: Sums,
}

impl Thought {
    /// How far the first answer is ahead of the second over the deals that both have played, the standard error of that, and how many deals.
    pub fn ahead(&self, one: usize, other: usize) -> (f64, f64, f64) {
        self.sums.ahead_so_far(one, other)
    }

    /// The same for a fact, see `fact`. Only if the plan has asked why.
    pub fn more(&self, one: usize, other: usize, fact: usize) -> (f64, f64, f64) {
        self.sums.more_so_far(one, other, fact)
    }

    /// The means of the facts of an answer. Only if the plan has asked why.
    pub fn facts(&self, answer: usize) -> Facts {
        let at = self.sums.of(answer);
        std::array::from_fn(|i| self.sums.all[at + 3 + i] / self.sums.all[at].max(1.0))
    }

    /// Whether the rules allowed the answer in all play-outs.
    pub fn is_allowed(&self, answer: usize) -> bool {
        self.sums.is_allowed(answer)
    }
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
    let mut thinking = bot.for_a_copy();
    thinking.thinks = Some(p);
    let bot = &thinking;
    let only_given = plan.ideas == 0 && plan.given[0].is_some();
    let mut answers = if only_given { Vec::new() } else { ideas(bot, &copy, p, plan.ideas)? };
    let sells = bot.mind.sells && !only_given;
    if sells && let Some(claim) = sold_for(bot, &copy, p) {
        // As the bot's own answer, so that after a sale something else has to be clearly better
        answers.retain(|answer| *answer != claim);
        answers.insert(0, claim);
    }
    for answer in plan.given.into_iter().flatten() {
        if !answers.contains(&answer) {
            // Early in the list, because its end is left out when there is little time or work
            answers.insert(answers.len().min(1), answer);
        }
    }
    // Each with the answer that has to follow in the same turn, if it isn't left to the bot
    let mut answers: Vec<(Answer, Option<Answer>)> = answers.into_iter().map(|answer| (answer, None)).collect();
    if sells {
        for (sale, claim) in sales(bot, &copy, p) {
            answers.insert(1, (sale, Some(claim)));
        }
    }
    let tried = answers.iter().map(|&(answer, _)| Tried { answer, worth: 0.0, deals: 0, ahead: 0.0, error: 0.0 }).collect();
    let mut thought = Thought { tried, ..Thought::default() };
    if answers.len() < 2 {
        return Ok(thought);
    }

    if together.number > 0 {
        // The answers are the same in all threads, the deals are not
        rng = Rng::Mulberry(seed ^ together.number.wrapping_mul(0x9e37_79b9));
    }
    let threads = together.count.max(1);
    let mut own = Sums::new(answers.len(), plan.why);
    let mut all = own.clone();
    (together.add_up)(&mut all.all);
    let mut still: Vec<usize> = (0..answers.len()).collect();
    let (mut work, mut play_outs, mut next_look) = (0, 0, FIRST_DEALS);
    let (start, since) = (time_left(0), together.clock.map(|clock| clock()));
    thought.ended = Ended::Work;
    while still.len() > 1 && (all.all[Sums::WORK] < plan.work as f64 || all.all[Sums::DEALS] < 2.0) {
        let left = time_left(work);
        if left <= 0.0 {
            thought.ended = Ended::Time;
            break;
        }
        let missing = FIRST_DEALS as f64 - all.all[Sums::DEALS];
        if left.is_finite() && play_outs > 0 && missing > 0.0 {
            let spent = together.clock.zip(since).map_or(start - left, |(clock, since)| clock() - since);
            let each = spent / play_outs as f64;
            let enough_for = left * threads as f64 / (each * missing);
            if enough_for < 2.0 {
                thought.ended = Ended::Time;
                break;
            }
            still.truncate(enough_for as usize);
        }
        let is_first = play_outs == 0;
        play_outs += still.len();
        // The same deal for all answers
        let table = sight.imagine(&mut rng);
        let outcomes: Vec<_> = still.iter().map(|&i| (i, play_out(bot, p, table, answers[i], &mut work, plan.why))).collect();
        own.add(&outcomes);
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
    if still.len() < 2 {
        thought.ended = Ended::Sure;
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
    thought.sums = all;
    Ok(thought)
}

/// More answers than any game of bots needs: a play-out that goes on longer is broken.
const MOST_ANSWERS: usize = 5000;

/// What comes of the game after this answer, with bots in all seats. `None`: the answer isn't allowed, or a bot has none.
///
/// `then`: the second action of the turn. If it isn't allowed, the bot chooses one.
fn play_out(bot: &Bot, me: P, mut g: Game, (answer, mut then): (Answer, Option<Answer>), work: &mut usize, why: bool) -> Option<Outcome> {
    let mut bot = bot.for_a_copy();
    used(&mut bot, me, &answer);
    g.answer(me, &answer).ok()?;
    *work += 1;
    for _ in 0..MOST_ANSWERS {
        let Some(p) = g.next_player() else {
            return g.is_over().then(|| Outcome { worth: worth(&g, me), facts: if why { facts(&g, me) } else { [0.0; fact::COUNT] } });
        };
        let next = then.take_if(|_| g.waiting[p] == Waiting::Menu).filter(|next| p == me && g.players[me].actions > 0 && g.answer(me, next).is_ok());
        if next.is_none() {
            let answer = bot.answer(&g, p).ok()?;
            g.answer(p, &answer).ok()?;
        }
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
