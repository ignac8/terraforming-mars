//! When thinking ends, and what a seat remembers of the discard pile.

use tm::ahead::{Plan, Seat, Sight, Thought, think};
use tm::bot::Bot;
use tm::bot::learned::MIND;
use tm::recall::Recall;
use tm::rng::Rng;
use tm::state::*;

/// Plays games of bots and calls `each` before every answer.
fn games(count: u32, mut each: impl FnMut(&Game, P, &mut Bot)) {
    for number in 0..count {
        let setup =
            Setup { players: 2 + (number % 3) as u8, board: (number % 3) as u8, first: 0, rebalance: 0, tournament: false, draft: true, initial_draft: false };
        let mut game = Game::start(setup, Rng::from_words([number, 2, 3, 4]), &CardSet::EMPTY).unwrap();
        let mut bot = Bot::new(&MIND, u8::MAX);
        while let Some(p) = game.next_player() {
            each(&game, p, &mut bot);
            let answer = bot.answer(&game, p).unwrap();
            game.answer(p, &answer).unwrap();
        }
    }
}

/// Thinks until it ends by itself or after so many deals.
fn thought(game: &Game, p: P, bot: &Bot, plan: &Plan, most: usize) -> (Thought, usize) {
    let sight = Sight::new(&Seat::new(game, p, &CardSet::EMPTY), game);
    let mut deals = 0;
    let mut time_left = |_| {
        deals += 1;
        if deals > most { 0.0 } else { f64::INFINITY }
    };
    (think(bot, &sight, plan, 7, &mut time_left).unwrap(), deals)
}

#[test]
fn a_few_deals_do_not_change_the_answer_of_the_bot() {
    let mut count = 0;
    games(6, |game, p, bot| {
        count += 1;
        if count % 29 == 0 {
            assert_eq!(thought(game, p, bot, &Plan::USUAL, 4).0.chosen, 0);
        }
    });
}

#[test]
fn fewer_answers_are_tried_when_time_is_short() {
    let (mut count, mut fewer) = (0, 0);
    games(6, |game, p, bot| {
        count += 1;
        if count % 29 != 0 {
            return;
        }
        let sight = Sight::new(&Seat::new(game, p, &CardSet::EMPTY), game);
        let think = |time: f64| think(bot, &sight, &Plan { little: 0.0, ..Plan::USUAL }, 7, &mut |work| time - work as f64).unwrap();
        let first_deal = think(1.0);
        if first_deal.tried.len() < 4 {
            return;
        }
        // Time for all answers in half of the deals that each needs
        let thought = think(first_deal.work as f64 * 4.0);
        let deals: Vec<_> = thought.tried.iter().map(|one| one.deals).collect();
        if deals[0] >= 8 {
            assert!(deals[1] >= 8 && deals[deals.len() - 1] < 8, "{deals:?}");
            fewer += 1;
        }
        // Not enough for two answers
        assert!(think(first_deal.work as f64 * 1.1).work <= first_deal.work * 2);
    });
    assert!(fewer > 5, "{fewer}");
}

#[test]
fn thinking_ends_earlier_where_little_depends_on_it() {
    let (mut count, mut all, mut less) = (0, 0, 0);
    games(6, |game, p, bot| {
        count += 1;
        if count % 97 == 0 {
            all += thought(game, p, bot, &Plan { work: 20_000, little: 0.0, ..Plan::USUAL }, usize::MAX).0.work;
            less += thought(game, p, bot, &Plan { work: 20_000, little: 0.05, ..Plan::USUAL }, usize::MAX).0.work;
        }
    });
    assert!(less < all * 3 / 4, "{less} of {all}");
}

#[test]
fn a_discarded_card_that_comes_back_shows_that_the_deck_was_shuffled() {
    let mut now = Game::start(
        Setup { players: 2, board: 0, first: 0, rebalance: 0, tournament: false, draft: false, initial_draft: false },
        Rng::from_words([1, 2, 3, 4]),
        &CardSet::EMPTY,
    )
    .unwrap();
    let cards: Vec<_> = now.cards(Zone::Drafted, 0).collect();
    for &card in &cards {
        now.take(Zone::Drafted, 0, card);
        now.put(Zone::Hand, 0, card);
    }
    let mut memory = Recall::default();
    let mut look = |now: &Game| {
        memory.look(now, 0, CardSet::EMPTY, CardSet::EMPTY);
        memory.seat(now, 0, &CardSet::EMPTY).discarded
    };
    look(&now);
    now.take(Zone::Hand, 0, cards[0]);
    now.take(Zone::Hand, 0, cards[1]);
    assert_eq!(look(&now), [cards[0], cards[1]].into_iter().collect());

    now.put(Zone::Hand, 0, cards[0]);
    assert_eq!(look(&now), CardSet::EMPTY);
}
