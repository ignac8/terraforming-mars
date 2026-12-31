//! When thinking ends, and what a seat remembers of the cards.

use std::cell::Cell;

use tm::ahead::{Ended, Plan, Seat, Sight, Thought, Together, think, think_together, why};
use tm::bot::Bot;
use tm::bot::Mind;
use tm::bot::view::{Places, Powers, TileKind, View};
use tm::bot::worth::PARTS;
use tm::data::BOARDS;
use tm::data::card::LAW_SUIT;
use tm::def::{Card, MONEY, PLANTS, Parameter, Place, bonus, module};
use tm::jobs::{Answer, Waiting};
use tm::recall::{Heard, Recall};
use tm::rng::Rng;
use tm::sizes::HAS_EXPANSIONS;
use tm::state::*;
use tm::told::waiting_cards;
use tm::words::describe_answer;

/// Plays games of bots and calls `each` before every answer.
fn games(count: u32, mut each: impl FnMut(&Game, P, &mut Bot)) {
    for number in 0..count {
        let modules = if HAS_EXPANSIONS && number % 2 == 1 { module::COLONIES } else { 0 };
        let setup = Setup {
            players: 2 + (number % 4) as u8,
            board: (number % 3) as u8,
            draft: true,
            modules,
            goals: BOARDS[number as usize % 3].goals,
            ..Setup::USUAL
        };
        let mut game = Game::start(setup, Rng::from_words([number, 2, 3, 4]), &CardSet::EMPTY).unwrap();
        let mut bot = Bot::new(Mind::for_all_maps(&game.setup), u8::MAX);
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
    let mut now = Game::start(Setup::USUAL, Rng::from_words([1, 2, 3, 4]), &CardSet::EMPTY).unwrap();
    let cards: Vec<_> = now.cards(Zone::Drafted, 0).collect();
    for &card in &cards {
        now.take(Zone::Drafted, 0, card);
        now.put(Zone::Hand, 0, card);
    }
    let mut memory = Recall::default();
    let mut look = |now: &Game| {
        memory.look(now, 0, CardSet::EMPTY, CardSet::EMPTY, 0, &Heard::default());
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
    let setup = Setup::USUAL;
    let now = Game::start(setup, Rng::from_words([1, 2, 3, 4]), &CardSet::EMPTY).unwrap();
    let hidden: Vec<_> = now.draw_pile().iter().copied().take(3).collect();
    let look = |shuffles| {
        let mut memory = Recall::parse(&format!("0,0,0,{},0,1||{}|{}|{}|", now.draw_pile().len(), hidden[0].0, hidden[1].0, hidden[2].0));
        memory.look(&now, 0, CardSet::EMPTY, CardSet::EMPTY, shuffles, &Heard::default());
        let seat = memory.seat(&now, 0, &CardSet::EMPTY);
        [seat.discarded, seat.passed, seat.fresh]
    };
    assert_eq!(look(1), [[hidden[0]].into_iter().collect(), [hidden[1], hidden[2]].into_iter().collect(), CardSet::EMPTY]);
    assert_eq!(look(2), [CardSet::EMPTY; 3]);
}

#[test]
fn a_memory_from_before_purchases_were_remembered_is_still_read() {
    for memory in ["3,1,2,100,50|1,2|3|4|5|6|7|8|9|", "3,1,2,100,50|1,2|3|4|5|6|7|8|9"] {
        let now = memory.replacen("100,50", "100,50,0", 1).trim_end_matches('|').to_string() + "|||0,0,0,0,0";
        assert_eq!(Recall::parse(memory).describe(), now);
    }
}

/// In the second generation the first player passes a card on, such as Deimos Down, the second one takes it and then buys the first `count` of the four cards.
/// Tables as the first player imagines them after that, and the card.
fn after_a_draft(count: usize) -> (Vec<Game>, Card) {
    let setup = Setup { draft: true, ..Setup::USUAL };
    let mut game = Game::start(setup, Rng::from_words([1, 2, 3, 4]), &CardSet::EMPTY).unwrap();
    let mut bot = Bot::new(Mind::for_all_maps(&game.setup), u8::MAX);
    let (mut memory, mut heard) = (Recall::default(), Heard::default());
    let mut passed_on = Card::NONE;
    while let Some(p) = game.next_player().filter(|_| game.generation < 2 || game.phase != Phase::Action) {
        if p == 0 {
            memory.look(&game, 0, waiting_cards(&game, 0), CardSet::EMPTY, 0, &heard);
        }
        let answer = if game.generation < 2 || game.phase == Phase::Production {
            bot.answer(&game, p).unwrap()
        } else if game.waiting[p] == Waiting::Draft {
            let pack: Vec<Card> = game.cards(Zone::Pack, p).collect();
            if passed_on == Card::NONE && p == 0 {
                passed_on = pack[1];
            }
            let card = if p == 1 && pack.contains(&passed_on) { passed_on } else { pack[0] };
            Answer::Cards([card].into_iter().collect())
        } else {
            game.players[p].stock[MONEY] = 60;
            let count = if p == 0 { 0 } else { count };
            heard.bought[p] = Some(count as u8);
            Answer::Cards(waiting_cards(&game, p).iter().take(count).collect())
        };
        game.answer(p, &answer).unwrap();
    }
    memory.look(&game, 0, CardSet::EMPTY, CardSet::EMPTY, 0, &heard);
    let sight = Sight::new(&memory.seat(&game, 0, &CardSet::EMPTY), &game);
    let mut rng = Rng::from_words([1, 2, 3, 4]);
    ((0..200).map(|_| sight.imagine(&mut rng)).collect(), passed_on)
}

#[test]
fn a_card_that_was_passed_on_and_bought_is_in_the_imagined_hand() {
    let (tables, card) = after_a_draft(4);
    assert!(tables.iter().all(|table| table.holds(Zone::Hand, 1, card)));
}

#[test]
fn a_card_that_was_passed_on_and_not_bought_is_in_no_imagined_hand() {
    let (tables, card) = after_a_draft(0);
    assert!(tables.iter().all(|table| table.discard_pile().contains(&card)));
}

#[test]
fn a_card_that_may_have_been_bought_is_in_some_imagined_hands() {
    let (tables, card) = after_a_draft(2);
    let count = tables.iter().filter(|table| table.holds(Zone::Hand, 1, card)).count();
    assert!((1..200).contains(&count), "{count}");
}

/// The other player bought one of two known cards and put it on the robots, or it is Law Suit, which now lies with the first player.
#[test]
fn a_card_that_left_the_hand_for_the_table_was_the_bought_one() {
    if !HAS_EXPANSIONS {
        return;
    }
    let mut start = Game::start(Setup { modules: module::PROMO, ..Setup::USUAL }, Rng::from_words([1, 2, 3, 4]), &CardSet::EMPTY).unwrap();
    start.phase = Phase::Action;
    let mut pile = start.draw_pile().iter().copied().filter(|&card| card != LAW_SUIT);
    let (linked, thrown_away) = (pile.next().unwrap(), pile.next().unwrap());
    let heard = Heard { bought: [Some(0), Some(1), None, None, None], ..Heard::default() };
    for bought in [linked, LAW_SUIT] {
        let mut now = start;
        let mut memory = Recall::parse(&format!("0,0,0,{},0,0||||||||||||0,0,0,0,0|1,0,1,1;{},{}", now.draw_pile().len(), bought.0, thrown_away.0));
        if bought == linked {
            now.put(Zone::Hosted, 1, bought);
        } else {
            now.put(Zone::Table, 0, bought);
            now.players[0].played.add(bought);
        }
        memory.look(&now, 0, CardSet::EMPTY, CardSet::EMPTY, 0, &heard);
        let taken = memory.seat(&now, 0, &CardSet::EMPTY).taken;
        assert!(taken.iter().all(|taken| taken.sure().is_empty()) && taken.iter().any(|taken| taken.never().has(thrown_away)), "{bought:?}: {taken:?}");
    }
}

/// The other player bought one of two known cards. After a shuffle they can draw the one that they threw away, also if they play the bought one only then.
#[test]
fn a_card_that_was_not_bought_can_come_back_after_a_shuffle() {
    let setup = Setup::USUAL;
    let mut now = Game::start(setup, Rng::from_words([1, 2, 3, 4]), &CardSet::EMPTY).unwrap();
    now.phase = Phase::Action;
    let (bought, thrown_away) = (now.draw_pile()[0], now.draw_pile()[1]);
    let heard = Heard { bought: [Some(0), Some(1), None, None, None], ..Heard::default() };
    for (shuffles, is_forgotten) in [(1, false), (2, true)] {
        let mut now = now;
        let mut memory = Recall::parse(&format!("0,0,0,{},0,1||||||||||||0,0,0,0,0|1,0,1,1;{},{}", now.draw_pile().len(), bought.0, thrown_away.0));
        memory.look(&now, 0, CardSet::EMPTY, CardSet::EMPTY, shuffles, &heard);
        now.players[1].played.add(bought);
        memory.look(&now, 0, CardSet::EMPTY, CardSet::EMPTY, shuffles, &heard);
        now.put(Zone::Hand, 1, thrown_away);
        assert_eq!(memory.seat(&now, 0, &CardSet::EMPTY).taken.is_empty(), is_forgotten);
        assert_eq!(memory.seat(&now, 0, &CardSet::EMPTY).is_right(&now), is_forgotten);
    }
}

/// Whatever a seat is sure of between its own questions is true, with 2 to 5 players, and it knows such cards often.
#[test]
fn a_memory_is_never_wrong_about_cards_that_others_took() {
    let (mut memories, mut heard) = (vec![Recall::default(); PLAYERS], Heard::default());
    let mut last = None::<Game>;
    let (mut sure, mut never) = (0, 0);
    let hand = |g: &Game, p: P| g.cards(Zone::Hand, p).collect::<CardSet>();
    games(24, |now, p, _| {
        let discards: CardSet = now.discard_pile().iter().copied().collect();
        let was = last.filter(|was| was.count() == now.count() && was.generation <= now.generation);
        if was.is_none() {
            (memories, heard) = (vec![Recall::default(); PLAYERS], Heard::default());
        }
        if let Some(was) = was {
            if was.generation != now.generation {
                heard.bought = [None; PLAYERS];
            }
            for by in now.seats() {
                let offered: CardSet = was.cards(Zone::Drafted, by).chain(waiting_cards(&was, by).iter()).collect();
                let has_bought = waiting_cards(now, by).is_empty() && now.len(Zone::Drafted, by) == 0;
                if was.phase == Phase::Research && !offered.is_empty() && has_bought {
                    heard.bought[by] = heard.bought[by]
                        .or(Some(offered.iter().filter(|&card| now.holds(Zone::Hand, by, card) || now.players[by].played.has(card)).count() as u8));
                }
                heard.thrown[by] += hand(&was, by).iter().filter(|&card| !now.holds(Zone::Hand, by, card) && discards.has(card)).count() as u8;
            }
        }
        memories[p].look(now, p, waiting_cards(now, p), CardSet::EMPTY, 0, &heard);
        last = Some(*now);
        let seat = memories[p].seat(now, p, &CardSet::EMPTY);
        assert!(seat.is_right(now), "generation {}, player {p}: {}", now.generation, memories[p].describe());
        assert_eq!(Recall::parse(&memories[p].describe()), memories[p]);
        (sure, never) = seat.taken.iter().fold((sure, never), |(sure, never), taken| (sure + taken.sure().len(), never + taken.never().len()));
    });
    assert!(sure > 500 && never > 500, "{sure} sure, {never} never");
}

/// The last greeneries go where the game ends best: nobody can do better by putting one elsewhere.
#[test]
fn the_last_greenery_goes_to_the_best_place() {
    // Points ahead, and the M€ where the points are the same
    let end = |mut game: Game, me: P, answer: &Answer| {
        let mut bot = Bot::new(Mind::for_all_maps(&game.setup), u8::MAX);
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

/// The poles of Hellas and Vastitas Borealis are good places while they give a step, and the worst when their M€ are paid for nothing.
#[test]
fn nobody_wants_to_pay_for_a_step_that_does_not_come() {
    for number in (0..BOARDS.len()).filter(|&number| BOARDS[number].costly != 0) {
        let board = &BOARDS[number];
        let setup = Setup { board: number as u8, draft: true, goals: board.goals, ..Setup::USUAL };
        let mut game = Game::start(setup, Rng::from_words([1, 2, 3, 4]), &CardSet::EMPTY).unwrap();
        let mind = Mind::for_all_maps(&game.setup);
        let better = |game: &Game| {
            let powers = Powers::new(&mind);
            let view = View::new(game, 0, &mind, &powers);
            let places = Places::new(&view);
            let worth = |space: u8| places.worth(space, TileKind::Greenery);
            let pole = worth(board.costly.trailing_zeros() as u8);
            bits(board.land & !board.costly).filter(|&space| worth(space) > pole).count() as u32
        };
        assert!(better(&game) < 5, "{}", board.name);
        if board.bonus[board.costly.trailing_zeros() as usize][bonus::OCEAN] > 0 {
            game.oceans = bits(board.ocean).take(9).fold(0, |sum, space| sum | 1 << space);
            game.tiles |= game.oceans;
        } else {
            game.levels[Parameter::Temperature as usize] = board.max[Parameter::Temperature as usize];
        }
        assert_eq!(better(&game), board.land.count_ones() - 1, "{}", board.name);
    }
}

/// A player who misjudges cards buys more of them and loses, and the same person always has the same opinions.
#[test]
fn who_misjudges_cards_buys_more_and_loses() {
    let mut lead = 0;
    let mut played = [0, 0];
    for number in 0..200 {
        let setup = Setup { board: (number % 3) as u8, draft: true, goals: BOARDS[number as usize % 3].goals, ..Setup::USUAL };
        let mut game = Game::start(setup, Rng::from_words([number, 2, 3, 4]), &CardSet::EMPTY).unwrap();
        let mind = Mind::for_all_maps(&setup);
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
            let mind = Mind::for_all_maps(&game.setup);
            let numbers = mind.draft[card.place()].map(|number| mind.weights.draft * number);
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
        let misjudging = Mind::for_all_maps(&game.setup).misjudging(40.0, 1);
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

#[test]
fn imagined_tables_have_no_more_discarded_cards_than_the_game() {
    let mut looked = 0;
    let check = |g: &Game, p: P, _: &mut Bot| {
        if g.waiting[p] != Waiting::Menu {
            return;
        }
        let mut sight = Sight::new(&Seat::new(g, p, &CardSet::EMPTY), g);
        let known = sight.open.discard_pile().len();
        assert_eq!(sight.imagine(&mut Rng::Mulberry(1)).discard_pile().len(), g.discard_pile().len());
        // As the site tells it: some of the hidden cards lie nowhere, because they were played
        sight.discards = known as u16;
        assert_eq!(sight.imagine(&mut Rng::Mulberry(1)).discard_pile().len(), known);
        looked += (g.discard_pile().len() > known) as usize;
    };
    games(4, check);
    assert!(looked > 0);
}

#[test]
fn a_card_in_a_hand_is_not_dealt_again() {
    games(2, |g, p, _| {
        let mut g = *g;
        let Some(card) = g.cards(Zone::Hand, p).next() else { return };
        while g.draw_top().is_some() {}
        for one in [card, Card(0), Card(1)] {
            g.discard(one);
        }
        let held: Vec<Card> = g.seats().flat_map(|p| g.cards(Zone::Hand, p)).collect();
        assert!(std::iter::from_fn(|| g.draw_top()).all(|one| !held.contains(&one)));
    });
}
