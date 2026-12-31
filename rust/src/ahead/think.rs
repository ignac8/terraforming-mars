//! Thinking about one question: play-outs of the best few answers.
//!
//! No clock and no threads here. The limit is counted as work, and `time_left` can end it from outside. Several threads can think about the same
//! question: each has its own deals, and what they have found is added up again and again, see `Together`.

use super::ideas::ideas;
use super::pairs::{better_order, pairs};
use super::sells::{sales, sold_for, wish};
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
    /// Whether to try two actions of a turn together, and to turn them round if that is better in something and worse in nothing.
    pub pairs: bool,
    pub order: bool,
    /// Whether to try to sell cards for what the bot would like best, not only for milestones and awards.
    pub wish: bool,
    /// Whether to note what the answers differ in. The thought is the same without it.
    pub why: bool,
    /// Whether a map with numbers of its own gets them, see `Mind::of`.
    pub maps: bool,
    /// The weights of these names, see `Weights`. So the site can choose them for each number of players.
    pub finish: f64,
    pub grow_fed: f64,
    pub grow_whole: f64,
    /// How much the player misjudges cards, and who it is: see `Mind::misjudging`. 0: not at all.
    pub misjudge: f64,
    pub person: u32,
    /// Answers to try besides, such as the one that a person gave. With 0 `ideas` they are the only ones.
    pub given: [Option<Answer>; 2],
}

impl Plan {
    pub const USUAL: Plan = Plan {
        work: 1_000_000,
        ideas: 12,
        deals: 12,
        drop: 3.5,
        little: 0.003,
        trust: 1.0,
        pairs: false,
        order: false,
        wish: false,
        why: false,
        maps: false,
        finish: 0.0,
        grow_fed: 0.0,
        grow_whole: 0.0,
        misjudge: 0.0,
        person: 0,
        given: [None; 2],
    };
}

/// Deals that every answer gets before one can be out, or better than the bot's own.
const FIRST_DEALS: usize = 8;

/// Where there are pairs of actions to try, they get one part in so many of the work, against the best single answer.
const PAIRS_WORK: usize = 4;
/// A pair has to be ahead of that by so many standard errors.
const PAIRS_TRUST: f64 = 2.0;
/// `MOST_SUMS` in `RustBot.ts` has room for so many.
const MOST_PAIRS: usize = 24;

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
        Sums { answers, facts: if why { fact::COUNT } else { 0 }, all: vec![0.0; Sums::room(answers, why)] }
    }

    /// The length of the list for so many answers.
    fn room(answers: usize, why: bool) -> usize {
        let facts = if why { fact::COUNT } else { 0 };
        2 + (3 + facts) * answers + (3 + 2 * facts) * answers * answers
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
    /// The second action of the turn that it was tried with, if that isn't left to the bot.
    pub then: Option<Answer>,
    /// The mean over its play-outs.
    pub worth: f64,
    pub deals: usize,
    /// How far it is ahead of the bot's own answer on the same deals, and the standard error of that.
    pub ahead: f64,
    pub error: f64,
}

/// Why thinking has ended.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug, Default)]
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
    /// The first is the bot's own answer. Pairs of actions come last.
    pub tried: Vec<Tried>,
    /// Whose play-outs `answer` had.
    pub chosen: usize,
    /// The answer to give: that of `chosen`, or its second action if that is better first.
    pub answer: Option<Answer>,
    pub work: usize,
    pub ended: Ended,
    singles: Sums,
    /// The play-outs of the pairs and of the single answer that they had to beat, with the place of that one.
    pairs: Option<(Sums, usize)>,
}

impl Thought {
    /// The sums where this answer was tried against `against`. `None`: they have no games in common.
    fn sums(&self, answer: usize, against: usize) -> Option<&Sums> {
        let is_single = |one: usize| one < self.singles.answers;
        match &self.pairs {
            _ if is_single(answer) && is_single(against) => Some(&self.singles),
            Some((sums, best)) if [answer, against].iter().all(|one| !is_single(*one) || one == best) => Some(sums),
            _ => None,
        }
    }

    /// `ahead`: a mean, its standard error and the number of deals. Through the best single answer where the two have no deals in common.
    fn compare(&self, one: usize, other: usize, ahead: impl Fn(&Sums, usize, usize) -> (f64, f64, f64)) -> (f64, f64, f64) {
        if let Some(sums) = self.sums(one, other) {
            return ahead(sums, one, other);
        }
        let Some(&(_, best)) = self.pairs.as_ref() else { return (0.0, 0.0, 0.0) };
        let parts = [(one, best), (best, other)].map(|(one, other)| self.sums(one, other).map_or((0.0, 0.0, 0.0), |sums| ahead(sums, one, other)));
        let [(a, a_error, a_deals), (b, b_error, b_deals)] = parts;
        (a + b, a_error.hypot(b_error), a_deals.min(b_deals))
    }

    /// How far the first answer is ahead of the second, the standard error of that, and over how many deals.
    pub fn ahead(&self, one: usize, other: usize) -> (f64, f64, f64) {
        self.compare(one, other, |sums, one, other| sums.ahead_so_far(one, other))
    }

    /// The same for a fact, see `fact`. Only if the plan has asked why.
    pub fn more(&self, one: usize, other: usize, fact: usize) -> (f64, f64, f64) {
        self.compare(one, other, |sums, one, other| sums.more_so_far(one, other, fact))
    }

    /// The means of the facts of an answer. Only if the plan has asked why.
    pub fn facts(&self, answer: usize) -> Facts {
        let Some(sums) = self.sums(answer, answer) else { return [0.0; fact::COUNT] };
        let at = sums.of(answer);
        std::array::from_fn(|i| sums.all[at + 3 + i] / sums.all[at].max(1.0))
    }

    /// Whether the rules allowed the answer in all play-outs.
    pub fn is_allowed(&self, answer: usize) -> bool {
        self.sums(answer, answer).is_none_or(|sums| sums.is_allowed(answer))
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
    let mut lines: Vec<Line> = answers.iter().map(|&answer| (answer, None)).collect();
    if sells {
        for (sale, claim) in sales(bot, &copy, p) {
            lines.insert(1, (sale, Some(claim)));
        }
        if plan.wish
            && let Some((sale, wish)) = wish(bot, &copy, p)
        {
            lines.insert(1, (sale, Some(wish)));
        }
    }
    let singles = lines.len();
    if plan.pairs && !only_given {
        // Apart from the rest: with more ideas at once the luckiest wins more often
        lines.extend(pairs(bot, &copy, p, &answers).into_iter().take(MOST_PAIRS));
    }
    let has_pairs = lines.len() > singles;

    // Both races in one list, so that the threads understand each other whichever of them they are at
    let mut shared = vec![0.0; Sums::room(singles, plan.why) + if has_pairs { Sums::room(lines.len(), plan.why) } else { 0 }];
    let later = if has_pairs { plan.work / PAIRS_WORK } else { 0 };
    let kept = if has_pairs { Some(time_left(0) / PAIRS_WORK as f64).filter(|part| part.is_finite()).unwrap_or(0.0) } else { 0.0 };
    let among: Vec<usize> = (0..singles).collect();
    let first = Plan { work: plan.work - later, ..*plan };
    let race = Race { bot, sight, plan: &first, seed, lines: &lines[..singles], start: 0 };
    let found = race.run(&among, &mut shared, rng, &mut |work| time_left(work) - kept, together);
    let mut thought = Thought { chosen: found.chosen, work: found.work(), ended: found.ended, singles: found.sums, ..Thought::default() };
    thought.tried = found.tried;
    if has_pairs {
        // The work of this thread so far
        let work = shared[Sums::WORK] as usize;
        let among: Vec<usize> = std::iter::once(thought.chosen).chain(singles..lines.len()).collect();
        let second = Plan { work: later, trust: PAIRS_TRUST, ..*plan };
        let race = Race { bot, sight, plan: &second, seed: seed ^ 0x2545_f491, lines: &lines, start: Sums::room(singles, plan.why) };
        let found = race.run(&among, &mut shared, Rng::Mulberry(race.seed), &mut |more| time_left(work + more), together);
        let best = std::mem::replace(&mut thought.chosen, found.chosen);
        thought.work += found.work();
        thought.ended = thought.ended.max(found.ended);
        thought.tried.extend(&found.tried[singles..]);
        thought.pairs = Some((found.sums, best));
    }
    let Tried { answer, then, .. } = thought.tried[thought.chosen];
    thought.answer = Some(answer);
    if plan.order && !only_given && copy.waiting[p] == Waiting::Menu {
        let mut dice = Rng::Mulberry(seed);
        let tables = [copy, sight.imagine(&mut dice), sight.imagine(&mut dice)];
        thought.answer = better_order(bot, p, &tables, &(answer, then)).or(thought.answer);
    }
    Ok(thought)
}

/// An answer, and the second action of the same turn if it isn't left to the bot.
pub type Line = (Answer, Option<Answer>);

/// Play-outs of some lines against each other.
struct Race<'a> {
    bot: &'a Bot<'a>,
    sight: &'a Sight,
    plan: &'a Plan,
    seed: u32,
    lines: &'a [Line],
    /// Where its sums are in the list that the threads share.
    start: usize,
}

/// What came of a race.
struct Found {
    tried: Vec<Tried>,
    chosen: usize,
    ended: Ended,
    sums: Sums,
}

impl Found {
    fn work(&self) -> usize {
        self.sums.all[Sums::WORK] as usize
    }
}

impl Race<'_> {
    /// Goes on until the best is clear or the work is done. `among`: the places of the lines that take part. The first of them is chosen if none is
    /// better by enough, and how far the others are ahead is meant against it. `shared`: the sums of this thread in all races.
    fn run(&self, among: &[usize], shared: &mut [f64], mut rng: Rng, time_left: &mut dyn FnMut(usize) -> f64, together: &mut Together) -> Found {
        let &Race { bot, sight, plan, seed, lines, start } = self;
        let p = sight.seat.p;
        let mut own = Sums::new(lines.len(), plan.why);
        let tried = lines.iter().map(|&(answer, then)| Tried { answer, then, worth: 0.0, deals: 0, ahead: 0.0, error: 0.0 }).collect();
        if among.len() < 2 {
            return Found { tried, chosen: among[0], ended: Ended::Alone, sums: own };
        }
        if together.number > 0 {
            // The answers are the same in all threads, the deals are not
            rng = Rng::Mulberry(seed ^ together.number.wrapping_mul(0x9e37_79b9));
        }
        let (threads, clock) = (together.count.max(1), together.clock);
        let mut all = own.clone();
        let mut share = |own: &Sums, all: &mut Sums| {
            let here = start..start + own.all.len();
            shared[here.clone()].copy_from_slice(&own.all);
            let mut of_all = shared.to_vec();
            (together.add_up)(&mut of_all);
            all.all.copy_from_slice(&of_all[here]);
        };
        share(&own, &mut all);
        let mut still = among.to_vec();
        let (mut work, mut play_outs, mut next_look) = (0, 0, FIRST_DEALS);
        let (begin, since) = (time_left(0), clock.map(|clock| clock()));
        let mut ended = Ended::Work;
        while still.len() > 1 && (all.all[Sums::WORK] < plan.work as f64 || all.all[Sums::DEALS] < 2.0) {
            let left = time_left(work);
            if left <= 0.0 {
                ended = Ended::Time;
                break;
            }
            let missing = FIRST_DEALS as f64 - all.all[Sums::DEALS];
            if left.is_finite() && play_outs > 0 && missing > 0.0 {
                let spent = clock.zip(since).map_or(begin - left, |(clock, since)| clock() - since);
                let each = spent / play_outs as f64;
                let enough_for = left * threads as f64 / (each * missing);
                if enough_for < 2.0 {
                    ended = Ended::Time;
                    break;
                }
                still.truncate(enough_for as usize);
            }
            let is_first = play_outs == 0;
            play_outs += still.len();
            // The same deal for all answers
            let table = sight.imagine(&mut rng);
            let outcomes: Vec<_> = still.iter().map(|&i| (i, play_out(bot, p, table, lines[i], &mut work, plan.why))).collect();
            own.add(&outcomes);
            own.all[Sums::WORK] = work as f64;
            share(&own, &mut all);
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
            ended = Ended::Sure;
        }
        let best = all.best_of(&still).unwrap_or(among[0]);
        // The first one, unless another one is ahead by enough, and not by luck in a few deals
        let is_better = all.ahead(best, among[0]).is_some_and(|(ahead, error)| ahead > plan.trust * error);
        let chosen = if !all.is_allowed(among[0]) || is_better { best } else { among[0] };
        let mut found = Found { tried, chosen, ended, sums: all };
        for (i, tried) in found.tried.iter_mut().enumerate().filter(|&(i, _)| found.sums.is_allowed(i)) {
            (tried.worth, tried.deals) = (found.sums.mean(i), found.sums.play_outs(i));
            (tried.ahead, tried.error, _) = found.sums.ahead_so_far(i, among[0]);
        }
        found
    }
}

/// More answers than any game of bots needs: a play-out that goes on longer is broken.
const MOST_ANSWERS: usize = 5000;

/// What comes of the game after this answer, with bots in all seats. `None`: the answer isn't allowed, or a bot has none.
///
/// `then`: the second action of the turn. If it isn't allowed, the bot chooses one.
fn play_out(bot: &Bot, me: P, mut g: Game, (answer, mut then): Line, work: &mut usize, why: bool) -> Option<Outcome> {
    let mut bot = bot.for_a_copy();
    used(&mut bot, me, &answer);
    g.answer(me, &answer).ok()?;
    *work += 1;
    for _ in 0..MOST_ANSWERS {
        let Some(p) = g.next_player() else {
            return g.is_over().then(|| Outcome { worth: worth(&g, me), facts: if why { facts(&g, me) } else { [0.0; fact::COUNT] } });
        };
        let next = then.take_if(|_| g.waiting[p] == Waiting::Menu).filter(|next| p == me && g.players[me].actions > 0 && g.answer(me, next).is_ok());
        if let Some(next) = next {
            used(&mut bot, me, &next);
        } else {
            let answer = bot.answer(&g, p).ok()?;
            g.answer(p, &answer).ok()?;
        }
        *work += 1;
    }
    None
}

/// Tells the bot which card a player has used.
pub(super) fn used(bot: &mut Bot, p: P, answer: &Answer) {
    match *answer {
        Answer::Action(card) | Answer::Play(card, _) => bot.used(p, card),
        Answer::Project(..) => bot.used(p, crate::def::Card::NONE),
        _ => {}
    }
}
