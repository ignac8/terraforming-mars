//! The promo cards that are code. All that only games with these cards need is asked for with `Game::has_promo` elsewhere.

use super::*;

mod actions;
mod board;
mod corporations;
mod plays;

pub(crate) use actions::{supercapacitors, used_actions};
pub(crate) use board::ocean_for;

pub(super) const CARDS: [&[Entry]; 4] = [plays::CARDS, actions::CARDS, board::CARDS, corporations::CARDS];

/// What a card asks a player whose turn it isn't, or in the production phase, made again from the state and the kind and first number of the
/// question.
pub(crate) fn asked_by_another(g: &Game, p: P, kind: &str, number: u16) -> Option<Question> {
    match kind {
        "amount" => Some(supercapacitors(g.players[p].stock[ENERGY])),
        "resources" => Some(corporations::philares_question(number)),
        "space" => ocean_for(g, p, g.active as P).ok(),
        "or" if number == board::DONATION => Some(board::donation()),
        "or" if number == board::CONSULTING => Some(board::consulting()),
        _ => None,
    }
}
