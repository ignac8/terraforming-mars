//! Which answers are worth a try. The bot's own is always the first.
//!
//! The bot is asked about copies of the game with less to choose from. It gets no notes from one copy to the next.

use crate::bot::{Bot, NoAnswer};
use crate::def::*;
use crate::jobs::*;
use crate::state::*;

/// All ways to take from `least` to `most` of these cards.
fn choices(cards: &[Card], least: usize, most: usize) -> impl Iterator<Item = CardSet> + '_ {
    (0..1u32 << cards.len())
        .filter(move |mask| (least..=most).contains(&(mask.count_ones() as usize)))
        .map(|mask| (0..cards.len()).filter(|i| mask >> i & 1 == 1).map(|i| cards[i]).collect())
}

/// These cards with one more, one less or one exchanged, as far as that is allowed.
fn neighbours(chosen: &CardSet, all: &CardSet, least: usize, most: usize) -> Vec<CardSet> {
    let count = chosen.len();
    let mut found = Vec::new();
    for card in all.iter() {
        let mut other = *chosen;
        if chosen.has(card) {
            other.remove(card);
            if count > least {
                found.push(other);
            }
        } else if count < most {
            other.add(card);
            found.push(other);
        } else {
            for gone in chosen.iter() {
                let mut other = other;
                other.remove(gone);
                other.add(card);
                found.push(other);
            }
        }
    }
    found
}

/// Up to `most` answers, the bot's own first and then those that it likes best.
pub fn ideas(bot: &Bot, g: &Game, p: P, most: usize) -> Result<Vec<Answer>, NoAnswer> {
    if g.waiting[p] == Waiting::Menu {
        return turns(bot, g, p, most);
    }
    let own = bot.for_a_copy().answer(g, p)?;
    let mut found = vec![own];
    let mut add = |answer: Answer| {
        if !found.contains(&answer) {
            found.push(answer);
        }
    };
    match (g.waiting[p], own) {
        (Waiting::Start, Answer::Start { corporation, cards }) => {
            for &other in g.corporations(p) {
                let mut only = *g;
                only.offered[g.offered_to(p)].fill(other);
                add(bot.for_a_copy().answer(&only, p)?);
            }
            let dealt = g.cards(Zone::Drafted, p).collect();
            let affordable = (g.def(corporation).start_money as usize / 3).min(10);
            let one_more_or_less = |other: &CardSet| other.len() != cards.len();
            for other in neighbours(&cards, &dealt, 0, affordable).into_iter().filter(one_more_or_less) {
                add(Answer::Start { corporation, cards: other });
            }
        }
        (Waiting::Draft | Waiting::DraftAgain, _) => {
            let mut rest = *g;
            let mut last = own;
            for _ in 1..most {
                if let Answer::Cards(cards) = last {
                    cards.iter().for_each(|card| {
                        rest.take(Zone::Pack, p, card);
                    });
                }
                if rest.len(Zone::Pack, p) == 0 {
                    break;
                }
                last = bot.for_a_copy().answer(&rest, p)?;
                add(last);
            }
        }
        (Waiting::FinalGreenery, _) => {
            // Little is left to play, so there is time for all of them
            bits(g.spaces_for(p, Place::Greenery, None)).for_each(|space| add(Answer::Space(space)));
            add(Answer::NoGreenery);
            return Ok(found);
        }
        (Waiting::Question(place), _) => {
            let question = &g.questions[place as usize];
            match (question.ask, own) {
                (Ask::Space, Answer::Space(space)) => {
                    let mut rest = *g;
                    let mut last = space;
                    for _ in 1..most {
                        let spaces = &mut rest.questions[place as usize].spaces;
                        *spaces &= !(1 << last);
                        if *spaces == 0 {
                            break;
                        }
                        let Answer::Space(space) = bot.for_a_copy().answer(&rest, p)? else { break };
                        last = space;
                        add(Answer::Space(space));
                    }
                }
                (Ask::Options, _) => {
                    for (i, &choice) in question.choices().iter().enumerate() {
                        let mut only = *g;
                        let one = &mut only.questions[place as usize];
                        one.choices[0] = choice;
                        one.choices_count = 1;
                        if let Ok(Answer::Option(_, detail)) = bot.for_a_copy().answer(&only, p) {
                            add(Answer::Option(i as u8, detail));
                        }
                    }
                }
                (Ask::Cards, Answer::Cards(cards)) => {
                    let (least, most) = (question.least as usize, question.most as usize);
                    if question.cards.len() <= 4 && most < 4 {
                        let all: Vec<Card> = question.cards.iter().collect();
                        choices(&all, least, most).for_each(|cards| add(Answer::Cards(cards)));
                    } else {
                        neighbours(&cards, &question.cards, least, most).into_iter().for_each(|cards| add(Answer::Cards(cards)));
                    }
                }
                (Ask::Player, _) => bits(question.players as u64).for_each(|player| add(Answer::Player(player))),
                (Ask::Amount, _) => {
                    let (least, most) = (question.least as u16, question.most);
                    [most, least, least.midpoint(most)].into_iter().for_each(|amount| add(Answer::Amount(amount)));
                }
                _ => {}
            }
        }
        _ => {}
    }
    found.truncate(most.max(1));
    Ok(found)
}

fn turns(bot: &Bot, g: &Game, p: P, most: usize) -> Result<Vec<Answer>, NoAnswer> {
    let mut bot = bot.for_a_copy();
    bot.ideas = Some(Vec::new());
    let own = bot.answer(g, p);
    let mut ideas = bot.ideas.take().unwrap_or_default();
    let mut found = vec![own?];
    ideas.sort_by(|a, b| b.wanted.cmp(&a.wanted).then(b.score.total_cmp(&a.score)));
    let last = [(true, Answer::Pass), (g.menu(p).end_turn, Answer::EndTurn)];
    let last: Vec<Answer> = last.into_iter().filter(|one| one.0 && one.1 != found[0]).map(|one| one.1).collect();
    for idea in ideas {
        if found.len() + last.len() >= most {
            break;
        }
        if !found.contains(&idea.answer) {
            found.push(idea.answer);
        }
    }
    found.extend(last);
    found.truncate(most.max(1));
    Ok(found)
}
