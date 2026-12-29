//! What the bot answers to questions of the cards that need Venus: something sensible, not more. It hasn't learned these cards.

use super::choose::rival;
use super::view::View;
use crate::data::card::*;
use crate::def::*;
use crate::jobs::*;
use crate::state::*;

/// What an option of such a card is worth, and what to choose with it. The tags are those of `src/cards/venus.rs`.
pub(super) fn option(view: &View, q: &Question, step: Step, choice: &Choice) -> Option<(f64, u16)> {
    let (g, p) = (view.g, view.now());
    let price = p.stock[MONEY];
    Some(match (step.card, choice.pick) {
        (ATMOSCOOP, _) => (view.raise(p, Parameter::ALL[choice.tag as usize], 2.0), 0),
        (COMET_FOR_VENUS, Pick::Player) => {
            let others = bits(q.players as Spaces).map(|other| other as P);
            let victim = others.reduce(|a, b| if rival(&g.players[b]) > rival(&g.players[a]) { b } else { a })?;
            (g.players[victim].stock[MONEY].min(4) as f64 * view.hurt * price + 0.01, victim as u16)
        }
        (COMET_FOR_VENUS, _) => (0.0, 0),
        (SULPHUR_EATING_BACTERIA, Pick::Amount) => (q.most as f64 * (3.0 * price - view.resource_worth(step.card, p)), q.most),
        (SULPHUR_EATING_BACTERIA, _) => (view.resource_worth(step.card, p), 0),
        _ => return None,
    })
}
