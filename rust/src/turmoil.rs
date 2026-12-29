//! The government of Turmoil: parties with their delegates, the chairman, and what happens between two generations.

use crate::cards::code;
use crate::data::EVENTS;
use crate::data::card::{CORRIDORS_OF_POWER, PHARMACY_UNION};
use crate::def::*;
use crate::jobs::*;
use crate::preludes::Pile;
use crate::rng::Rng;
use crate::rules::Tags;
use crate::state::*;

/// Everybody who has delegates: the seats, then the neutral ones.
pub const SIDES: usize = PLAYERS + 1;
/// The place of the neutral delegates among the sides.
pub const NEUTRAL: u8 = PLAYERS as u8;
/// Instead of a leader in a party without delegates.
pub const NOBODY: u8 = u8::MAX;
pub const DELEGATES_EACH: u8 = 7;
const NEUTRAL_DELEGATES: u8 = 14;
/// What every delegate costs after the first one in a generation.
pub const DELEGATE_COST: i16 = 5;
/// What the Scientists ask for three cards, and the Kelvinists for energy and heat production.
pub const POLICY_COST: i16 = 10;
/// What the Reds ask for each step of the rating.
const REDS_COST: i16 = 3;

/// The government and the global events.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Turmoil {
    pub ruling: Party,
    pub dominant: Party,
    /// A side.
    pub chairman: u8,
    /// How many delegates each side has in each party.
    pub delegates: [[u8; SIDES]; Party::COUNT],
    /// The side that leads each party, or `NOBODY`.
    pub leaders: [u8; Party::COUNT],
    pub reserve: [u8; SIDES],
    /// The influence that each seat has from cards.
    pub bonus: [u8; PLAYERS],
    /// Seats that have used their free delegate in this generation, as bits.
    pub sent: u8,
    /// Seats that have used the policy which can be used once a generation, as bits.
    pub policy_used: u8,
    /// `Event::NONE` in the first generation.
    pub current: Event,
    pub coming: Event,
    pub distant: Event,
    /// The events that are still to come, and those that are over.
    pub events: Pile<{ EVENTS.len() }>,
    /// Whether it is the time between two generations in which the current event takes place and the government changes.
    pub is_phase: bool,
}

impl Turmoil {
    /// Nobody has sent a delegate yet, and there are no events. `Game::start_turmoil` draws them.
    pub(crate) const START: Turmoil = Turmoil {
        ruling: Party::Greens,
        dominant: Party::Greens,
        chairman: NEUTRAL,
        delegates: [[0; SIDES]; Party::COUNT],
        leaders: [NOBODY; Party::COUNT],
        reserve: [0; SIDES],
        bonus: [0; PLAYERS],
        sent: 0,
        policy_used: 0,
        current: Event::NONE,
        coming: Event::NONE,
        distant: Event::NONE,
        events: Pile::new(),
        is_phase: false,
    };

    /// What it would be with one more delegate of this side, wherever that comes from.
    pub(crate) fn with_delegate(mut self, side: u8, party: Party, active: u8, players: u8) -> Turmoil {
        self.delegates[party as usize][side as usize] += 1;
        self.check_leader(party, side, active, players);
        self.check_dominant();
        self
    }

    /// What it would be with one delegate of this side less.
    pub(crate) fn without_delegate(mut self, side: u8, party: Party, active: u8, players: u8) -> Turmoil {
        self.delegates[party as usize][side as usize] -= 1;
        self.check_leader(party, side, active, players);
        self.check_dominant();
        self
    }

    /// The same with the events that are still to come in the order of their numbers, so that nobody learns anything from it.
    pub(crate) fn without_secrets(mut self) -> Turmoil {
        let mut hidden = self.events.draw_pile().to_vec();
        hidden.sort_unstable();
        let deck = hidden.len() as u8;
        self.events = Pile::of(hidden.into_iter().chain(self.events.discard_pile()), deck);
        self
    }

    /// The influence of a seat.
    pub fn influence(&self, p: P) -> i16 {
        let dominant = self.dominant as usize;
        let delegates = self.delegates[dominant][p];
        let in_party = if self.leaders[dominant] == p as u8 { 1 + (delegates > 1) as i16 } else { (delegates > 0) as i16 };
        (self.chairman == p as u8) as i16 + in_party + self.bonus[p] as i16
    }

    /// Whether a game can have such a government.
    pub(crate) fn is_possible(&self, players: u8) -> bool {
        let is_side = |side: u8| side < players || side == NEUTRAL;
        let all = (0..SIDES as u8).all(|side| {
            let sent: u8 = self.delegates.iter().map(|sides| sides[side as usize]).sum();
            if is_side(side) { sent + self.reserve[side as usize] <= 100 } else { sent == 0 && self.reserve[side as usize] == 0 }
        });
        let leads = |(leader, sides): (&u8, &[u8; SIDES])| if *leader == NOBODY { sides.iter().all(|&count| count == 0) } else { is_side(*leader) };
        let is_event = |event: Event| event == Event::NONE || (event.0 as usize) < EVENTS.len();
        all && is_side(self.chairman)
            && self.leaders.iter().zip(&self.delegates).all(leads)
            && [self.current, self.coming, self.distant].into_iter().all(is_event)
            && self.events.draw_pile().iter().copied().chain(self.events.discard_pile()).all(|event| is_event(Event(event)))
    }

    /// How many delegates of all sides are in the party.
    pub fn size(&self, party: Party) -> u8 {
        self.delegates[party as usize].iter().sum()
    }

    fn largest(&self) -> u8 {
        Party::ALL.iter().map(|&party| self.size(party)).max().unwrap_or(0)
    }

    /// The largest party besides the dominant one. Of several it is the next in the direction in which the game looks.
    fn next_dominant(&self) -> Party {
        let (from, most) = (self.dominant as usize, self.largest());
        let mut others = (1..Party::COUNT).map(|steps| Party::ALL[(from + Party::COUNT - steps) % Party::COUNT]);
        others.find(|&party| self.size(party) == most).unwrap_or(self.dominant)
    }

    fn check_dominant(&mut self) {
        if self.size(self.dominant) != self.largest() {
            self.dominant = self.next_dominant();
        }
    }

    /// Finds the leader after a delegate of `side` has come or gone. `active` is the seat whose turn it is, and `players` how many there are.
    fn check_leader(&mut self, party: Party, side: u8, active: u8, players: u8) {
        let counts = &self.delegates[party as usize];
        let leader = &mut self.leaders[party as usize];
        let most = counts.iter().copied().max().unwrap_or(0);
        if most == 0 {
            *leader = NOBODY;
            return;
        }
        if *leader == NOBODY {
            *leader = side;
        }
        if counts[*leader as usize] != most {
            let from = if *leader == NEUTRAL { active } else { *leader };
            let mut seats = (0..players).map(|i| (from + i) % players);
            *leader = seats.find(|&seat| counts[seat as usize] == most).unwrap_or(NEUTRAL);
        }
    }
}

impl Game {
    /// Always false in a program for games without expansions, so that all code behind it falls out when it is compiled.
    pub fn has_turmoil(&self) -> bool {
        HAS_EXPANSIONS && self.setup.modules & module::TURMOIL != 0
    }

    /// The government, in games with Turmoil.
    pub fn turmoil(&self) -> Option<&Turmoil> {
        if self.has_turmoil() { self.governments.first() } else { None }
    }

    fn turmoil_mut(&mut self) -> Result<&mut Turmoil, Refused> {
        self.governments.first_mut().ok_or(Refused::Broken("no government in this program"))
    }

    /// Shuffles the events and reveals the first two.
    pub(crate) fn start_turmoil(&mut self) -> Done {
        if !self.has_turmoil() {
            return Ok(());
        }
        let (modules, count) = (self.setup.modules, self.count());
        let mut rng = self.rng;
        let government = self.turmoil_mut()?;
        *government = Turmoil::START;
        government.reserve[..count].fill(DELEGATES_EACH);
        government.reserve[NEUTRAL as usize] = NEUTRAL_DELEGATES - 1; // One is the chairman
        Turmoil::events_of(modules).try_for_each(|event| government.events.put_on_top(event.0))?;
        government.events.shuffle(&mut rng);
        self.rng = rng;
        let coming = self.reveal_event()?;
        self.turmoil_mut()?.coming = coming;
        let distant = self.reveal_event()?;
        self.turmoil_mut()?.distant = distant;
        Ok(())
    }

    /// Draws an event. Its party gets a neutral delegate.
    fn reveal_event(&mut self) -> Result<Event, Refused> {
        let mut rng: Rng = self.rng;
        let drawn = self.turmoil_mut()?.events.draw(&mut rng);
        self.rng = rng;
        let Some(event) = drawn.map(Event) else { return Ok(Event::NONE) };
        self.send_delegate(NEUTRAL, EVENTS[event.0 as usize].revealed)?;
        Ok(event)
    }

    // Delegates

    /// Sends a delegate from the reserve. Without any left nothing happens.
    pub fn send_delegate(&mut self, side: u8, party: Party) -> Done {
        let (active, players) = (self.active, self.setup.players);
        let government = self.turmoil_mut()?;
        let reserve = &mut government.reserve[side as usize];
        if *reserve > 0 {
            *reserve -= 1;
            government.delegates[party as usize][side as usize] += 1;
            let before = government.leaders[party as usize];
            government.check_leader(party, side, active, players);
            government.check_dominant();
            self.greet_leader(party, before);
        }
        Ok(())
    }

    /// Whether the player can send a delegate from the menu: the first one in a generation is free.
    pub fn can_send_delegate(&self, p: P) -> bool {
        self.turmoil().is_some_and(|government| government.reserve[p] > 0 && (government.sent >> p & 1 == 0 || self.can_pay(p, DELEGATE_COST)))
    }

    /// The question to which party the player sends so many delegates, or fewer if the reserve is smaller.
    pub(crate) fn ask_party(&self, p: P, count: u8) -> Option<Question> {
        let count = count.min(self.turmoil()?.reserve[p]);
        (count > 0).then(|| Party::ALL.iter().fold(Question::options(Reaction::Delegates(count)), |question, &party| question.option(party as u8)))
    }

    /// Spaces that give more delegates than the player has left when what is printed there is gained so many times. The game doesn't offer them for a tile.
    pub(crate) fn too_many_delegates(&self, p: P, times: u8) -> Spaces {
        let Some(government) = self.turmoil() else { return 0 };
        let spaces = self.board().delegates.iter().filter(|&&(_, count)| count * times > government.reserve[p]);
        spaces.fold(0, |sum, &(space, _)| sum | 1 << space)
    }

    /// The entry of the menu.
    pub(crate) fn send_from_menu(&mut self, p: P, party: Party) -> Done {
        let is_free = self.turmoil().is_some_and(|government| government.sent >> p & 1 == 0);
        if !is_free {
            self.defer(p, Act::Pay { amount: DELEGATE_COST as u16, steel: false, titanium: false, then: Then::Nothing })?;
        }
        self.send_delegate(p as u8, party)?;
        self.turmoil_mut()?.sent |= 1 << p;
        Ok(())
    }

    /// The delegate goes back to its reserve. Another party can become the dominant one.
    pub(crate) fn remove_delegate(&mut self, party: Party, side: u8) -> Done {
        self.take_delegate(party, side)?;
        self.turmoil_mut()?.check_dominant();
        Ok(())
    }

    /// A delegate of `new` comes for one of `old`. Nothing in between counts but the leader.
    pub(crate) fn replace_delegate(&mut self, party: Party, old: u8, new: u8) -> Done {
        self.take_delegate(party, old)?;
        self.send_delegate(new, party)
    }

    fn take_delegate(&mut self, party: Party, side: u8) -> Done {
        let (active, players) = (self.active, self.setup.players);
        let government = self.turmoil_mut()?;
        let count = &mut government.delegates[party as usize][side as usize];
        *count = count.checked_sub(1).ok_or(Refused::NotAllowed)?;
        government.reserve[side as usize] += 1;
        let before = government.leaders[party as usize];
        government.check_leader(party, side, active, players);
        self.greet_leader(party, before);
        Ok(())
    }

    /// A player with Corridors of Power who leads the party now and didn't before draws a card.
    fn greet_leader(&mut self, party: Party, before: u8) {
        let leader = self.turmoil().map_or(NOBODY, |government| government.leaders[party as usize]);
        if leader != before && leader < NEUTRAL && self.has(leader as P, CORRIDORS_OF_POWER) {
            self.draw_cards(leader as P, 1);
        }
    }

    /// A delegate from the reserve comes for the chairman, and the rating of the player rises.
    pub(crate) fn become_chairman(&mut self, p: P) -> Done {
        let government = self.turmoil_mut()?;
        let left = &mut government.reserve[p];
        *left = left.checked_sub(1).ok_or(Refused::NotAllowed)?;
        government.reserve[government.chairman as usize] += 1;
        government.chairman = p as u8;
        self.later(p, Priority::Default, Act::Rating { steps: 1 })
    }

    // Power

    pub fn is_chairman(&self, p: P) -> bool {
        self.turmoil().is_some_and(|government| government.chairman == p as u8)
    }

    /// How many parties the player leads.
    pub fn led_parties(&self, p: P) -> i16 {
        self.turmoil().map_or(0, |government| government.leaders.iter().filter(|&&leader| leader == p as u8).count() as i16)
    }

    pub fn influence(&self, p: P) -> i16 {
        self.turmoil().map_or(0, |government| government.influence(p))
    }

    /// The points for the chairman and for the leaders of parties. They count from the moment when Mars is terraformed.
    pub fn government_points(&self, p: P) -> i16 {
        if self.turmoil().is_some() && (self.is_terraformed() || self.is_over()) { self.is_chairman(p) as i16 + self.led_parties(p) } else { 0 }
    }

    // Between two generations

    /// Everybody loses a step of the rating, and the current event takes place. What it asks is done before `new_government`.
    pub(crate) fn turmoil_phase(&mut self) -> Done {
        let Some(&Turmoil { current, .. }) = self.turmoil() else { return Ok(()) };
        self.phase = Phase::Solar;
        self.turmoil_mut()?.is_phase = true;
        for p in self.seats() {
            self.players[p].rating -= 1;
        }
        self.resolve_event(current)
    }

    /// The dominant party comes to power, and the events move on.
    pub(crate) fn new_government(&mut self) -> Done {
        let Some(&before) = self.turmoil() else { return Ok(()) };
        self.end_policy(before.ruling);
        let ruling = before.dominant;
        let leader = before.leaders[ruling as usize];
        let chairman = if leader == NOBODY { NEUTRAL } else { leader };

        let government = self.turmoil_mut()?;
        government.ruling = ruling;
        // All go home but the leader, who comes for the old chairman
        for side in 0..SIDES {
            government.reserve[side] += std::mem::take(&mut government.delegates[ruling as usize][side]);
        }
        if leader != NOBODY {
            government.reserve[leader as usize] -= 1;
        }
        government.leaders[ruling as usize] = NOBODY;
        government.reserve[before.chairman as usize] += 1;
        government.chairman = chairman;

        self.party_bonus(ruling)?;
        self.start_policy(ruling);
        if chairman != NEUTRAL {
            self.later(chairman as P, Priority::Default, Act::Rating { steps: 1 })?;
        }

        let government = self.turmoil_mut()?;
        government.dominant = government.next_dominant();
        government.sent = 0;
        if before.current != Event::NONE {
            government.events.discard(before.current.0)?;
        }
        government.current = before.coming;
        if before.coming != Event::NONE {
            self.send_delegate(NEUTRAL, EVENTS[before.coming.0 as usize].current)?;
        }
        self.turmoil_mut()?.coming = before.distant;
        let distant = self.reveal_event()?;
        self.turmoil_mut()?.distant = distant;
        Ok(())
    }

    /// The phase is over once all jobs of the new government are done.
    pub(crate) fn end_turmoil_phase(&mut self) {
        if let Some(government) = self.governments.first_mut() {
            government.is_phase = false;
        }
    }

    /// What everybody gets when the party comes to power.
    fn party_bonus(&mut self, party: Party) -> Done {
        let tags = |g: &Game, p: P, tags: &[usize]| tags.iter().map(|&tag| g.tag_count(p, tag, Tags::Raw)).sum::<i16>();
        if party == Party::Reds {
            let lowest = self.seats().map(|p| self.players[p].rating).min().unwrap_or(0);
            for p in self.seats() {
                if self.players[p].rating == lowest {
                    self.raise_rating(p, 1)?;
                }
            }
            return Ok(());
        }
        for p in self.in_order() {
            let money = match party {
                Party::MarsFirst => tags(self, p, &[tag::BUILDING]),
                Party::Scientists => tags(self, p, &[tag::SCIENCE]),
                Party::Unity => tags(self, p, &[tag::VENUS, tag::EARTH, tag::JOVIAN]),
                Party::Greens => tags(self, p, &[tag::PLANT, tag::MICROBE, tag::ANIMAL]),
                Party::Kelvinists | Party::Reds => self.players[p].production[HEAT],
            };
            self.add_stock(p, MONEY, money);
        }
        Ok(())
    }

    fn start_policy(&mut self, party: Party) {
        if party == Party::Unity {
            self.seats().for_each(|p| self.players[p].titanium_value += 1);
        }
    }

    fn end_policy(&mut self, party: Party) {
        if party == Party::Unity {
            self.seats().for_each(|p| self.players[p].titanium_value -= 1);
        }
    }

    /// Whether the player can use the policy of the ruling party from the menu. That of the Scientists can be used once a generation.
    pub fn can_use_policy(&self, p: P) -> bool {
        let Some(government) = self.turmoil() else { return false };
        let is_left = match government.ruling {
            Party::Scientists => government.policy_used >> p & 1 == 0,
            Party::Kelvinists => true,
            _ => false,
        };
        is_left && self.can_pay(p, POLICY_COST)
    }

    pub(crate) fn use_policy(&mut self, p: P) -> Done {
        self.defer(p, Act::Pay { amount: POLICY_COST as u16, steel: false, titanium: false, then: Then::Policy })
    }

    pub(crate) fn gain_from_policy(&mut self, p: P) -> Done {
        let government = self.turmoil_mut()?;
        if government.ruling == Party::Scientists {
            government.policy_used |= 1 << p;
            self.draw_cards(p, 3);
            return Ok(());
        }
        self.add_production(p, ENERGY, 1)?;
        self.add_production(p, HEAT, 1)
    }

    // The Reds

    /// M€ that the player has to pay when these effects raise the rating, with what they set off on the tracks. Always 0 unless the Reds rule.
    pub fn reds_cost(&self, p: P, raises: &Raises) -> i16 {
        if !self.is_policy(Party::Reds) {
            return 0;
        }
        let (mut wanted, mut rating) = (raises.steps, raises.rating);
        // In this order, because what one gives can raise the next
        for what in [Parameter::Oxygen, Parameter::Temperature, Parameter::Oceans, Parameter::Venus] {
            let steps = wanted[what as usize].min(self.steps_left(what)).max(0);
            rating += steps as i16;
            let from = self.level(what);
            let to = what.level_after(what.steps_to(from) + steps);
            for &(level, bonus) in self.board().track[what as usize] {
                if from < level && to >= level {
                    match bonus {
                        TrackBonus::Temperature => wanted[Parameter::Temperature as usize] += 1,
                        TrackBonus::Ocean => wanted[Parameter::Oceans as usize] += 1,
                        TrackBonus::Rating => rating += 1,
                        _ => {}
                    }
                }
            }
        }
        if self.players[p].loses_step {
            rating = (rating - 1).max(0);
        }
        REDS_COST * rating
    }

    /// What the card raises when the player plays it, as the game looks at it before that.
    pub fn raised_by_card(&self, p: P, card: Card) -> Raises {
        let def = self.def(card);
        let mut raises = match (def.raises, code(card).raises, def.behavior) {
            (Some(raises), ..) => raises,
            (None, Some(raises), _) => raises(self, p),
            (None, None, Some(behavior)) => self.raised_by(p, card, behavior),
            (None, None, None) => Raises::NONE,
        };
        // Its science tag will take a disease from the corporation
        if def.has(tag::SCIENCE) && self.has(p, PHARMACY_UNION) && self.stored(p, PHARMACY_UNION) > 0 {
            raises.rating += 1;
        }
        raises
    }

    /// What declared effects raise.
    pub fn raised_by(&self, p: P, card: Card, b: &Behavior) -> Raises {
        let mut raises = Raises::rating(b.tr.as_ref().map_or(0, |count| self.count_for(p, card, count, false)));
        raises.steps[Parameter::Temperature as usize] = b.temperature as i8;
        raises.steps[Parameter::Oxygen as usize] = b.oxygen as i8 + b.greenery.is_some() as i8;
        raises.steps[Parameter::Oceans as usize] = b.oceans as i8;
        raises.steps[Parameter::Venus as usize] = b.venus as i8;
        raises
    }

    /// The player pays the Reds for these steps and gains them then. Without enough M€ the rating does not rise at all.
    pub(crate) fn pay_reds(&mut self, p: P, steps: i16) -> Done {
        let cost = REDS_COST * steps;
        if !self.can_pay(p, cost) {
            return Ok(());
        }
        self.later(p, Priority::Cost, Act::Pay { amount: cost.max(0) as u16, steel: false, titanium: false, then: Then::Rating(steps as u8) })
    }

    /// Whether the policy of the party holds now. It does only in the phase of actions.
    pub fn is_policy(&self, party: Party) -> bool {
        self.phase == Phase::Action && self.turmoil().is_some_and(|government| government.ruling == party)
    }
}

impl Turmoil {
    /// The events that games with these modules have.
    pub fn events_of(modules: u8) -> impl Iterator<Item = Event> {
        (0..EVENTS.len() as u8).map(Event).filter(move |event| EVENTS[event.0 as usize].needs & !modules == 0)
    }
}
