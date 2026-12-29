//! Whole games of random players: they end, and no answer, however wrong, breaks the state. Whether they are right is what `ts/record.ts` is for.

use tm::bot::{Bot, Mind};
use tm::data::BOARDS;
use tm::data::card::{DECOMPOSERS, LAW_SUIT, PROJECT_EDEN, PSYCHROPHILES, SOIL_ENRICHMENT};
use tm::def::{ALL_MAPS, Award, Card, Cause, Few, HEAT, MOST_GOALS, Milestone, PLANTS, Parameter, module, source};
use tm::jobs::{Act, Answer, Payment, Reaction, Then};
use tm::random::random_answer;
use tm::replay::parse_game;
use tm::rng::Rng;
use tm::state::*;
use tm::words::{describe_answer, parse_answer};

fn start(number: u32) -> Game {
    let tournament = number.is_multiple_of(3);
    let with_preludes = HAS_EXPANSIONS && !tournament && number % 7 > 2;
    let players = 2 + (number % 4) as u8;
    let mut dice = Rng::from_words([number, 1, 1, 1]);
    // The goals of the map or any others, each at most once, and not always as many
    let board = number as usize / 4 % BOARDS.len();
    let mut goals = BOARDS[board].goals;
    if ALL_MAPS && number % 7 > 2 {
        let (mut milestones, mut awards) = (Milestone::ALL.to_vec(), Award::ALL.to_vec());
        let count = if cfg!(feature = "big") { 1 + dice.below(MOST_GOALS) } else { MOST_GOALS };
        goals.milestones = Few::from_slice(&Vec::from_iter((0..count).map(|_| milestones.swap_remove(dice.below(milestones.len())).0))).unwrap();
        goals.awards = Few::from_slice(&Vec::from_iter((0..count).map(|_| awards.swap_remove(dice.below(awards.len())).0))).unwrap();
    }
    let setup = Setup {
        players,
        board: board as u8,
        first: (number % 2) as u8,
        rebalance: (number / 5 % 4) as u8,
        tournament,
        draft: tournament || number.is_multiple_of(2),
        initial_draft: tournament || number.is_multiple_of(5),
        corporations: 1 + (number / 4) as u8 % (12 / players),
        modules: if with_preludes {
            module::PRELUDE | (number / 2 % 4) as u8 * module::PRELUDE_2
        } else {
            (HAS_EXPANSIONS && number.is_multiple_of(2)) as u8 * module::PROMO
        },
        preludes: if with_preludes { 4 } else { 0 },
        prelude_draft: with_preludes && number.is_multiple_of(5),
        goals,
    };
    Game::start(setup, Rng::from_words([number, 2, 3, 4]), &CardSet::EMPTY).unwrap()
}

fn nonsense(rng: &mut Rng) -> Answer {
    let mut byte = || rng.below(256) as u8;
    let (a, b, c) = (byte(), byte(), byte());
    let cards: CardSet = [Card(b as u16), Card(c as u16)].into_iter().collect();
    let payment = Payment(std::array::from_fn(|source| [a as u16, b as u16 % 4, c as u16 % 4].get(source).copied().unwrap_or(0)));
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
            let zones = [Zone::Hand, Zone::Table, Zone::Drafted, Zone::Pack, Zone::Hosted, Zone::Drawn];
            let with_players: usize =
                game.seats().map(|p| zones.iter().map(|&zone| game.cards(zone, p).filter(|card| card.is_project()).count()).sum::<usize>()).sum();
            let offered: usize = game
                .seats()
                .filter_map(|p| game.question(p))
                .map(|q| match q.reaction {
                    Reaction::Choose(drawn, _) | Reaction::Research(drawn) | Reaction::Pay(Then::Keep(drawn, _)) => drawn.len(),
                    // It goes to the player who is chosen
                    Reaction::Go(step) if step.card == LAW_SUIT => 1,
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
fn project_eden_needs_cards_and_no_debt_of_plants() {
    if !HAS_EXPANSIONS {
        return;
    }
    for (cards, plants, expected) in [(3, 0, true), (2, 0, false), (3, -1, false)] {
        let mut game = (0..).map(start).find(|game| game.setup.modules == module::PRELUDE | module::PRELUDE_2).unwrap();
        while game.len(Zone::Hand, 0) > 0 {
            let card = game.cards(Zone::Hand, 0).next().unwrap();
            game.take(Zone::Hand, 0, card);
        }
        (0..cards).for_each(|card| game.put(Zone::Hand, 0, Card(card)));
        game.players[0].stock[PLANTS] = plants;
        assert_eq!(game.can_play_prelude(0, PROJECT_EDEN), expected, "{cards} cards, {plants} plants");
    }
}

#[test]
fn soil_enrichment_needs_a_microbe_that_did_not_pay() {
    if !HAS_EXPANSIONS {
        return;
    }
    for (money, microbes, others, expected) in [
        (6, 1, 0, [true, false, false]),
        (4, 1, 0, [false, false, false]),
        (4, 2, 0, [false, true, false]),
        (4, 1, 1, [false, true, false]),
        (2, 2, 1, [false, false, true]),
    ] {
        let mut game = (0..).map(start).find(|game| game.setup.modules == module::PRELUDE | module::PROMO && game.setup.rebalance == 0).unwrap();
        let mut rng = Rng::from_words([1, 2, 3, 4]);
        while game.phase != Phase::Action {
            let p = game.next_player().unwrap();
            let answer = random_answer(&game, p, &mut rng);
            game.answer(p, &answer).unwrap();
        }
        let p = game.next_player().unwrap();
        for zone in [Zone::Hand, Zone::Table] {
            let cards: Vec<Card> = game.cards(zone, p).collect();
            assert!(cards.into_iter().all(|card| game.take(zone, p, card)));
        }
        for (card, count) in [(PSYCHROPHILES, microbes), (DECOMPOSERS, others)] {
            game.put(Zone::Table, p, card);
            game.on_card[card.0 as usize] = count;
        }
        game.players[p].played = [PSYCHROPHILES, DECOMPOSERS].into_iter().collect();
        game.put(Zone::Hand, p, SOIL_ENRICHMENT);
        game.players[p].stock = [money, 0, 0, 0, 0, 0];
        game.players[p].heat_is_money = false;
        let discounts = game.discounts(p);
        let name = format!("{money} M€, microbes: {microbes} and {others}");
        assert!(game.can_play(p, SOIL_ENRICHMENT, &discounts), "{name}");
        assert_eq!(game.is_payable(p, SOIL_ENRICHMENT, &discounts), expected.contains(&true), "{name}");
        for (paid, expected) in expected.into_iter().enumerate() {
            let mut payment = Payment::default();
            payment[source::MONEY] = 6 - 2 * paid as u16;
            payment[source::MICROBES] = paid as u16;
            assert_eq!(game.pays_for(p, SOIL_ENRICHMENT, &payment, &discounts), expected, "{name}: {paid} pay");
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

/// With assertions on, this also stops where `bot/touch.rs` does not know that a card changes a goal.
#[test]
fn what_a_bot_remembers_does_not_change_its_answers() {
    for game in (0..300).map(start) {
        let mut game = game;
        let mut bot = Bot::new(Mind::of(&game.setup), u8::MAX);
        let mut used = [Card::NONE; PLAYERS];
        while let Some(p) = game.next_player() {
            let answer = bot.answer(&game, p).unwrap();
            let mut fresh = Bot::new(Mind::of(&game.setup), u8::MAX);
            fresh.used(p, used[p]);
            assert_eq!(answer, fresh.answer(&game, p).unwrap(), "{:?}", game.goals());
            match answer {
                Answer::Play(card, _) | Answer::Action(card) => used[p] = card,
                Answer::Project(..) => used[p] = Card::NONE,
                _ => {}
            }
            game.answer(p, &answer).unwrap();
        }
    }
}

#[test]
fn the_line_that_starts_a_game_is_read_in_words_and_in_its_older_forms() {
    let line = "7 first=1 players=3 board=Elysium rebalance=2 tournament=0 draft=1 initialDraft=0 corporations=2 rng=5 banned=8,9";
    let (setup, rng, banned) = parse_game(line).unwrap();
    assert_eq!((setup.first, setup.players, setup.board, setup.rebalance), (1, 3, 2, 2));
    assert_eq!((setup.tournament, setup.draft, setup.initial_draft, setup.corporations), (false, true, false, 2));
    for old in ["7 3 2 1 2 0 1 0 5 : 8 9", "7 3 2 1 2 0 1 0 2 5 : 8,9"] {
        let same = parse_game(old).unwrap();
        assert_eq!((same.0, format!("{:?}", same.1), same.2), (setup, format!("{rng:?}"), banned), "{old}");
    }
    let refused = |line: &str| parse_game(line).map(|_| ()).unwrap_err();
    assert_eq!(refused(&line.replace("draft=1", "draft=1 venus=1")), "the bot does not know the option venus=1");
    assert_eq!(refused(&line.replace("Elysium", "Hollandia")), "the bot does not know the board Hollandia");
    assert_eq!(refused(&line.replace("rebalance=2 ", "")), "nothing says rebalance");
    // Only the larger program has these
    assert_eq!(parse_game(&line.replace("Elysium", "UtopiaPlanitia")).is_ok(), ALL_MAPS);
    let goals = "Terraformer,Mayor,Gardener,Builder,Planner|Landlord,Scientist,Banker,Thermalist,";
    assert!(parse_game(&format!("{line} goals={goals}Miner")).is_ok());
    assert_eq!(parse_game(&format!("{line} goals={goals}Collector")).is_ok(), ALL_MAPS);
}

#[test]
fn pharmacy_union_among_the_events_counts_for_promoter_but_is_no_project_card() {
    let goals = [Award::Innovator, Award::Promoter, Award::Landlord, Award::Banker, Award::Miner];
    let mut game = start(1);
    game.setup.modules = module::PROMO;
    game.setup.goals.awards = Few::from_slice(&goals).unwrap();
    let scores = |game: &Game| [Award::Innovator, Award::Promoter].map(|award| game.award_score(0, award));
    let before = scores(&game);
    game.players[0].is_disabled = true;
    assert_eq!(scores(&game), if HAS_EXPANSIONS { [before[0], before[1] + 1] } else { before });
}

#[test]
fn a_payment_is_read_with_and_without_the_zeros_at_the_end() {
    for (words, expected) in [
        ("play 3 7", "play 3 7"),
        ("play 3 7 0 0 0 0", "play 3 7"),
        ("project 1 0 2 0 0 0 0 0", "project 1 0 2"),
        ("pay", "pay"),
        ("payoption 1 5", "payoption 1 5"),
        ("option 1 5", "option 1 5"),
    ] {
        assert_eq!(parse_answer(words).map(|answer| describe_answer(&answer)).as_deref(), Some(expected), "{words}");
    }
    assert_eq!(parse_answer(&format!("pay{} 1", " 0".repeat(tm::def::source::COUNT))), None);
}

#[test]
fn a_parameter_goes_up_and_down_and_only_players_gain_from_it() {
    let begin = start(0);
    // The cause, the level, the steps, and then: the level, the rating gained, the steps counted, the heat production and jobs that wait
    for (cause, from, steps, expected) in [
        (Cause::Player(0), -30, 3, (-24, 3, 3, 1, 0)),
        (Cause::Player(0), -26, 3, (-20, 3, 3, 2, 0)),
        (Cause::Player(0), -2, 1, (0, 1, 1, 0, 1)),
        (Cause::Player(0), 6, 3, (8, 1, 1, 0, 0)),
        (Cause::Nobody(0), -26, 3, (-20, 0, 0, 0, 0)),
        (Cause::Nobody(0), -2, 1, (0, 0, 0, 0, 1)),
        (Cause::Nobody(0), 0, -2, (-4, 0, 0, 0, 0)),
        (Cause::Nobody(0), -28, -2, (-30, 0, 0, 0, 0)),
        (Cause::Nobody(0), 8, -2, (8, 0, 0, 0, 0)),
    ] {
        let mut game = begin;
        game.levels[Parameter::Temperature as usize] = from;
        let before = game;
        game.change_level(cause, Parameter::Temperature, steps).unwrap();
        let (me, was) = (&game.players[0], &before.players[0]);
        let counted = me.steps[Parameter::Temperature as usize] - was.steps[Parameter::Temperature as usize];
        let gained = (me.rating - was.rating, counted, me.production[HEAT] - was.production[HEAT]);
        let jobs = game.jobs_count - before.jobs_count;
        assert_eq!((game.level(Parameter::Temperature), gained.0, gained.1, gained.2, jobs), expected, "{cause:?} {from} {steps}");
    }
}
