//! The two actions of a turn together: what is best first can depend on what comes second.

use super::ideas::ideas;
use super::think::{Line, used};
use crate::bot::Bot;
use crate::data::card::INDENTURED_WORKERS;
use crate::def::Card;
use crate::jobs::*;
use crate::state::*;

/// How many ideas to look at.
const MOST_IDEAS: usize = 60;
/// How many second actions to try after a first one that costs something, where the bot would do something free.
const SECONDS: usize = 2;
/// How many first actions that cost something get another second one.
const DEAR_FIRSTS: usize = 3;

/// The bot answers what is asked until somebody has a turn.
fn settle(bot: &mut Bot, g: &mut Game) -> Option<()> {
    while let Some(p) = g.next_player().filter(|&p| g.waiting[p] != Waiting::Menu) {
        let answer = bot.answer(g, p).ok()?;
        g.answer(p, &answer).ok()?;
    }
    Some(())
}

/// The table when the seat has its second action, after this first one with the bot's answers to what it asks, and what the bot does then.
/// `None`: the turn is over.
fn after(bot: &Bot, me: P, mut g: Game, first: &Answer) -> Option<(Game, Answer)> {
    let mut bot = bot.for_a_copy();
    used(&mut bot, me, first);
    g.answer(me, first).ok()?;
    settle(&mut bot, &mut g)?;
    let p = g.next_player()?;
    let is_mine = p == me && g.waiting[p] == Waiting::Menu && g.players[me].actions > 0;
    if is_mine { Some((g, bot.answer(&g, me).ok()?)) } else { None }
}

/// All second actions after this first one but the bot's own, which is the second value. Only what the seat has now: it can't plan with cards that it
/// will draw.
fn seconds_after(bot: &Bot, me: P, g: &Game, first: &Answer) -> Option<(Vec<Answer>, Answer)> {
    let (table, own) = after(bot, me, *g, first)?;
    let mut bot = bot.for_a_copy();
    used(&mut bot, me, first);
    let is_here = |answer: &Answer| match answer {
        Answer::Play(card, _) => g.holds(Zone::Hand, me, *card),
        _ => true,
    };
    let found = ideas(&bot, &table, me, MOST_IDEAS).ok()?;
    Some((found.into_iter().filter(|answer| *answer != own && is_here(answer)).collect(), own))
}

/// Costs nothing, and nobody can take it away. It can wait.
fn is_free(answer: &Answer) -> bool {
    matches!(answer, Answer::Greenery(_) | Answer::Heat | Answer::Action(_))
}

/// No part of a pair: it ends the turn, or it sells cards, which `sells` pairs with what they pay for.
fn is_left_out(answer: &Answer) -> bool {
    matches!(answer, Answer::Pass | Answer::EndTurn | Answer::Sell(_))
}

/// What is worth a try beside `singles` at the first action of a turn:
///
/// - an action that the bot doesn't like enough by itself, but that completes a milestone or brings the plants for a greenery, which the bot does then,
/// - a milestone and then what would take it away,
/// - two actions that cost something where the bot would do something free second.
pub(super) fn pairs(bot: &Bot, g: &Game, me: P, singles: &[Answer]) -> Vec<Line> {
    if g.waiting[me] != Waiting::Menu || g.players[me].actions > 0 {
        return Vec::new();
    }
    let all = ideas(bot, g, me, MOST_IDEAS).unwrap_or_default();
    let mut found = Vec::new();
    let had_plants = g.menu(me).greenery != 0;
    for &first in all.iter().filter(|one| !singles.contains(one) && !is_left_out(one)) {
        let is_wanted = match after(bot, me, *g, &first) {
            Some((_, Answer::Milestone(goal))) => !g.reaches(me, g.goals().milestones[goal as usize]),
            Some((_, Answer::Greenery(_))) => !had_plants,
            _ => false,
        };
        if is_wanted {
            found.push((first, None));
        }
    }
    if g.others_have_passed(me) {
        return found;
    }
    let before = |then: &Answer| all.iter().find(|one| one.is_same(then)).and_then(|one| after(bot, me, *g, one));
    let mut dear_firsts = 0;
    for first in singles.iter().filter(|one| !is_free(one) && !is_left_out(one) && !matches!(one, Answer::Award(_))) {
        let is_claim = matches!(first, Answer::Milestone(_));
        if !is_claim && dear_firsts == DEAR_FIRSTS {
            continue;
        }
        let Some((others, own)) = seconds_after(bot, me, g, first) else { continue };
        dear_firsts += (!is_claim && is_free(&own)) as usize;
        let mut liked = 0;
        for then in others.into_iter().filter(|one| !is_free(one) && !is_left_out(one)) {
            let other_way = before(&then);
            let takes_away = match (first, &other_way) {
                (Answer::Milestone(goal), Some((table, _))) => !table.reaches(me, g.goals().milestones[*goal as usize]),
                _ => false,
            };
            // If the bot goes on with the first one after the second by itself, that single action has the same play-outs
            let is_known = other_way.is_some_and(|(_, next)| next.is_same(first));
            if takes_away || is_free(&own) && !is_known && liked < SECONDS {
                liked += !takes_away as usize;
                found.push((*first, Some(then)));
            }
        }
    }
    found
}

/// Whether the first table is at least as good for the seat in what it has and brings, better in something, and the same in all the rest.
fn is_better(one: &Game, other: &Game, me: P) -> bool {
    let rest = |g: &Game| {
        let mut g = *g;
        (g.players[me].stock, g.players[me].production, g.players[me].last_played) = ([0; 6], [0; 6], Card::NONE);
        let text = g.describe(None);
        let sorted = |field: &str| {
            let Some((name, list)) = field.split_once('=') else { return field.to_string() };
            let mut parts: Vec<&str> = list.split(',').collect();
            if name.ends_with(".table") || name.ends_with(".hand") {
                parts.sort_unstable();
            }
            format!("{name}={}", parts.join(","))
        };
        text.split(' ').map(sorted).collect::<Vec<_>>()
    };
    // Two cards help only the next one. Turned round that help would be used up
    let last = other.players[me].last_played;
    if last != one.players[me].last_played
        && last != Card::NONE
        && (last == INDENTURED_WORKERS || other.def(last).easier.is_some_and(|easier| easier.next_only))
    {
        return false;
    }
    let has = |g: &Game| g.players[me].stock.into_iter().chain(g.players[me].production).collect::<Vec<_>>();
    let (own, than) = (has(one), has(other));
    own != than && own.iter().zip(&than).all(|(own, than)| own >= than) && rest(one) == rest(other)
}

/// The table after this answer. `None` if it isn't allowed, or if somebody is asked something then: in another order the answer could be another one.
fn without_question(mut g: Game, me: P, answer: &Answer) -> Option<Game> {
    g.answer(me, answer).ok()?;
    let is_asked = g.next_player().is_some_and(|p| g.waiting[p] != Waiting::Menu);
    (!is_asked).then_some(g)
}

/// The second action of this line, if it is better to begin with it: at least as good in everything and better in something on each of these tables.
pub fn better_order(bot: &Bot, me: P, tables: &[Game], (answer, then): &Line) -> Option<Answer> {
    let mut found = None;
    for g in tables {
        // A drawn card is seen before the second action, so the first one has to draw nothing
        if without_question(*g, me, answer)?.draw_pile().len() != g.draw_pile().len() {
            return None;
        }
        let (table, own) = after(bot, me, *g, answer)?;
        let then = then.unwrap_or(own);
        let usual = without_question(table, me, &then)?;
        let first = ideas(bot, g, me, MOST_IDEAS).ok()?.into_iter().find(|one| one.is_same(&then))?;
        without_question(*g, me, &first)?;
        let (table, own) = after(bot, me, *g, &first)?;
        let others = ideas(bot, &table, me, MOST_IDEAS).ok()?;
        let second = std::iter::once(own).chain(others).find(|one| one.is_same(answer))?;
        if !is_better(&without_question(table, me, &second)?, &usual, me) {
            return None;
        }
        found = Some(first);
    }
    found
}
