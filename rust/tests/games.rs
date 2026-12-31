//! Whole games of random players: they end, and no answer, however wrong, breaks the state. Whether they are right is what `ts/record.ts` is for.

use tm::bot::{Bot, Mind};
use tm::cards::code;
use tm::data::BOARDS;
use tm::data::card::*;
use tm::def::{Award, Card, Cause, Few, HEAT, MONEY, MOST_GOALS, Milestone, PLANTS, Parameter, Party, module, source};
use tm::jobs::{Act, Answer, Cont, Payment, Reaction, Step, Then, Waiting};
use tm::random::random_answer;
use tm::replay::parse_game;
use tm::rng::Rng;
use tm::rules::Budget;
use tm::sizes::HAS_EXPANSIONS;
use tm::state::*;
use tm::words::{describe_answer, parse_answer};

fn start(number: u32) -> Game {
    let tournament = number.is_multiple_of(3);
    let with_preludes = HAS_EXPANSIONS && !tournament && number % 7 > 2;
    let with_turmoil = HAS_EXPANSIONS && !tournament && number % 3 == 1;
    let players = 2 + (number % 4) as u8;
    let mut dice = Rng::from_words([number, 1, 1, 1]);
    // The goals of the map or any others, each at most once, and not always as many
    let board = number as usize / 4 % BOARDS.len();
    let mut goals = BOARDS[board].goals;
    if number % 7 > 2 {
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
        modules: [
            (with_preludes, module::PRELUDE),
            (number / 2 % 2 == 1, module::PRELUDE_2),
            (number / 4 % 2 == 1, module::PROMO),
            (number / 5 % 2 == 1, module::COLONIES),
            (number % 11 > 6, module::VENUS),
            (with_turmoil, module::TURMOIL),
        ]
        .iter()
        .filter(|(is_in, module)| *is_in && HAS_EXPANSIONS && !tournament && (with_preludes || *module != module::PRELUDE_2))
        .fold(0, |sum, (_, module)| sum | module),
        preludes: if with_preludes { 4 } else { 0 },
        prelude_draft: with_preludes && number.is_multiple_of(5),
        world_government: number % 5 > 2,
        goals,
    };
    Game::start(setup, Rng::from_words([number, 2, 3, 4]), &CardSet::EMPTY).unwrap()
}

fn nonsense(rng: &mut Rng) -> Answer {
    let mut byte = || rng.below(256) as u8;
    let (a, b, c) = (byte(), byte(), byte());
    let cards: CardSet = [Card(b as u16), Card(c as u16)].into_iter().collect();
    let payment = Payment(std::array::from_fn(|source| [a as u16, b as u16 % 4, c as u16 % 4].get(source).copied().unwrap_or(0)));
    match a % 21 {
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
        17 => Answer::Trade(b % 4, c % 12),
        18 => Answer::Colony(b % 12),
        19 => Answer::Heats([b as u16 % 12, c as u16 % 6]),
        20 => Answer::Delegate(Party::ALL[b as usize % Party::COUNT]),
        21 => Answer::Units([a % 3, b % 3, c % 3, 0, 0, 0]),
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
        let mut bot = Bot::new(Mind::for_all_maps(&game.setup), u8::MAX);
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
                    // It lies nowhere until the player has chosen who is sued
                    Reaction::Go(Step { card: LAW_SUIT, .. }) => 1,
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

/// A game with these modules in the turn of a player who has only these cards and M€, without any production.
fn turn_with(modules: u8, table: &[Card], hand: &[Card], money: i16) -> (Game, usize) {
    let mut game = (0..).map(start).find(|game| game.setup.modules == modules && game.setup.rebalance == 0).unwrap();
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
    table.iter().for_each(|&card| game.put(Zone::Table, p, card));
    hand.iter().for_each(|&card| game.put(Zone::Hand, p, card));
    let played = table.iter().copied().collect();
    let tags = std::array::from_fn(|tag| table.iter().map(|&card| game.def(card).tags[tag]).sum());
    game.players[p] = Player { stock: [money, 0, 0, 0, 0, 0], played, tags, ..Player::NEW };
    (game, p)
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
        let (mut game, p) = turn_with(module::PRELUDE | module::PROMO, &[PSYCHROPHILES, DECOMPOSERS], &[SOIL_ENRICHMENT], money);
        for (card, count) in [(PSYCHROPHILES, microbes), (DECOMPOSERS, others)] {
            game.on_card[card.0 as usize] = count;
        }
        let discounts = game.discounts(p);
        let name = format!("{money} M€, microbes: {microbes} and {others}");
        assert_eq!(game.can_play(p, SOIL_ENRICHMENT, &discounts), expected.contains(&true), "{name}");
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
        let mut bot = Bot::new(Mind::for_all_maps(&game.setup), u8::MAX);
        let mut used = [Card::NONE; PLAYERS];
        while let Some(p) = game.next_player() {
            let answer = bot.answer(&game, p).unwrap();
            let mut fresh = Bot::new(Mind::for_all_maps(&game.setup), u8::MAX);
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
    // Only the larger program has this one
    assert_eq!(parse_game(&line.replace("Elysium", "AmazonisPlanitia")).is_ok(), HAS_EXPANSIONS);
    assert!(parse_game(&line.replace("Elysium", "UtopiaPlanitia")).is_ok());
    let goals = "Terraformer,Mayor,Gardener,Builder,Planner|Landlord,Scientist,Banker,Thermalist,";
    assert!(parse_game(&format!("{line} goals={goals}Miner")).is_ok());
    assert!(parse_game(&format!("{line} goals={goals}Collector")).is_ok());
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

#[test]
fn colony_tiles_are_dealt_by_name_and_each_visitor_is_one_fleet() {
    for number in 100..200 {
        let mut game = start(number);
        if !game.has_colonies() {
            continue;
        }
        let tiles = game.colony_tiles().to_vec();
        assert_eq!(tiles.len(), [5, 5, 6, 7][game.count() - 2], "game {number}");
        assert!(tiles.windows(2).all(|two| two[0].printed().name < two[1].printed().name));
        assert!(tiles.iter().all(|tile| tile.marker == 1 && tile.count == 0 && tile.awake == tile.printed().sleeps.is_none()));
        let mut rng = Rng::from_words([number, 1, 2, 3]);
        while let Some(p) = game.next_player() {
            let before = game;
            game.answer(p, &random_answer(&game, p, &mut rng)).unwrap();
            for (then, now) in before.colony_tiles().iter().zip(game.colony_tiles()) {
                assert!(now.marker <= 6 && now.marker >= now.count);
                assert_eq!(now.owners()[..then.count as usize], *then.owners());
            }
            if game.phase == Phase::Solar && !game.is_advised() {
                // The fleets are home before the World Government acts, and the tiles free after it
                continue;
            }
            let away: u8 = game.colonies().unwrap().traders.iter().map(|trader| trader.used).sum();
            assert_eq!(away as usize, game.colony_tiles().iter().filter(|tile| tile.visitor.is_some()).count());
        }
    }
}

/// No game that the rules know so far goes above 30.
#[test]
fn a_step_of_venus_is_half_as_much_above_30() {
    for (steps, level) in [(0, 0), (4, 8), (15, 30), (16, 31), (18, 33)] {
        assert_eq!((Parameter::Venus.level_after(steps), Parameter::Venus.steps_to(level)), (level, steps));
    }
}

const EVERYTHING: u8 = module::PRELUDE | module::PRELUDE_2 | module::PROMO | module::VENUS;

/// These come up too seldom in recorded games. What is expected is what the game says.
#[test]
fn industrial_complex_counts_what_manutech_brings_for_production_of_0() {
    if !HAS_EXPANSIONS {
        return;
    }
    for (corporation, money, production, expected) in
        [(MANUTECH, 17, 0, true), (MANUTECH, 16, 0, false), (MANUTECH, 17, -1, false), (MANUTECH, 17, 1, false), (VIRON, 17, 0, false), (VIRON, 18, 0, true)]
    {
        let (mut game, p) = turn_with(EVERYTHING, &[corporation], &[], money);
        game.players[p].production[MONEY] = production;
        let can_play = code(INDUSTRIAL_COMPLEX).can_play.unwrap();
        assert_eq!(can_play(&game, p, INDUSTRIAL_COMPLEX, &Budget::default()), expected, "{} {money} {production}", game.def(corporation).name);
    }
}

#[test]
fn floaters_pay_for_no_wild_tag() {
    if !HAS_EXPANSIONS {
        return;
    }
    for (floaters, money, expected) in [(2, 0, false), (2, 4, true), (1, 1, false)] {
        let (mut game, p) = turn_with(EVERYTHING, &[DIRIGIBLES], &[RESEARCH_COORDINATION], money);
        game.on_card[DIRIGIBLES.0 as usize] = floaters;
        assert_eq!(game.playable_cards(p).has(RESEARCH_COORDINATION), expected, "{floaters} floaters, {money} M€");
    }
}

#[test]
fn io_sulphur_research_counts_wild_tags() {
    if !HAS_EXPANSIONS {
        return;
    }
    for (table, expected) in [
        (&[LOCAL_SHADING, VENUSIAN_PLANTS, RESEARCH_COORDINATION][..], 3),
        (&[LOCAL_SHADING, VENUSIAN_PLANTS], 1),
        (&[LOCAL_SHADING, VENUSIAN_PLANTS, VENUSIAN_INSECTS], 3),
        (&[LOCAL_SHADING, RESEARCH_COORDINATION], 1),
    ] {
        let (mut game, p) = turn_with(EVERYTHING, table, &[], 0);
        code(IO_SULPHUR_RESEARCH).play.unwrap()(&mut game, p, IO_SULPHUR_RESEARCH).unwrap();
        assert_eq!(game.len(Zone::Hand, p), expected, "{table:?}");
    }
}

/// The game refuses the first action of Arcadian Communities then.
#[test]
fn a_first_action_without_a_free_area_is_passed() {
    if !HAS_EXPANSIONS {
        return;
    }
    for (areas, expected) in [(0, Answer::Pass), (1, Answer::FirstAction(0))] {
        let (mut game, p) = turn_with(module::PROMO, &[], &[], 40);
        while game.free_land().count_ones() > areas {
            game.tiles |= 1 << game.free_land().trailing_zeros();
        }
        game.players[p].first_actions[0] = ARCADIAN_COMMUNITIES;
        (game.waiting[p], game.cont[p]) = (Waiting::FirstAction, Cont::FirstActionDone(p as u8, false));
        assert_eq!(random_answer(&game, p, &mut Rng::from_words([1, 2, 3, 4])), expected, "{areas} free areas");
        assert_eq!(Bot::new(Mind::for_all_maps(&game.setup), u8::MAX).answer(&game, p).unwrap(), expected, "the bot with {areas} free areas");
        game.answer(p, &expected).unwrap();
    }
}

/// Focused Organization needs a card in the hand.
#[test]
fn project_inspection_is_a_card_in_the_hand_for_viron_but_not_for_itself() {
    if !HAS_EXPANSIONS {
        return;
    }
    for (hand, viron, inspection) in [(&[][..], false, false), (&[PROJECT_INSPECTION], true, false), (&[PROJECT_INSPECTION, MOSS], true, true)] {
        let (mut game, p) = turn_with(EVERYTHING, &[VIRON, FOCUSED_ORGANIZATION], hand, 5);
        game.players[p].used.add(FOCUSED_ORGANIZATION);
        assert_eq!(game.can_use(p, VIRON), viron, "Viron with {hand:?}");
        let can_play = code(PROJECT_INSPECTION).can_play.unwrap();
        assert_eq!(can_play(&game, p, PROJECT_INSPECTION, &Budget::default()), inspection, "Project Inspection with {hand:?}");
    }
}

/// Moss can leave plants below zero. The game then refuses whatever has a price, even one that has nothing to do with plants.
#[test]
fn nothing_with_a_price_can_be_done_while_plants_are_below_0() {
    if !HAS_EXPANSIONS {
        return;
    }
    for (card, resources, expected) in [
        (STEELWORKS, 0, false),
        (ELECTRO_CATAPULT, 0, false),
        (AQUIFER_PUMPING, 0, false),
        (DEVELOPMENT_CENTER, 0, false),
        (SPACE_ELEVATOR, 0, false),
        (VENUS_SHUTTLES, 0, false),
        (JET_STREAM_MICROSCRAPPERS, 3, false),
        (ROTATOR_IMPACTS, 1, false),
        // They can also add a resource, or have no price
        (REGOLITH_EATERS, 3, true),
        (EXTRACTOR_BALLOONS, 3, true),
        (PREDATORS, 1, true),
        // Preludes, and a card that costs another one
        (ATMOSPHERIC_ENHANCERS, 0, false),
        (UNEXPECTED_APPLICATION, 0, false),
        (PLANETARY_ALLIANCE, 0, true),
        (BUSINESS_EMPIRE, 0, true),
        (METAL_RICH_ASTEROID, 0, true),
    ] {
        for plants in [0, -1] {
            let has_action = !card.is_prelude() && card != UNEXPECTED_APPLICATION;
            let (mut game, p) = turn_with(EVERYTHING, if has_action { std::slice::from_ref(&card) } else { &[] }, &[MOSS], 30);
            game.on_card[card.0 as usize] = resources;
            game.players[p].stock = [30, 9, 9, plants, 9, 9];
            let can = if has_action { game.can_act(p, card) } else { game.can_play_prelude(p, card) };
            assert_eq!(can, plants == 0 || expected, "{} with {plants} plants", game.def(card).name);
        }
    }
}
