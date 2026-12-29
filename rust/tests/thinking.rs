//! When thinking ends, and what a seat remembers of the discard pile.

use std::cell::Cell;

use tm::ahead::{Ended, Plan, Seat, Sight, Thought, Together, think, think_together, why};
use tm::bot::Bot;
use tm::bot::Mind;
use tm::bot::view::{Places, Powers, TileKind, View};
use tm::bot::worth::PARTS;
use tm::def::{MONEY, PLANTS, Place};
use tm::jobs::{Answer, Waiting};
use tm::recall::Recall;
use tm::rng::Rng;
use tm::state::*;
use tm::words::describe_answer;

/// Plays games of bots and calls `each` before every answer.
fn games(count: u32, mut each: impl FnMut(&Game, P, &mut Bot)) {
    for number in 0..count {
        let setup = Setup {
            players: 2 + (number % 4) as u8,
            board: (number % 3) as u8,
            first: 0,
            rebalance: 0,
            tournament: false,
            draft: true,
            initial_draft: false,
            corporations: 2,
        };
        let mut game = Game::start(setup, Rng::from_words([number, 2, 3, 4]), &CardSet::EMPTY).unwrap();
        let mut bot = Bot::new(Mind::of(&game.setup), u8::MAX);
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
fn an_end_that_comes_nearer_is_not_time_that_has_passed() {
    let (mut count, mut tried) = (0, 0);
    games(3, |game, p, bot| {
        count += 1;
        if count % 97 != 0 {
            return;
        }
        let sight = Sight::new(&Seat::new(game, p, &CardSet::EMPTY), game);
        let plan = Plan { deals: 0, little: -10.0, drop: 100.0, ..Plan::USUAL };
        let one_deal = think(bot, &sight, &plan, 7, &mut |work| 1.0 - work as f64).unwrap();
        // First there is much time, and after the first deal only enough for 30 of them
        let now = Cell::new(0.0);
        let mut time_left = |work| {
            now.set(work as f64);
            if work == 0 { 1e9 } else { one_deal.work as f64 * 30.0 - work as f64 }
        };
        let mut together = Together { number: 0, count: 1, add_up: &mut |_| {}, clock: Some(&|| now.get()) };
        let thought = think_together(bot, &sight, &plan, 7, &mut time_left, &mut together).unwrap();
        assert!(thought.tried.iter().all(|one| one.deals >= 8), "{:?}", thought.tried);
        tried += thought.tried.len();
    });
    assert!(tried > 30, "{tried}");
}

#[test]
fn threads_add_up_what_they_have_found() {
    let (mut count, mut apart) = (0, 0);
    games(3, |game, p, bot| {
        count += 1;
        if count % 97 != 0 {
            return;
        }
        let sight = Sight::new(&Seat::new(game, p, &CardSet::EMPTY), game);
        // Ten deals for each answer
        let plan = Plan { deals: 0, little: -10.0, ..Plan::USUAL };
        let think = |number: u32, others: &[Vec<f64>]| {
            let (mut asked, mut own) = (0, Vec::new());
            let mut time_left = |_| {
                asked += 1;
                if asked > 11 { 0.0 } else { f64::INFINITY }
            };
            let mut add_up = |sums: &mut [f64]| {
                own = sums.to_vec();
                others.iter().for_each(|other| sums.iter_mut().zip(other).for_each(|(sum, more)| *sum += more));
            };
            let mut together = Together { number, count: 3, add_up: &mut add_up, clock: None };
            (think_together(bot, &sight, &plan, 7, &mut time_left, &mut together).unwrap(), own)
        };
        let ((first, one), (second, two), (third, _)) = (think(0, &[]), think(1, &[]), think(2, &[]));
        let (all, _) = think(2, &[one, two]);
        for (i, tried) in all.tried.iter().enumerate() {
            let alone = [&first, &second, &third].map(|thought| thought.tried[i]);
            assert!(alone.iter().all(|one| one.answer == tried.answer));
            assert_eq!(tried.deals, alone.iter().map(|one| one.deals).sum::<usize>());
            let sum: f64 = alone.iter().map(|one| one.worth * one.deals as f64).sum();
            assert!((tried.worth * tried.deals as f64 - sum).abs() < 1e-9);
            apart += (alone[0].worth != alone[1].worth && alone[1].worth != alone[2].worth) as u32;
        }
    });
    assert!(apart > 20, "{apart}");
}

#[test]
fn asking_why_changes_nothing_and_tells_the_answer_first() {
    let (mut count, mut cards) = (0, 0);
    games(6, |game, p, bot| {
        count += 1;
        if count % 29 != 0 {
            return;
        }
        let plan = Plan { work: 5_000, ..Plan::USUAL };
        let (without, _) = thought(game, p, bot, &plan, usize::MAX);
        let plan = Plan { why: true, ..plan };
        let (with, _) = thought(game, p, bot, &plan, usize::MAX);
        assert_eq!((format!("{:?}", with.tried), with.chosen, with.work), (format!("{:?}", without.tried), without.chosen, without.work));

        let answer = with.tried[with.chosen].answer;
        let words = why::describe(bot, game, p, &answer, Some(&with), &plan);
        assert!(words.lines().nth(1).unwrap().ends_with(&describe_answer(&answer)), "{words}");
        cards += words.contains("\ncard ") as u32;
    });
    assert!(cards > 10, "{cards}");
}

/// Of the questions that take all the work, more than a quarter need less of it if small differences don't count. The number of questions is so
/// large that this doesn't hang on a few of them.
#[test]
fn thinking_ends_earlier_where_little_depends_on_it() {
    let (mut count, mut long, mut earlier) = (0, 0, 0);
    games(32, |game, p, bot| {
        count += 1;
        if count % 97 == 0 {
            let ended = |little: f64| thought(game, p, bot, &Plan { work: 20_000, little, ..Plan::USUAL }, usize::MAX).0.ended;
            if ended(0.0) == Ended::Work {
                long += 1;
                earlier += (ended(0.05) != Ended::Work) as usize;
            }
        }
    });
    assert!(long > 80 && earlier * 4 > long, "{earlier} of {long}");
}

#[test]
fn a_discarded_card_that_comes_back_shows_that_the_deck_was_shuffled() {
    let mut now = Game::start(
        Setup { players: 2, board: 0, first: 0, rebalance: 0, tournament: false, draft: false, initial_draft: false, corporations: 2 },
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
        memory.look(now, 0, CardSet::EMPTY, CardSet::EMPTY, 0);
        memory.seat(now, 0, &CardSet::EMPTY).discarded
    };
    look(&now);
    now.take(Zone::Hand, 0, cards[0]);
    now.take(Zone::Hand, 0, cards[1]);
    assert_eq!(look(&now), [cards[0], cards[1]].into_iter().collect());

    now.put(Zone::Hand, 0, cards[0]);
    assert_eq!(look(&now), CardSet::EMPTY);
}

#[test]
fn nobody_remembers_cards_over_a_shuffle_that_left_piles_of_the_same_size() {
    let setup = Setup { players: 2, board: 0, first: 0, rebalance: 0, tournament: false, draft: false, initial_draft: false, corporations: 2 };
    let now = Game::start(setup, Rng::from_words([1, 2, 3, 4]), &CardSet::EMPTY).unwrap();
    let hidden: Vec<_> = now.draw_pile().iter().copied().take(3).collect();
    let look = |shuffles| {
        let mut memory = Recall::parse(&format!("0,0,0,{},0,1||{}|{}|{}|", now.draw_pile().len(), hidden[0].0, hidden[1].0, hidden[2].0));
        memory.look(&now, 0, CardSet::EMPTY, CardSet::EMPTY, shuffles);
        let seat = memory.seat(&now, 0, &CardSet::EMPTY);
        [seat.discarded, seat.passed, seat.fresh]
    };
    assert_eq!(look(1), [[hidden[0]].into_iter().collect(), [hidden[1], hidden[2]].into_iter().collect(), CardSet::EMPTY]);
    assert_eq!(look(2), [CardSet::EMPTY; 3]);
}

#[test]
fn a_memory_with_packs_for_four_players_is_still_read() {
    let memory = "3,1,2,100,50|1,2|3|4|5|6|7|8|9";
    assert_eq!(Recall::parse(memory).describe(), "3,1,2,100,50,0|1,2|3|4|5|6|7|8|9|");
}

/// The last greeneries go where the game ends best: nobody can do better by putting one elsewhere.
#[test]
fn the_last_greenery_goes_to_the_best_place() {
    // Points ahead, and the M€ where the points are the same
    let end = |mut game: Game, me: P, answer: &Answer| {
        let mut bot = Bot::new(Mind::of(&game.setup), u8::MAX);
        game.answer(me, answer).ok()?;
        while let Some(p) = game.next_player() {
            let answer = bot.answer(&game, p).unwrap();
            game.answer(p, &answer).unwrap();
        }
        let standing = |p: P| (game.points(p), game.players[p].stock[MONEY]);
        let best = game.others(me).map(standing).max().unwrap();
        Some((standing(me).0 - best.0, if standing(me).0 == best.0 { standing(me).1 - best.1 } else { 0 }))
    };
    let (mut count, mut better) = (0, 0);
    games(60, |game, p, bot| {
        if game.waiting[p] != Waiting::FinalGreenery {
            return;
        }
        let (thought, _) = thought(game, p, bot, &Plan::USUAL, usize::MAX);
        let ends = |answer: &Answer| end(*game, p, answer);
        let chosen = ends(&thought.tried[thought.chosen].answer);
        let places = game.spaces_for(p, Place::Greenery, None);
        assert_eq!(thought.tried.len(), places.count_ones() as usize + 1);
        assert_eq!(chosen, thought.tried.iter().map(|one| ends(&one.answer)).max().unwrap());
        count += 1;
        better += (chosen > ends(&thought.tried[0].answer)) as usize;
    });
    assert!(count > 20 && better > 0, "{count} {better}");
}

/// The south pole of Hellas is a good place while it gives an ocean, and the worst when its M€ are paid for nothing.
#[test]
fn nobody_wants_to_pay_for_an_ocean_that_does_not_come() {
    let hellas = 1;
    let setup = Setup { players: 2, board: hellas, first: 0, rebalance: 0, tournament: false, draft: true, initial_draft: false, corporations: 2 };
    let mut game = Game::start(setup, Rng::from_words([1, 2, 3, 4]), &CardSet::EMPTY).unwrap();
    let (mind, board) = (Mind::of(&game.setup), game.board());
    let rank = |game: &Game| {
        let powers = Powers::new(&mind);
        let view = View::new(game, 0, &mind, &powers);
        let places = Places::new(&view);
        let worth = |space: u8| places.worth(space, TileKind::Greenery);
        let pole = worth(board.costly.trailing_zeros() as u8);
        bits(board.land & !board.costly).filter(|&space| worth(space) > pole).count() as u32
    };
    assert!(rank(&game) < 5);
    game.oceans = bits(board.ocean).take(9).fold(0, |sum, space| sum | 1 << space);
    game.tiles |= game.oceans;
    assert_eq!(rank(&game), board.land.count_ones() - 1);
}

/// A player who misjudges cards buys more of them and loses, and the same person always has the same opinions.
#[test]
fn who_misjudges_cards_buys_more_and_loses() {
    let mut lead = 0;
    let mut played = [0, 0];
    for number in 0..200 {
        let setup =
            Setup { players: 2, board: (number % 3) as u8, first: 0, rebalance: 0, tournament: false, draft: true, initial_draft: false, corporations: 2 };
        let mut game = Game::start(setup, Rng::from_words([number, 2, 3, 4]), &CardSet::EMPTY).unwrap();
        let mind = Mind::of(&setup);
        let misjudging = mind.misjudging(40.0, number);
        assert_eq!(misjudging.taste, mind.misjudging(40.0, number).taste);
        assert_ne!(misjudging.taste, mind.misjudging(40.0, number + 1).taste);
        let mut bots = [Bot::new(mind, u8::MAX), Bot::new(&misjudging, u8::MAX)];
        while let Some(p) = game.next_player() {
            let answer = bots[p].answer(&game, p).unwrap();
            game.answer(p, &answer).unwrap();
        }
        lead += game.points(0) - game.points(1);
        (0..2).for_each(|p| played[p] += game.len(Zone::Hand, p) + game.len(Zone::Table, p));
    }
    assert!(lead > 200 * 10 && played[1] > played[0], "{lead} {played:?}");
}

/// What a bot has learned about drafts is a part of the worth that it tells for its pick, and only there.
#[test]
fn a_pick_tells_what_was_learned_about_drafts() {
    let (mut picks, mut others) = (0, 0);
    games(4, |game, p, bot| {
        let answer = bot.answer(game, p).unwrap();
        let Some((card, _, parts)) = bot.worth_of_card(game, p, &answer) else { return };
        let learned = parts[PARTS.iter().position(|&part| part == "draft").unwrap()];
        if game.phase == Phase::Drafting {
            let mind = Mind::of(&game.setup);
            let numbers = mind.draft[card.0 as usize].map(|number| mind.weights.draft * number);
            let [least, most] = [f64::min, f64::max].map(|of| numbers.into_iter().reduce(of).unwrap());
            assert!(learned > least - 1e-9 && learned < most + 1e-9, "{card:?} {learned}");
            picks += (learned != 0.0) as usize;
        } else {
            assert_eq!(learned, 0.0);
            others += 1;
        }
    });
    assert!(picks > 50 && others > 50, "{picks} {others}");
}

/// Only who misjudges cards says that a card is overrated on purpose.
#[test]
fn only_who_misjudges_cards_tells_of_it() {
    let part = PARTS.iter().position(|&part| part == "misjudged").unwrap();
    let mut told = 0;
    games(8, |game, p, bot| {
        let answer = bot.answer(game, p).unwrap();
        let Some((_, _, parts)) = bot.worth_of_card(game, p, &answer) else { return };
        assert_eq!(parts[part], 0.0);
        let misjudging = Mind::of(&game.setup).misjudging(40.0, 1);
        told += Bot::new(&misjudging, u8::MAX).worth_of_card(game, p, &answer).is_some_and(|(_, _, parts)| parts[part] > 0.0) as usize;
    });
    assert!(told > 50, "{told}");
}

#[test]
fn a_given_answer_is_tried_and_told_even_if_the_bot_would_not_think_of_it() {
    let mut count = 0;
    games(6, |game, p, bot| {
        let sells = game.waiting[p] == Waiting::Menu && game.cards(tm::state::Zone::Hand, p).next().is_some();
        count += sells as u32;
        if !sells || count % 13 != 0 {
            return;
        }
        let given = Answer::Sell(game.cards(tm::state::Zone::Hand, p).collect());
        let usual = thought(game, p, bot, &Plan::USUAL, 12).0;
        let plan = Plan { why: true, given: [Some(given), None], ..Plan::USUAL };
        let more = thought(game, p, bot, &plan, 12).0;
        assert_eq!(more.tried[0].answer, usual.tried[0].answer);
        let told = why::describe(bot, game, p, &more.tried[more.chosen].answer, Some(&more), &plan);
        assert!(told.contains(&describe_answer(&given)), "{told}");

        let own = usual.tried[0].answer;
        let only = Plan { ideas: 0, given: [Some(own), Some(given)], ..Plan::USUAL };
        let two: Vec<_> = thought(game, p, bot, &only, 12).0.tried.iter().map(|one| one.answer).collect();
        assert_eq!(two, if own == given { vec![own] } else { vec![own, given] });
    });
    assert!(count > 100, "{count}");
}

/// Selling just enough for a milestone or an award is tried, and then the claim is the first answer.
#[test]
fn cards_are_sold_for_a_milestone_or_an_award() {
    let plan = Plan { work: 1, ..Plan::USUAL };
    let mut sales = 0;
    games(16, |game, p, bot| {
        if game.waiting[p] != Waiting::Menu || game.players[p].actions > 0 || game.spendable_money(p) >= game.milestone_cost(p).max(game.award_cost(p)) {
            return;
        }
        let sold = |game: &Game, bot: &Bot| -> Vec<Answer> {
            let tried = thought(game, p, bot, &plan, usize::MAX).0.tried;
            tried.iter().map(|one| one.answer).filter(|answer| matches!(answer, Answer::Sell(_))).collect()
        };
        let silent = Mind { sells: false, ..bot.mind.clone() };
        let others = sold(game, &Bot::new(&silent, u8::MAX));
        for sale in sold(game, bot).into_iter().filter(|sale| !others.contains(sale)) {
            let mut after = *game;
            after.answer(p, &sale).unwrap();
            assert!([after.milestone_cost(p), after.award_cost(p)].contains(&after.spendable_money(p)));
            let claim = thought(&after, p, bot, &plan, usize::MAX).0.tried[0].answer;
            assert!(matches!(claim, Answer::Milestone(_) | Answer::Award(_)), "{claim:?}");
            after.answer(p, &claim).unwrap();
            sales += 1;
        }
    });
    assert!(sales > 10, "{sales}");
}

/// A card that takes plants from any player never takes them from the bot itself.
#[test]
fn own_plants_are_spared() {
    let mut count = 0;
    games(60, |game, p, bot| {
        let Waiting::Question(_) = game.waiting[p] else { return };
        let answer = bot.answer(game, p).unwrap();
        let mut after = *game;
        after.answer(p, &answer).unwrap();
        count += game.others(p).any(|other| after.players[other].stock[PLANTS] < game.players[other].stock[PLANTS]) as usize;
        let lost = game.players[p].stock[PLANTS] - after.players[p].stock[PLANTS];
        // Electro Catapult pays for an own plant
        let is_paid = after.players[p].stock[MONEY] > game.players[p].stock[MONEY];
        assert!(lost <= 0 || is_paid, "{answer:?} costs {lost} own plants");
    });
    assert!(count > 10, "{count}");
}
