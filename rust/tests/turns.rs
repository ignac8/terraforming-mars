//! The two actions of a turn together, and what goes first when a milestone is in danger.

use std::sync::Mutex;

use tm::ahead::pairs::better_order;
use tm::ahead::{Plan, Seat, Sight, Thought, Together, think, think_together, why};
use tm::bot::{Bot, Mind};
use tm::data::BOARDS;
use tm::data::card::*;
use tm::def::{Card, ENERGY, MONEY, Milestone, Parameter, source};
use tm::jobs::{Answer, Payment, Waiting};
use tm::rng::Rng;
use tm::state::*;
use tm::words::describe_answer;

const HELLAS: Setup = Setup { board: 1, goals: BOARDS[1].goals, draft: true, ..Setup::USUAL };

fn play(card: Card, money: u16) -> Answer {
    let mut payment = Payment::default();
    payment[source::MONEY] = money;
    Answer::Play(card, payment)
}

fn mind(finish: f64) -> Mind {
    let mut mind = Mind::for_all_maps(&HELLAS).clone();
    mind.weights.finish = finish;
    mind
}

/// The first turn of a game on Hellas in which the player has these cards in the hand.
fn first_turn(mind: &Mind, hand: &[Card]) -> (Game, P) {
    let mut bot = Bot::new(mind, u8::MAX);
    let mut g = Game::start(HELLAS, Rng::Mulberry(7), &CardSet::EMPTY).expect("a start");
    let p = loop {
        let p = g.next_player().expect("a player");
        if g.waiting[p] == Waiting::Menu {
            break p;
        }
        let answer = bot.answer(&g, p).expect("an answer");
        g.answer(p, &answer).expect("an allowed answer");
    };
    for card in g.cards(Zone::Hand, p).collect::<Vec<_>>() {
        g.take(Zone::Hand, p, card);
        g.discard(card);
    }
    for &card in hand {
        let (from, to, count) = (g.deck_start as usize, g.deck_end as usize, g.discards_count as usize);
        if let Some(at) = g.deck[from..to].iter().position(|one| *one == card) {
            g.deck[from + at] = g.deck[from];
            g.deck_start += 1;
        } else if let Some(at) = g.discards[..count].iter().position(|one| *one == card) {
            g.discards[at] = g.discards[count - 1];
            g.discards_count -= 1;
        } else {
            let other = g.after(p);
            assert!(g.take(Zone::Hand, other, card), "the card is somewhere");
        }
        g.put(Zone::Hand, p, card);
    }
    (g, p)
}

fn thought(mind: &Mind, g: &Game, p: P, plan: &Plan) -> Thought {
    let sight = Sight::new(&Seat::new(g, p, &CardSet::EMPTY), g);
    think(&Bot::new(mind, u8::MAX), &sight, plan, 1, &mut |_| f64::INFINITY).expect("a thought")
}

const PLAN: Plan = Plan { work: 3000, ideas: 12, ..Plan::USUAL };

#[test]
fn a_claim_is_tried_with_the_card_that_takes_it_away() {
    let mind = mind(0.0);
    let (mut g, p) = first_turn(&mind, &[MAGNETIC_FIELD_GENERATORS, INVENTORS_GUILD]);
    (g.players[p].stock[MONEY], g.players[p].production[ENERGY]) = (45, 6);
    let is_pair = |thought: &Thought| {
        thought.tried.iter().any(|one| {
            matches!((one.answer, one.then), (Answer::Milestone(goal), Some(Answer::Play(MAGNETIC_FIELD_GENERATORS, _)))
                if g.goals().milestones[goal as usize] == Milestone::Energizer)
        })
    };
    let dear = thought(&mind, &g, p, &Plan { pairs: true, ..PLAN });
    let without = thought(&mind, &g, p, &PLAN);
    assert!(without.tried.iter().all(|one| one.then.is_none()));
    assert!(is_pair(&dear));
}

/// The pairs have games of their own. What is told of them is about these, with the best single answer between them and the others.
#[test]
fn a_thought_with_pairs_is_told_in_words() {
    let mind = mind(0.0);
    let (mut g, p) = first_turn(&mind, &[MAGNETIC_FIELD_GENERATORS, INVENTORS_GUILD]);
    (g.players[p].stock[MONEY], g.players[p].production[ENERGY]) = (45, 6);
    let plan = Plan { work: 30_000, pairs: true, order: true, wish: true, why: true, ..PLAN };
    let mut thought = thought(&mind, &g, p, &plan);
    let answer = thought.answer.expect("an answer");
    assert_eq!(Some(answer), self::thought(&mind, &g, p, &Plan { why: false, ..plan }).answer);
    for chosen in 0..thought.tried.len() {
        if !thought.is_allowed(chosen) || thought.tried[chosen].deals == 0 {
            continue;
        }
        thought.chosen = chosen;
        let answer = thought.tried[chosen].answer;
        let text = why::describe(&Bot::new(&mind, u8::MAX), &g, p, &answer, Some(&thought), &plan);
        let moves: Vec<&str> = text.lines().filter(|line| line.starts_with("move ")).map(|line| line.splitn(8, ' ').last().expect("an answer")).collect();
        assert_eq!(moves[0], describe_answer(&answer));
        assert!(moves.len() > 2 && !text.contains("NaN"), "{text}");
        assert!(moves.iter().enumerate().all(|(i, one)| !moves[..i].contains(one)), "{text}");
    }
}

#[test]
fn what_lowers_prices_goes_first() {
    let mind = mind(0.0);
    let bot = Bot::new(&mind, u8::MAX);
    let (mut g, p) = first_turn(&mind, &[POWER_PLANT, EARTH_CATAPULT, INVENTORS_GUILD]);
    g.players[p].stock[MONEY] = 40;
    let turned = |answer: Answer, then: Answer| better_order(&bot, p, &[g], &(answer, Some(then)));
    assert_eq!(turned(play(POWER_PLANT, 4), play(EARTH_CATAPULT, 23)), Some(play(EARTH_CATAPULT, 23)));
    assert_eq!(turned(play(EARTH_CATAPULT, 23), play(POWER_PLANT, 2)), None);
    // As good in either order
    assert_eq!(turned(play(POWER_PLANT, 4), play(INVENTORS_GUILD, 9)), None);
    // The next card would lose the help of the last one
    let (mut g, p) = first_turn(&mind, &[INDENTURED_WORKERS, POWER_PLANT]);
    g.players[p].stock[MONEY] = 40;
    let line = (play(POWER_PLANT, 4), Some(play(INDENTURED_WORKERS, 0)));
    assert_eq!(better_order(&bot, p, &[g], &line), None);
}

#[test]
fn a_drawn_card_is_seen_before_the_second_action() {
    let mind = mind(0.0);
    let bot = Bot::new(&mind, u8::MAX);
    let (mut g, p) = first_turn(&mind, &[LAGRANGE_OBSERVATORY, POWER_PLANT, EARTH_CATAPULT]);
    g.players[p].stock[MONEY] = 40;
    let turned = |card: Card| {
        let first = play(card, g.card_cost(p, card) as u16);
        better_order(&bot, p, &[g], &(first, Some(play(EARTH_CATAPULT, 23)))).is_some()
    };
    assert!(turned(POWER_PLANT));
    assert!(!turned(LAGRANGE_OBSERVATORY));
}

#[test]
fn threads_share_the_work_on_pairs() {
    let mind = mind(0.0);
    let (mut g, p) = first_turn(&mind, &[MAGNETIC_FIELD_GENERATORS, INVENTORS_GUILD]);
    (g.players[p].stock[MONEY], g.players[p].production[ENERGY]) = (45, 6);
    let plan = Plan { work: 200_000, pairs: true, ..PLAN };
    const COUNT: usize = 4;
    let places: [Mutex<Vec<f64>>; COUNT] = Default::default();
    let think_as = |number: usize| {
        let sight = Sight::new(&Seat::new(&g, p, &CardSet::EMPTY), &g);
        let mut own_work = 0;
        let mut add_up = |sums: &mut [f64]| {
            *places[number].lock().unwrap() = sums.to_vec();
            for (_, place) in places.iter().enumerate().filter(|one| one.0 != number) {
                sums.iter_mut().zip(place.lock().unwrap().iter()).for_each(|(sum, more)| *sum += more);
            }
        };
        let mut together = Together { number: number as u32, count: COUNT, add_up: &mut add_up, clock: None };
        let mut time_left = |work: usize| {
            own_work = own_work.max(work);
            f64::INFINITY
        };
        let thought = think_together(&Bot::new(&mind, u8::MAX), &sight, &plan, 1, &mut time_left, &mut together).expect("a thought");
        let has_pairs = thought.tried.iter().any(|one| one.then.is_some() && one.deals > 0);
        (own_work, has_pairs)
    };
    let found: Vec<(usize, bool)> = std::thread::scope(|scope| {
        let threads: Vec<_> = (0..COUNT)
            .map(|number| {
                scope.spawn({
                    let think_as = &think_as;
                    move || think_as(number)
                })
            })
            .collect();
        threads.into_iter().map(|one| one.join().expect("a thread")).collect()
    });
    assert!(found.iter().all(|one| one.1));
    let work: usize = found.iter().map(|one| one.0).sum();
    assert!(work < plan.work * 5 / 4, "{work}");
}

/// The first turn of the sixth generation on Tharsis.
fn sixth_generation(mind: &Mind) -> Game {
    let mut game = Game::start(Setup { draft: true, ..Setup::USUAL }, Rng::from_words([0, 1, 2, 3]), &CardSet::EMPTY).unwrap();
    let mut bot = Bot::new(mind, u8::MAX);
    while let Some(p) = game.next_player().filter(|&p| game.generation < 6 || game.waiting[p] != Waiting::Menu) {
        let answer = bot.answer(&game, p).unwrap();
        game.answer(p, &answer).unwrap();
    }
    game
}

/// With `finish` the deed that reaches a milestone comes first when another has reached it, if the claim can be paid after it.
#[test]
fn the_last_step_for_a_milestone_comes_first() {
    let minds = [0.0, 1.0, 2.0].map(mind);
    let mut game = sixth_generation(&minds[0]);
    let p = game.next_player().unwrap();
    let other = game.after(p);
    game.milestones_count = 0;
    game.levels[Parameter::Oxygen as usize] = 14; // a greenery brings no rating
    game.levels[Parameter::Temperature as usize] = -20;
    game.players[p].rating = 34;
    game.players[p].stock = [0, 0, 0, 8, 0, 0];
    game.clear(Zone::Hand, p);
    game.put(Zone::Hand, p, GIANT_ICE_ASTEROID);
    let is_step = |mind: usize, rating: i16, money: i16| {
        let mut copy = game;
        copy.players[other].rating = rating;
        copy.players[p].stock[0] = money;
        let answer = Bot::new(&minds[mind], u8::MAX).answer(&copy, p).unwrap();
        assert!(matches!(answer, Answer::Greenery(_)) || mind > 0);
        !matches!(answer, Answer::Greenery(_))
    };
    assert!(!is_step(0, 35, 60));
    assert!(is_step(1, 35, 60));
    assert!(!is_step(1, 34, 60));
    assert!(is_step(1, 35, 44)); // the card and the claim
    assert!(!is_step(1, 35, 43));
    assert!(is_step(2, 35, 60));
    assert!(!is_step(2, 34, 60)); // three places are left
}

/// With one place left `finish=2` also acts if another could reach a milestone and claim it with what lies open, and then a deed of several steps counts.
#[test]
fn a_last_place_that_another_can_take_openly_is_taken_first() {
    let minds = [1.0, 2.0].map(mind);
    let mut game = sixth_generation(&minds[0]);
    let p = game.next_player().unwrap();
    let other = game.after(p);
    game.milestones = [(1, 0), (2, 0), (0, 0)];
    game.milestones_count = 2;
    game.levels[Parameter::Oxygen as usize] = 14; // a greenery brings no rating
    game.levels[Parameter::Temperature as usize] = -20;
    game.players[p].rating = 33; // the card brings two steps
    game.players[p].stock = [60, 0, 0, 8, 0, 0];
    game.players[other].rating = 34;
    game.clear(Zone::Hand, p);
    game.put(Zone::Hand, p, GIANT_ICE_ASTEROID);
    let is_step = |mind: usize, money: i16, heat: i16| {
        let mut copy = game;
        copy.players[other].stock = [money, 0, 0, 0, 0, heat];
        !matches!(Bot::new(&minds[mind], u8::MAX).answer(&copy, p).unwrap(), Answer::Greenery(_))
    };
    assert!(is_step(1, 8, 8));
    assert!(!is_step(0, 8, 8));
    assert!(is_step(1, 22, 0)); // Asteroid and the claim
    assert!(!is_step(1, 21, 0));
    assert!(!is_step(1, 7, 8));
}
