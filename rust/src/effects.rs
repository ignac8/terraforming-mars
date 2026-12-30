//! What changes a state: resources, parameters, tiles, declared effects and the jobs that wait for their turn.

use crate::cards::promo::ocean_for;
use crate::cards::{Asks, code, listeners};
use crate::data::card::*;
use crate::def::*;
use crate::jobs::*;
use crate::state::*;

impl Game {
    // Resources

    /// Adds resources or takes them, as many as there are.
    pub fn add_stock(&mut self, p: P, unit: usize, amount: i16) {
        let stock = &mut self.players[p].stock[unit];
        // Moss can take more plants than there are, and only a gain brings them back
        *stock += if amount >= 0 { amount } else { amount.max(-*stock) };
    }

    pub fn add_production(&mut self, p: P, unit: usize, amount: i16) -> Done {
        let production = &mut self.players[p].production[unit];
        *production = (*production + amount).max(Game::lowest_production(unit));
        for card in self.listeners_in_order(p, &listeners().production) {
            if let Some(on_production) = code(card).on_production {
                on_production(self, p, card, unit, amount)?;
            }
        }
        Ok(())
    }

    /// Played cards that are in this set, in the order they were played.
    pub(crate) fn listeners_in_order(&self, p: P, set: &CardSet) -> impl Iterator<Item = Card> + use<> {
        let mut found = [Card::NONE; 24];
        let mut count = 0;
        let left = self.listening(p, set).count();
        if left == 1 {
            found[0] = self.listening(p, set).next().unwrap_or(Card::NONE);
            count = 1;
        } else if left > 1 {
            debug_assert!(left <= found.len());
            for card in self.table(p).filter(|&card| set.has(card)).take(found.len()) {
                found[count] = card;
                count += 1;
            }
        }
        found.into_iter().take(count)
    }

    pub fn add_production_units(&mut self, p: P, units: &[i16; 6]) -> Done {
        (0..6).try_for_each(|unit| self.add_production(p, unit, units[unit]))
    }

    /// The rating of the player rises, unless something takes the steps or the Reds have to be paid first.
    pub fn raise_rating(&mut self, p: P, mut steps: i16) -> Done {
        let counts = self.has_preludes() && self.phase == Phase::Action;
        let player = &mut self.players[p];
        // What only Preservation Program asks
        if counts {
            let is_first = !player.raised_in_action;
            player.raised_in_action |= steps > 0;
            if is_first && player.loses_step {
                player.loses_step = false;
                // The game does this for no steps too, and then the rating falls
                steps -= 1;
                if steps == 0 {
                    return Ok(());
                }
            }
        }
        if self.is_policy(Party::Reds) {
            return self.pay_reds(p, steps);
        }
        self.gain_rating(p, steps);
        Ok(())
    }

    /// Not below 0.
    pub(crate) fn lower_rating(&mut self, p: P, steps: i16) {
        let rating = &mut self.players[p].rating;
        *rating -= steps.min(*rating);
    }

    fn gain_rating(&mut self, p: P, steps: i16) {
        let player = &mut self.players[p];
        player.rating += steps;
        player.raised_rating = true;
        let is_paid = matches!(self.phase, Phase::Action | Phase::Preludes) || self.turmoil().is_some_and(|government| government.is_phase);
        if self.has_preludes() && is_paid && self.has(p, TERRAFORMING_DEAL) {
            self.add_stock(p, MONEY, 2 * steps);
        }
    }

    pub fn add_to_card(&mut self, p: P, card: Card, count: u8) -> Done {
        *self.stored_mut(p, card) += count;
        self.tell_resource_added(p, card, count)
    }

    /// Tells the cards of the player about resources that came onto this one.
    pub(crate) fn tell_resource_added(&mut self, p: P, card: Card, count: u8) -> Done {
        if self.has_preludes()
            && let Some(on_added) = code(card).on_added
        {
            on_added(self, p, card, count);
        }
        if count > 0 && self.has_promo() {
            for listener in self.listeners_in_order(p, &listeners().resource_added) {
                if let Some(on_resource_added) = code(listener).on_resource_added {
                    on_resource_added(self, p, card, count)?;
                }
            }
        }
        Ok(())
    }

    pub fn remove_from_card(&mut self, p: P, card: Card, count: u8) {
        let stored = self.stored_mut(p, card);
        *stored = stored.saturating_sub(count);
    }

    pub fn pay(&mut self, p: P, payment: &Payment) -> Done {
        for (unit, amount) in payment.from_stock() {
            if unit == HEAT && amount > 0 {
                self.spend_heat(p, amount as i16, Then::Nothing)?;
            } else {
                self.add_stock(p, unit, -(amount as i16));
            }
        }
        if payment.is_from_cards() {
            for (source, card, _) in source::on_cards().filter(|&(source, ..)| payment[source] > 0) {
                self.remove_from_card(p, card, payment[source] as u8);
            }
        }
        Ok(())
    }

    /// `victim` loses resources because of `by`, who gets them if they are stolen.
    pub fn attack(&mut self, by: P, victim: P, unit: usize, count: i16, is_theft: bool) {
        let count = count.min(self.players[victim].stock[unit]);
        self.add_stock(victim, unit, -count);
        if count > 0 {
            self.plants_removed |= unit == PLANTS && by != victim && self.has_promo();
            self.note_attack(by, victim);
        }
        if is_theft {
            self.add_stock(by, unit, count);
        }
    }

    /// `victim` has lost something because of `by`: Law Suit remembers it, and Mons Insurance pays.
    pub fn note_attack(&mut self, by: P, victim: P) {
        if by == victim || !self.has_promo() {
            return;
        }
        self.players[victim].attackers |= 1 << by;
        if let Some(insurer) = self.insurer().filter(|&insurer| insurer != victim) {
            let paid = self.players[insurer].stock[MONEY].min(3);
            self.add_stock(victim, MONEY, paid);
            self.add_stock(insurer, MONEY, -paid);
        }
    }

    // Parameters

    /// Raises a parameter by this many steps or lowers it, but not above its highest level or below its first one.
    ///
    /// Only for those without tiles: see `add_ocean`. Whoever raises it gains the rating and what the track gives, see `Cause`.
    /// The game doesn't lower a parameter any more that has reached the highest level.
    pub fn change_level(&mut self, cause: Cause, what: Parameter, steps: i8) -> Done {
        let left = self.steps_left(what);
        if left <= 0 {
            return Ok(());
        }
        let at = what as usize;
        let from = self.levels[at];
        if steps < 0 {
            self.levels[at] = what.level_after((what.steps_to(from) + steps).max(0));
            return Ok(());
        }
        let steps = steps.min(left);
        let to = what.level_after(what.steps_to(from) + steps);
        // The order decides whether there are enough M€ for the Reds
        if what == Parameter::Venus {
            self.gain_from_levels(cause, what, from, to)?;
            self.count_steps(cause, what, steps)?;
            // Also when nobody gains by the step
            if let Some(owner) = self.seats().find(|&p| self.has(p, APHRODITE)) {
                self.add_stock(owner, MONEY, 2 * steps as i16);
            }
        } else {
            self.count_steps(cause, what, steps)?;
            self.gain_from_levels(cause, what, from, to)?;
        }
        self.levels[at] = to;
        Ok(())
    }

    /// Gives what the track has between these levels.
    fn gain_from_levels(&mut self, cause: Cause, what: Parameter, from: i8, to: i8) -> Done {
        let passed = self.board().track[what as usize].iter().filter(|(level, _)| from < *level && to >= *level);
        passed.into_iter().try_for_each(|&(_, bonus)| self.gain_from_track(cause, bonus))
    }

    /// Who raises a parameter when this player does it: in the phase of the World Government nobody gains from it.
    pub fn cause(&self, p: P) -> Cause {
        if self.phase == Phase::Solar { Cause::Nobody(p) } else { Cause::Player(p) }
    }

    /// One option for each parameter that can still go up. Its tag is the parameter.
    pub fn world_government(&self, p: P, reaction: Reaction) -> Question {
        let question = Question { spaces: self.spaces_for(p, Place::Ocean, None), ..Question::options(reaction) };
        let is_open = |&what: &Parameter| self.steps_left(what) > 0 && (what != Parameter::Venus || self.has_venus());
        Parameter::ALL.into_iter().filter(is_open).fold(question, |q, what| {
            let pick = if what == Parameter::Oceans { Pick::Space } else { Pick::Nothing };
            q.option_with(what as u8, pick)
        })
    }

    /// Does what the player has chosen as the World Government. Only `Phase::Solar` keeps them from gaining by it.
    pub fn act_as_world_government(&mut self, p: P, reply: &Reply) -> Done {
        match Parameter::ALL[reply.tag as usize] {
            Parameter::Oceans => self.add_ocean(p, reply.space, true),
            what => self.change_level(self.cause(p), what, 1),
        }
    }

    fn count_steps(&mut self, cause: Cause, what: Parameter, steps: i8) -> Done {
        if let Cause::Player(p) = cause {
            if what == Parameter::Temperature && self.has(p, HOMEOSTASIS_BUREAU) {
                self.add_stock(p, MONEY, 3 * steps as i16);
            }
            if what == Parameter::Venus && self.has(p, VENUS_CONTRACT) {
                self.add_stock(p, MONEY, 3 * steps as i16);
            }
            self.raise_rating(p, steps as i16)?;
            self.players[p].steps[what as usize] += steps as u8;
        }
        Ok(())
    }

    fn gain_from_track(&mut self, cause: Cause, bonus: TrackBonus) -> Done {
        match (bonus, cause) {
            (TrackBonus::Ocean, Cause::Player(p) | Cause::Nobody(p)) => self.defer(p, Act::Ocean { on: On::OCEAN, bonuses: true, then: Then::Nothing }),
            (TrackBonus::Temperature, _) => self.change_level(cause, Parameter::Temperature, 1),
            (_, Cause::Nobody(_)) => Ok(()),
            (TrackBonus::HeatProduction, Cause::Player(p)) => self.add_production(p, HEAT, 1),
            (TrackBonus::PlantProduction, Cause::Player(p)) => self.add_production(p, PLANTS, 1),
            (TrackBonus::Card, Cause::Player(p)) => {
                self.draw_cards(p, 1);
                Ok(())
            }
            (TrackBonus::Rating, Cause::Player(p)) => {
                self.raise_rating(p, 1)?;
                Ok(())
            }
            // On Amazonis Planitia with Venus
            (TrackBonus::Colony, Cause::Player(p)) if self.has_colonies() => self.defer(p, Act::BuildColony { again: false, only: None, then: Then::Nothing }),
            (TrackBonus::Colony, Cause::Player(_)) => Ok(()),
        }
    }

    // Tiles

    /// `card`: the card whose tile it is, where the game remembers it. `bonuses`: whether what is printed on the space is gained.
    pub fn add_tile(&mut self, p: P, space: u8, tile: u8, card: Card, bonuses: bool) -> Done {
        let bit: Spaces = 1 << space;
        if self.unclaimed(p) & bit == 0 {
            return Err(Refused::NoSpace);
        }
        let is_community = self.owned[p] & bit != 0 && self.has(p, ARCADIAN_COMMUNITIES);
        self.tiles |= bit;
        self.tile[space as usize] = tile;
        self.tile_card[space as usize] = card;
        match tile {
            tile::OCEAN => self.oceans |= bit,
            tile::CITY | tile::CAPITAL => self.cities |= bit,
            tile::GREENERY => self.greeneries |= bit,
            _ => {}
        }
        let gains = self.phase != Phase::Solar;
        if tile == tile::OCEAN || !gains {
            self.owned[p] &= !bit;
        } else {
            self.owned[p] |= bit;
        }
        if gains {
            self.gain_from_place(p, space, bonuses)?;
        }
        if is_community && gains {
            self.defer(p, Act::Stock { unit: MONEY as u8, count: 3 })?;
        }
        if self.is_policy(Party::MarsFirst) {
            self.add_stock(p, STEEL, 1);
        }
        self.tell_tile_placed(p, space)
    }

    /// Takes a tile and its owner's marker off the board.
    pub fn remove_tile(&mut self, space: u8) {
        let kept = !(1 << space);
        for spaces in [&mut self.tiles, &mut self.oceans, &mut self.cities, &mut self.greeneries].into_iter().chain(&mut self.owned) {
            *spaces &= kept;
        }
        self.tile[space as usize] = tile::NONE;
        self.tile_card[space as usize] = Card::NONE;
    }

    /// What a player gains from the place of a tile: with `bonuses` what is printed there, and always M€ for oceans beside it.
    pub fn gain_from_place(&mut self, p: P, space: u8, bonuses: bool) -> Done {
        if bonuses {
            self.gain_space(p, space)?;
        }
        self.add_stock(p, MONEY, self.ocean_bonus(p) * (self.board().next[space as usize] & self.oceans).count_ones() as i16);
        Ok(())
    }

    /// `place`: see `data::CITIES_OFF_MARS`.
    fn add_city_off_mars(&mut self, p: P, place: u8) -> Done {
        let owner = &mut self.off_mars[place as usize];
        if owner.is_some() {
            return Err(Refused::NoSpace);
        }
        *owner = Some(p as u8);
        self.tell_tile_placed(p, OFF_MARS + place)
    }

    /// Everybody's cards react to what the player has put on the space. Mars Nomads aren't a tile, so there may be none.
    pub fn tell_tile_placed(&mut self, p: P, space: u8) -> Done {
        for owner in self.in_order() {
            for card in self.listeners_in_order(owner, &listeners().tile_placed) {
                if let Some(on_tile_placed) = code(card).on_tile_placed {
                    on_tile_placed(self, owner, card, p, space)?;
                }
            }
        }
        Ok(())
    }

    /// Gives the player what is printed on the space.
    pub(crate) fn gain_space(&mut self, p: P, space: u8) -> Done {
        let bonus = &self.board().bonus[space as usize];
        for (kind, unit) in [(bonus::STEEL, STEEL), (bonus::TITANIUM, TITANIUM), (bonus::PLANT, PLANTS), (bonus::HEAT, HEAT)] {
            self.add_stock(p, unit, bonus[kind] as i16);
        }
        if ALL_MAPS {
            self.add_stock(p, ENERGY, bonus[bonus::ENERGY] as i16);
        }
        if ALL_MAPS && bonus[bonus::ANY] > 0 {
            let last = self.players[p].last_played;
            // The game gives what the player has chosen for the mine and doesn't ask if that was the last card. It doesn't look whether this is the
            // tile of the mine, so it does the same for the next tile, as long as no other card is played.
            match last {
                MINING_AREA | MINING_RIGHTS if self.has(p, last) && self.stored(p, last) > 0 => self.gain_any(p, self.stored(p, last) as usize)?,
                _ => self.defer(p, Act::AnyStock)?,
            }
        }
        if bonus[bonus::CARD] > 0 {
            self.draw_cards(p, bonus[bonus::CARD] as usize);
        }
        if self.turmoil().is_some()
            && let Some(&(_, count)) = self.board().delegates.iter().find(|&&(other, _)| other == space)
        {
            self.defer(p, Act::Delegates { count })?;
        }
        // Paid even if no step is left, and then for nothing
        if bonus[bonus::OCEAN] > 0 {
            self.defer(p, Act::Pay { amount: self.board().cost as u16, steel: false, titanium: false, then: Then::BonusOcean })?;
        }
        if ALL_MAPS && bonus[bonus::TEMPERATURE] > 0 {
            self.defer(p, Act::Pay { amount: self.board().cost as u16, steel: false, titanium: false, then: Then::BonusTemperature })?;
        }
        if self.colony_space() == Some(space) {
            self.defer(p, Act::Pay { amount: Board::COLONY_COST as u16, steel: false, titanium: false, then: Then::BonusColony })?;
        }
        Ok(())
    }

    /// One resource that a space gives and the player has chosen. Mining Guild waits for steel and titanium.
    fn gain_any(&mut self, p: P, unit: usize) -> Done {
        self.add_stock(p, unit, 1);
        if matches!(unit, STEEL | TITANIUM) && self.has(p, MINING_GUILD) {
            self.defer(p, Act::Production { unit: STEEL as u8, count: 1, then: Then::Nothing })?;
        }
        Ok(())
    }

    pub fn add_ocean(&mut self, p: P, space: u8, bonuses: bool) -> Done {
        if self.can_add_ocean() {
            self.add_tile(p, space, tile::OCEAN, Card::NONE, bonuses)?;
            self.count_steps(self.cause(p), Parameter::Oceans, 1)?;
        }
        Ok(())
    }

    fn remove_ocean(&mut self, space: u8) {
        let bit: Spaces = 1 << space;
        self.oceans &= !bit;
        self.tiles &= !bit;
        self.tile[space as usize] = tile::NONE;
        self.tile_card[space as usize] = Card::NONE;
        self.owned.iter_mut().for_each(|spaces| *spaces &= !bit);
    }

    pub fn add_greenery(&mut self, p: P, space: u8, bonuses: bool, oxygen: bool) -> Done {
        self.add_tile(p, space, tile::GREENERY, Card::NONE, bonuses)?;
        if self.is_policy(Party::Greens) {
            self.add_stock(p, MONEY, 4);
        }
        if oxygen { self.change_level(Cause::Player(p), Parameter::Oxygen, 1) } else { Ok(()) }
    }

    // Cards

    /// The player pays for a card of the hand and plays it.
    pub(crate) fn pay_and_play(&mut self, p: P, card: Card, payment: &Payment) -> Done {
        self.pay(p, payment)?;
        self.play_card(p, card, Which::Play)
    }

    /// The player plays a card that is paid already, or a prelude. `Which::Again`: one that lies on the table and stays there.
    pub(crate) fn play_card(&mut self, p: P, card: Card, which: Which) -> Done {
        if !crate::cards::is_written(card) {
            return Err(Refused::NotWritten(card));
        }
        let def = self.def(card);
        self.players[p].last_played = card;
        if which == Which::Play {
            self.take(Zone::Hosted, p, card);
            self.on_card[card.0 as usize] = 0;
        }
        if self.floaters_for_heat(p) == 0 {
            self.add_stock(p, HEAT, -(def.reserved_heat as i16));
        }
        self.wake_tiles(def.store);
        if def.behavior.is_some() {
            self.execute(p, Part::of(card, which))?;
        }
        if let Some(play) = code(card).play {
            let question = play(self, p, card)?;
            self.ask_if_any(p, question)?;
        }
        if which == Which::Again {
            return Ok(());
        }
        self.take(if card.is_prelude() { Zone::Preludes } else { Zone::Hand }, p, card);
        if card == LAW_SUIT {
            // It will lie before the one who is sued
            return self.tell_card_played(p, card);
        }
        self.put(Zone::Table, p, card);
        self.now_on_table(p, card)
    }

    /// Counts a card that was just put on the table and tells the others about it.
    pub(crate) fn now_on_table(&mut self, p: P, card: Card) -> Done {
        self.count_card(p, card);
        self.tell_card_played(p, card)
    }

    /// Counts a card that was just put on the table.
    pub(crate) fn count_card(&mut self, p: P, card: Card) {
        let def = self.def(card);
        let player = &mut self.players[p];
        player.played.add(card);
        if def.kind == Kind::Event {
            player.events += 1;
        } else {
            for (count, more) in player.tags.iter_mut().zip(def.tags) {
                *count += more;
            }
        }
    }

    /// The player's own cards react first, then everybody's.
    pub(crate) fn tell_card_played(&mut self, p: P, card: Card) -> Done {
        for listener in self.listeners_in_order(p, &listeners().card_played) {
            if let Some(on_card_played) = code(listener).on_card_played {
                let question = on_card_played(self, p, listener, card)?;
                self.ask_if_any(p, question)?;
            }
        }
        for owner in self.in_order() {
            for listener in self.listeners_in_order(owner, &listeners().card_played_by_any) {
                if let Some(on_card_played) = code(listener).on_card_played_by_any {
                    let question = on_card_played(self, owner, listener, card, p)?;
                    self.ask_if_any(p, question)?;
                }
            }
        }
        Ok(())
    }

    /// A standard project that is paid already.
    pub(crate) fn do_project(&mut self, p: P, project: Project) -> Done {
        for card in self.listeners_in_order(p, &listeners().standard_project) {
            if let Some(on_standard_project) = code(card).on_standard_project {
                on_standard_project(self, p, card, project)?;
            }
        }
        match project {
            Project::PowerPlant => self.add_production(p, ENERGY, 1),
            Project::Asteroid => self.change_level(Cause::Player(p), Parameter::Temperature, 1),
            Project::Aquifer => self.defer(p, Act::Ocean { on: On::OCEAN, bonuses: true, then: Then::Nothing }),
            Project::Colony => self.defer(p, Act::BuildColony { again: false, only: None, then: Then::Nothing }),
            Project::Greenery => self.defer(p, Act::Greenery { on: Place::Greenery, bonuses: true, then: Then::Nothing }),
            Project::City => {
                self.defer(p, Act::City { on: On::Place(Place::City), bonuses: true, then: Then::Nothing })?;
                self.add_production(p, MONEY, 1)
            }
            Project::AirScrapping => self.change_level(Cause::Player(p), Parameter::Venus, 1),
        }
    }

    pub(crate) fn use_action(&mut self, p: P, card: Card) -> Done {
        if self.def(card).action.is_some() {
            self.execute(p, Part::of(card, Which::Action))?;
        }
        if let Some(act) = code(card).act {
            let question = act(self, p, card)?;
            self.ask_if_any(p, question)?;
        }
        self.players[p].used.add(card);
        Ok(())
    }

    /// Carries out declared effects. The game's `execute`.
    pub fn execute(&mut self, p: P, part: Part) -> Done {
        let b = self.behavior(&part)?;
        let card = part.card;
        if part.only_production {
            // Robotic Workforce copies nothing else
            let production = b.production.map_or([0; 6], |units| self.count_units(p, card, &units));
            self.add_production_units(p, &production)?;
            return match b.decrease_any {
                Some((unit, count)) => self.defer(p, Act::Decrease { unit: unit as u8, count, then: Then::Nothing }),
                None => Ok(()),
            };
        }
        if !b.or.is_empty() && !part.paid && !part.removed {
            let question =
                (0..b.or.len()).filter(|&i| self.can_execute(p, card, &b.or[i], None)).fold(Question::options(Reaction::Or(part)), |q, i| q.option(i as u8));
            if let ([only], true) = (question.choices(), b.or_auto) {
                self.execute(p, Part { or: only.tag, ..part })?;
            } else {
                self.ask_later(p, Priority::Default, question)?;
            }
        }
        if let Some(spend) = b.spend
            && !part.paid
        {
            let rest = Part { paid: true, ..part };
            if spend.units[MONEY] > 0 {
                return self
                    .defer(p, Act::Pay { amount: spend.units[MONEY] as u16, steel: spend.steel_too, titanium: spend.titanium_too, then: Then::Rest(rest) });
            }
            for unit in STEEL..HEAT {
                self.add_stock(p, unit, -(spend.units[unit] as i16));
            }
            if spend.units[HEAT] > 0 {
                return self.spend_heat(p, spend.units[HEAT] as i16, Then::Rest(rest));
            }
            self.remove_from_card(p, card, spend.here);
            if let Some(store) = spend.from_any {
                return self.defer(p, Act::RemoveFrom { store, count: 1, least: 1, whose: Whose::Own, then: Then::Rest(rest) });
            }
            if spend.cards > 0 {
                let others = self.cards(Zone::Hand, p).filter(|&other| other != card).collect();
                let count = spend.cards as usize;
                return self.ask_later(p, Priority::Default, Question::cards(others, count, count, Reaction::DiscardCards(Then::Rest(rest))));
            }
        }
        if let Some((store, count, whose)) = b.remove_from_any
            && !part.removed
        {
            let count = self.count_for(p, card, &count, false) as u8;
            return self.defer(p, Act::RemoveFrom { store, count, least: count, whose, then: Then::Rest(Part { removed: true, ..part }) });
        }
        if let Some(production) = &b.production {
            let units = self.count_units(p, card, production);
            self.add_production_units(p, &units)?;
        }
        if let Some(stock) = &b.stock {
            let units = self.count_units(p, card, stock);
            (0..6).for_each(|unit| self.add_stock(p, unit, units[unit]));
        }
        if b.any_resource > 0 {
            let question = (MONEY..=HEAT).fold(Question::options(Reaction::Gain(b.any_resource)), |q, unit| q.option(unit as u8));
            self.ask_later(p, Priority::Default, question)?;
        }
        let player = &mut self.players[p];
        player.steel_value = player.steel_value.saturating_add_signed(b.steel_value);
        player.titanium_value = player.titanium_value.saturating_add_signed(b.titanium_value);
        player.greenery_cost -= b.greenery_discount;
        if let Some(draw) = b.draw {
            let count = self.count_for(p, card, &draw.count, false) as u8;
            if let Some(tag) = draw.tag {
                self.draw_where(count as usize, |g, card| g.def(card).has(tag), |g, card| g.put(Zone::Hand, p, card));
            } else if draw.keep == 0 && !draw.pay {
                self.draw_cards(p, count as usize);
            } else {
                self.defer(p, Act::Draw { count, keep: draw.keep, pay: draw.pay })?;
            }
        }
        if b.temperature > 0 {
            self.change_level(Cause::Player(p), Parameter::Temperature, b.temperature as i8)?;
        }
        if b.oxygen > 0 {
            self.change_level(Cause::Player(p), Parameter::Oxygen, b.oxygen as i8)?;
        }
        if b.venus > 0 {
            self.change_level(Cause::Player(p), Parameter::Venus, b.venus as i8)?;
        }
        if let Some(tr) = &b.tr {
            let steps = self.count_for(p, card, tr, false);
            if steps < 0 {
                self.lower_rating(p, -steps);
            } else {
                self.raise_rating(p, steps)?;
            }
        }
        if b.influence > 0
            && let Some(government) = self.governments.first_mut()
        {
            government.bonus[p] += b.influence;
        }
        if let Some(count) = &b.delegates {
            let count = self.count_for(p, card, count, false) as u8;
            if b.many_parties {
                (0..count).try_for_each(|_| self.defer(p, Act::Delegates { count: 1 }))?;
            } else {
                self.defer(p, Act::Delegates { count })?;
            }
        }
        if let Some(count) = &b.add_here
            && part.which != Which::Again
        {
            let count = self.count_for(p, card, count, false) as u8;
            self.defer(p, Act::AddHere { card, count })?;
        }
        for add in b.add_to_any {
            let count = self.count_for(p, card, &add.count, false) as u8;
            if count > 0 {
                self.defer(p, Act::AddTo { store: add.store, count, min: add.min, robots: add.robots, tag: add.tag.map(|tag| tag as u8) })?;
            }
        }
        if let Some((unit, count)) = b.decrease_any {
            self.defer(p, Act::Decrease { unit: unit as u8, count, then: Then::Nothing })?;
        }
        if b.remove_plants > 0 {
            self.defer(p, Act::RemovePlants { count: b.remove_plants })?;
        }
        if let Some(again) = b.colony {
            self.defer(p, Act::BuildColony { again, only: None, then: Then::Nothing })?;
        }
        if b.fleets + b.trade_offset + b.trade_discount > 0 {
            self.improve_trades(p, b)?;
        }
        for _ in 0..b.oceans {
            if b.ocean_by_first {
                self.defer(self.first as P, Act::OceanFor { owner: p as u8 })?;
                continue;
            }
            self.defer(p, Act::Ocean { on: On::Place(b.ocean_on), bonuses: true, then: Then::Nothing })?;
        }
        if let Some(place) = b.city_at {
            self.add_city_off_mars(p, place)?;
        }
        if let Some(place) = b.city {
            self.defer(p, Act::City { on: On::Place(place), bonuses: true, then: Then::Nothing })?;
        }
        if let Some(on) = b.greenery {
            self.defer(p, Act::Greenery { on, bonuses: true, then: Then::Nothing })?;
        }
        if let Some((tile, place)) = b.tile {
            self.defer(p, Act::Tile { tile, card, on: On::Place(place), then: Then::Nothing })?;
        }
        Ok(())
    }

    // Jobs

    /// Goes on after a job. `reply` holds what it chose.
    pub(crate) fn then(&mut self, p: P, then: Then, reply: &Reply) -> Done {
        match then {
            Then::Nothing => Ok(()),
            Then::Go(step) => {
                let question = self.go(p, step, reply)?;
                self.ask_if_any(p, question)
            }
            Then::Rest(part) => self.execute(p, part),
            Then::Milestone(milestone) => self.claim(p, milestone),
            Then::Keep(drawn, bought) => {
                self.keep(p, &drawn, bought);
                Ok(())
            }
            Then::BonusOcean => self.defer(p, Act::Ocean { on: On::OCEAN, bonuses: true, then: Then::Nothing }),
            Then::BonusTemperature => self.change_level(Cause::Player(p), Parameter::Temperature, 1),
            Then::Rating(steps) => {
                self.gain_rating(p, steps as i16);
                Ok(())
            }
            Then::Policy => self.gain_from_policy(p),
            Then::Tiles(left, step) => self.defer(p, Act::Tiles { left, then: step }),
            Then::BonusColony => self.defer(p, Act::BuildColony { again: false, only: None, then: Then::Nothing }),
            Then::Trade(tile) => self.trade(p, tile),
        }
    }

    fn go(&mut self, p: P, step: Step, reply: &Reply) -> Asks {
        code(step.card).go.ok_or(Refused::Broken("a step of a card without steps"))?(self, p, step, reply)
    }

    fn claim(&mut self, p: P, milestone: u8) -> Done {
        self.milestones[self.milestones_count as usize] = (milestone, p as u8);
        self.milestones_count += 1;
        Ok(())
    }

    /// Cards with a bit in `chosen` go into the hand, the others are discarded.
    fn keep(&mut self, p: P, drawn: &Drawn, chosen: u8) {
        for (i, card) in drawn.iter().enumerate() {
            if chosen >> i & 1 == 1 {
                self.put(Zone::Hand, p, card);
            } else {
                self.discard(card);
            }
        }
    }

    /// Up to which number of `drawn` cards the player can keep, and from which on they have to.
    pub(crate) fn choose(&self, p: P, drawn: Drawn, keep: u8, pay: bool, reaction: Reaction) -> Question {
        let mut most = if keep == 0 { drawn.len() } else { keep as usize } as i16;
        if pay {
            most = most.min(self.spendable_money(p) / self.card_price(p));
        }
        Question::cards(drawn.iter().collect(), if pay { 0 } else { keep as usize }, most as usize, reaction)
    }

    /// Does a job. Returns what it has to ask first.
    pub(crate) fn run(&mut self, p: P, act: Act) -> Asks {
        match act {
            Act::Ask(place) => return Ok(Some(self.drop_question(place))),
            Act::Go(step) => return self.go(p, step, &Reply::NONE),
            Act::Pay { amount, steel, titanium, then } => {
                let stock = &self.players[p].stock;
                let choice = self.players[p].heat_is_money && self.available_heat(p) > 0 || steel && stock[STEEL] > 0 || titanium && stock[TITANIUM] > 0;
                if amount > 0 && choice {
                    return Ok(Some(Question { ask: Ask::Pay, most: amount, steel, titanium, reaction: Reaction::Pay(then), ..Question::NONE }));
                }
                if stock[MONEY] < amount as i16 {
                    return Err(Refused::NoMoney);
                }
                self.add_stock(p, MONEY, -(amount as i16));
                self.then(p, then, &Reply::NONE)?;
            }
            Act::Ocean { on, bonuses, then } => {
                if self.can_add_ocean() {
                    let spaces = if on == On::OCEAN { self.board().ocean & self.unclaimed(p) } else { self.spaces_on(p, on) };
                    return Question::space(spaces, Reaction::Ocean(bonuses, then)).map(Some);
                }
                self.then(p, then, &Reply::NONE)?;
            }
            Act::OceanFor { owner } => {
                if self.can_add_ocean() {
                    return ocean_for(self, p, owner as P).map(Some);
                }
            }
            Act::City { on, bonuses, then } => match self.spaces_on(p, on) {
                0 => self.then(p, then, &Reply::NONE)?,
                spaces => return Question::space(spaces, Reaction::City(bonuses, then)).map(Some),
            },
            Act::Greenery { on, bonuses, then } => match self.spaces_for_greenery(p, on) {
                0 => self.then(p, then, &Reply::NONE)?,
                spaces => return Question::space(spaces, Reaction::Greenery(bonuses, then)).map(Some),
            },
            Act::Tile { tile, card, on, then } => return Question::space(self.spaces_on(p, on), Reaction::Tile(tile, card, then)).map(Some),
            Act::Tiles { left, then } => match left.count_ones() {
                0 => return self.go(p, then, &Reply::NONE),
                1 => self.place_any(p, left, left, then)?,
                _ => return Ok(Some(bits(left).fold(Question::options(Reaction::Tiles(left, then)), |q, bit| q.option(1 << bit)))),
            },
            Act::AddTo { store, count, min, robots, tag } => {
                let cards = self.cards_for(p, store, min, robots, tag.map(|tag| tag as usize));
                match cards.len() {
                    _ if count == 0 => {}
                    0 => {}
                    1 => cards.iter().try_for_each(|card| self.add_to_card(p, card, count))?,
                    _ => return Ok(Some(Question::cards(cards, 1, 1, Reaction::AddTo(count)))),
                }
            }
            Act::AddHere { card, count } => {
                if self.def(card).store.is_some() {
                    self.add_to_card(p, card, count)?;
                }
            }
            Act::Decrease { unit, count, then } => {
                let players = self.who_can_lose_production(unit as usize, count);
                if players == 0 {
                    self.then(p, then, &Reply::NONE)?;
                } else if players.is_power_of_two() && players != 1 << p {
                    self.decrease(p, players.trailing_zeros() as P, unit, count, then)?;
                } else {
                    return Ok(Some(Question::player(players, Reaction::Decrease(unit, count, then))));
                }
            }
            Act::RemovePlants { count } => {
                let mut question = Question::options(Reaction::RemovePlants(count));
                for other in self.others(p) {
                    if self.players[other].stock[PLANTS] > 0 && !self.is_protected(other, PLANTS) {
                        question = question.option(other as u8);
                    }
                }
                if question.choices_count == 0 {
                    return Ok(None);
                }
                question = question.option(u8::MAX);
                if self.players[p].stock[PLANTS] > 0 {
                    question = question.option(p as u8);
                }
                return Ok(Some(question));
            }
            Act::RemoveFrom { store, count, least, whose, then } => {
                let mut cards = CardSet::EMPTY;
                let mut found = 0;
                for (_, card) in self.cards_to_take_from(p, store, whose, least as i16) {
                    cards.add(card);
                    found += 1;
                }
                match (found, cards.first()) {
                    (1, Some(card)) => self.remove_from(p, card, store, count, whose, then)?,
                    // Without a card the rest of declared effects is lost
                    (0, _) | (_, None) => {
                        if let Then::Go(_) = then {
                            self.then(p, then, &Reply::NONE)?
                        }
                    }
                    _ => return Ok(Some(Question::cards(cards, 1, 1, Reaction::RemoveFrom(store, count, whose, then)))),
                }
            }
            Act::Production { unit, count, then } => {
                if count != 0 {
                    self.add_production(p, unit as usize, count as i16)?;
                }
                self.then(p, then, &Reply::NONE)?;
            }
            Act::AnyStock => return Ok(Some((MONEY..=HEAT).fold(Question::options(Reaction::AnyStock), |q, unit| q.option(unit as u8)))),
            Act::Stock { unit, count } => self.add_stock(p, unit as usize, count as i16),
            Act::Draw { count, keep, pay } => {
                if count as usize > Drawn::MOST {
                    return Err(Refused::Full);
                }
                let mut drawn = Drawn::EMPTY;
                let mut result = Ok(());
                self.draw_where(count as usize, |_, _| true, |_, card| result = drawn.push(card));
                result?;
                self.defer(p, Act::Choose { drawn, keep, pay })?;
            }
            Act::Choose { drawn, keep, pay } => return Ok(Some(self.choose(p, drawn, keep, pay, Reaction::Choose(drawn, pay)))),
            Act::DrawMany { count } => {
                self.draw_where(count as usize, |_, _| true, |g, card| g.put(Zone::Drawn, p, card));
                self.defer(p, Act::ChooseOne)?;
            }
            Act::ChooseOne => return Ok(Some(Question::cards(self.cards(Zone::Drawn, p).collect(), 1, 1, Reaction::ChooseOne))),
            Act::DiscardCards { count, then } => {
                if self.len(Zone::Hand, p) > count as usize {
                    return Ok(Some(Question::cards(self.cards(Zone::Hand, p).collect(), count as usize, count as usize, Reaction::DiscardCards(then))));
                }
                self.discard_from_hand(p, |_| true);
                self.then(p, then, &Reply::NONE)?;
            }
            Act::DrawAll { count } => self.draw_cards(p, count as usize),
            Act::DrawAndDiscard => {
                self.draw_cards(p, 1);
                self.later(p, Priority::Superpower, Act::DiscardCards { count: 1, then: Then::Nothing })?;
            }
            Act::BuildColony { again, only, then } => match self.tiles_for_colony(p, again, only) {
                0 => {}
                tiles => return Ok(Some(Question::colony(tiles, Reaction::BuildColony(then)))),
            },
            Act::OwnBonus { tile } => {
                let bonus = self.tile_mut(tile)?.printed().owner;
                self.gain(p, bonus)?;
            }
            Act::RaiseMarker { tile, steps } => return Ok(Some(Game::ask_to_raise(steps, tile))),
            Act::OwnersBonus { .. } => return Err(Refused::Broken("bonuses of owners outside the course of the game")),
            Act::LowerMarker { tile } => self.lower_marker(tile)?,
            Act::Fizzled(card) => self.remove_prelude(p, card)?,
            Act::Rating { steps } => self.raise_rating(p, steps as i16)?,
            Act::Delegates { count } => return Ok(self.ask_party(p, count)),
            Act::RemoveOcean => return Ok(if self.oceans == 0 { None } else { Some(Question::space(self.oceans, Reaction::RemoveOcean)?) }),
            Act::LoseFloaters => return Ok(self.lose_floaters(p)),
            Act::Split { count } => return Ok(Some(Question { ask: Ask::Resources, most: count as u16, reaction: Reaction::Split, ..Question::NONE })),
            Act::Phase(phase) => self.phase = phase,
        }
        Ok(None)
    }

    fn spaces_on(&self, p: P, on: On) -> Spaces {
        match on {
            On::Place(place) => self.spaces_for(p, place, None),
            On::These(words) => words.iter().rev().fold(0, |sum: Spaces, &word| sum << 32 | word as Spaces),
            On::Own(card) => code(card).spaces.map_or(0, |spaces| spaces(self, p, card)),
        }
    }

    fn place_any(&mut self, p: P, left: u8, tile: u8, step: Step) -> Done {
        let then = Then::Tiles(left & !tile, step);
        self.defer(
            p,
            match tile {
                any_order::OCEAN => Act::Ocean { on: On::OCEAN, bonuses: false, then },
                any_order::CITY => Act::City { on: On::Place(Place::City), bonuses: false, then },
                _ => Act::Greenery { on: Place::Greenery, bonuses: false, then },
            },
        )
    }

    fn decrease(&mut self, p: P, victim: P, unit: u8, count: u8, then: Then) -> Done {
        if self.can_lose_production(victim, unit as usize, 1) {
            self.note_attack(p, victim);
        }
        self.add_production(victim, unit as usize, -(count as i16))?;
        self.then(p, then, &Reply { player: victim as u8, ..Reply::NONE })
    }

    fn remove_from(&mut self, p: P, card: Card, store: Store, count: u8, whose: Whose, then: Then) -> Done {
        let owner = self.cards_to_take_from(p, store, whose, 1).find(|&(_, other)| other == card).map(|(owner, _)| owner).ok_or(Refused::NotAllowed)?;
        self.take_from_card(p, owner, card, count);
        self.then(p, then, &Reply { card, player: owner as u8, ..Reply::NONE })
    }

    /// `by` takes resources from a card of `owner`.
    pub fn take_from_card(&mut self, by: P, owner: P, card: Card, count: u8) {
        if self.stored(owner, card) > 0 && count > 0 {
            self.remove_from_card(owner, card, count);
            self.note_attack(by, owner);
        }
    }

    /// Discards the cards that fit, in the order of the hand.
    pub fn discard_from_hand(&mut self, p: P, fits: impl Fn(Card) -> bool) {
        let mut at = self.cards(Zone::Hand, p).next();
        while let Some(card) = at {
            at = self.cards(Zone::Hand, p).skip_while(|&other| other != card).nth(1);
            if fits(card) {
                self.take(Zone::Hand, p, card);
                self.discard(card);
            }
        }
    }

    /// Does what the answer to `question` asks for. The answer was checked.
    pub(crate) fn react(&mut self, p: P, question: &Question, reply: &Reply, payment: &Payment) -> Done {
        match question.reaction {
            Reaction::Go(step) => {
                if question.ask == Ask::Options && *payment != Payment::default() {
                    self.pay(p, payment)?;
                }
                let next = self.go(p, step, reply)?;
                self.ask_if_any(p, next)
            }
            Reaction::Or(part) => self.execute(p, Part { or: reply.tag, ..part }),
            Reaction::Gain(count) => {
                self.add_stock(p, reply.tag as usize, count as i16);
                Ok(())
            }
            Reaction::Pay(then) => {
                self.pay(p, payment)?;
                self.then(p, then, &Reply::NONE)
            }
            Reaction::Ocean(bonuses, then) => {
                self.add_ocean(p, reply.space, bonuses)?;
                self.then(p, then, reply)
            }
            Reaction::OceanFor(owner) => self.add_ocean(owner as P, reply.space, true),
            Reaction::City(bonuses, then) => {
                self.add_tile(p, reply.space, tile::CITY, Card::NONE, bonuses)?;
                self.then(p, then, reply)
            }
            Reaction::Greenery(bonuses, then) => {
                self.add_greenery(p, reply.space, bonuses, true)?;
                self.then(p, then, reply)
            }
            Reaction::Tile(tile, card, then) => {
                self.add_tile(p, reply.space, tile, card, true)?;
                self.then(p, then, reply)
            }
            Reaction::AnyStock => self.gain_any(p, reply.tag as usize),
            Reaction::Tiles(left, step) => self.place_any(p, left, reply.tag, step),
            Reaction::AddTo(count) => self.add_to_card(p, reply.card, count),
            Reaction::RemovePlants(count) => {
                if reply.tag != u8::MAX {
                    self.attack(p, reply.tag as P, PLANTS, count as i16, false);
                }
                Ok(())
            }
            Reaction::Decrease(unit, count, then) => self.decrease(p, reply.player as P, unit, count, then),
            Reaction::RemoveFrom(store, count, whose, then) => self.remove_from(p, reply.card, store, count, whose, then),
            Reaction::Choose(drawn, pay) => self.chosen(p, drawn, pay, &reply.cards),
            Reaction::ChooseOne => {
                let mut at = self.cards(Zone::Drawn, p).next();
                while let Some(card) = at {
                    self.take(Zone::Drawn, p, card);
                    if reply.cards.has(card) {
                        self.put(Zone::Hand, p, card);
                    } else {
                        self.discard(card);
                    }
                    at = self.cards(Zone::Drawn, p).next();
                }
                Ok(())
            }
            Reaction::Research(drawn) => {
                self.chosen(p, drawn, true, &reply.cards)?;
                self.finish_research(p)
            }
            Reaction::DiscardCards(then) => {
                self.discard_from_hand(p, |card| reply.cards.has(card));
                self.then(p, then, reply)
            }
            Reaction::SpendHeat(then) => {
                self.add_stock(p, HEAT, -(reply.amount as i16));
                self.remove_from_card(p, STORMCRAFT_INCORPORATED, reply.tag);
                self.then(p, then, reply)
            }
            Reaction::BuildColony(then) => {
                self.build_colony(p, reply.space)?;
                self.then(p, then, reply)
            }
            Reaction::RaiseMarker(tile) => self.raise_marker(p, tile, reply.tag),
            Reaction::Play => self.pay_and_play(p, reply.card, payment),
            Reaction::Project(then) => {
                self.pay(p, payment)?;
                self.do_project(p, self.setup.projects()[reply.tag as usize].0)?;
                self.then(p, then, reply)
            }
            Reaction::Prelude(drawn, again) => self.chose_prelude(p, &drawn, reply.card, again),
            Reaction::Merge(drawn) => self.merge(p, &drawn, reply.card),
            Reaction::WorldGovernment => self.act_as_world_government(p, reply),
            Reaction::Delegates(count) => (0..count).try_for_each(|_| self.send_delegate(p as u8, Party::ALL[reply.tag as usize])),
            Reaction::RemoveOcean => {
                self.remove_ocean(reply.space);
                Ok(())
            }
            Reaction::LoseFloaters => {
                self.lose_to_rain(p, (reply.tag == 1).then_some(reply.card));
                Ok(())
            }
            Reaction::Split => {
                (0..6).for_each(|unit| self.add_stock(p, unit, reply.units[unit] as i16));
                Ok(())
            }
        }
    }

    fn chosen(&mut self, p: P, drawn: Drawn, pay: bool, cards: &CardSet) -> Done {
        let chosen: u8 = drawn.iter().enumerate().filter(|&(_, card)| cards.has(card)).fold(0, |sum, (i, _)| sum | 1 << i);
        if pay && chosen != 0 {
            let amount = chosen.count_ones() as u16 * self.card_price(p) as u16;
            return self.defer(p, Act::Pay { amount, steel: false, titanium: false, then: Then::Keep(drawn, chosen) });
        }
        self.keep(p, &drawn, chosen);
        Ok(())
    }
}
