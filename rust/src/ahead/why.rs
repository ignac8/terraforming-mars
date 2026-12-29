//! A thought in words, for people to read after the game. It has no part in the answer.

use std::fmt::Write as _;

use super::think::{Ended, Plan, Thought, fact};
use crate::bot::Bot;
use crate::bot::worth::PARTS;
use crate::jobs::Answer;
use crate::state::*;
use crate::words::describe_answer;

/// So many other answers are told, those that came closest, and those that were given in any case.
const MOST_OTHERS: usize = 4;
/// Deals that two answers need in common before anything is said about what they differ in.
const ENOUGH_DEALS: f64 = 16.0;
/// Names for `fact`.
const FACTS: [&str; fact::COUNT] = ["rating", "milestones", "awards", "greeneries", "cities", "cards", "opponent", "place", "generations", "income"];

/// The answer and the closest others, one in each line, with what the play-outs say about them:
///
/// ```text
/// thought ENDED PLAY-OUTS TRIED
/// move WORTH POINTS PLACE DEALS AHEAD ERROR ANSWER
/// apart FACT=MORE ...
/// card WORTH PRICE PART=WORTH ...
/// ```
///
/// The first move is the answer. For the others `WORTH`, `POINTS` and `PLACE` are what they would be on the deals of the answer, `DEALS` those
/// that both have, `AHEAD` how far the answer is ahead there, and `ERROR` the standard error of that. `apart` is what the answer has more than
/// the second move, and only what can't be luck. `card` is what the bot thinks of a card at first sight, if that was its answer in the end.
pub fn describe(bot: &Bot, g: &Game, p: P, answer: &Answer, thought: Option<&Thought>, plan: &Plan) -> String {
    let mut text = String::new();
    let mut is_first_sight = true;
    match thought {
        Some(thought) if thought.ended != Ended::Alone => {
            is_first_sight = thought.tried[0].answer == *answer;
            tell(&mut text, thought, answer, plan);
        }
        _ => {
            let _ = write!(text, "thought {} 0 1\nmove 0 0 0 0 0 0 {}", if thought.is_some() { "alone" } else { "quick" }, describe_answer(answer));
        }
    }
    if is_first_sight && let Some((_, price, parts)) = bot.worth_of_card(g, p, answer) {
        let _ = write!(text, "\ncard {:.1} {price:.1}", parts.iter().sum::<f64>());
        for (name, worth) in PARTS.iter().zip(parts).filter(|(_, worth)| worth.abs() >= 0.05) {
            let _ = write!(text, " {name}={worth:.1}");
        }
    }
    text
}

fn tell(text: &mut String, thought: &Thought, first: &Answer, plan: &Plan) {
    let ended = match thought.ended {
        Ended::Alone => "alone",
        Ended::Sure => "sure",
        Ended::Work => "work",
        Ended::Time => "time",
    };
    let chosen = thought.chosen;
    let tried = thought.tried.iter().filter(|one| one.deals > 0).count();
    let play_outs = thought.tried.iter().map(|one| one.deals).sum::<usize>();
    let _ = write!(text, "thought {ended} {play_outs} {tried}");

    let own = thought.facts(chosen);
    let points = own[..fact::OPPONENT].iter().sum::<f64>();
    let Tale { worth, deals, .. } = Tale::of(thought, chosen);
    let answer = |i: usize| describe_answer(&thought.tried[i].answer);
    let _ = write!(text, "\nmove {worth:.3} {points:.1} {:.2} {deals} 0 0 {}", own[fact::PLACE], describe_answer(first));

    let mut others: Vec<Tale> = (0..thought.tried.len()).filter(|&i| i != chosen && thought.is_allowed(i)).map(|i| Tale::of(thought, i)).collect();
    others.retain(|one| one.deals > 0.0);
    // The closest first, but those that were left out after a few deals come last: luck decides there who looks good
    let has_few = |one: &Tale| one.deals < ENOUGH_DEALS.min(deals);
    others.sort_by(|a, b| has_few(a).cmp(&has_few(b)).then(a.ahead.total_cmp(&b.ahead)));
    // Some are tried with more than one second action: only the best of those is told
    let mut told = vec![*first, thought.tried[chosen].answer];
    others.retain(|one| {
        let answer = thought.tried[one.answer].answer;
        let is_new = !told.contains(&answer);
        told.push(answer);
        is_new
    });
    let is_given = |one: &Tale| plan.given.contains(&Some(thought.tried[one.answer].answer));
    for (_, one) in others.iter().enumerate().filter(|&(i, one)| i < MOST_OTHERS || is_given(one)) {
        let more = |fact: usize| thought.more(chosen, one.answer, fact).0;
        let more_points = (0..fact::OPPONENT).map(more).sum::<f64>();
        let _ = write!(
            text,
            "\nmove {:.3} {:.1} {:.2} {} {:.3} {:.3} {}",
            (worth - one.ahead).clamp(0.0, 1.0),
            points - more_points,
            own[fact::PLACE] - more(fact::PLACE),
            one.deals,
            one.ahead,
            one.error,
            answer(one.answer)
        );
    }
    if let Some(second) = others.first().filter(|one| one.deals >= ENOUGH_DEALS) {
        let mut apart = String::new();
        for (fact, name) in FACTS.iter().enumerate().filter(|&(fact, _)| fact != fact::PLACE) {
            let (more, error, _) = thought.more(chosen, second.answer, fact);
            if more.abs() >= 0.1 && more.abs() > plan.drop * error {
                let _ = write!(apart, " {name}={more:.1}");
            }
        }
        if !apart.is_empty() {
            let _ = write!(text, "\napart{apart}");
        }
    }
}

/// What the play-outs say about an answer. Next to the chosen one, on the deals of both.
struct Tale {
    answer: usize,
    worth: f64,
    ahead: f64,
    error: f64,
    deals: f64,
}

impl Tale {
    fn of(thought: &Thought, answer: usize) -> Tale {
        let (ahead, error, deals) = thought.ahead(thought.chosen, answer);
        Tale { answer, worth: thought.tried[answer].worth, ahead, error, deals }
    }
}
