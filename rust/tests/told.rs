//! Turns told question by question, as the site does it, while the deck runs out.

use std::sync::mpsc::{RecvTimeoutError, channel};
use std::time::Duration;

use tm::data::PROJECTS;
use tm::data::card::MARS_UNIVERSITY;
use tm::def::*;
use tm::jobs::{Answer, Ask, Pick, Waiting};
use tm::random::random_answer;
use tm::rng::Rng;
use tm::state::*;
use tm::told::Told;
use tm::words::describe_answer;

/// Far more than this needs, so that only a program that hangs takes as long.
const LIMIT: Duration = Duration::from_secs(120);

fn words(cards: impl IntoIterator<Item = Card>) -> String {
    cards.into_iter().map(|card| card.0.to_string()).collect::<Vec<_>>().join(",")
}

/// The question of a player, unless the state alone explains it.
fn in_the_middle(g: &Game, p: P) -> Option<tm::jobs::Question> {
    match g.waiting[p] {
        Waiting::Question(place) => Some(g.questions[place as usize]),
        _ => None,
    }
}

fn offered(g: &Game, p: P) -> Vec<Card> {
    in_the_middle(g, p).filter(|question| question.ask == Ask::Cards).map_or(Vec::new(), |question| question.cards.iter().collect())
}

/// `BotTurn.drawn` of the site: cards that the player has drawn since `was`. The one that was discarded is last if it came back.
fn drawn(was: &Game, now: &Game, p: P, answer: &Answer) -> Vec<Card> {
    let hand = |g: &Game| g.cards(Zone::Hand, p).collect::<Vec<_>>();
    let own = |g: &Game| hand(g).into_iter().chain(offered(g, p)).collect::<CardSet>();
    let before = own(was);
    let seen: Vec<Card> = now.discard_pile().iter().copied().chain(own(now).iter()).filter(|&card| !before.has(card)).collect();
    let named: CardSet = match (answer, in_the_middle(was, p)) {
        (Answer::Cards(cards), _) => *cards,
        (&Answer::Option(which, card), Some(question)) if matches!(question.choices()[which as usize].pick, Pick::Card | Pick::CardOf(_)) => {
            [Card(card)].into_iter().collect()
        }
        _ => CardSet::EMPTY,
    };
    let from_top = was.draw_pile().iter().rev().copied().filter(|card| seen.contains(card));
    let is_shuffled = was.discard_pile().iter().any(|card| !now.discard_pile().contains(card));
    let old = seen.iter().copied().filter(|card| is_shuffled && was.discard_pile().contains(card));
    let again = hand(was).into_iter().filter(|&card| named.has(card) && hand(now).contains(&card));
    from_top.chain(old).chain(again).collect()
}

/// A turn of a player who has Mars University, with few cards in the deck and on the pile.
fn position(rng: &mut Rng, start: &Game, p: P) -> Game {
    let mut g = *start;
    g.put(Zone::Table, p, MARS_UNIVERSITY);
    g.players[p].played.add(MARS_UNIVERSITY);
    g.players[p].stock = [200, 20, 20, 20, 20, 20];
    let mut cards: Vec<Card> = (0..PROJECTS as u8).map(Card).filter(|&card| card != MARS_UNIVERSITY && !g.seats().any(|q| g.has(q, card))).collect();
    rng.shuffle(&mut cards);
    // Science tags let the university ask
    cards.sort_by_cached_key(|&card| g.def(card).tags[tag::SCIENCE] == 0 && rng.below(4) > 0);
    let mut next = cards.into_iter();
    for q in g.seats() {
        g.clear(Zone::Hand, q);
        (0..1 + rng.below(8)).for_each(|_| g.put(Zone::Hand, q, next.next().unwrap()));
    }
    let (deck, discards) = ([0, 0, 0, 1, 2][rng.below(5)], rng.below(3));
    (g.deck_start, g.deck_end, g.discards_count) = (0, deck as u8, 0);
    (0..deck).for_each(|at| g.deck[at] = next.next().unwrap());
    (0..discards).for_each(|_| g.discard(next.next().unwrap()));
    g
}

/// The card that Mars University discards comes back at once if the deck and the pile are empty. What the site tells of such turns must give the
/// same questions, and in time: a card that is dealt while somebody holds it can make a hand without an end. Nothing else is drawn before the next
/// question here, so this holds without the care in `fill_deck` too, which has its own test (`a_card_in_a_hand_is_not_dealt_again`).
#[test]
fn turns_with_mars_university_and_an_empty_deck_are_told_again() {
    let (send, receive) = channel();
    std::thread::spawn(move || {
        let mut rng = Rng::from_words([5, 6, 7, 8]);
        let (mut told_again, mut came_back) = (0, 0);
        for number in 0..60 {
            let setup = Setup {
                corporations: 2,
                players: 2 + number % 3,
                board: number % 3,
                first: 0,
                rebalance: 0,
                tournament: false,
                draft: false,
                initial_draft: false,
            };
            let mut start = Game::start(setup, Rng::from_words([number as u32, 1, 2, 3]), &CardSet::EMPTY).unwrap();
            while start.phase != Phase::Action || start.generation < 3 || !start.seats().any(|p| start.waiting[p] == Waiting::Menu) {
                let p = start.next_player().unwrap();
                let answer = random_answer(&start, p, &mut rng);
                start.answer(p, &answer).unwrap();
            }
            let p = start.next_player().unwrap();
            if start.seats().any(|q| start.has(q, MARS_UNIVERSITY)) {
                continue;
            }
            for _ in 0..1000 {
                let mut g = position(&mut rng, &start, p);
                let mut answer = loop {
                    let answer = random_answer(&g, p, &mut rng);
                    if matches!(answer, Answer::Play(..)) || g.menu(p).cards.is_empty() {
                        break answer;
                    }
                };
                let rules = format!("{} {} 0 0 0 0 2", g.count(), g.setup.board);
                let mut text = format!("setup {rules} seat {p} bots 1111 banned ");
                let tell = |g: &Game| format!("\nstate {}\nask {} offer {}", g.describe(Some(p)), g.describe_question(p).unwrap(), words(offered(g, p)));
                text += &tell(&g);
                loop {
                    let was = g;
                    if g.answer(p, &answer).is_err() || in_the_middle(&g, p).is_none() {
                        break;
                    }
                    let drawn = drawn(&was, &g, p, &answer);
                    came_back += drawn.iter().any(|&card| was.holds(Zone::Hand, p, card)) as usize;
                    text += &format!("\nanswer {}\ndrawn {}{}", describe_answer(&answer), words(drawn), tell(&g));
                    send.send(Some(text.clone())).unwrap();
                    let ours = Told::parse(&text).and_then(|told| told.game()).unwrap_or_else(|what| panic!("{what} IN {text}"));
                    assert_eq!(ours.describe_question(p), g.describe_question(p), "{text}");
                    told_again += 1;
                    answer = random_answer(&g, p, &mut rng);
                }
            }
        }
        assert!(told_again > 5000 && came_back > 150, "{told_again} questions, a card came back {came_back} times");
        send.send(None).unwrap();
    });
    let mut last = String::new();
    loop {
        match receive.recv_timeout(LIMIT) {
            Ok(Some(text)) => last = text,
            Ok(None) => return,
            Err(RecvTimeoutError::Timeout) => panic!("hangs at {last}"),
            Err(RecvTimeoutError::Disconnected) => panic!("failed at {last}"),
        }
    }
}
