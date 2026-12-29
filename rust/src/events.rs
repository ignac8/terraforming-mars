//! What the global events of Turmoil do. Their names and delegates are in `data::EVENTS`.

use crate::cards::{Sort, listeners};
use crate::data::event::*;
use crate::def::*;
use crate::jobs::*;
use crate::rules::{Tags, around};
use crate::state::*;

/// The most of something that an event counts for a player, before their influence.
const MOST: i16 = 5;
/// Different tags and influence together that Diversity asks for.
const DIVERSE: i16 = 9;
/// What Corrosive Rain takes from a card, and in M€.
const RAIN_FLOATERS: u8 = 2;
pub(crate) const RAIN_MONEY: i16 = 10;

/// What an event does with each player, one after the other in the order of the generation.
#[derive(Clone, Copy)]
enum Effect {
    /// So many of a resource for each of what is counted, at most `MOST`, and for each influence.
    Gain(usize, i16, fn(&Game, P) -> i16),
    /// The same lost, and influence makes it less.
    Lose(usize, i16, fn(&Game, P) -> i16),
    /// Anything else, with the influence of the player.
    Each(fn(&mut Game, P, i16) -> Done),
}

fn effect(event: Event) -> Result<Effect, Refused> {
    use Effect::*;
    Ok(match event {
        ASTEROID_MINING => Gain(TITANIUM, 1, |g, p| tags(g, p, tag::JOVIAN)),
        GENEROUS_FUNDING => Gain(MONEY, 2, |g, p| ((g.players[p].rating - 15).div_euclid(5)).max(0)),
        SUCCESSFUL_ORGANISMS => Gain(PLANTS, 1, |g, p| g.players[p].production[PLANTS]),
        PRODUCTIVITY => Gain(STEEL, 1, |g, p| g.players[p].production[STEEL]),
        HOMEWORLD_SUPPORT => Gain(MONEY, 2, |g, p| tags(g, p, tag::EARTH)),
        INTERPLANETARY_TRADE => Gain(MONEY, 2, |g, p| tags(g, p, tag::SPACE)),
        CELEBRITY_LEADERS => Gain(MONEY, 2, |g, p| g.events(p)),
        SPIN_OFF_PRODUCTS => Gain(MONEY, 2, |g, p| tags(g, p, tag::SCIENCE)),
        STRONG_SOCIETY => Gain(MONEY, 2, cities),
        VENUS_INFRASTRUCTURE => Gain(MONEY, 2, |g, p| tags(g, p, tag::VENUS)),
        MINERS_ON_STRIKE => Lose(TITANIUM, 1, |g, p| tags(g, p, tag::JOVIAN)),
        MUD_SLIDES => Lose(MONEY, 4, |g, p| (g.owned[p] & g.tiles & around(g.board(), g.oceans)).count_ones() as i16),
        RIOTS => Lose(MONEY, 4, cities),
        PANDEMIC => Lose(MONEY, 3, |g, p| tags(g, p, tag::BUILDING)),
        SOLARNET_SHUTDOWN => Lose(MONEY, 3, |g, p| g.count_played(p, &g.sorts()[Sort::Active])),
        SOLAR_FLARE => Lose(MONEY, 3, |g, p| tags(g, p, tag::SPACE)),
        MICROGRAVITY_HEALTH_PROBLEMS => Lose(MONEY, 3, |g, p| g.count_colonies(Some(p))),
        SPONSORED_PROJECTS => Each(|g, p, influence| {
            g.draw_cards(p, influence as usize);
            for card in g.listeners_in_order(p, &listeners().store) {
                if g.stored(p, card) > 0 {
                    g.add_to_card(p, card, 1)?;
                }
            }
            Ok(())
        }),
        VOLCANIC_ERUPTIONS => Each(|g, p, influence| g.add_production(p, HEAT, influence)),
        DIVERSITY => Each(|g, p, influence| {
            let different = tag::kinds().filter(|&tag| g.players[p].tags[tag] > 0).count() as i16;
            if different + influence >= DIVERSE {
                g.add_stock(p, MONEY, 10);
            }
            Ok(())
        }),
        IMPROVED_ENERGY_TEMPLATES => Each(|g, p, influence| g.add_production(p, ENERGY, (tags(g, p, tag::POWER) + influence) / 2)),
        AQUIFER_RELEASED_BY_PUBLIC_COUNCIL => Each(|g, p, influence| {
            g.add_stock(p, PLANTS, influence);
            g.add_stock(p, STEEL, influence);
            Ok(())
        }),
        SCIENTIFIC_COMMUNITY => Each(|g, p, influence| {
            g.add_stock(p, MONEY, g.len(Zone::Hand, p) as i16 + influence);
            Ok(())
        }),
        GLOBAL_DUST_STORM => Each(|g, p, influence| {
            g.add_stock(p, MONEY, -2 * lost(tags(g, p, tag::BUILDING), influence));
            g.add_stock(p, HEAT, -g.players[p].stock[HEAT].max(0));
            Ok(())
        }),
        ECO_SABOTAGE => Each(|g, p, influence| {
            g.add_stock(p, PLANTS, -(g.players[p].stock[PLANTS] - 3 - influence).max(0));
            Ok(())
        }),
        SABOTAGE => Each(|g, p, influence| {
            for unit in [STEEL, ENERGY] {
                g.add_production(p, unit, -g.players[p].production[unit].min(1))?;
            }
            g.add_stock(p, STEEL, influence);
            Ok(())
        }),
        SNOW_COVER => Each(|g, p, influence| {
            g.draw_cards(p, influence as usize);
            Ok(())
        }),
        WAR_ON_EARTH => Each(|g, p, influence| {
            g.players[p].rating -= (4 - influence).max(0);
            Ok(())
        }),
        PARADIGM_BREAKDOWN => Each(|g, p, influence| {
            g.add_stock(p, MONEY, 2 * influence);
            g.discard_for_event(p)
        }),
        RED_INFLUENCE => Each(|g, p, influence| {
            g.add_production(p, MONEY, influence)?;
            g.add_stock(p, MONEY, -3 * (g.players[p].rating - 10).div_euclid(5).clamp(0, MOST));
            Ok(())
        }),
        JOVIAN_TAX_RIGHTS => Each(|g, p, influence| {
            g.add_stock(p, TITANIUM, influence);
            g.add_production(p, MONEY, g.count_colonies(Some(p)))
        }),
        CLOUD_SOCIETIES => Each(|g, p, _| {
            for card in g.listeners_in_order(p, &listeners().store) {
                if g.def(card).store == Some(Store::Floater) {
                    g.add_to_card(p, card, 1)?;
                }
            }
            g.add_floaters_for_event(p)
        }),
        CORROSIVE_RAIN => Each(|g, p, influence| {
            g.draw_cards(p, influence as usize);
            g.defer(p, Act::LoseFloaters)
        }),
        // Their effects come before those for each player, see `resolve_event`
        ELECTION | REVOLUTION | DRY_DESERTS => Each(|_, _, _| Ok(())),
        _ => return Err(Refused::Broken("an event that these rules don't know")),
    })
}

fn tags(g: &Game, p: P, tag: usize) -> i16 {
    g.tag_count(p, tag, Tags::Raw)
}

fn cities(g: &Game, p: P) -> i16 {
    (g.owned[p] & g.cities).count_ones() as i16 + g.cities_off_mars(Some(p))
}

/// For how many of what is counted the player loses something.
fn lost(counted: i16, influence: i16) -> i16 {
    (counted.min(MOST) - influence).max(0)
}

impl Game {
    /// The event takes place. Without one nothing happens.
    pub(crate) fn resolve_event(&mut self, event: Event) -> Done {
        if event == Event::NONE {
            return Ok(());
        }
        let first = self.first as P;
        match event {
            VOLCANIC_ERUPTIONS => self.change_level(self.cause(first), Parameter::Temperature, 2)?,
            SNOW_COVER => self.change_level(self.cause(first), Parameter::Temperature, -2)?,
            AQUIFER_RELEASED_BY_PUBLIC_COUNCIL => self.defer(first, Act::Ocean { on: On::OCEAN, bonuses: true, then: Then::Nothing })?,
            ELECTION => self.rank(2, |g, p| tags(g, p, tag::BUILDING) + cities(g, p) + g.influence(p))?,
            REVOLUTION => self.rank(-2, |g, p| tags(g, p, tag::EARTH) + g.influence(p))?,
            DRY_DESERTS => self.dry_deserts()?,
            _ => {}
        }
        let effect = effect(event)?;
        for p in self.in_order() {
            let influence = self.influence(p);
            match effect {
                Effect::Gain(unit, each, count) => self.add_stock(p, unit, each * (count(self, p).min(MOST) + influence)),
                Effect::Lose(unit, each, count) => self.add_stock(p, unit, -each * lost(count(self, p), influence)),
                Effect::Each(resolve) => resolve(self, p, influence)?,
            }
        }
        Ok(())
    }

    /// Changes the rating of who has the highest score by `best`, and of the second by half of it. After several first ones nobody is second.
    ///
    /// Without a score above 0 nobody loses anything.
    fn rank(&mut self, best: i16, score: fn(&Game, P) -> i16) -> Done {
        let mut scores = [0; PLAYERS];
        self.seats().for_each(|p| scores[p] = score(self, p));
        for p in self.seats() {
            let better = self.others(p).filter(|&other| scores[other] > scores[p]).count();
            let change = match better {
                0 => best,
                1 => best / 2,
                _ => 0,
            };
            if best > 0 && change > 0 {
                self.raise_rating(p, change)?;
            } else if scores[p] > 0 {
                self.players[p].rating += change;
            }
        }
        Ok(())
    }

    // Questions of events. `told.rs` asks them again from the state alone, so what waits behind each has to follow from it too.

    /// The first player removes an ocean, unless there is none or all are placed. Then everybody gains resources for their influence.
    fn dry_deserts(&mut self) -> Done {
        if self.oceans != 0 && self.can_add_ocean() {
            self.defer(self.first as P, Act::RemoveOcean)?;
        }
        self.in_order().try_for_each(|p| self.split_for_event(p))
    }

    fn split_for_event(&mut self, p: P) -> Done {
        match self.influence(p) {
            0 => Ok(()),
            count => self.defer(p, Act::Split { count: count as u8 }),
        }
    }

    fn discard_for_event(&mut self, p: P) -> Done {
        match self.len(Zone::Hand, p).min(2) as u8 {
            0 => Ok(()),
            count => self.defer(p, Act::DiscardCards { count, then: Then::Nothing }),
        }
    }

    fn add_floaters_for_event(&mut self, p: P) -> Done {
        match self.influence(p) {
            0 => Ok(()),
            count => self.defer(p, Act::AddTo { store: Some(Store::Floater), count: count as u8, min: 0, robots: false, tag: None }),
        }
    }

    /// Two floaters of a card or M€. Without such a card the M€ are lost at once.
    pub(crate) fn lose_floaters(&mut self, p: P) -> Option<Question> {
        let cards = self.cards_to_add(p, Some(Store::Floater), RAIN_FLOATERS);
        if cards.is_empty() {
            self.lose_to_rain(p, None);
            return None;
        }
        Some(Question { cards, ..Question::options(Reaction::LoseFloaters) }.option(0).option_with(1, Pick::Card))
    }

    /// With a card its floaters are lost, and otherwise the M€.
    pub(crate) fn lose_to_rain(&mut self, p: P, card: Option<Card>) {
        match card {
            Some(card) => self.remove_from_card(p, card, RAIN_FLOATERS),
            None => self.add_stock(p, MONEY, -RAIN_MONEY),
        }
    }

    /// The jobs that wait while the current event asks this player, with their own question first. `kind`: the first word of the question.
    pub(crate) fn wait_for_event(&mut self, p: P, kind: &str) -> Done {
        let event = self.turmoil().map_or(Event::NONE, |government| government.current);
        let from = |g: &Game| g.in_order().skip_while(|&other| other != p).collect::<Vec<P>>();
        match (event, kind) {
            (DRY_DESERTS, "space") => self.dry_deserts(),
            (DRY_DESERTS, "resources") => from(self).into_iter().try_for_each(|other| self.split_for_event(other)),
            (PARADIGM_BREAKDOWN, "cards") => from(self).into_iter().try_for_each(|other| self.discard_for_event(other)),
            (CLOUD_SOCIETIES, "cards") => from(self).into_iter().try_for_each(|other| self.add_floaters_for_event(other)),
            (CORROSIVE_RAIN, _) => from(self).into_iter().try_for_each(|other| self.defer(other, Act::LoseFloaters)),
            (VOLCANIC_ERUPTIONS | AQUIFER_RELEASED_BY_PUBLIC_COUNCIL, "space") => {
                self.defer(p, Act::Ocean { on: On::OCEAN, bonuses: true, then: Then::Nothing })
            }
            _ => Err(Refused::Broken("a question that no event asks")),
        }
    }
}
