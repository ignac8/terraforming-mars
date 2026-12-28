//! Whole games of random players: they end, and no answer, however wrong, breaks the state. Whether they are right is what `ts/record.ts` is for.

use tm::bot::{Bot, Mind};
use tm::def::{Card, module};
use tm::jobs::{Act, Answer, Payment, Reaction, Then};
use tm::random::random_answer;
use tm::rng::Rng;
use tm::state::*;

fn start(number: u32) -> Game {
    let tournament = number.is_multiple_of(3);
    let with_preludes = !tournament && number % 7 > 2;
    let players = 2 + (number % 4) as u8;
    let setup = Setup {
        players,
        board: (number / 4 % 3) as u8,
        first: (number % 2) as u8,
        rebalance: (number / 5 % 4) as u8,
        tournament,
        draft: tournament || number.is_multiple_of(2),
        initial_draft: tournament || number.is_multiple_of(5),
        corporations: 1 + (number / 4) as u8 % (12 / players),
        modules: if with_preludes { module::PRELUDE | (number / 2 % 4) as u8 * module::PRELUDE_2 } else { 0 },
        preludes: if with_preludes { 4 } else { 0 },
        prelude_draft: with_preludes && number.is_multiple_of(5),
    };
    Game::start(setup, Rng::from_words([number, 2, 3, 4]), &CardSet::EMPTY).unwrap()
}

fn nonsense(rng: &mut Rng) -> Answer {
    let mut byte = || rng.below(256) as u8;
    let (a, b, c) = (byte(), byte(), byte());
    let cards: CardSet = [Card(b as u16), Card(c as u16)].into_iter().collect();
    let payment = Payment { money: a as u16, steel: b as u16 % 4, titanium: c as u16 % 4, ..Payment::default() };
    match a % 19 {
        0 => Answer::Start { corporation: Card(b as u16), cards },
        1 => Answer::Greenery(b),
        2 => Answer::Heat,
        3 => Answer::Action(Card(b as u16)),
        4 => Answer::Play(Card(b as u16), payment),
        5 => Answer::Milestone(b),
        6 => Answer::Award(b),
        7 => Answer::Project(b % 8, payment),
        8 => Answer::Sell(cards),
        9 => Answer::EndTurn,
        10 => Answer::NoGreenery,
        11 => Answer::FirstAction(a % 2),
        12 => Answer::Cards(cards),
        13 => Answer::Space(b),
        14 => Answer::Amount(b as u16),
        15 => Answer::Player(b),
        16 => Answer::Pay(payment),
        _ => Answer::Option(b % 12, c as u16),
    }
}

#[test]
fn games_end_and_refused_answers_change_nothing() {
    for number in 0..400 {
        let mut game = start(number);
        let mut rng = Rng::from_words([number, 5, 6, 7]);
        while let Some(p) = game.next_player() {
            let before = game;
            let mut other = game;
            if other.answer(rng.below(PLAYERS), &nonsense(&mut rng)).is_err() {
                assert!(other == before);
            }
            let answer = random_answer(&game, p, &mut rng);
            game.answer(p, &answer).unwrap_or_else(|why| panic!("game {number}: {answer:?} is refused: {why:?}"));
        }
        assert!(game.is_over());
    }
}

/// Without `--release` this also checks that `bot/touch.rs` names all that the estimates look at.
#[test]
fn bots_play_with_every_module() {
    for number in 0..40 {
        let mut game = start(number);
        let mut bot = Bot::new(Mind::of(&game.setup), u8::MAX);
        while let Some(p) = game.next_player() {
            let answer = bot.answer(&game, p).unwrap_or_else(|why| panic!("game {number}: no answer: {why:?}"));
            game.answer(p, &answer).unwrap_or_else(|why| panic!("game {number}: {answer:?} is refused: {why:?}"));
        }
        assert!(game.is_over());
    }
}

#[test]
fn every_card_lies_in_one_place() {
    for number in 0..60 {
        let mut game = start(number);
        let all = game.draw_pile().len() + game.seats().map(|p| game.len(Zone::Drafted, p) + game.len(Zone::Pack, p)).sum::<usize>();
        let mut rng = Rng::from_words([number, 8, 9, 10]);
        while let Some(p) = game.next_player() {
            let answer = random_answer(&game, p, &mut rng);
            game.answer(p, &answer).unwrap();
            let zones = [Zone::Hand, Zone::Table, Zone::Drafted, Zone::Pack];
            let with_players: usize =
                game.seats().map(|p| zones.iter().map(|&zone| game.cards(zone, p).filter(|card| card.is_project()).count()).sum::<usize>()).sum();
            let offered: usize = game
                .seats()
                .filter_map(|p| game.question(p))
                .map(|q| match q.reaction {
                    Reaction::Choose(drawn, _) | Reaction::Research(drawn) | Reaction::Pay(Then::Keep(drawn, _)) => drawn.len(),
                    _ => 0,
                })
                .sum();
            let waiting: usize = game.jobs[..game.jobs_count as usize]
                .iter()
                .map(|job| match job.act {
                    Act::Choose { drawn, .. } | Act::Pay { then: Then::Keep(drawn, _), .. } => drawn.len(),
                    _ => 0,
                })
                .sum();
            assert_eq!(with_players + offered + waiting + game.draw_pile().len() + game.discard_pile().len(), all, "game {number}");
        }
    }
}

#[test]
fn random_numbers_are_those_of_the_game() {
    // From `new SeededRandom(0.5).next()` and `StrongRandom.newInstance([1, 2, 3, 4]).next()`, times 2^32
    let mut seeded = Rng::from_seed(0.5);
    assert_eq!([seeded.word(), seeded.word()], [3524353788, 1924613307]);
    let mut strong = Rng::from_words([1, 2, 3, 4]);
    assert_eq!([strong.word(), strong.word()], [800524041, 903873393]);
}
