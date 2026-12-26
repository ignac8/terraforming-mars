//! One answer for the site: from what it tells about a seat to the words of the answer.

use crate::ahead::{Plan, think};
use crate::bot::{Bot, MIND};
use crate::def::Card;
use crate::jobs::Waiting;
use crate::state::*;
use crate::told::Told;
use crate::words::describe_answer;

/// The answer to `question`, and in a second line what the seat remembers for the next one. Or why there is none.
///
/// The first line is how to think, `plan NAME=VALUE ...` with fields of `Plan`, the rest what the site tells. Without work the bot answers at
/// once. `stop` is asked now and then whether time is up.
pub fn answer(question: &str, seed: u32, stop: &mut dyn FnMut() -> bool) -> Result<String, String> {
    let (plan, text) = question.split_once('\n').ok_or("no question")?;
    let plan = read_plan(plan)?;
    let told = Told::parse(text)?;
    let game = told.game()?;
    let memory = told.look(&game);
    let p = told.seat;
    let mut bot = Bot::new(&MIND, told.bots);
    if let Some(card) = told.used() {
        bot.used(p, card);
    }
    let answer = if plan.work == 0 {
        bot.answer(&game, p).map_err(|why| format!("no answer: {why:?}"))?
    } else {
        let mut sight = told.sight(&game, &memory);
        leave_corporations_of_bots(&mut sight.open, &game, told.bots, p);
        let thought = think(&bot, &sight, &plan, seed, &mut |_| stop()).map_err(|why| format!("no thought: {why:?}"))?;
        thought.tried[thought.chosen].answer
    };
    let mut after = game;
    if game.waiting[p] == Waiting::Start {
        // The site tells what other bots have picked, but not that they have answered
        game.others(p).for_each(|other| after.players[other].picked = Card::NONE);
    }
    after.answer(p, &answer).map_err(|why| format!("{} isn't allowed: {why:?}", describe_answer(&answer)))?;
    Ok(describe_answer(&answer) + "\n" + &memory.describe())
}

fn read_plan(text: &str) -> Result<Plan, String> {
    let mut plan = Plan { work: 0, ..Plan::USUAL };
    let settings = text.strip_prefix("plan").ok_or("no plan")?;
    for setting in settings.split_whitespace() {
        let (name, value) = setting.split_once('=').ok_or(format!("{setting} isn't NAME=VALUE"))?;
        let number: f64 = value.parse().ok().filter(|number: &f64| (0.0..=1e9).contains(number)).ok_or(format!("{name} can't be {value}"))?;
        match name {
            "work" => plan.work = number as usize,
            "ideas" => plan.ideas = number as usize,
            "deals" => plan.deals = number as usize,
            "drop" => plan.drop = number,
            "trust" => plan.trust = number,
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
