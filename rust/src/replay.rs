//! Plays recorded games again and compares everything after each question and answer: the state, what everybody is asked, whether an answer is
//! allowed, and what a seat is told by the site. `ts/record.ts` makes the recording with the code of the game and says what is in it.

use std::collections::BTreeSet;

use crate::ahead::{Plan, think};
use crate::bot::{Bot, Mind};
use crate::cards::is_written;
use crate::colonies::Fee;
use crate::data::{BOARDS, COLONIES, DEFS, EVENTS, STANDARD_PROJECTS};
use crate::def::*;
use crate::jobs::*;
use crate::recall::Recall;
use crate::rng::Rng;
use crate::state::*;
use crate::told::{Told, difference};
use crate::turmoil::NEUTRAL;
use crate::words::{Named, numbers, parse_answer};

/// Follows the recording of a game. What happened in it, or the first difference. Without a recording: everything that can happen.
pub fn follow(recording: &str) -> Result<String, String> {
    if recording.is_empty() {
        return Ok(expected().join("\n"));
    }
    let mut reader = Reader::new();
    for line in recording.lines() {
        if let Err(what) = reader.line(line) {
            let name = |card: u16| DEFS.get(card as usize).map_or("", |def| def.name);
            let words: Vec<&str> = reader.last.split(' ').collect();
            let card = if let [_, _, "play" | "action", id, ..] = words[..] { id.parse().map_or("", name) } else { "" };
            return Err(format!("after answer {} ({} {card}): {what}", reader.answers, reader.last));
        }
    }
    if reader.game.is_some() {
        return Err("the recording breaks off".into());
    }
    Ok(Vec::from_iter(reader.seen).join("\n"))
}

/// Reads the line that starts a game: its number, who begins, the words of `Named::setup`, random numbers and banned cards.
pub fn parse_game(rest: &str) -> Result<(Setup, Rng, CardSet), String> {
    let (_, text) = rest.split_once(' ').ok_or("no game")?;
    let old = if text.contains('=') { None } else { Some(in_words(text)?) };
    let mut words = Named::parse(old.as_deref().unwrap_or(text))?;
    let setup = Setup { first: words.number("first")?, ..words.setup()? };
    let rng = match numbers(words.take("rng")?)[..] {
        [one] => Rng::Mulberry(one),
        [a, b, c, d] => Rng::from_words([a, b, c, d]),
        _ => return Err("no random numbers".into()),
    };
    let banned = numbers(words.take("banned")?).into_iter().filter_map(Card::numbered).collect();
    words.end()?;
    Ok((setup, rng, banned))
}

/// The line of a recording from before 28 December 2026 with a name for each word. There all numbers went by their places, and the oldest ones don't
/// have that of the corporations.
fn in_words(text: &str) -> Result<String, String> {
    let (setup, banned) = text.split_once(':').ok_or("no list of banned cards")?;
    let mut n: Vec<u32> = numbers(setup);
    if matches!(n.len(), 8 | 11) {
        n.insert(7, 2);
    }
    let &[players, board, first, rebalance, tournament, draft, initial_draft, corporations, ref rng @ ..] = &n[..] else { return Err("no setup".into()) };
    let board = BOARDS.get(board as usize).ok_or("no board")?.name.replace(' ', "");
    let list = |numbers: &[u32]| numbers.iter().map(u32::to_string).collect::<Vec<_>>().join(",");
    Ok(format!(
        "players={players} board={board} first={first} rebalance={rebalance} tournament={tournament} draft={draft} initialDraft={initial_draft} \
         corporations={corporations} rng={} banned={}",
        list(rng),
        list(&numbers(banned))
    ))
}

fn tweak(g: &mut Game, text: &str) -> Option<()> {
    let (kind, rest) = text.split_once(' ')?;
    let n: Vec<i16> = numbers(rest);
    let p = *n.first()? as P;
    match kind {
        "stock" => g.players[p].stock[n[1] as usize] = n[2],
        "production" => g.players[p].production[n[1] as usize] = n[2],
        // The third one is Venus, if it is in the game
        "levels" => {
            [Parameter::Temperature, Parameter::Oxygen, Parameter::Venus].iter().zip(&n).for_each(|(&what, &level)| g.levels[what as usize] = level as i8)
        }
        "steps" => g.players[p].steps = std::array::from_fn(|what| n[1 + what] as u8),
        "trading" => {
            let trader = &mut g.colonies_mut()?.traders[p];
            (trader.fleets, trader.offset, trader.discount) = (n[1] as u8, n[2] as u8, n[3] as u8);
        }
        "colony" => {
            let tile = g.tile_mut(n[1] as u8).ok()?;
            *tile.owners.get_mut(tile.count as usize)? = p as u8;
            tile.count += 1;
            tile.marker = tile.marker.max(tile.count);
        }
        "on" => *g.stored_mut(p, Card(n[1] as u16)) = n[2] as u8,
        "wake" => g.tile_mut(n[0] as u8).ok()?.awake = true,
        "hand" | "table" => {
            let card = Card(n[1] as u16);
            let at = g.deck_start as usize + g.draw_pile().iter().position(|&other| other == card)?;
            g.deck.copy_within(at + 1..g.deck_end as usize, at);
            g.deck_end -= 1;
            if kind == "hand" {
                g.put(Zone::Hand, p, card);
            } else {
                g.put(Zone::Table, p, card);
                g.count_card(p, card);
            }
        }
        "prelude" => {
            let card = Card(n[1] as u16);
            g.stack_small(p, card, &[card]);
            g.draw_prelude()?;
            g.put(Zone::Preludes, p, card);
            if !g.has_head_start(p) {
                g.phase = Phase::Preludes;
                (g.waiting[p], g.cont[p]) = (Waiting::Prelude, Cont::PreludeDone(p as u8));
            }
        }
        "delegate" => g.send_delegate(p as u8, *Party::ALL.get(n[1] as usize)?).ok()?,
        "drop" => {
            g.deck_start += n[0] as u16;
            g.discards.copy_within(n[1] as usize..g.discards_count as usize, 0);
            g.discards_count -= n[1] as u16;
        }
        "tile" => {
            let (tile, space) = (n[1] as u8, n[2] as usize);
            g.tile[space] = tile;
            g.tiles |= 1 << space;
            match tile {
                tile::OCEAN => g.oceans |= 1 << space,
                tile::CITY => g.cities |= 1 << space,
                tile::GREENERY => g.greeneries |= 1 << space,
                _ => {}
            }
            if tile == tile::OCEAN {
                g.owned[p] &= !(1 << space);
            } else {
                g.owned[p] |= 1 << space;
            }
        }
        _ => return None,
    }
    Some(())
}

fn corporations_each(count: u8) -> String {
    format!("setup: everybody chooses from {count} corporations")
}

const ENDED: &str = "flow: the game ends";
/// What the World Government can lead to besides the step that it takes.
const GOVERNMENT: [&str; 3] = [
    "flow: the World Government places the ocean of the temperature",
    "flow: the World Government raises the temperature by the oxygen",
    "flow: the World Government finishes Mars, and another generation is played",
];
const INSURED: &str = "flow: Mons Insurance has to pay";
const INFESTED: &str = "points at the end: cities with too much vermin";
const PAID_WITH: [(usize, &str); 6] = [
    (source::PLANTS, "paid with plants"),
    (source::GRAPHENE, "paid with graphene"),
    (source::ASTEROIDS, "paid with asteroids"),
    (source::MICROBES, "paid with microbes"),
    (source::SCIENCE, "paid with science"),
    (source::FLOATERS, "paid with floaters"),
];

struct Reader {
    /// What has happened.
    seen: BTreeSet<String>,
    /// One asked about the real state, one about the state made from the words for a seat.
    two: Option<[Bot<'static>; 2]>,
    /// What the seats remember, in the words that the site keeps.
    memories: [String; PLAYERS],
    tweaked: bool,
    questions: usize,
    answers: usize,
    /// The last answer, as `a PLAYER ANSWER`.
    last: String,
    game: Option<Game>,
    /// Questions that have to follow in the recording.
    to_ask: usize,
    before: Option<Game>,
    result: Option<Done>,
}

impl Reader {
    fn new() -> Reader {
        Reader {
            seen: BTreeSet::new(),
            two: None,
            memories: Default::default(),
            tweaked: false,
            questions: 0,
            answers: 0,
            last: String::new(),
            game: None,
            to_ask: 0,
            before: None,
            result: None,
        }
    }

    fn line(&mut self, line: &str) -> Result<(), String> {
        let (kind, rest) = line.split_once(' ').unwrap_or((line, ""));
        if kind == "game" {
            let (setup, rng, banned) = parse_game(rest)?;
            self.seen.insert(format!(
                "setup: {} players, {}, cards {}{}{}",
                setup.players,
                crate::data::BOARDS[setup.board as usize].name,
                setup.rebalance,
                if setup.tournament { ", tournament" } else { "" },
                if setup.draft { ", draft" } else { "" }
            ));
            if !setup.tournament {
                self.seen.insert(corporations_each(setup.corporations));
            }
            self.two = Some([(); 2].map(|_| Bot::new(Mind::of(&setup), 0)));
            self.game = Some(Game::start(setup, rng, &banned).map_err(|e| format!("can't start: {e:?}"))?);
            return Ok(());
        }
        let Some(g) = &mut self.game else { return Ok(()) };
        if self.to_ask > 0 && kind != "q" {
            return Err("we ask more players".into());
        }
        match kind {
            "s" => {
                let ours = g.describe(None);
                if ours != rest {
                    return Err(difference(rest, &ours));
                }
                self.to_ask = g.seats().filter(|&p| g.waiting[p] != Waiting::No).count();
                self.before = Some(*g);
            }
            "q" => {
                let (p, question) = rest.split_once(' ').ok_or("no question")?;
                self.to_ask = self.to_ask.checked_sub(1).ok_or("we ask fewer players")?;
                self.questions += 1;
                let ours = g.describe_question(p.parse().map_err(|_| "no player")?).unwrap_or("nothing".into());
                if ours != question {
                    return Err(format!("question: {} IN {question} OURS {ours}", difference(question, &ours)));
                }
            }
            "v" => {
                let text = rest.replace('\t', "\n");
                let mut told = Told::parse(&text)?;
                told.memory = Recall::parse(&self.memories[told.seat]);
                let kind = told.question().split([' ', '[', '(']).next().unwrap_or("").to_string();
                let ours = told.game().map_err(|what| format!("told: {what} IN {text}"))?;
                let p = told.seat;
                if let Some(what) = seen_difference(g, &ours, p) {
                    return Err(format!("told: {what} IN {text}"));
                }
                // In a tournament the real state has purchases of others that nobody sees yet
                let secret = g.setup.tournament && g.phase == Phase::Research;
                let memory = told.look(&ours);
                // Changes from outside can't be remembered
                if kind != "again" && !self.tweaked {
                    if !secret && !memory.seat(g, p, &CardSet::EMPTY).is_right(g) {
                        return Err(format!("told: the player remembers something wrong: {} IN {text}", memory.describe()));
                    }
                    self.memories[p] = memory.describe();
                    if Recall::parse(&self.memories[p]) != memory {
                        return Err(format!("told: another memory in words: {} IN {text}", memory.describe()));
                    }
                }
                let sight = told.sight(&ours, &memory);
                if kind != "again" {
                    sight.check().map_err(|odd| format!("told: {odd:?} IN {text}"))?;
                }
                let real = told.sight(g, &memory);
                if !secret
                    && (sight.hands, sight.drafted, sight.packs, sight.deck, sight.hidden) != (real.hands, real.drafted, real.packs, real.deck, real.hidden)
                    || (sight.preludes, sight.prelude_deck, sight.hidden_preludes, sight.corporation_deck)
                        != (real.preludes, real.prelude_deck, real.hidden_preludes, real.corporation_deck)
                {
                    let apart = |a: CardSet, b: CardSet| a.iter().filter(|&card| !b.has(card)).collect::<Vec<_>>();
                    return Err(format!(
                        "told: hidden are also {:?} but not {:?} IN {text}",
                        apart(sight.hidden, real.hidden),
                        apart(real.hidden, sight.hidden)
                    ));
                }
                let two = self.two.as_mut().ok_or("no game")?;
                // While others buy, the real state shows how far they are, and that leads to other cards
                // In the turn of another player only the real state knows what they still do
                let is_told = !g.is_turn() || g.acts() == p;
                let same = kind != "again" && is_told && (g.phase != Phase::Research || real.open.questions == sight.open.questions);
                if !secret && same && self.questions % 50 == 0 {
                    let plan = Plan { work: 100, ..Plan::USUAL };
                    two[1].seats = told.bots;
                    two[1].used(p, told.used().unwrap_or(Card::NONE));
                    let [a, b] = [&real, &sight].map(|sight| format!("{:?}", think(&two[1], sight, &plan, 1, &mut |_| f64::INFINITY)));
                    if a != b {
                        return Err(format!("told: thinking gives {a} for the real state, {b} for ours IN {text}"));
                    }
                }
                let [a, b] = [(0, &*g), (1, &ours)].map(|(i, g)| {
                    let bot = &mut two[i];
                    bot.seats = told.bots;
                    bot.used(p, told.used().unwrap_or(Card::NONE));
                    bot.answer(g, p)
                });
                if a != b && !secret {
                    return Err(format!("told: {a:?} for the real state, {b:?} for ours IN {text}"));
                }
                // Wherever play-outs begin, somebody has to be asked next
                let mut after = sight.imagine(&mut Rng::Mulberry(1));
                if b.is_ok_and(|answer| after.answer(p, &answer).is_ok()) && after.next_player().is_none() && !after.is_over() {
                    return Err(format!("told: nobody is asked after {b:?} IN {text}"));
                }
            }
            "w" => {
                let text = rest.replace('\t', "\n");
                let told = Told::parse(&text)?;
                let kind = told.question().split([' ', '[', '(']).next().unwrap_or("").to_string();
                let ours = told.game().map_err(|what| format!("told after a reload: {what} IN {text}"))?;
                // Another pick in a draft never needs an answer
                if kind != "again" {
                    let [_, bot] = self.two.as_mut().ok_or("no game")?;
                    let answer = bot.answer(&ours, told.seat).map_err(|why| format!("told after a reload: no answer {why:?} IN {text}"))?;
                    ours.clone().answer(told.seat, &answer).map_err(|why| format!("told after a reload: {answer:?} is refused {why:?} IN {text}"))?;
                }
            }
            "leak" => return Err(format!("the words for a seat depend on something hidden: {rest}")),
            "t" => {
                self.tweaked = true;
                tweak(g, rest).ok_or("unknown change")?;
            }
            "a" => {
                self.last = line.into();
                self.answers += 1;
                let (p, text) = rest.split_once(' ').ok_or("no answer")?;
                let p: P = p.parse().map_err(|_| "no player")?;
                let answer = parse_answer(text).ok_or("unknown answer")?;
                let before = *g;
                let result = g.answer(p, &answer);
                if result.is_ok() {
                    look(&mut self.seen, &before, g, p, &answer);
                } else if *g != before {
                    return Err("a refused answer changed the state".into());
                }
                self.result = Some(result);
            }
            "yes" => {
                if let Some(Err(why)) = self.result {
                    return Err(format!("the game takes the answer, we refuse it: {why:?}"));
                }
            }
            "no" | "broken" => {
                if let Some(Ok(())) = self.result {
                    return Err(format!("the game refuses the answer, we take it: {rest}"));
                }
                if let Some(Err(Refused::Full | Refused::Broken(_) | Refused::NotWritten(_))) = self.result {
                    return Err(format!("refused for another reason: {:?}", self.result));
                }
            }
            "end" => {
                if self.before.is_some_and(|g| g.is_over()) {
                    self.seen.insert(ENDED.into());
                }
                self.game = None;
            }
            _ => {}
        }
        Ok(())
    }
}

/// What a seat can see or be asked and that isn't the same in the real game and in ours.
fn seen_difference(real: &Game, ours: &Game, p: P) -> Option<String> {
    // Purchases of a tournament stay hidden until all have bought
    let secret = real.setup.tournament && real.phase == Phase::Research;
    macro_rules! same {
        ($($what:ident)*) => { $(if real.$what != ours.$what {
            return Some(format!("{}: the game has {:?}, we have {:?}", stringify!($what), real.$what, ours.$what));
        })* };
    }
    same!(phase generation levels first active passed draft_round initial_draft milestones milestones_count awards awards_count);
    same!(tiles oceans cities greeneries owned tile tile_card off_mars plants_removed nomads cathedrals);
    let table = |g: &Game| g.colonies().map(|colonies| (colonies.tiles().to_vec(), colonies.traders));
    if table(real) != table(ours) {
        return Some(format!("colonies: the game has {:?}, we have {:?}", table(real), table(ours)));
    }
    if !secret {
        same!(researched done);
        if real.discard_pile().len() != ours.discard_pile().len() {
            return Some("discards".into());
        }
    }
    let kind = |waiting: Waiting| if matches!(waiting, Waiting::Question(_)) { Waiting::Question(0) } else { waiting };
    for q in real.seats() {
        let mut expected = real.players[q];
        if q != p {
            expected.picked = ours.players[q].picked;
            if secret {
                expected.stock[MONEY] = ours.players[q].stock[MONEY];
            }
        }
        if expected != ours.players[q] {
            return Some(format!("player {q}: the game has {expected:?}, we have {:?}", ours.players[q]));
        }
        if !real.table(q).eq(ours.table(q)) || real.table(q).any(|card| real.stored(q, card) != ours.stored(q, card)) {
            return Some(format!("table of {q}"));
        }
        if !real.cards(Zone::Hosted, q).eq(ours.cards(Zone::Hosted, q))
            || real.cards(Zone::Hosted, q).any(|card| real.on_card[card.0 as usize] != ours.on_card[card.0 as usize])
        {
            return Some(format!("cards with robots of {q}"));
        }
        for zone in [Zone::Hand, Zone::Drafted, Zone::Pack, Zone::Drawn, Zone::Preludes] {
            if q == p && !real.cards(zone, q).eq(ours.cards(zone, q)) || !secret && real.len(zone, q) != ours.len(zone, q) {
                return Some(format!("{zone:?} of {q}"));
            }
        }
        if q == p || !secret {
            let (a, b) = (kind(real.waiting[q]), kind(ours.waiting[q]));
            if a != b {
                return Some(format!("{q} waits: the game has {a:?}, we have {b:?}"));
            }
        }
    }
    if real.question(p) != ours.question(p) {
        return Some(format!("question: the game has {:?}, we have {:?}", real.question(p), ours.question(p)));
    }
    if matches!(real.cont[p], Cont::Bonuses(_)) && real.active as P != p {
        // How many more bonuses this one gets isn't told
        return None;
    }
    let cont = |g: &Game| match g.cont[p] {
        // The words can't tell whether this was the last one, and it makes no difference
        Cont::FirstActionDone(q, head_start) if g.first_actions(q as P).next().is_none() => Cont::ActionDone(q, head_start),
        cont => cont,
    };
    let bonuses = |g: &Game| g.colonies().map_or(0, |colonies| colonies.giving.left[p]);
    if (cont(real), bonuses(real)) != (cont(ours), bonuses(ours)) {
        return Some(format!("then: the game has {:?}, we have {:?}", real.cont[p], ours.cont[p]));
    }
    if real.is_turn() && real.acts() != p {
        // Asked because of what another player does. What else waits in their turn can't be told.
        return None;
    }
    let jobs = |g: &Game| {
        let mine = g.jobs[..g.jobs_count as usize].iter().filter(|job| job.player as P == p || g.is_turn()).copied();
        mine.map(|job| if let Act::Ask(place) = job.act { (Job { act: Act::Ask(0), ..job }, Some(g.questions[place as usize])) } else { (job, None) })
            .collect::<Vec<_>>()
    };
    if jobs(real) != jobs(ours) { Some(format!("jobs: the game has {:?}, we have {:?}", jobs(real), jobs(ours))) } else { None }
}

fn name(card: Card) -> &'static str {
    DEFS[card.0 as usize].name
}

/// Counts what an answer was about.
fn look(seen: &mut BTreeSet<String>, before: &Game, after: &Game, p: P, answer: &Answer) {
    let mut see = |what: String| {
        seen.insert(what);
    };
    let version = |card: Card| if before.is_changed(card) { ", changed" } else { "" };
    match *answer {
        Answer::Start { .. } => {}
        Answer::Action(card) => see(format!("action: {}{}", name(card), version(card))),
        Answer::Play(card, _) => see(format!("played: {}{}", name(card), version(card))),
        Answer::Milestone(i) => see(format!("milestone: {:?}", before.goals().milestones[i as usize])),
        Answer::Award(i) => see(format!("award: {:?}", before.goals().awards[i as usize])),
        Answer::Project(i, _) => see(format!("project: {:?}", before.setup.projects()[i as usize].0)),
        Answer::Trade(fee, tile) => {
            see(format!("trade: {}", COLONIES[tile as usize].name));
            see(format!("trade paid with {}", Fee::ALL[fee as usize].1));
        }
        Answer::Delegate(party) => see(format!("sent a delegate: {party:?}")),
        Answer::Policy => see(format!("used the policy: {:?}", before.turmoil().map_or(Party::Greens, |government| government.ruling))),
        Answer::Heat => see("heat for temperature".into()),
        Answer::Greenery(_) => see("plants for a greenery".into()),
        Answer::Sell(_) => see("sold cards".into()),
        Answer::EndTurn => see("ended a turn".into()),
        Answer::Pass => see("passed".into()),
        Answer::FirstAction(which) => see(format!("first action: {}", name(before.players[p].first_actions[which as usize]))),
        Answer::NoGreenery => see("no final greenery".into()),
        _ => match (before.waiting[p], answer) {
            (Waiting::Draft, _) => see("drafted".into()),
            (Waiting::DraftAgain, _) => see("drafted again".into()),
            (Waiting::Prelude, Answer::Cards(cards)) => {
                let card = cards.first().unwrap_or(Card::NONE);
                see(format!("{}: {}", if before.can_play_prelude(p, card) { "played" } else { "fizzled" }, name(card)));
            }
            (Waiting::FinalGreenery, _) => see("final greenery".into()),
            (Waiting::Question(place), _) => {
                let q = &before.questions[place as usize];
                if let (Reaction::Prelude(_, again), Answer::Cards(cards)) = (q.reaction, answer) {
                    let card = cards.first().unwrap_or(Card::NONE);
                    let how = match (before.can_play_prelude(p, card), again) {
                        (false, _) => "fizzled",
                        (true, true) => "played again",
                        (true, false) => "played",
                    };
                    return see(format!("{how}: {}", name(card)));
                }
                if let (Reaction::Merge(_), Answer::Cards(cards)) = (q.reaction, answer) {
                    return see(format!("merged: {}", name(cards.first().unwrap_or(Card::NONE))));
                }
                let about = match q.reaction {
                    Reaction::Go(step) | Reaction::Tiles(_, step) => format!("{} step {}", name(step.card), step.step),
                    Reaction::Or(part) => format!("{}{}", name(part.card), version(part.card)),
                    Reaction::Tile(_, card, _) => format!("tile of {}", name(card)),
                    Reaction::Pay(Then::Rest(part)) => format!("paying for {}", name(part.card)),
                    Reaction::Pay(Then::Go(step)) => format!("paying for {}", name(step.card)),
                    reaction => format!("{reaction:?}").split(['(', ' ']).next().unwrap_or_default().to_string(),
                };
                match answer {
                    Answer::Option(option, _) => see(format!("option: {about}, tag {}", q.choices()[*option as usize].tag)),
                    Answer::Amount(n) if *n == q.least as u16 => see(format!("least: {about}")),
                    Answer::Amount(n) if *n == q.most => see(format!("most: {about}")),
                    _ => see(format!("answered: {about}")),
                }
            }
            _ => {}
        },
    }
    if before.players.iter().all(|player| player.corporation == Card::NONE) {
        for p in after.seats().filter(|&p| after.players[p].corporation != Card::NONE) {
            see(format!("corporation: {}", name(after.players[p].corporation)));
        }
    }
    for space in bits(after.tiles & !before.tiles) {
        see(format!("tile {} on {} space {space}", after.tile[space as usize], after.board().name));
    }
    if matches!(before.cont[p], Cont::Between(_)) {
        if matches!(before.question(p), Some(Question { reaction: Reaction::Ocean(..), .. })) {
            see(GOVERNMENT[0].into());
        }
        let raised = |what: Parameter| after.level(what) > before.level(what);
        if raised(Parameter::Oxygen) && raised(Parameter::Temperature) {
            see(GOVERNMENT[1].into());
        }
        if after.is_terraformed() {
            see(GOVERNMENT[2].into());
        }
    }
    if let Answer::Play(_, paid) | Answer::Project(_, paid) = *answer {
        PAID_WITH.iter().filter(|&&(source, _)| paid.0.get(source).is_some_and(|&amount| amount > 0)).for_each(|(_, what)| see(what.to_string()));
    }
    if let Some(insurer) = after.insurer()
        && after.others(insurer).any(|p| after.players[p].attackers & !before.players[p].attackers != 0)
    {
        see(INSURED.into());
    }
    if after.discards_count < before.discards_count {
        see("flow: the discarded cards become the deck".into());
    }
    if after.phase == Phase::Drafting && before.phase != Phase::Drafting && after.len(Zone::Pack, 0) < 4 {
        see("flow: a draft with fewer cards".into());
    }
    if after.phase == Phase::Research && after.generation > before.generation && after.setup.draft {
        see("flow: no cards for a draft".into());
    }
    if let (Some(old), Some(new)) = (before.turmoil(), after.turmoil()) {
        // Also when it follows itself
        if old.current != new.current {
            see(format!("ruling: {:?}", new.ruling));
            see(format!("chairman: {}", if new.chairman == NEUTRAL { "neutral" } else { "a player" }));
            if let Some(event) = EVENTS.get(old.current.0 as usize) {
                see(format!("event: {}", event.name));
            }
        }
        if before.is_policy(Party::Reds) && after.seats().any(|p| after.players[p].rating > before.players[p].rating) {
            see("paid the Reds".into());
        }
        if new.dominant != old.dominant && new.is_phase == old.is_phase && old.current == new.current {
            see("another party is dominant".into());
        }
    }
    if after.waiting_placers_count > 0 {
        see("flow: a player waits until another has placed the first tiles".into());
    }
    for (then, now) in before.colony_tiles().iter().zip(after.colony_tiles()) {
        let name = then.printed().name;
        if now.count > then.count {
            see(format!("colony {} on {name}", now.count));
        }
        if now.visitor.is_some() && then.visitor.is_none() && then.count > 0 {
            see(format!("bonuses: {} on {name}", then.count));
        }
        if now.awake && !then.awake {
            see(format!("woke: {name}"));
        }
    }
    if after.asked().count_ones() > 1 && after.phase == Phase::Action {
        see("flow: several owners choose at the same time".into());
    }
    if after.colony_space().is_some_and(|space| has(after.tiles & !before.tiles, space)) {
        see("flow: a colony with a tile on Terra Cimmeria".into());
    }
    if after.is_over() {
        if after.is_infested() {
            see(INFESTED.into());
        }
        for p in after.seats() {
            for &(award, _) in &after.awards[..after.awards_count as usize] {
                let award = after.goals().awards[award as usize];
                if after.award_score(p, award) > 0 {
                    see(format!("award counted at the end: {award:?}"));
                }
            }
            for card in after.table(p).filter(|&card| !matches!(after.def(card).points, Points::None)) {
                see(format!("points at the end: {}{}", name(card), if after.is_changed(card) { ", changed" } else { "" }));
            }
        }
    }
}

/// Everything that should be seen at least once.
fn expected() -> Vec<String> {
    let mut all = Vec::new();
    for (i, def) in DEFS.iter().enumerate() {
        let changed = i >= crate::data::ROWS[0].len();
        let card =
            if changed { (0..crate::data::ROWS[0].len()).find(|&card| crate::data::ROWS.iter().any(|rows| rows[card] as usize == i)).unwrap_or(0) } else { i };
        let (card, version) = (Card(card as u16), if changed { ", changed" } else { "" });
        if card.0 as usize >= NUMBERS || !is_written(card) {
            continue;
        }
        let acts = def.action.is_some() || crate::cards::code(card).act.is_some();
        all.push(if !card.is_corporation() { format!("played: {}{version}", name(card)) } else { format!("corporation: {}", name(card)) });
        if acts {
            all.push(format!("action: {}{version}", name(card)));
        }
        if card.is_prelude() && card != crate::data::card::DOUBLE_DOWN {
            all.push(format!("played again: {}", name(card)));
        }
        if card.is_corporation() && (card.0 as usize) < HELD {
            all.push(format!("merged: {}", name(card)));
        }
        if def.first.is_some() || crate::cards::code(card).first.is_some() {
            all.push(format!("first action: {}", name(card)));
        }
        if !matches!(def.points, Points::None) {
            all.push(format!("points at the end: {}{version}", name(card)));
        }
        for behavior in [def.action, def.behavior].into_iter().flatten().filter(|b| !b.or.is_empty() && !b.or_auto) {
            all.extend((0..behavior.or.len()).map(|tag| format!("option: {}{version}, tag {tag}", name(card))));
        }
    }
    // Nobody can claim Lobbyist without Turmoil
    let can_be = |&milestone: &Milestone| (ALL_MAPS || milestone.is_usual()) && milestone != Milestone::Lobbyist;
    all.extend(Milestone::ALL.iter().filter(|(milestone, _)| can_be(milestone)).map(|(_, name)| format!("milestone: {name}")));
    all.extend(
        Award::ALL
            .iter()
            .filter(|(award, _)| ALL_MAPS || award.is_usual())
            .flat_map(|(_, name)| [format!("award: {name}"), format!("award counted at the end: {name}")]),
    );
    for board in &crate::data::BOARDS {
        let reserved = board.noctis.map_or(0, |space| 1 << space);
        all.extend(bits(board.ocean).map(|space| format!("tile 1 on {} space {space}", board.name)));
        for tile in [tile::CITY, tile::GREENERY] {
            all.extend(bits(board.land & !reserved).map(|space| format!("tile {tile} on {} space {space}", board.name)));
        }
    }
    all.extend(Party::ALL.iter().flat_map(|party| [format!("ruling: {party:?}"), format!("sent a delegate: {party:?}")]));
    all.extend([Party::Scientists, Party::Kelvinists].iter().map(|&party| format!("used the policy: {party:?}")));
    all.extend(EVENTS.iter().filter(|event| event.needs & module::UNKNOWN == 0).map(|event| format!("event: {}", event.name)));
    all.extend((1..=PRINTED as u8 / 2).map(corporations_each));
    all.push(ENDED.into());
    all.extend((0..Parameter::COUNT).map(|parameter| format!("option: WorldGovernment, tag {parameter}")));
    all.extend(GOVERNMENT.map(String::from));
    all.push(INSURED.into());
    all.push(INFESTED.into());
    all.extend(PAID_WITH.map(|(_, what)| what.into()));
    all.push("flow: the discarded cards become the deck".into());
    all.push("flow: a draft with fewer cards".into());
    all.push("flow: no cards for a draft".into());
    all.push("flow: a player waits until another has placed the first tiles".into());
    if HAS_EXPANSIONS {
        for tile in &COLONIES {
            all.push(format!("trade: {}", tile.name));
            all.extend((1..=Printed::MOST).map(|place| format!("colony {place} on {}", tile.name)));
            all.extend((1..=Printed::MOST).map(|count| format!("bonuses: {count} on {}", tile.name)));
        }
        all.extend(Fee::ALL.iter().map(|(_, name)| format!("trade paid with {name}")));
        all.extend((0..=2).map(|steps| format!("option: RaiseMarker, tag {steps}")));
        all.extend(["flow: several owners choose at the same time".into(), "flow: a colony with a tile on Terra Cimmeria".into()]);
    }
    all.extend(STANDARD_PROJECTS[3].iter().map(|(project, _)| format!("project: {project:?}")));
    all
}
