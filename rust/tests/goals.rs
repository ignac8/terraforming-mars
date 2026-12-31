//! Milestones and awards of the maps after the first three: what the bot sees of them, and which numbers it has on a map.

use tm::bot::Mind;
use tm::bot::view::{Powers, TileKind, View};
use tm::data::BOARDS;
use tm::def::*;
use tm::rng::Rng;
use tm::state::{CardSet, Game, Setup};

/// The bot for 3 players that looks at milestones only, or at awards only.
fn mind(milestones: bool) -> Mind {
    let mut mind = Mind::for_all_maps(&Setup { players: 3, ..Setup::USUAL }).clone();
    *(if milestones { &mut mind.weights.award_push } else { &mut mind.weights.milestone }) = 0.0;
    mind
}

/// A new game with these goals.
fn game(milestones: [Milestone; 5], awards: [Award; 5]) -> Game {
    let goals = GoalSet { milestones: Few::from_slice(&milestones).unwrap(), awards: Few::from_slice(&awards).unwrap() };
    Game::start(Setup { players: 3, goals, ..Setup::USUAL }, Rng::Mulberry(1), &CardSet::EMPTY).unwrap()
}

/// Goals that nothing here touches.
const OTHERS: [Milestone; 4] = [Milestone::Briber, Milestone::Hydrologist, Milestone::Thawer, Milestone::Hoverlord];

fn stored(game: &Game, mind: &Mind, kind: Store) -> f64 {
    let powers = Powers::new(mind);
    let view = View::new(game, 0, mind, &powers);
    view.goals().stored(&view, Some(kind), 1.0)
}

#[test]
fn an_animal_counts_for_farmer_and_a_graphene_does_not() {
    let mind = mind(true);
    let [a, b, c, d] = OTHERS;
    let game = game([Milestone::Farmer, a, b, c, d], BOARDS[0].goals.awards[..].try_into().unwrap());
    assert!(stored(&game, &mind, Store::Animal) > 0.0);
    assert!(stored(&game, &mind, Store::Microbe) > 0.0);
    assert_eq!(stored(&game, &mind, Store::Science), 0.0);
}

#[test]
fn an_animal_counts_for_a_zoologist() {
    let mind = mind(false);
    let game = game(BOARDS[0].goals.milestones[..].try_into().unwrap(), [Award::AZoologist, Award::Banker, Award::Miner, Award::Landlord, Award::Scientist]);
    assert!(stored(&game, &mind, Store::Animal) > 0.0);
    assert_eq!(stored(&game, &mind, Store::Science), 0.0);
}

#[test]
fn only_the_first_resource_of_a_kind_counts_for_trader() {
    let mind = mind(true);
    let [a, b, c, d] = OTHERS;
    let mut game = game([Milestone::Trader, a, b, c, d], BOARDS[0].goals.awards[..].try_into().unwrap());
    assert!(stored(&game, &mind, Store::Animal) > 0.0);
    let pets = Card::projects().find(|&card| game.def(card).name == "Pets").unwrap();
    game.put(tm::state::Zone::Table, 0, pets);
    game.players[0].played.add(pets);
    game.on_card[pets.0 as usize] = 1;
    assert_eq!(stored(&game, &mind, Store::Animal), 0.0);
    assert!(stored(&game, &mind, Store::Microbe) > 0.0);
    let powers = Powers::new(&mind);
    let view = View::new(&game, 0, &mind, &powers);
    assert!(view.goals().stored(&view, Some(Store::Animal), -1.0) < 0.0, "the last one is lost");
}

/// Pioneer needs colonies, Lobbyist delegates and Planetologist two Venus tags. Without those expansions the bot must not go after them.
#[test]
fn milestones_that_nobody_can_reach_are_worth_nothing() {
    let mind = mind(true);
    let [a, b, c, _] = OTHERS;
    for milestone in [Milestone::Pioneer, Milestone::Lobbyist, Milestone::Planetologist] {
        let mut game = game([milestone, a, b, c, Milestone::Hoverlord], BOARDS[0].goals.awards[..].try_into().unwrap());
        for tags in [0, 2] {
            game.players[0].tags[tag::EARTH] = tags;
            game.players[0].tags[tag::JOVIAN] = tags;
            let powers = Powers::new(&mind);
            let view = View::new(&game, 0, &mind, &powers);
            let goals = view.goals();
            for card in Card::projects().filter(|&card| game.setup.has(card)) {
                assert_eq!(goals.card(&view, card), 0.0, "{milestone:?} for {}", game.def(card).name);
            }
            (0..6).for_each(|unit| assert_eq!(goals.production(&view, unit, 1.0), 0.0));
            assert_eq!(goals.tile(&view, 20, TileKind::City), 0.0);
            assert_eq!(goals.rating(&view, 1.0), 0.0);
            assert_eq!(goals.in_danger(&game, 0), 0);
        }
    }
}

#[test]
fn a_map_with_numbers_of_its_own_gets_others_than_all_maps() {
    for board in 0..BOARDS.len() as u8 {
        for (players, rebalance) in [(2, 0), (2, 3), (3, 0), (4, 0), (5, 0)] {
            let setup = Setup { board, players, rebalance, ..Setup::USUAL };
            let [own, usual] = [Mind::of(&setup), Mind::for_all_maps(&setup).clone()].map(|mind| mind.weights.cash);
            assert_eq!(own != usual, board < 6, "map {board}, {players} players, level {rebalance}");
        }
    }
}
