//! States, questions and answers in words, as the game's side writes and reads them too (`BotWords.ts` there).

use std::fmt::Write as _;

use crate::colonies::{Colonies, Fee, Tile, Trader};
use crate::data::{BOARDS, COLONIES, ROWS, card};
use crate::def::*;
use crate::jobs::*;
use crate::rng::Rng;
use crate::state::*;
use crate::turmoil::{NEUTRAL, NOBODY, SIDES};

pub(crate) fn join<T: std::fmt::Display>(items: impl IntoIterator<Item = T>, between: &str) -> String {
    let mut text = String::new();
    for item in items {
        if !text.is_empty() {
            text.push_str(between);
        }
        let _ = write!(text, "{item}");
    }
    text
}

pub(crate) fn ids(cards: impl Iterator<Item = Card>) -> String {
    join(cards.map(|card| card.0), ",")
}

pub(crate) fn or_dash(card: Card) -> String {
    if card == Card::NONE { "-".into() } else { card.0.to_string() }
}

pub(crate) fn pile(cards: &[Card]) -> String {
    let hash = cards.iter().fold(0x811c9dc5u32, |hash, card| (hash ^ card.0 as u32).wrapping_mul(16777619));
    format!("{}:{hash:x}:{}", cards.len(), ids(cards[cards.len().saturating_sub(3)..].iter().copied()))
}

impl Game {
    /// The whole state in words, or only what can be seen from a seat: other cards are counted then.
    pub fn describe(&self, seat: Option<P>) -> String {
        let phase = match self.phase {
            Phase::Research => "research",
            Phase::Drafting => "drafting",
            Phase::InitialDrafting => "initial_drafting",
            Phase::Preludes => "preludes",
            Phase::Action => "action",
            Phase::Solar => "solar",
            Phase::Production => "production",
            Phase::Between => "intergeneration",
            Phase::End => "end",
        };
        let seats = |set: u8| join(self.seats().map(|p| set >> p & 1), "");
        let goals = |goals: &[(u8, u8)]| join(goals.iter().map(|(which, by)| format!("{which}:{by}")), ",");
        let mut text = format!(
            "phase={phase} generation={} temperature={} oxygen={} first={} active={} passed={}",
            self.generation,
            self.level(Parameter::Temperature),
            self.level(Parameter::Oxygen),
            self.first,
            self.active,
            seats(self.passed)
        );
        let mut add = |name: &str, value: String| {
            let _ = write!(text, " {name}={value}");
        };
        if self.has_venus() {
            add("venus", self.level(Parameter::Venus).to_string());
        }
        if seat.is_none() {
            add("done", seats(self.done));
            add("researched", seats(self.researched));
        } else {
            add("asked", seats(self.asked()));
        }
        add("draft", format!("{},{}", self.draft_round, self.initial_draft));
        if seat.is_none() {
            add("placers", join(self.placer.into_iter().chain(self.waiting_placers[..self.waiting_placers_count as usize].iter().copied()), ","));
        }
        add("milestones", goals(&self.milestones[..self.milestones_count as usize]));
        add("awards", goals(&self.awards[..self.awards_count as usize]));
        if seat.is_none() {
            let rng = match self.rng {
                Rng::Mulberry(word) => format!("{word:x}"),
                Rng::Sfc(words) => join(words.iter().map(|word| format!("{word:x}")), ","),
            };
            add("rng", rng);
            add("deck", pile(self.draw_pile()));
            add("discards", pile(self.discard_pile()));
            for (name, [draw, discards]) in self.small_piles() {
                add(name, format!("{}/{}", pile(&draw), pile(&discards)));
            }
            add("waiting", self.jobs_count.to_string());
        } else {
            add("deck", self.draw_pile().len().to_string());
            add("discards", self.discard_pile().len().to_string());
            for (name, [draw, _]) in self.small_piles() {
                add(name, draw.len().to_string());
            }
        }
        for (name, value) in self.describe_government(seat) {
            add(name, value);
        }
        if self.has_promo() {
            add("removed", (self.plants_removed as u8).to_string());
            add("nomads", bits(self.nomads).next().map_or("-".into(), |space| space.to_string()));
            add("cathedrals", join(bits(self.cathedrals.0).chain(bits(self.cathedrals.1).map(|place| OFF_MARS + place)), ","));
        }
        let owned = self.owned.iter().fold(0, |sum, spaces| sum | spaces);
        let tiles = bits(self.tiles | owned).map(|space| {
            let tile = self.tile[space as usize];
            let tile = if tile == tile::NONE { "-".into() } else { tile.to_string() };
            let owner = self.seats().find(|&p| self.owned[p] >> space & 1 == 1).map_or("-".into(), |p| p.to_string());
            format!("{space}:{tile}:{owner}:{}", or_dash(self.tile_card[space as usize]))
        });
        let cities = (0u8..).zip(self.off_mars).zip(crate::data::CITIES_OFF_MARS);
        let off_mars = cities.filter_map(|((place, owner), card)| Some(format!("{}:{}:{}:{}", OFF_MARS + place, tile::CITY, owner?, card.0)));
        add("tiles", join(tiles.chain(off_mars), ";"));
        if let Some(colonies) = self.colonies() {
            add("colonies", join(colonies.tiles().iter().map(describe_tile), ";"));
        }
        for p in self.seats() {
            let player = &self.players[p];
            let mut add = |name: &str, value: String| {
                let _ = write!(text, " {p}.{name}={value}");
            };
            let played = |card: Card| {
                let shown = self.def(card).store.is_some()
                    || matches!(card, card::HEAD_START | card::SUITABLE_INFRASTRUCTURE)
                    || seat.is_some() && matches!(card, card::MINING_AREA | card::MINING_RIGHTS);
                format!("{}:{}", card.0, if shown { self.stored(p, card) } else { 0 })
            };
            let zone = |zone: Zone| if seat.is_none_or(|seat| seat == p) { ids(self.cards(zone, p)) } else { format!("#{}", self.len(zone, p)) };
            add("stock", join(player.stock, ","));
            add("production", join(player.production, ","));
            add("rating", format!("{},{}", player.rating, player.raised_rating as u8));
            if self.has_preludes() {
                add("raised", format!("{},{}", player.raised_in_action as u8, player.loses_step as u8));
            }
            add("values", format!("{},{},{},{}", player.steel_value, player.titanium_value, player.greenery_cost, player.heat_is_money as u8));
            add("used", ids(player.used.iter()));
            let venus = if self.has_venus() { &player.tags[tag::VENUS..] } else { &[] };
            add("tags", join(player.tags[..tag::EVENT].iter().chain(venus), ","));
            add("events", player.events.to_string());
            add("steps", join(player.steps, ","));
            if let Some(colonies) = self.colonies() {
                let Trader { fleets, used, offset, discount } = colonies.traders[p];
                add("trading", format!("{fleets},{used},{offset},{discount}"));
            }
            add("corporation", if player.corporation == Card::NONE { "-".into() } else { played(player.corporation) });
            if let Some(seat) = seat {
                let offered = self.corporations(p);
                let shown = if seat == p { ids(offered.iter().copied()) } else { format!("#{}", offered.len()) };
                add("offered", if player.corporation == Card::NONE { shown } else { String::new() });
            }
            add("picked", or_dash(player.picked));
            add("last", or_dash(player.last_played));
            add("actions", join(std::iter::once(player.actions as u16).chain(self.first_actions(p).map(|card| card.0)), ","));
            add("hand", zone(Zone::Hand));
            add("table", join(self.cards(Zone::Table, p).map(played), ","));
            if self.has_promo() {
                add("hosted", join(self.cards(Zone::Hosted, p).map(|card| format!("{}:{}", card.0, self.on_card[card.0 as usize])), ","));
                add("attackers", seats(player.attackers));
                add("disabled", (player.is_disabled as u8).to_string());
            }
            add("drafted", zone(Zone::Drafted));
            add("pack", zone(Zone::Pack));
            if self.setup.preludes > 0 {
                add("preludes", zone(Zone::Preludes));
            }
            add("points", self.points(p).to_string());
        }
        text
    }

    /// The government and the global events, in games with Turmoil: parties by their places, delegates as `LEADER:COUNTS`, neutral ones last, and events by
    /// their numbers. A seat isn't told which events are still in the deck.
    fn describe_government(&self, seat: Option<P>) -> Vec<(&'static str, String)> {
        let Some(government) = self.turmoil() else { return Vec::new() };
        let counts = |counts: &[u8; PLAYERS + 1]| join(self.seats().chain([NEUTRAL as usize]).map(|side| counts[side]), ",");
        let seats = |set: u8| join(self.seats().map(|p| set >> p & 1), "");
        let event = |event: Event| if event == Event::NONE { "-".to_string() } else { event.0.to_string() };
        let number = |event: u8| Card(event as u16);
        let past: Vec<Card> = government.events.discard_pile().map(number).collect();
        let mut words = vec![
            ("government", format!("{},{},{}", government.ruling as u8, government.dominant as u8, side(government.chairman))),
            (
                "parties",
                join(Party::ALL.map(|party| format!("{}:{}", side(government.leaders[party as usize]), counts(&government.delegates[party as usize]))), ";"),
            ),
            ("reserve", counts(&government.reserve)),
            ("influence", join(self.seats().map(|p| government.bonus[p]), ",")),
            ("sent", seats(government.sent)),
            ("policy", seats(government.policy_used)),
            ("events", join([government.current, government.coming, government.distant].map(event), ",")),
        ];
        if seat.is_none() {
            words.push(("eventDeck", format!("{}/{}", pile(&government.events.draw_pile().iter().copied().map(number).collect::<Vec<Card>>()), pile(&past))));
        } else {
            words.push(("past", ids(past.into_iter())));
            words.push(("turmoil", (government.is_phase as u8).to_string()));
        }
        words
    }

    /// The piles of the small decks that this game uses, by the names that the words of a state have for them.
    fn small_piles(&self) -> Vec<(&'static str, [Vec<Card>; 2])> {
        let preludes = self.setup.draws_preludes().then(|| ("preludes", self.prelude_piles()));
        let corporations = self.setup.draws_corporations().then(|| ("corporations", self.corporation_piles()));
        preludes.into_iter().chain(corporations).collect()
    }

    /// Who has to answer something, as bits.
    pub fn asked(&self) -> u8 {
        self.seats().filter(|&p| !matches!(self.waiting[p], Waiting::No | Waiting::DraftAgain)).fold(0, |sum, p| sum | 1 << p)
    }

    /// What a player is asked.
    pub fn describe_question(&self, p: P) -> Option<String> {
        Some(match self.waiting[p] {
            Waiting::No => return None,
            Waiting::Start => {
                let corporations: CardSet = self.corporations(p).iter().copied().collect();
                let sorted = |zone: Zone| ids(self.cards(zone, p).collect::<CardSet>().iter());
                let preludes = if self.setup.preludes > 0 { format!(" {}", sorted(Zone::Preludes)) } else { String::new() };
                format!("start {} {}{preludes}", ids(corporations.iter()), sorted(Zone::Drafted))
            }
            Waiting::Draft => format!("draft[1,1]{}", ids(self.cards(Zone::Pack, p).collect::<CardSet>().iter())),
            Waiting::DraftAgain => format!("again[1,1]{}", ids(self.cards(Zone::Pack, p).collect::<CardSet>().iter())),
            Waiting::Prelude => format!("prelude[1,1]{}", ids(self.cards(Zone::Preludes, p).collect::<CardSet>().iter())),
            Waiting::FirstAction => format!("first {}{}", ids(self.first_actions(p)), if self.has_head_start(p) { "" } else { " pass" }),
            Waiting::FinalGreenery => format!("last {:x}", self.spaces_for(p, Place::Greenery, None)),
            Waiting::Menu => self.describe_menu(p),
            Waiting::Question(place) => {
                let q = &self.questions[place as usize];
                let of_event = if self.turmoil().is_some_and(|government| government.is_phase) { "event " } else { "" };
                let cards = |cards: &CardSet| ids(cards.iter());
                let players = join(bits(q.players), ",");
                let text = match q.ask {
                    Ask::Cards => {
                        let kind = if matches!(q.reaction, Reaction::Research(_)) { "buy" } else { "cards" };
                        format!("{kind}[{},{}]{}", q.least, q.most, cards(&q.cards))
                    }
                    Ask::Space => format!("space {}", offered(q)),
                    Ask::Colony => format!("colony {:x}", q.spaces),
                    Ask::Amount => format!("amount[{},{}]", q.least, q.most),
                    Ask::Player => format!("player {players}"),
                    Ask::Pay => format!("pay {},{},{}", q.most, q.steel as u8, q.titanium as u8),
                    Ask::Resources => format!("resources {}", q.most),
                    Ask::Heat => {
                        let [heat, floaters] = q.heat_limits();
                        format!("heat {},{heat},{floaters}", q.most)
                    }
                    Ask::Options => {
                        let choice = |choice: &Choice| match choice.pick {
                            Pick::Nothing | Pick::OnlyCardOf(_) => "o".into(),
                            Pick::Pay => format!("pay {},{},{}", q.most, q.steel as u8, q.titanium as u8),
                            Pick::Card | Pick::CardOf(_) | Pick::Hosted | Pick::NotHosted => format!("cards[1,1]{}", cards(&q.cards_of(self, choice.pick))),
                            Pick::Player => format!("player {players}"),
                            Pick::Space => format!("space {}", offered(q)),
                            Pick::Amount => format!("amount[{},{}]", q.least, q.most),
                        };
                        let kind = if q.reaction == Reaction::WorldGovernment { "government " } else { "" };
                        format!("{kind}or({})", join(q.choices().iter().map(choice), "|"))
                    }
                    Ask::Play => format!("play={}", self.prices(p, &q.cards, &q.cards)),
                    Ask::Project => format!("project={}", self.project_prices(p, q.projects)),
                    Ask::Delegate => {
                        let delegate = |bit: u8| format!("{}:{}", bit as usize / SIDES, side(bit % SIDES as u8));
                        format!("delegates {}", join(bits(q.spaces).map(delegate), ","))
                    }
                };
                format!("{of_event}{text}")
            }
        })
    }

    /// The cards with what they cost, those that can't be played with an `x`.
    fn prices(&self, p: P, cards: &CardSet, playable: &CardSet) -> String {
        let cost = |card: Card| if playable.has(card) { self.card_cost(p, card).to_string() } else { "x".into() };
        join(cards.iter().map(|card| format!("{}:{}", card.0, cost(card))), ",")
    }

    /// The same of all standard projects of this game.
    fn project_prices(&self, p: P, usable: u8) -> String {
        let cost = |(i, &(project, printed)): (usize, &(Project, u8))| {
            if usable >> i & 1 == 1 { self.project_cost(p, project, printed).to_string() } else { "x".into() }
        };
        join(self.setup.projects().iter().enumerate().map(cost), ",")
    }

    fn describe_menu(&self, p: P) -> String {
        let menu = self.menu(p);
        let mut parts = vec!["menu".to_string()];
        let claim = format!("claim={}", join(bits(menu.milestones), ","));
        if menu.milestones != 0 && !self.setup.tournament {
            parts.push(claim.clone());
        }
        if menu.greenery != 0 {
            parts.push(format!("greenery={:x}", menu.greenery));
        }
        if menu.heat {
            parts.push("heat".into());
        }
        if menu.policy {
            parts.push("policy".into());
        }
        if !menu.actions.is_empty() {
            parts.push(format!("action={}", ids(menu.actions.iter())));
        }
        if !menu.cards.is_empty() {
            let hand: CardSet = self.cards(Zone::Hand, p).chain(self.cards(Zone::Hosted, p)).collect();
            parts.push(format!("play={}", self.prices(p, &hand, &menu.cards)));
        }
        if menu.trades.tiles != 0 {
            let fees = bits(menu.trades.fees).map(|fee| {
                let (fee, name) = Fee::ALL[fee as usize];
                format!("{name}:{}", self.trade_cost(p, fee))
            });
            parts.push(format!("trade={},tiles:{:x}", join(fees, ","), menu.trades.tiles));
        }
        if menu.delegate {
            parts.push("delegate".into());
        }
        if menu.end_turn {
            parts.push("end".into());
        }
        if menu.awards != 0 {
            parts.push(format!("award={}", join(bits(menu.awards), ",")));
        }
        if menu.projects != 0 || menu.pass {
            parts.push(format!("project={}", self.project_prices(p, menu.projects)));
        }
        if menu.milestones != 0 && self.setup.tournament {
            parts.push(claim);
        }
        if menu.pass {
            parts.push("pass".into());
        }
        if menu.sell {
            parts.push(format!("sell={}", self.len(Zone::Hand, p)));
        }
        parts.join(" ")
    }
}

/// `NUMBER:MARKER:OWNERS:VISITOR:AWAKE`, the owners as one digit each.
fn describe_tile(tile: &Tile) -> String {
    let visitor = tile.visitor.map_or("-".into(), |visitor| visitor.to_string());
    format!("{}:{}:{}:{visitor}:{}", tile.number, tile.marker, join(tile.owners(), ""), tile.awake as u8)
}

/// Reads all tiles of a game.
pub(crate) fn parse_tiles(text: &str) -> Option<Colonies> {
    let mut colonies = Colonies::NONE;
    for tile in text.split(';') {
        let &[number, marker, owners, visitor, awake] = &tile.split(':').collect::<Vec<_>>()[..] else { return None };
        let mut read = Tile { number: number.parse().ok()?, marker: marker.parse().ok()?, awake: awake == "1", ..Tile::NONE };
        for owner in owners.bytes() {
            *read.owners.get_mut(read.count as usize)? = owner.checked_sub(b'0')?;
            read.count += 1;
        }
        read.visitor = if visitor == "-" { None } else { Some(visitor.parse().ok()?) };
        if read.number as usize >= COLONIES.len() || read.marker > Printed::HIGHEST {
            return None;
        }
        colonies.add(read).ok()?;
    }
    Some(colonies)
}

pub(crate) fn numbers<T: std::str::FromStr>(text: &str) -> Vec<T> {
    text.split([' ', ',']).filter_map(|number| number.parse().ok()).collect()
}

/// Words with a name, as `players=2 board=Tharsis`, in any order.
///
/// Each is taken once. One that nobody takes is an option that these rules don't know, and `end` refuses it.
pub(crate) struct Named<'a>(Vec<(&'a str, &'a str)>);

impl<'a> Named<'a> {
    pub fn parse(text: &'a str) -> Result<Named<'a>, String> {
        text.split_whitespace().map(|word| word.split_once('=').ok_or(format!("a word without a name: {word}"))).collect::<Result<_, _>>().map(Named)
    }

    pub fn maybe(&mut self, name: &str) -> Option<&'a str> {
        self.0.iter().position(|word| word.0 == name).map(|at| self.0.swap_remove(at).1)
    }

    pub fn take(&mut self, name: &str) -> Result<&'a str, String> {
        self.maybe(name).ok_or(format!("nothing says {name}"))
    }

    pub fn number<T: std::str::FromStr>(&mut self, name: &str) -> Result<T, String> {
        let text = self.take(name)?;
        text.parse().map_err(|_| format!("no number: {name}={text}"))
    }

    fn flag(&mut self, name: &str) -> Result<bool, String> {
        match self.take(name)? {
            "0" => Ok(false),
            "1" => Ok(true),
            other => Err(format!("neither 0 nor 1: {name}={other}")),
        }
    }

    /// The rules of a game. An option that comes later should be one for `maybe`, so that older recordings can still be read.
    pub fn setup(&mut self) -> Result<Setup, String> {
        let name = self.take("board")?;
        let board = BOARDS.iter().position(|board| board.name.replace(' ', "") == name).ok_or(format!("the bot does not know the board {name}"))?;
        let setup = Setup {
            players: self.number("players")?,
            board: board as u8,
            first: 0,
            rebalance: self.number("rebalance")?,
            tournament: self.flag("tournament")?,
            draft: self.flag("draft")?,
            initial_draft: self.flag("initialDraft")?,
            corporations: self.number("corporations")?,
            modules: self.maybe("expansions").map_or(Ok(0), parse_modules)?,
            preludes: self.maybe("preludes").map_or(Ok(0), |count| count.parse().map_err(|_| format!("no number: preludes={count}")))?,
            prelude_draft: self.maybe("preludeDraft").is_some_and(|flag| flag == "1"),
            world_government: self.maybe("worldGovernment").is_some_and(|flag| flag == "1"),
            goals: self.maybe("goals").map_or(Ok(BOARDS[board].goals), parse_goals)?,
        };
        let goals = &setup.goals;
        if !ALL_MAPS && !(goals.milestones.iter().all(|one| one.is_usual()) && goals.awards.iter().all(|one| one.is_usual())) {
            return Err("only the larger program knows these goals".into());
        }
        if setup.preludes > 0 && setup.modules & (module::PRELUDE | module::PRELUDE_2) == 0 {
            return Err("preludes without their expansion".into());
        }
        let fits = (2..=PLAYERS as u8).contains(&setup.players) && (setup.rebalance as usize) < ROWS.len() && setup.has_enough_corporations();
        if fits { Ok(setup) } else { Err(format!("a setup that the bot can't play: {setup:?}")) }
    }

    pub fn end(self) -> Result<(), String> {
        self.0.first().map_or(Ok(()), |(name, value)| Err(format!("the bot does not know the option {name}={value}")))
    }
}

/// Reads whose cards a game has: `prelude,promo`.
fn parse_modules(text: &str) -> Result<u8, String> {
    text.split(',').filter(|name| !name.is_empty()).try_fold(0, |sum, name| match module::NAMES.iter().position(|&other| other == name) {
        Some(place) if HAS_EXPANSIONS => Ok(sum | 1 << place),
        _ => Err(format!("this program does not know the expansion {name}")),
    })
}

/// Reads the goals of a game: `Terraformer,Mayor,...|Landlord,Scientist,...`.
fn parse_goals(text: &str) -> Result<GoalSet, String> {
    fn read<T: Copy>(names: &str, find: fn(&str) -> Option<T>) -> Result<Few<T>, String> {
        let found = names.split(',').map(|name| find(name).ok_or(format!("the bot does not know the goal {name}"))).collect::<Result<Vec<T>, String>>()?;
        Few::from_slice(&found).ok_or(format!("the bot does not know games with {} milestones or awards", found.len()))
    }
    let (milestones, awards) = text.split_once('|').ok_or("no goals")?;
    Ok(GoalSet { milestones: read(milestones, Milestone::named)?, awards: read(awards, Award::named)? })
}

/// The spaces to choose from as one number with a bit for each, `OFF_MARS` and more for the cities there.
fn offered(q: &Question) -> String {
    const DIGITS: usize = OFF_MARS as usize / 4;
    if q.off_mars == 0 { format!("{:x}", q.spaces) } else { format!("{:x}{:0DIGITS$x}", q.off_mars, q.spaces) }
}

/// Writes an answer.
pub fn describe_answer(answer: &Answer) -> String {
    // The amounts after these words, without the zeros at the end
    let paid = |words: String, payment: &Payment| {
        let count = payment.0.iter().rposition(|&amount| amount > 0).map_or(0, |last| last + 1);
        payment.0[..count].iter().fold(words, |words, amount| format!("{words} {amount}"))
    };
    match answer {
        Answer::Start { corporation, cards } => format!("start {} {}", corporation.0, ids(cards.iter())),
        Answer::Greenery(space) => format!("greenery {space}"),
        Answer::Heat => "heat".into(),
        Answer::Policy => "policy".into(),
        Answer::Remove(party, of) => format!("remove {} {}", *party as u8, side(*of)),
        Answer::Action(card) => format!("action {}", card.0),
        Answer::Play(card, payment) => paid(format!("play {}", card.0), payment),
        Answer::Milestone(which) => format!("claim {which}"),
        Answer::Award(which) => format!("award {which}"),
        Answer::Project(which, payment) => paid(format!("project {which}"), payment),
        Answer::Trade(fee, tile) => format!("trade {fee} {tile}"),
        Answer::Sell(cards) => format!("sell {}", ids(cards.iter())),
        Answer::Delegate(party) => format!("delegate {}", *party as u8),
        Answer::EndTurn => "end".into(),
        Answer::Pass => "pass".into(),
        Answer::FirstAction(which) => format!("first {which}"),
        Answer::Cards(cards) => format!("cards {}", ids(cards.iter())),
        Answer::Space(space) => format!("space {space}"),
        Answer::Colony(tile) => format!("colony {tile}"),
        Answer::Amount(amount) => format!("amount {amount}"),
        Answer::Player(player) => format!("player {player}"),
        Answer::Pay(payment) => paid("pay".into(), payment),
        Answer::Option(which, detail) => format!("option {which} {detail}"),
        Answer::PaidOption(which, payment) => paid(format!("payoption {which}"), payment),
        Answer::Heats([heat, floaters]) => format!("heats {heat} {floaters}"),
        Answer::Units(units) => format!("units {}", join(units, " ")),
        Answer::NoGreenery => "nogreenery".into(),
    }
}

/// A side of the government: a seat, `n` for the neutral delegates or `-` for nobody.
fn side(side: u8) -> String {
    match side {
        NEUTRAL => "n".into(),
        NOBODY => "-".into(),
        seat => seat.to_string(),
    }
}

/// Reads an answer.
pub fn parse_answer(text: &str) -> Option<Answer> {
    let (kind, rest) = text.split_once(' ').unwrap_or((text, ""));
    let n: Vec<u16> = numbers(rest);
    let at = |i: usize| n.get(i).copied();
    let small = |i: usize| at(i).map(|number| number as u8);
    let cards = |from: usize| n[from.min(n.len())..].iter().map(|&card| Card(card)).collect::<CardSet>();
    let payment = |from: usize| {
        let mut payment = Payment::default();
        for (source, &amount) in n.get(from..)?.iter().enumerate() {
            match payment.0.get_mut(source) {
                Some(place) => *place = amount,
                None if amount == 0 => {}
                None => return None,
            }
        }
        Some(payment)
    };
    Some(match kind {
        "start" => Answer::Start { corporation: Card(at(0)?), cards: cards(1) },
        "greenery" => Answer::Greenery(small(0)?),
        "heat" => Answer::Heat,
        "policy" => Answer::Policy,
        "remove" => {
            let (party, of) = rest.split_once(' ')?;
            let of = if of == "n" { NEUTRAL } else { of.parse().ok()? };
            Answer::Remove(*Party::ALL.get(party.parse::<usize>().ok()?)?, of)
        }
        "action" => Answer::Action(Card(at(0)?)),
        "play" => Answer::Play(Card(at(0)?), payment(1)?),
        "delegate" => Answer::Delegate(*Party::ALL.get(at(0)? as usize)?),
        "claim" => Answer::Milestone(small(0)?),
        "award" => Answer::Award(small(0)?),
        "project" => Answer::Project(small(0)?, payment(1)?),
        "trade" => Answer::Trade(small(0)?, small(1)?),
        "sell" => Answer::Sell(cards(0)),
        "end" => Answer::EndTurn,
        "pass" => Answer::Pass,
        "first" => Answer::FirstAction(small(0)?),
        "cards" => Answer::Cards(cards(0)),
        "space" => Answer::Space(small(0)?),
        "colony" => Answer::Colony(small(0)?),
        "amount" => Answer::Amount(at(0)?),
        "player" => Answer::Player(small(0)?),
        "pay" => Answer::Pay(payment(0)?),
        "payoption" => Answer::PaidOption(small(0)?, payment(1)?),
        "option" => Answer::Option(small(0)?, at(1)?),
        "heats" => Answer::Heats([at(0)?, at(1)?]),
        "units" => Answer::Units(std::array::from_fn(|unit| small(unit).unwrap_or(0))),
        "nogreenery" => Answer::NoGreenery,
        _ => return None,
    })
}
