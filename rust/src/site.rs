//! One answer for the site: from what it tells about a seat to the words of the answer.

use crate::ahead::{Odd, Plan, Thought, Together, Why, think_together, why};
use crate::bot::{Bot, Mind};
use crate::def::Card;
use crate::jobs::Waiting;
use crate::state::*;
use crate::told::Told;
use crate::words::{describe_answer, parse_answer};

/// The answer to `question`, in a second line what the seat remembers for the next one, and in further lines what the site has in another way,
/// so that the bot does without it. With `why=1` the last lines are `ahead::why::describe`. Or why there is no answer.
///
/// The first line is how to think, `plan NAME=VALUE ...` with fields of `Plan`, the rest what the site tells. Without work the bot answers at
/// once. `time_left` is asked now and then. Threads that think about the same question get the same `question` and `seed`, see `Together`.
pub fn answer(question: &str, seed: u32, time_left: &mut dyn FnMut() -> f64, together: &mut Together) -> Result<String, String> {
    let (plan, text) = question.split_once('\n').ok_or("no question")?;
    let plan = read_plan(plan)?;
    let told = Told::parse(text)?;
    let (game, mut differences) = told.game_apart_from()?;
    let memory = told.look(&game);
    let p = told.seat;
    let mut mind = if plan.maps { Mind::of(&game.setup) } else { Mind::for_all_maps(&game.setup).clone() };
    if plan.misjudge > 0.0 {
        mind = mind.misjudging(plan.misjudge, plan.person);
    }
    (mind.weights.finish, mind.weights.grow_fed, mind.weights.grow_whole) = (plan.finish, plan.grow_fed, plan.grow_whole);
    let mut bot = Bot::new(&mind, told.bots);
    if let Some(card) = told.used() {
        bot.used(p, card);
    }
    let mut thought = None;
    if plan.work > 0 {
        let mut sight = told.sight(&game, &memory);
        leave_corporations_of_bots(&mut sight.open, &game, told.bots, p);
        match think_together(&bot, &sight, &plan, seed, &mut |_| time_left(), together) {
            Ok(found) => thought = Some(found),
            // By the rules here no game can be like this, so the site has others
            Err(Why::Odd(Odd(what))) => differences.push(format!("odd: {what}")),
            Err(why) => return Err(format!("no thought: {why:?}")),
        }
    }
    let answer = match &thought {
        Some(Thought { answer: Some(answer), .. }) => *answer,
        _ => bot.answer(&game, p).map_err(|why| format!("no answer: {why:?}"))?,
    };
    let mut after = game;
    if game.waiting[p] == Waiting::Start {
        // The site tells what other bots have picked, but not that they have answered
        game.others(p).for_each(|other| after.players[other].picked = Card::NONE);
    }
    after.answer(p, &answer).map_err(|why| format!("{} isn't allowed: {why:?}", describe_answer(&answer)))?;
    let why = plan.why.then(|| why::describe(&bot, &game, p, &answer, thought.as_ref(), &plan));
    Ok([describe_answer(&answer), memory.describe()].into_iter().chain(differences).chain(why).collect::<Vec<_>>().join("\n"))
}

fn read_plan(text: &str) -> Result<Plan, String> {
    let mut plan = Plan { work: 0, ..Plan::USUAL };
    let settings = text.strip_prefix("plan").ok_or("no plan")?;
    for setting in settings.split_whitespace() {
        let (name, value) = setting.split_once('=').ok_or(format!("{setting} isn't NAME=VALUE"))?;
        if name == "given" {
            // In the words of an answer, with : for the spaces
            let answer = parse_answer(&value.replace(':', " ")).ok_or(format!("{value} isn't an answer"))?;
            *plan.given.iter_mut().find(|place| place.is_none()).ok_or("too many answers are given")? = Some(answer);
            continue;
        }
        let number: f64 = value.parse().ok().filter(|number: &f64| (0.0..=1e9).contains(number)).ok_or(format!("{name} can't be {value}"))?;
        match name {
            "work" => plan.work = number as usize,
            "ideas" => plan.ideas = number as usize,
            "deals" => plan.deals = number as usize,
            "drop" => plan.drop = number,
            "trust" => plan.trust = number,
            "pairs" => plan.pairs = number > 0.0,
            "order" => plan.order = number > 0.0,
            "wish" => plan.wish = number > 0.0,
            "why" => plan.why = number > 0.0,
            "maps" => plan.maps = number > 0.0,
            "finish" => plan.finish = number,
            "growFed" => plan.grow_fed = number,
            "growWhole" => plan.grow_whole = number,
            "misjudge" => plan.misjudge = number,
            "person" => plan.person = number as u32,
            "little" => plan.little = number,
            _ => return Err(format!("no setting is called {name}")),
        }
    }
    Ok(plan)
}

/// Bots of one game take different corporations. In a play-out nobody has picked one yet, so what they have picked isn't offered there.
fn leave_corporations_of_bots(open: &mut Game, game: &Game, bots: u8, p: P) {
    if game.waiting[p] != Waiting::Start {
        return;
    }
    let taken = |card: Card| game.others(p).any(|other| bots >> other & 1 == 1 && game.players[other].picked == card);
    if let Some(&free) = game.corporations(p).iter().find(|&&card| !taken(card)) {
        open.offered.iter_mut().filter(|card| **card != Card::NONE && taken(**card)).for_each(|card| *card = free);
    }
}
