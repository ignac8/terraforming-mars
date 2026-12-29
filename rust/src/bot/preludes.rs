//! How the bot plays preludes and the cards that came with them.
//!
//! Only a start, so that it can play such games at all: nothing here is learned, neither numbers for single preludes nor which ones go well
//! together or with the corporation. Effects that are code count for nothing in `View::gain`.

use super::choose::{Bot, best_of, pay_for, pay_for_card, price_of, project_worth, set};
use super::view::{TileKind, View};
use crate::answer::Menu;
use crate::data::STANDARD_PROJECTS;
use crate::data::card::*;
use crate::def::*;
use crate::jobs::*;
use crate::preludes::MERGER_COST;
use crate::state::*;

/// The best of these preludes, by what they bring at once and over the game.
pub(super) fn best_preludes(view: &View, preludes: Vec<Card>, most: usize) -> CardSet {
    set(&best_of(preludes.into_iter().map(|card| (card, view.gain(card, 0.0))).collect(), most))
}

/// The corporation that brings most besides that of the player, with the M€ that it starts with.
pub(super) fn best_merger(view: &View, corporations: &CardSet) -> CardSet {
    let money = view.now().stock[MONEY];
    let worth = |card: Card| view.gain(card, 0.0) + (view.g.def(card).start_money as f64 - MERGER_COST as f64) * money;
    set(&best_of(corporations.iter().map(|card| (card, worth(card))).collect(), 1))
}

/// The prelude that Board of Directors offers for 12 M€ and a director, or nothing.
pub(super) fn prelude_worth_buying(view: &View, preludes: &CardSet) -> CardSet {
    preludes.iter().filter(|&card| view.gain(card, 0.0) > 12.0 * view.now().stock[MONEY] + view.resource_worth(BOARD_OF_DIRECTORS, view.now())).collect()
}

/// What an option of these cards is worth, and what to choose with it. `None`: this is about another card.
pub(super) fn option_of_prelude(view: &View, q: &Question, choice: &Choice) -> Option<(f64, u16)> {
    let (g, p) = (view.g, view.now());
    let Reaction::Go(step) = q.reaction else { return None };
    let tag = choice.tag as usize;
    Some(match (step.card, choice.pick) {
        // Floaters are worth what they are exchanged for, a bit less as long as they lie there
        (FLOATING_TRADE_HUB, Pick::Amount) => (q.most as f64 * p.stock[tag], q.most),
        (FLOATING_TRADE_HUB, Pick::Card) => (1.8 * p.stock[TITANIUM], step.card.0),
        (FLOATING_TRADE_HUB, _) => (1.8 * p.stock[TITANIUM], 0),
        (FOCUSED_ORGANIZATION, _) => {
            let worst = q.cards.iter().min_by(|&a, &b| view.potential(a).total_cmp(&view.potential(b)))?;
            (-p.stock[tag], worst.0)
        }
        // All of it is done in the end
        (PROJECT_EDEN, _) => (0.0, 0),
        // Nothing is gained, so the ocean for its place in the row, if any
        (WORLD_GOVERNMENT_ADVISOR, Pick::Space) => (0.0, view.choose(q.spaces, TileKind::Ocean)?.0 as u16),
        (WORLD_GOVERNMENT_ADVISOR, _) => (0.0, 0),
        (ROBINSON_INDUSTRIES, _) => (p.production[tag], 0),
        // Where the player is ahead by most
        (VITOR, _) => {
            let award = g.goals().awards[tag];
            let best = g.others(view.p).map(|other| g.award_score(other, award)).max().unwrap_or(0);
            ((g.award_score(view.p, award) - best) as f64 / view.award_spread(g.award_score(view.p, award).max(best) as f64), 0)
        }
        _ => return None,
    })
}

impl Bot<'_> {
    /// The standard project that brings most for its price, of those that the player can use.
    pub(super) fn best_project(&self, view: &View, projects: u8) -> Option<(f64, Answer)> {
        let found = bits(projects as Spaces).map(|i| {
            let (project, printed) = STANDARD_PROJECTS[i as usize];
            let payment = pay_for(view, &view.g.project_budget(view.p, project, printed));
            (project_worth(view, project, view.now(), 0.0) - price_of(&payment, view.now()), Answer::Project(i, payment))
        });
        found.max_by(|a, b| a.0.total_cmp(&b.0))
    }

    /// An action for Head Start, which has to be taken, when none is worth it.
    pub(super) fn least_harm(&self, view: &View, menu: &Menu) -> Answer {
        let worst = view.hand().iter().copied().min_by(|&a, &b| view.potential(a).total_cmp(&view.potential(b)));
        if menu.sell
            && let Some(card) = worst
        {
            return Answer::Sell([card].into_iter().collect());
        }
        if menu.heat {
            return Answer::Heat;
        }
        if let Some(card) = menu.actions.first() {
            return Answer::Action(card);
        }
        if let Some((space, _)) = view.choose(menu.greenery, TileKind::Greenery) {
            return Answer::Greenery(space);
        }
        if let Some(card) = menu.cards.iter().find(|&card| view.g.is_payable(view.p, card, view.discounts())) {
            return Answer::Play(card, pay_for_card(view, card));
        }
        if let Some((_, answer)) = self.best_project(view, menu.projects) {
            return answer;
        }
        // Without M€ for them neither goals nor projects are in the menu
        if menu.milestones != 0 { Answer::Milestone(menu.milestones.trailing_zeros() as u8) } else { Answer::Award(menu.awards.trailing_zeros() as u8) }
    }
}
