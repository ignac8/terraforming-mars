//! All numbers that were learned from games: nothing here follows from the rules.
//!
//! Only a formula gives them a meaning, so another formula needs other numbers.
#![cfg_attr(rustfmt, rustfmt_skip)]

use super::by_map::BY_MAP;
use super::pace::PLAYS;
use crate::data::{CORPORATIONS, PROJECTS, TOURNAMENT_CORPORATIONS};
use crate::sizes::{NUMBERS, count};
use crate::def::Card;
use crate::rng::Rng;
use crate::state::Setup;

/// Prices and habits. Amounts are in M€ of the moment unless it says otherwise.
#[derive(Clone, Debug)]
pub struct Weights {
    // Time
    /// Generations added to the usual number that is left.
    pub length: f64,
    /// M€ next generation against M€ now.
    pub discount: f64,
    /// How likely others end the time of a card that is at its last step.
    pub closing: f64,
    /// What it is worth to who is ahead that a step brings the end closer, as a part of a point for each 100% more chance that it comes now.
    pub hurry: f64,
    // Points and resources
    /// M€ that a card gives at once.
    pub cash: f64,
    /// A point at the end.
    pub vp_end: f64,
    /// A point counts this much less per generation that it is away.
    pub vp_fade: f64,
    /// Production against the sum of what it makes, which counts later generations less.
    pub prod_mc: f64,
    /// Other things that a card gives at once.
    pub goods: f64,
    /// A tile of a card, besides its place: nobody else can build there.
    pub own_tile: f64,
    /// Part of the face value.
    pub steel: f64,
    /// Part of the face value.
    pub titanium: f64,
    /// The part of its price that steel or titanium loses that no card can use.
    pub idle_metal: f64,
    /// Part of an eighth of a greenery.
    pub plant: f64,
    /// Part of an eighth of a step of temperature.
    pub heat: f64,
    /// Production of energy above that of heat, per generation.
    pub energy_extra: f64,
    /// Giving up energy production, times its price.
    pub energy_loss: f64,
    /// A drawn card early.
    pub card: f64,
    /// Generations left at which a drawn card is worth half of that.
    pub card_half: f64,
    /// How much less it is with ten cards in hand.
    pub hand_full: f64,
    /// Each card seen and not kept.
    pub keep_bonus: f64,
    /// What others lose.
    pub hurt: f64,
    /// Above 0: whom to hit is who will probably have most points: those of now, and one for each so many M€ that still come in. 0: who makes most.
    pub lead: f64,
    /// How much more that adds to the worth of an attack.
    pub lead_more: f64,
    /// Above 0: cards that take plants look only at opponents who can lose them.
    pub see_shield: f64,
    /// Above 0: the player never counts own plants that a card would take as if an opponent lost them.
    pub spare_own: f64,
    /// What protection from the attacks of others counts against the losses that can be expected.
    pub guard: f64,
    /// An M€ left when the game is over for sure.
    pub money_last: f64,
    // Board
    /// Points a free place next to a city brings, with time.
    pub adjacency: f64,
    /// Points a greenery brings by its cities, before the place is known.
    pub greenery_adj: f64,
    /// The place of an ocean.
    pub ocean_spot: f64,
    /// M€ that a tile next to an ocean brings besides the 2 of the rules.
    pub ocean_pays: f64,
    /// Part of the points of a milestone.
    pub milestone: f64,
    /// More: only the last steps to a milestone count.
    pub milestone_curve: f64,
    /// Part of the points of an award that could be funded now.
    pub award_weight: f64,
    /// How uncertain a lead is, per generation left.
    pub award_edge: f64,
    /// How uncertain a lead is in any case.
    pub award_margin: f64,
    /// How much an award that isn't funded yet counts, when all three can still come.
    pub award_hope: f64,
    /// How much getting ahead in a funded award counts.
    pub award_push: f64,
    /// How much the production of standard projects counts for milestones and awards.
    pub project_goals: f64,
    /// How much resources on own cards count for awards.
    pub stored_goal: f64,
    /// How much steel, titanium, energy and heat that come or go now count for awards.
    pub stock_goal: f64,
    /// Above 0: the deed that reaches a milestone goes first if another player may claim it before the next turn. 1: only for the last step, and if
    /// that player has reached it. 2: also for deeds of several steps, and if that player could do the same with what lies open.
    pub finish: f64,
    /// What a card with points that grow gets from animals and microbes that cards in the hand can add to it, as a part of their worth.
    pub grow_fed: f64,
    /// How much the fraction of a point counts that such a card loses at the end on average.
    pub grow_whole: f64,
    /// What cards in play pay for the own cities and greeneries.
    pub tile_pays: f64,
    // Actions of cards
    /// The part of the generations in which an action is used.
    pub action_use: f64,
    /// The same for actions that draw cards.
    pub draw_use: f64,
    /// The same for actions that collect points.
    pub animal_use: f64,
    // Tags in play make later cards playable
    /// A tag.
    pub tag_science: f64,
    /// A tag.
    pub tag_jovian: f64,
    /// A tag.
    pub tag_earth: f64,
    /// A tag.
    pub tag_plant: f64,
    /// A tag.
    pub tag_microbe: f64,
    /// A tag.
    pub tag_other: f64,
    /// A tag.
    pub tag_power: f64,
    // Cards that wait
    /// Above 0: the wait counts all cards that make requirements easier, not only a corporation.
    pub see_easier: f64,
    /// Generations that a card waits for each generation of income that it costs.
    pub saving: f64,
    /// How long missing tags take against the usual time: who needs them looks for them.
    pub tag_wait: f64,
    /// Chance per missing tag that it comes.
    pub tag_trust: f64,
    /// Chance per generation of waiting that the card is still played.
    pub wait_trust: f64,
    /// Whether a card that will be worth more later is kept until then.
    pub wait: f64,
    /// How much the own plants say about the greeneries to come, against what is usual.
    pub own_plants: f64,
    /// How much of a kind in the hand counts for what the player will play of it.
    pub handful: f64,
    /// Energy production that lets actions of cards in play be used.
    pub hungry: f64,
    /// Part of a card in hand that a missing tag or energy production is worth.
    pub enable: f64,
    // What effects don't say
    /// How much `Mind::taste` counts.
    pub taste: f64,
    /// How much `Mind::corps` counts.
    pub corp: f64,
    /// How much `Mind::draft` counts.
    pub draft: f64,
    // Buying
    /// What an M€ of the price of a card counts: more than 1 as money always has another good use.
    pub dear_buy: f64,
    /// M€ that a card has to be better by.
    pub buy_margin: f64,
    /// More per playable card already in hand.
    pub buy_hand: f64,
    /// Less per M€ above 25.
    pub buy_rich: f64,
    /// Less per generation left: there is time to find a use for a card.
    pub buy_early: f64,
    /// Money kept back.
    pub buy_reserve: f64,
    /// More if the cards in hand already cost more than the money of three generations, per 10 M€ of price.
    pub buy_pressure: f64,
    /// Part of the price of a steel or titanium card that the player's metal is expected to save.
    pub metal_fit: f64,
    // Choosing an action
    /// Above 0: actions that cost up to 4 M€ compete with cards too, instead of going first like free ones.
    pub rate_cheap: f64,
    /// What an M€ of the bill counts.
    pub dear_play: f64,
    /// What is left after the bill.
    pub net: f64,
    /// What waiting for a generation would lose.
    pub urgent: f64,
    /// Power of the price in the divisor.
    pub density: f64,
    /// Added to the price there.
    pub density_base: f64,
    /// An action has to be better than this.
    pub pass_at: f64,
    /// M€ that a standard project has to be better by.
    pub project_shy: f64,
    // What the player already does
    /// How much the own tags say about those to come.
    pub lean_tag: f64,
    /// How much having few of a tag counts there.
    pub lean_low: f64,
    /// The pull along the directions of `plan.rs`.
    pub plan: f64,
    // What a pick leaves to others
    /// How much it counts when cards are drafted before the game.
    pub first_deny: f64,
    /// To the next player.
    pub deny: f64,
    /// To the one after.
    pub deny_other: f64,
}

/// The numbers for all maps, for each `kind_of` game.
static FOR_ALL_MAPS: [Mind; 5] = [
    Mind { weights: DUEL, draft: DUEL_DRAFT, ..MIND },
    // `DUEL` was learned with printed cards and loses with all the changed ones
    Mind { weights: DUEL_CHANGED, draft: DUEL_DRAFT, ..MIND },
    MIND,
    Mind { weights: FOUR, ..MIND },
    // Denying in the first draft gains nothing with 5
    Mind { weights: Weights { first_deny: 0.0, ..FOUR }, ..MIND },
];

/// Games of 2, of 2 with all changed cards, of 3, 4 and 5 players.
fn kind_of(setup: &Setup) -> usize {
    match (setup.players, setup.rebalance) {
        (2, 3) => 1,
        (2, _) => 0,
        (players, _) => players as usize - 1,
    }
}

/// All project cards and all corporations, also in a program that has no room for some of them. Tables have them by `Card::place`.
const CARDS_LEARNED: usize = count(&PROJECTS);
const CORPORATIONS_LEARNED: usize = count(&CORPORATIONS) + count(&TOURNAMENT_CORPORATIONS);

/// Everything a bot is made of.
#[derive(Clone, Debug)]
pub struct Mind {
    pub weights: Weights,
    /// What a project card is worth in M€ beyond its effects, for an early and for a late play.
    pub taste: [[f64; 2]; CARDS_LEARNED],
    /// The part of `taste` that is overrated on purpose, see `misjudging`.
    pub misjudged: [[f64; 2]; CARDS_LEARNED],
    /// The same for each corporation, by its place among them.
    pub corps: [f64; CORPORATIONS_LEARNED],
    /// How much more a pick of a project card in a draft is worth than the formulas say, in M€, with 0, 5 and 10 or more generations left.
    pub draft: [[f64; 3]; CARDS_LEARNED],
    /// Whether to try selling cards for a milestone or an award when it thinks ahead, see `ahead::sells`.
    pub sells: bool,
}

impl Mind {
    /// The numbers for such a game: those of its map if it has its own, otherwise those for all maps.
    pub fn of(setup: &Setup) -> Mind {
        let mut mind = Mind::for_all_maps(setup).clone();
        if let Some(weights) = BY_MAP.get(setup.board as usize).and_then(|sets| sets[kind_of(setup)].as_ref()) {
            mind.weights = weights.clone();
        }
        mind
    }

    /// The numbers that such a game has on a map without its own.
    pub fn for_all_maps(setup: &Setup) -> &'static Mind {
        &FOR_ALL_MAPS[kind_of(setup)]
    }

    /// `draft` of a card with so many generations left.
    pub fn more_in_draft(&self, card: Card, left: f64) -> f64 {
        if !card.is_project() {
            return 0.0;
        }
        let more = &self.draft[card.place()];
        let at = (left / 5.0).clamp(0.0, 2.0);
        let low = (at as usize).min(1);
        self.weights.draft * (more[low] + (at - low as f64) * (more[low + 1] - more[low]))
    }

    /// The numbers of a player who falls for cards: each looks better by up to `misjudge` M€, near the end by a third of that. So this player
    /// buys and plays too many cards and the wrong ones, but does everything else as well as before.
    ///
    /// Another `person` falls for other cards.
    pub fn misjudging(&self, misjudge: f64, person: u32) -> Mind {
        let mut mind = self.clone();
        let mut rng = Rng::Mulberry(person);
        let mut more = || misjudge * rng.below(1000) as f64 / 1000.0;
        // By the numbers, so an expansion doesn't change what the player thinks of the other cards
        for card in (0..NUMBERS as u16).map(Card) {
            if card.is_prelude() {
                continue; // Nothing is learned about them
            }
            let more = more();
            if card.is_corporation() {
                mind.corps[card.place()] += more;
                continue;
            }
            let (taste, misjudged) = (&mut mind.taste[card.place()], &mut mind.misjudged[card.place()]);
            *misjudged = [more, more / 3.0];
            *taste = [taste[0] + misjudged[0], taste[1] + misjudged[1]];
        }
        mind
    }
}

const MIND: Mind = Mind {
    sells: true,
    misjudged: [[0.0; 2]; CARDS_LEARNED],
    weights: Weights {
        length: -0.29991,
        discount: 0.87569,
        closing: 0.62919,
        hurry: 25.0,
        cash: 3.01781,
        vp_end: 15.35776,
        vp_fade: 0.8179,
        prod_mc: 1.8013,
        goods: 1.6339,
        own_tile: 2.47468,
        steel: 0.81717,
        titanium: 0.96247,
        idle_metal: 0.96804,
        plant: 1.36511,
        heat: 0.48846,
        energy_extra: 0.34809,
        energy_loss: 1.45308,
        card: 5.54614,
        card_half: 0.13286,
        hand_full: 0.005,
        keep_bonus: 3.64992,
        hurt: 0.46417,
        lead: 4.97047,
        lead_more: 4.20903,
        see_shield: 1.0,
        spare_own: 1.0,
        guard: 1.24945,
        money_last: 0.78965,
        adjacency: 0.63834,
        greenery_adj: 0.39448,
        ocean_spot: 7.27879,
        ocean_pays: 2.24283,
        milestone: 0.78078,
        milestone_curve: 6.2419,
        award_weight: 0.51783,
        award_edge: 0.54844,
        award_margin: 3.51571,
        award_hope: 0.51734,
        award_push: 1.17992,
        project_goals: 1.09919,
        stored_goal: 1.03407,
        stock_goal: 0.84711,
        finish: 0.0,
        grow_fed: 0.0,
        grow_whole: 0.0,
        tile_pays: 1.54475,
        action_use: 0.46781,
        draw_use: 0.66653,
        animal_use: 1.50041,
        tag_science: 5.00673,
        tag_jovian: 0.68913,
        tag_earth: 2.81325,
        tag_plant: 3.4809,
        tag_microbe: 0.12481,
        tag_other: 1.38774,
        tag_power: 0.50849,
        see_easier: 1.0,
        saving: 1.01263,
        tag_wait: 1.07981,
        tag_trust: 0.95632,
        wait_trust: 0.99914,
        wait: 0.96981,
        own_plants: 0.93885,
        handful: 0.17447,
        hungry: 0.92196,
        enable: 0.39105,
        taste: 0.99313,
        corp: 0.8641,
        draft: 0.78955,
        dear_buy: 1.38167,
        buy_margin: -0.80611,
        buy_hand: 0.92057,
        buy_rich: 0.04556,
        buy_early: 0.35785,
        buy_reserve: 6.69164,
        buy_pressure: 2.2537,
        metal_fit: 0.37688,
        rate_cheap: 1.0,
        dear_play: 1.67212,
        net: 0.69939,
        urgent: 1.31358,
        density: 0.42073,
        density_base: 5.86238,
        pass_at: 0.02695,
        project_shy: 2.76143,
        lean_tag: 1.83183,
        lean_low: 1.64488,
        plan: 0.71724,
        first_deny: 0.0,
        deny: 0.60438,
        deny_other: 0.15998,
    },
    taste: [
        [1.046, -0.588], // Adaptation Technology
        [-0.593, 3.173], // Adapted Lichen
        [0.863, 0.99], // Advanced Ecosystems
        [-6.606, -11.526], // Aerobraked Ammonia Asteroid
        [-0.616, -11.116], // Ants
        [-6.435, -2.189], // Aquifer Pumping
        [6.197, -0.386], // Algae
        [6.392, -0.017], // ArchaeBacteria
        [-4.652, -17.311], // Arctic Algae
        [-2.057, -1.339], // Artificial Lake
        [-5.019, 3.958], // Artificial Photosynthesis
        [2.668, -2.886], // Asteroid
        [-12.136, -1.503], // Asteroid Mining
        [0.204, -4.395], // Beam From A Thorium Asteroid
        [-0.55, -5.372], // Big Asteroid
        [-0.747, -5.723], // Biomass Combustors
        [3.721, 22.002], // Birds
        [1.431, -3.389], // Black Polar Dust
        [1.722, -2.877], // Breathing Filters
        [1.646, -4.173], // Bushes
        [8.866, 3.549], // Capital
        [-3.13, -4.506], // Carbonate Processing
        [-0.168, -1.29], // Cloud Seeding
        [9.605, 6.201], // Colonizer Training Camp
        [7.471, -5.238], // Comet
        [8.336, 0.153], // Convoy From Europa
        [0.217, 6.83], // Cupola City
        [9.67, 10.554], // Decomposers
        [7.222, 2.113], // Deep Well Heating
        [7.612, -5.323], // Deimos Down
        [-9.835, -5.378], // Designed Microorganisms
        [1.965, -6.805], // Domed Crater
        [-12.85, -4.421], // Dust Seals
        [14.568, 12.834], // Ecological Zone
        [0.204, 6.194], // Energy Saving
        [-3.75, -4.266], // Eos Chasma National Park
        [8.874, 2.66], // Equatorial Magnetizer
        [8.501, 8.836], // Extreme-Cold Fungus
        [-18.664, 0.824], // Farming
        [-3.584, 8.619], // Fish
        [2.519, -2.177], // Flooding
        [-6.139, 6.01], // Food Factory
        [-10.396, -8.977], // Fusion Power
        [6.187, -1.396], // Fueled Generators
        [-1.995, -5.159], // Ganymede Colony
        [6.61, -0.391], // Geothermal Power
        [1.685, -5.928], // GHG Factories
        [1.739, -10.561], // GHG Producing Bacteria
        [3.483, -6.963], // Giant Ice Asteroid
        [4.554, -7.737], // Giant Space Mirror
        [-2.295, -8.842], // Grass
        [0.416, 4.792], // Great Dam
        [-9.093, -8.397], // Greenhouses
        [0.271, 5.146], // Heather
        [-1.087, 0.624], // Heat Trappers
        [9.029, 4.306], // Herbivores
        [3.263, 0.177], // Ice Asteroid
        [-11.911, -6.196], // Ice Cap Melting
        [-6.046, 0.398], // Immigrant City
        [-7.329, -12.623], // Immigration Shuttles
        [9.355, 4.247], // Imported GHG
        [4.83, 2.303], // Imported Hydrogen
        [2.575, -7.428], // Imported Nitrogen
        [1.711, 1.998], // Import of Advanced GHG
        [6.132, 4.275], // Industrial Microbes
        [3.48, 2.55], // Insects
        [-5.667, -3.313], // Insulation
        [-0.275, -2.603], // Ironworks
        [8.46, 8.385], // Kelp Farming
        [2.388, -3.222], // Lake Marineris
        [4.656, -1.797], // Large Convoy
        [4.473, -6.304], // Lava Flows
        [2.461, -5.773], // Lichen
        [-2.736, 2.46], // Livestock
        [-8.635, 3.363], // Local Heat Trapping
        [6.01, -6.185], // Lunar Beam
        [0.713, -4.339], // Magnetic Field Dome
        [-14.6, -1.326], // Magnetic Field Generators
        [0.132, 1.703], // Mangrove
        [-6.524, -3.185], // Martian Rails
        [-4.227, 2.848], // Methane From Titan
        [-12.846, 1.63], // Micro-Mills
        [5.074, -2.547], // Mining Expedition
        [12.584, 0.18], // Mining Rights
        [12.923, 9.426], // Mohole Area
        [4.227, 0.691], // Moss
        [1.534, 0.215], // Natural Preserve
        [-0.604, -11.496], // Nitrite Reducing Bacteria
        [5.22, 3.601], // Nitrogen-Rich Asteroid
        [-3.732, 4.161], // Nitrophilic Moss
        [-0.877, 8.632], // Noctis City
        [-2.095, 2.464], // Noctis Farming
        [1.819, -5.303], // Nuclear Power
        [-3.265, 4.378], // Nuclear Zone
        [0.663, -1.661], // Open City
        [-2.543, -6.239], // Optimal Aerobraking
        [-1.166, -4.834], // Ore Processor
        [2.117, 3.55], // Permafrost Extraction
        [6.846, 1.889], // Peroxide Power
        [1.368, -0.422], // Pets
        [-8.341, -4.592], // Phobos Space Haven
        [2.362, -1.999], // Plantation
        [-1.578, -0.97], // Power Grid
        [2.481, 2.778], // Power Plant
        [2.507, 6.645], // Predators
        [2.609, -2.947], // Protected Valley
        [6.728, -3.041], // Rad-Chem Factory
        [-4.191, -8.941], // Regolith Eaters
        [1.596, -1.372], // Release of Inert Gases
        [1.776, -11.512], // Research Outpost
        [6.139, -3.469], // Rover Construction
        [-6.269, -6.328], // Search For Life
        [-12.701, -1.752], // Shuttles
        [-3.363, -4.57], // Small Animals
        [-9.158, -6.766], // Soil Factory
        [-1.498, 0.303], // Solar Power
        [-3.908, -11.723], // Solar Wind Power
        [-1.979, -0.526], // Soletta
        [-8.315, -6.237], // Space Mirrors
        [-4.345, -5.047], // Special Design
        [0.525, -0.462], // Steelworks
        [2.045, -9.94], // Strip Mine
        [2.434, -3.634], // Subterranean Reservoir
        [1.138, -1.925], // Symbiotic Fungus
        [-2.611, 1.544], // Tectonic Stress Power
        [2.891, -4.57], // Towing A Comet
        [-2.641, 2.347], // Trees
        [3.775, -1.642], // Tundra Farming
        [1.195, -3.57], // Underground City
        [-8.507, 2.385], // Underground Detonations
        [-6.187, -4.673], // Urbanized Area
        [-6.108, -10.968], // Water Import From Europa
        [-0.447, -6.328], // Water Splitting Plant
        [8.251, 1.009], // Wave Power
        [-1.378, 1.672], // Windmills
        [0.065, -4.45], // Worms
        [0.577, -0.581], // Zeppelins
        [5.091, -8.36], // Acquired Company
        [10.195, -3.382], // Advanced Alloys
        [-5.464, 1.778], // AI Central
        [0.621, -0.915], // Anti-Gravity Technology
        [10.869, 4.66], // Asteroid Mining Consortium
        [3.68, -2.97], // Bribed Committee
        [5.137, -2.976], // Building Industries
        [-0.563, 6.086], // Business Contacts
        [-4.712, -1.524], // Business Network
        [-3.079, 3.389], // Callisto Penal Mines
        [4.076, -2.995], // Caretaker Contract
        [0.726, 3.917], // Cartel
        [-1.145, 7.472], // CEO's Favorite Project
        [2.55, 1.296], // Commercial District
        [-2.318, 0.712], // Corporate Stronghold
        [-4.819, -4.441], // Development Center
        [0.403, -8.976], // Earth Catapult
        [3.395, 1.619], // Earth Office
        [4.351, 9.357], // Electro Catapult
        [5.977, -3.695], // Energy Tapping
        [3.338, -6.681], // Fuel Factory
        [2.07, -1.701], // Gene Repair
        [1.358, 1.82], // Great Escarpment Consortium
        [-3.654, 7.429], // Hackers
        [-3.992, 8.062], // Hired Raiders
        [-5.05, -5.856], // Indentured Workers
        [0.841, -2.261], // Industrial Center
        [1.19, -4.586], // Interstellar Colony Ship
        [-6.303, 8.472], // Invention Contest
        [-15.073, -3.81], // Inventors' Guild
        [-12.668, 1.023], // Investment Loan
        [-7.713, -9.68], // Io Mining Industries
        [-7.737, 1.418], // Lagrange Observatory
        [1.034, 4.466], // Land Claim
        [-1.064, -4.302], // Lightning Harvest
        [-3.669, -3.798], // Mars University
        [-9.894, -5.387], // Mass Converter
        [-8.486, -11.48], // Media Archives
        [5.56, 3.784], // Media Group
        [-2.887, -4.65], // Medical Lab
        [6.916, 4.774], // Mine
        [-1.453, 6.258], // Mineral Deposit
        [-3.706, 8.466], // Mining Area
        [-0.154, 3.041], // Miranda Resort
        [-11.122, -1.524], // Olympus Conference
        [5.142, 3.522], // Physics Complex
        [2.845, 2.895], // Power Infrastructure
        [-1.534, 3.773], // Power Supply Consortium
        [0.0, 0.0], // Protected Habitats
        [-10.616, -0.748], // Quantum Extractor
        [-0.434, 1.822], // Rad-Suits
        [-6.26, -4.38], // Research
        [-10.915, -4.674], // Restricted Area
        [-2.59, 0.148], // Robotic Workforce
        [-1.613, 15.056], // Sabotage
        [-12.2, 2.649], // Satellites
        [0.564, -2.228], // Security Fleet
        [3.036, -1.851], // Space Elevator
        [-9.02, -5.067], // Space Station
        [-0.937, -1.753], // Sponsors
        [-9.451, -0.147], // Standard Technology
        [-5.905, -7.071], // Tardigrades
        [2.18, 3.764], // Technology Demonstration
        [-3.978, -9.455], // Terraforming Ganymede
        [3.888, -10.876], // Titanium Mine
        [-3.373, 2.877], // Toll Station
        [-5.168, 0.712], // Trans-Neptune Probe
        [-6.055, -2.41], // Tropical Resort
        [-1.973, -1.04], // Vesta Shipyard
        [-5.81, -1.464], // Viral Enhancers
        [-3.31, 3.588], // Virus
        [0.0, 0.0], // Penguins
        [0.0, 0.0], // Self-replicating Robots
        [0.0, 0.0], // Small Asteroid
        [0.0, 0.0], // Snow Algae
        [0.0, 0.0], // Dusk Laser Mining
        [0.0, 0.0], // Mercurian Alloys
        [0.0, 0.0], // Rego Plastics
        [0.0, 0.0], // Interplanetary Trade
        [0.0, 0.0], // Orbital Cleanup
        [0.0, 0.0], // Project Inspection
        [0.0, 0.0], // Hi-Tech Lab
        [0.0, 0.0], // Energy Market
        [0.0, 0.0], // Law Suit
        [0.0, 0.0], // Stanford Torus
        [0.0, 0.0], // Asteroid Hollowing
        [0.0, 0.0], // Asteroid Rights
        [0.0, 0.0], // Comet Aiming
        [0.0, 0.0], // Cutting Edge Technology
        [0.0, 0.0], // Crash Site Cleanup
        [0.0, 0.0], // Directed Impactors
        [0.0, 0.0], // Field-Capped City
        [0.0, 0.0], // Magnetic Shield
        [0.0, 0.0], // Meltworks
        [0.0, 0.0], // Mohole Lake
        [0.0, 0.0], // Diversity Support
        [0.0, 0.0], // Jovian Embassy
        [0.0, 0.0], // Topsoil Contract
        [0.0, 0.0], // Imported Nutrients
        [0.0, 0.0], // Asteroid Deflection System
        [0.0, 0.0], // Sub-Crust Measurements
        [0.0, 0.0], // Potatoes
        [0.0, 0.0], // Meat Industry
        [0.0, 0.0], // Advertising
        [0.0, 0.0], // Deimos Down:promo
        [0.0, 0.0], // Great Dam:promo
        [0.0, 0.0], // Magnetic Field Generators:promo
        [0.0, 0.0], // Saturn Surfing
        [0.0, 0.0], // Bio Printing Facility
        [0.0, 0.0], // Bactoviral Research
        [0.0, 0.0], // Harvest
        [0.0, 0.0], // Outdoor Sports
        [0.0, 0.0], // 16 Psyche
        [0.0, 0.0], // Robot Pollinators
        [0.0, 0.0], // Supercapacitors
        [0.0, 0.0], // Aqueduct Systems
        [0.0, 0.0], // Astra Mechanica
        [0.0, 0.0], // St. Joseph of Cupertino Mission
        [0.0, 0.0], // Carbon Nanosystems
        [0.0, 0.0], // Cyberia Systems
        [0.0, 0.0], // Hermetic Order of Mars
        [0.0, 0.0], // Homeostasis Bureau
        [0.0, 0.0], // Kaguya Tech
        [0.0, 0.0], // Mars Nomads
        [0.0, 0.0], // Neptunian Power Consultants
        [0.0, 0.0], // Martian Lumber Corp
        [0.0, 0.0], // Red Ships
        [0.0, 0.0], // Solar Logistics
        [0.0, 0.0], // Teslaract
        [0.0, 0.0], // Directed Heat Usage
        [0.0, 0.0], // Icy Impactors
        [0.0, 0.0], // Soil Enrichment
        [0.0, 0.0], // City Parks
        [0.0, 0.0], // Supermarkets
        [0.0, 0.0], // Hospitals
        [0.0, 0.0], // Casinos
        [0.0, 0.0], // Public Baths
        [0.0, 0.0], // Protected Growth
        [0.0, 0.0], // Vermin
        [0.0, 0.0], // Public Plans
        [0.0, 0.0], // Static Harvesting
        [0.0, 0.0], // Weather Balloons
        [0.0, 0.0], // Sterling Vents
        [0.0, 0.0], // Shipment to Earth
        [0.0, 0.0], // SF Memorial
        [0.0, 0.0], // House Printing
        [0.0, 0.0], // Space Hotels
        [0.0, 0.0], // Martian Survey
        [0.0, 0.0], // Research Coordination
        [0.0, 0.0], // Lava Tube Settlement
        [0.0, 0.0], // Psychrophiles
        [0.0, 0.0], // Ishtar Expedition
        [0.0, 0.0], // Cloud Tourism
        [0.0, 0.0], // Floating Refinery
        [0.0, 0.0], // Stratospheric Expedition
        [0.0, 0.0], // Unexpected Application
        [0.0, 0.0], // Venus Orbital Survey
        [0.0, 0.0], // Venus Shuttles
        [0.0, 0.0], // Aerial Mappers
        [0.0, 0.0], // Aerosport Tournament
        [0.0, 0.0], // Air-Scrapping Expedition
        [0.0, 0.0], // Atalanta Planitia Lab
        [0.0, 0.0], // Atmoscoop
        [0.0, 0.0], // Comet for Venus
        [0.0, 0.0], // Corroder Suits
        [0.0, 0.0], // Dawn City
        [0.0, 0.0], // Deuterium Export
        [0.0, 0.0], // Dirigibles
        [0.0, 0.0], // Extractor Balloons
        [0.0, 0.0], // Extremophiles
        [0.0, 0.0], // Floating Habs
        [0.0, 0.0], // Forced Precipitation
        [0.0, 0.0], // Freyja Biodomes
        [0.0, 0.0], // Giant Solar Shade
        [0.0, 0.0], // GHG Import From Venus
        [0.0, 0.0], // Gyropolis
        [0.0, 0.0], // Hydrogen to Venus
        [0.0, 0.0], // Io Sulphur Research
        [0.0, 0.0], // Ishtar Mining
        [0.0, 0.0], // Jet Stream Microscrappers
        [0.0, 0.0], // Luna Metropolis
        [0.0, 0.0], // Local Shading
        [0.0, 0.0], // Maxwell Base
        [0.0, 0.0], // Rotator Impacts
        [0.0, 0.0], // Sister Planet Support
        [0.0, 0.0], // Solarnet
        [0.0, 0.0], // Spin-Inducing Asteroid
        [0.0, 0.0], // Sponsored Academies
        [0.0, 0.0], // Stratopolis
        [0.0, 0.0], // Stratospheric Birds
        [0.0, 0.0], // Sulphur-Eating Bacteria
        [0.0, 0.0], // Sulphur Exports
        [0.0, 0.0], // Terraforming Contract
        [0.0, 0.0], // Thermophiles
        [0.0, 0.0], // Venus Governor
        [0.0, 0.0], // Venusian Animals
        [0.0, 0.0], // Venusian Insects
        [0.0, 0.0], // Venusian Plants
        [0.0, 0.0], // Venus Magnetizer
        [0.0, 0.0], // Venus Soils
        [0.0, 0.0], // Venus Waystation
        [0.0, 0.0], // Water to Venus
        [0.0, 0.0], // Luxury Foods
        [0.0, 0.0], // Neutralizer Factory
        [0.0, 0.0], // Orbital Reflectors
        [0.0, 0.0], // Omnicourt
        [0.0, 0.0], // Mining Quota
        [0.0, 0.0], // Ceres Tech Market
        [0.0, 0.0], // L1 Trade Terminal
        [0.0, 0.0], // Microgravity Nutrition
        [0.0, 0.0], // Soil Studies
        [0.0, 0.0], // Venus Allies
        [0.0, 0.0], // Venus Trade Hub
        [0.0, 0.0], // Airliners
        [0.0, 0.0], // Air Raid
        [0.0, 0.0], // Atmo Collectors
        [0.0, 0.0], // Community Services
        [0.0, 0.0], // Conscription
        [0.0, 0.0], // Corona Extractor
        [0.0, 0.0], // Cryo-Sleep
        [0.0, 0.0], // Earth Elevator
        [0.0, 0.0], // Ecology Research
        [0.0, 0.0], // Floater Leasing
        [0.0, 0.0], // Floater Prototypes
        [0.0, 0.0], // Floater Technology
        [0.0, 0.0], // Galilean Waystation
        [0.0, 0.0], // Heavy Taxation
        [0.0, 0.0], // Ice Moon Colony
        [0.0, 0.0], // Impactor Swarm
        [0.0, 0.0], // Interplanetary Colony Ship
        [0.0, 0.0], // Jovian Lanterns
        [0.0, 0.0], // Jupiter Floating Station
        [0.0, 0.0], // Luna Governor
        [0.0, 0.0], // Lunar Exports
        [0.0, 0.0], // Lunar Mining
        [0.0, 0.0], // Martian Zoo
        [0.0, 0.0], // Market Manipulation
        [0.0, 0.0], // Mining Colony
        [0.0, 0.0], // Minority Refuge
        [0.0, 0.0], // Molecular Printing
        [0.0, 0.0], // Nitrogen from Titan
        [0.0, 0.0], // Pioneer Settlement
        [0.0, 0.0], // Productive Outpost
        [0.0, 0.0], // Quantum Communications
        [0.0, 0.0], // Red Spot Observatory
        [0.0, 0.0], // Research Colony
        [0.0, 0.0], // Rim Freighters
        [0.0, 0.0], // Refugee Camps
        [0.0, 0.0], // Solar Probe
        [0.0, 0.0], // Solar Reflectors
        [0.0, 0.0], // Sky Docks
        [0.0, 0.0], // Space Port
        [0.0, 0.0], // Space Port Colony
        [0.0, 0.0], // Spin-off Department
        [0.0, 0.0], // Sub-zero Salt Fish
        [0.0, 0.0], // Titan Air-scrapping
        [0.0, 0.0], // Titan Floating Launch-pad
        [0.0, 0.0], // Titan Shuttles
        [0.0, 0.0], // Trading Colony
        [0.0, 0.0], // Trade Envoys
        [0.0, 0.0], // Urban Decomposers
        [0.0, 0.0], // Warp Drive
        [0.0, 0.0], // Summit Logistics
        [0.0, 0.0], // Red Appeasement
        [0.0, 0.0], // GHG Shipment
        [0.0, 0.0], // Sponsoring Nation
        [0.0, 0.0], // Colonial Representation
        [0.0, 0.0], // Envoys From Venus
        [0.0, 0.0], // Colonial Envoys
        [0.0, 0.0], // Special Permit
        [0.0, 0.0], // Frontier Town
        [0.0, 0.0], // Jovian Envoys
        [0.0, 0.0], // WG Project
        [0.0, 0.0], // Aerial Lenses
        [0.0, 0.0], // Banned Delegate
        [0.0, 0.0], // Cultural Metropolis
        [0.0, 0.0], // Diaspora Movement
        [0.0, 0.0], // Event Analysts
        [0.0, 0.0], // GMO Contract
        [0.0, 0.0], // Martian Media Center
        [0.0, 0.0], // Parliament Hall
        [0.0, 0.0], // PR Office
        [0.0, 0.0], // Political Alliance
        [0.0, 0.0], // Public Celebrations
        [0.0, 0.0], // Recruitment
        [0.0, 0.0], // Red Tourism Wave
        [0.0, 0.0], // Sponsored Mohole
        [0.0, 0.0], // Supported Research
        [0.0, 0.0], // Wildlife Dome
        [0.0, 0.0], // Vote Of No Confidence
    ],
    corps: [
        5.042, // CrediCor
        19.613, // Ecoline
        -8.245, // Helion
        6.786, // Interplanetary Cinematics
        -18.974, // Inventrix
        -31.65, // Mining Guild
        -20.786, // PhoboLog
        3.977, // Tharsis Republic
        -23.96, // ThorGate
        -21.056, // United Nations Mars Initiative
        24.24, // Saturn Systems
        -3.22, // Teractor
        25.739, // Inventrix:tournament
        -4.9, // Sagitta Frontier Services:tournament
        -38.722, // PhoboLog:tournament
        33.488, // CrediCor:tournament
        12.503, // Teractor:tournament
        -22.006, // Factorum:tournament
        64.518, // Ecoline:tournament
        15.177, // Nirgal Enterprises:tournament
        -86.404, // Recyclon:tournament
        32.727, // Interplanetary Cinematics:tournament
        50.539, // Manutech:tournament
        36.469, // Cheung Shing MARS:tournament
        -79.789, // Palladin Shipping:tournament
        0.403, // EcoTec:tournament
        -85.783, // United Nations Mars Initiative:tournament
        46.04, // Utopia Invest:tournament
        0.0, // Arcadian Communities
        0.0, // AstroDrill
        0.0, // Factorum
        0.0, // Pharmacy Union
        0.0, // Philares
        0.0, // Mons Insurance
        0.0, // Recyclon
        0.0, // Splice
        0.0, // Tycho Magnetics
        0.0, // Kuiper Cooperative
        0.0, // Cheung Shing MARS
        0.0, // Point Luna
        0.0, // Robinson Industries
        0.0, // Valley Trust
        0.0, // Vitor
        0.0, // Nirgal Enterprises
        0.0, // Palladin Shipping
        0.0, // Sagitta Frontier Services
        0.0, // EcoTec
        0.0, // Spire
        0.0, // Aphrodite
        0.0, // Celestic
        0.0, // Manutech
        0.0, // Morning Star Inc.
        0.0, // Viron
        0.0, // Aridor
        0.0, // Arklight
        0.0, // Polyphemos
        0.0, // Poseidon
        0.0, // Stormcraft Incorporated
        0.0, // Lakefront Resorts
        0.0, // Pristar
        0.0, // TerraLabs Research
        0.0, // Utopia Invest
        0.0, // Septem Tribus
    ],
    draft: DRAFT,
};

/// `Mind::weights` for games of 2 with printed cards or few changed ones.
const DUEL: Weights = Weights {
    length: -0.29052,
    discount: 0.85811,
    closing: 0.65003,
    hurry: 40.0,
    cash: 3.31007,
    vp_end: 15.86946,
    vp_fade: 0.77762,
    prod_mc: 2.17622,
    goods: 1.73281,
    own_tile: 2.65359,
    steel: 0.82318,
    titanium: 0.92338,
    idle_metal: 0.99594,
    plant: 1.3223,
    heat: 0.36629,
    energy_extra: 0.32052,
    energy_loss: 1.54241,
    card: 7.6669,
    card_half: 0.09904,
    hand_full: 0.005,
    keep_bonus: 3.66756,
    hurt: 0.69334,
    lead: 5.01348,
    lead_more: 4.2787,
    see_shield: 1.0,
    spare_own: 1.0,
    guard: 1.0564,
    money_last: 0.91782,
    adjacency: 0.62823,
    greenery_adj: 0.42475,
    ocean_spot: 7.04725,
    ocean_pays: 1.7882,
    milestone: 0.67541,
    milestone_curve: 7.21653,
    award_weight: 0.46385,
    award_edge: 0.47646,
    award_margin: 3.10251,
    award_hope: 0.45982,
    award_push: 1.50049,
    project_goals: 1.02208,
    stored_goal: 1.0073,
    stock_goal: 0.94984,
    finish: 0.0,
    grow_fed: 0.0,
    grow_whole: 0.0,
    tile_pays: 1.30119,
    action_use: 0.40973,
    draw_use: 0.80901,
    animal_use: 1.13268,
    tag_science: 9.42297,
    tag_jovian: 0.83333,
    tag_earth: 3.06567,
    tag_plant: 3.45913,
    tag_microbe: 0.29477,
    tag_other: 1.28033,
    tag_power: 0.36369,
    see_easier: 1.0,
    saving: 0.99989,
    tag_wait: 0.52678,
    tag_trust: 0.97278,
    wait_trust: 0.99615,
    wait: 0.95745,
    own_plants: 0.86638,
    handful: 0.20785,
    hungry: 0.84873,
    enable: 0.3943,
    taste: 1.00127,
    corp: 0.98609,
    draft: 0.76479,
    dear_buy: 1.44348,
    buy_margin: -0.31139,
    buy_hand: 0.65337,
    buy_rich: 0.08074,
    buy_early: 0.2831,
    buy_reserve: 6.65111,
    buy_pressure: 2.18733,
    metal_fit: 0.33685,
    rate_cheap: 1.0,
    dear_play: 1.64478,
    net: 0.61656,
    urgent: 1.23467,
    density: 0.48281,
    density_base: 5.72789,
    pass_at: 0.00607,
    project_shy: 2.38805,
    lean_tag: 1.36651,
    lean_low: 1.06092,
    plan: 0.50541,
    first_deny: 1.0,
    deny: 0.68108,
    deny_other: 0.1085,
};

/// `Mind::weights` for games of 2 with all changed cards.
const DUEL_CHANGED: Weights = Weights {
    length: -0.44935,
    discount: 0.86503,
    closing: 0.63968,
    hurry: 40.0,
    cash: 2.97184,
    vp_end: 16.78519,
    vp_fade: 0.79745,
    prod_mc: 2.05934,
    goods: 1.59695,
    own_tile: 2.38167,
    steel: 0.81721,
    titanium: 0.99146,
    idle_metal: 0.99705,
    plant: 1.42937,
    heat: 0.44442,
    energy_extra: 0.34174,
    energy_loss: 1.2453,
    card: 5.83324,
    card_half: 0.08539,
    hand_full: 0.005,
    keep_bonus: 3.48628,
    hurt: 0.67863,
    lead: 4.49663,
    lead_more: 3.83082,
    see_shield: 1.0,
    spare_own: 1.0,
    guard: 1.129,
    money_last: 0.70859,
    adjacency: 0.65425,
    greenery_adj: 0.44456,
    ocean_spot: 7.02759,
    ocean_pays: 2.33732,
    milestone: 0.69521,
    milestone_curve: 7.17241,
    award_weight: 0.47,
    award_edge: 0.49978,
    award_margin: 3.5306,
    award_hope: 0.49194,
    award_push: 1.22608,
    project_goals: 1.01037,
    stored_goal: 1.03655,
    stock_goal: 1.03954,
    finish: 0.0,
    grow_fed: 0.0,
    grow_whole: 0.0,
    tile_pays: 1.34409,
    action_use: 0.52328,
    draw_use: 0.75347,
    animal_use: 1.45592,
    tag_science: 5.84727,
    tag_jovian: 1.01874,
    tag_earth: 2.59209,
    tag_plant: 3.52697,
    tag_microbe: 0.15782,
    tag_other: 1.47389,
    tag_power: 0.20735,
    see_easier: 1.0,
    saving: 1.00576,
    tag_wait: 0.97201,
    tag_trust: 0.95637,
    wait_trust: 0.99237,
    wait: 0.93702,
    own_plants: 0.92213,
    handful: 0.18921,
    hungry: 0.94267,
    enable: 0.41809,
    taste: 0.9824,
    corp: 1.05676,
    draft: 0.73486,
    dear_buy: 1.47325,
    buy_margin: -0.83046,
    buy_hand: 0.83708,
    buy_rich: 0.06553,
    buy_early: 0.33301,
    buy_reserve: 7.08874,
    buy_pressure: 2.06434,
    metal_fit: 0.37138,
    rate_cheap: 1.0,
    dear_play: 1.59553,
    net: 0.67559,
    urgent: 1.25038,
    density: 0.41817,
    density_base: 5.9997,
    pass_at: 0.0098,
    project_shy: 3.042,
    lean_tag: 1.93523,
    lean_low: 1.60619,
    plan: 0.62363,
    first_deny: 1.0,
    deny: 0.75091,
    deny_other: 0.18412,
};

/// `Mind::weights` for games of 4 and 5.
const FOUR: Weights = Weights {
    length: -0.22493,
    discount: 0.87138,
    closing: 0.63089,
    hurry: 0.0,
    cash: 2.97245,
    vp_end: 15.82685,
    vp_fade: 0.82858,
    prod_mc: 1.79781,
    goods: 1.68605,
    own_tile: 2.59104,
    steel: 0.80448,
    titanium: 0.92855,
    idle_metal: 0.99643,
    plant: 1.2423,
    heat: 0.49638,
    energy_extra: 0.37007,
    energy_loss: 1.39473,
    card: 5.07543,
    card_half: 0.13729,
    hand_full: 0.005,
    keep_bonus: 3.62358,
    hurt: 0.39639,
    lead: 4.50633,
    lead_more: 4.16809,
    see_shield: 1.0,
    spare_own: 1.0,
    guard: 1.08717,
    money_last: 0.73212,
    adjacency: 0.68912,
    greenery_adj: 0.38504,
    ocean_spot: 7.35572,
    ocean_pays: 2.16862,
    milestone: 0.83079,
    milestone_curve: 5.68693,
    award_weight: 0.53054,
    award_edge: 0.5689,
    award_margin: 3.51071,
    award_hope: 0.51734,
    award_push: 1.21646,
    project_goals: 0.98795,
    stored_goal: 1.01201,
    stock_goal: 0.79687,
    finish: 0.0,
    grow_fed: 0.0,
    grow_whole: 0.0,
    tile_pays: 1.59101,
    action_use: 0.44329,
    draw_use: 0.59159,
    animal_use: 1.35311,
    tag_science: 4.10087,
    tag_jovian: 0.73402,
    tag_earth: 2.77974,
    tag_plant: 3.59589,
    tag_microbe: 0.08817,
    tag_other: 1.40897,
    tag_power: 0.44613,
    see_easier: 1.0,
    saving: 1.05356,
    tag_wait: 1.09655,
    tag_trust: 0.95624,
    wait_trust: 0.99907,
    wait: 0.96213,
    own_plants: 0.93349,
    handful: 0.20989,
    hungry: 0.92051,
    enable: 0.37737,
    taste: 0.91569,
    corp: 0.80999,
    draft: 0.7425,
    dear_buy: 1.37467,
    buy_margin: -0.41192,
    buy_hand: 1.07323,
    buy_rich: 0.0387,
    buy_early: 0.35155,
    buy_reserve: 7.50708,
    buy_pressure: 2.29837,
    metal_fit: 0.38095,
    rate_cheap: 1.0,
    dear_play: 1.81199,
    net: 0.64675,
    urgent: 1.35031,
    density: 0.41888,
    density_base: 6.24217,
    pass_at: 0.03441,
    project_shy: 2.7302,
    lean_tag: 1.92345,
    lean_low: 1.74434,
    plan: 0.71789,
    first_deny: 1.0,
    deny: 0.54107,
    deny_other: 0.17672,
};

/// `Mind::draft` for games of 3 and more.
const DRAFT: [[f64; 3]; CARDS_LEARNED] = [
    [-5.62, 0.75, 0.4], // Adaptation Technology
    [4.84, -11.91, -7.93], // Adapted Lichen
    [28.28, 0.19, 1.37], // Advanced Ecosystems
    [5.44, 1.52, 3.06], // Aerobraked Ammonia Asteroid
    [2.32, -1.52, 2.83], // Ants
    [1.76, 3.72, 2.2], // Aquifer Pumping
    [-5.19, 1.62, -3.78], // Algae
    [4.74, 0.06, 3.81], // ArchaeBacteria
    [1.99, 10.26, -2.22], // Arctic Algae
    [3.43, 1.44, -0.72], // Artificial Lake
    [0.66, -10.38, -2.99], // Artificial Photosynthesis
    [-12.59, -1.05, -6.28], // Asteroid
    [-8.76, -5.06, -3.59], // Asteroid Mining
    [2.19, 2.98, -5.73], // Beam From A Thorium Asteroid
    [-14.77, 0.84, -0.2], // Big Asteroid
    [4.55, 3.97, 0.2], // Biomass Combustors
    [-4.48, 13.72, 4.65], // Birds
    [-1.3, 4.82, 2.95], // Black Polar Dust
    [7.01, -4.76, -0.81], // Breathing Filters
    [-0.11, 1.44, -2.03], // Bushes
    [-8.01, -0.3, 0.5], // Capital
    [1.39, 3.04, 3.04], // Carbonate Processing
    [2.09, -4.22, -3.0], // Cloud Seeding
    [2.07, -5.27, -12.14], // Colonizer Training Camp
    [-9.47, -2.09, -3.76], // Comet
    [-3.78, -3.15, -15.16], // Convoy From Europa
    [1.94, -5.13, 3.52], // Cupola City
    [-36.13, -6.91, 0.85], // Decomposers
    [-11.17, -9.54, -8.83], // Deep Well Heating
    [-20.19, -0.38, 6.57], // Deimos Down
    [6.02, -4.34, 9.98], // Designed Microorganisms
    [0.32, -4.76, 6.55], // Domed Crater
    [6.49, 0.95, -0.09], // Dust Seals
    [8.19, 11.48, 10.94], // Ecological Zone
    [0.53, 1.14, 3.21], // Energy Saving
    [6.95, 0.74, -0.94], // Eos Chasma National Park
    [-2.65, 1.72, 2.02], // Equatorial Magnetizer
    [6.64, -4.23, 2.78], // Extreme-Cold Fungus
    [4.05, 13.96, -1.65], // Farming
    [-10.03, 11.53, -1.37], // Fish
    [-1.64, 0.62, -0.12], // Flooding
    [-26.81, -2.82, 0.06], // Food Factory
    [4.82, -0.29, 0.03], // Fusion Power
    [7.05, -2.1, -5.73], // Fueled Generators
    [23.8, 3.57, 1.54], // Ganymede Colony
    [0.92, -5.89, -5.1], // Geothermal Power
    [2.63, 4.73, 2.07], // GHG Factories
    [3.46, -1.24, -0.62], // GHG Producing Bacteria
    [-22.84, 7.61, 6.99], // Giant Ice Asteroid
    [7.41, -3.76, -3.4], // Giant Space Mirror
    [-15.82, -2.78, -4.66], // Grass
    [-3.62, 3.53, 1.85], // Great Dam
    [18.24, -1.13, -4.13], // Greenhouses
    [-14.89, 2.66, -2.31], // Heather
    [2.15, -0.62, -4.93], // Heat Trappers
    [-13.15, -3.63, -0.09], // Herbivores
    [-5.75, 2.56, -2.23], // Ice Asteroid
    [5.81, 1.01, 2.76], // Ice Cap Melting
    [11.7, -3.8, -23.32], // Immigrant City
    [15.84, -3.98, -3.35], // Immigration Shuttles
    [-6.2, -3.1, -15.25], // Imported GHG
    [2.68, 9.62, -10.53], // Imported Hydrogen
    [24.63, -1.57, -2.74], // Imported Nitrogen
    [6.72, 3.23, -0.69], // Import of Advanced GHG
    [-9.43, -6.34, 16.3], // Industrial Microbes
    [16.12, -1.33, 0.84], // Insects
    [7.83, -0.81, 1.1], // Insulation
    [3.14, 0.86, 2.3], // Ironworks
    [-13.73, 8.21, -4.07], // Kelp Farming
    [-4.42, 11.28, 0.48], // Lake Marineris
    [24.73, 20.9, 7.53], // Large Convoy
    [-18.88, 5.84, 1.39], // Lava Flows
    [4.24, -2.76, -1.12], // Lichen
    [-28.68, -7.87, -9.18], // Livestock
    [-13.76, 4.25, -0.36], // Local Heat Trapping
    [4.98, -1.65, -3.7], // Lunar Beam
    [3.27, 0.03, 1.56], // Magnetic Field Dome
    [1.71, -9.91, 0.97], // Magnetic Field Generators
    [11.36, 23.02, 7.65], // Mangrove
    [4.3, 1.63, 2.46], // Martian Rails
    [-5.81, -1.51, -3.04], // Methane From Titan
    [5.13, 3.29, 3.2], // Micro-Mills
    [0.04, -3.9, -6.23], // Mining Expedition
    [0.04, -5.51, 10.85], // Mining Rights
    [-1.81, -5.37, -2.95], // Mohole Area
    [-0.74, -4.33, -3.76], // Moss
    [0.03, 7.81, 11.45], // Natural Preserve
    [-0.19, 2.98, 1.9], // Nitrite Reducing Bacteria
    [-12.24, 2.15, -4.86], // Nitrogen-Rich Asteroid
    [-2.87, 3.65, 1.95], // Nitrophilic Moss
    [-7.01, -9.98, 1.39], // Noctis City
    [-15.72, -0.72, -0.69], // Noctis Farming
    [3.38, 2.07, 0.56], // Nuclear Power
    [-11.51, 18.4, 18.31], // Nuclear Zone
    [16.61, 23.0, 1.89], // Open City
    [6.33, -4.38, 2.37], // Optimal Aerobraking
    [4.76, -0.49, 3.59], // Ore Processor
    [-2.67, -1.6, -0.5], // Permafrost Extraction
    [-0.68, -4.48, -5.8], // Peroxide Power
    [-6.67, 21.04, 8.22], // Pets
    [-3.56, 0.41, 0.65], // Phobos Space Haven
    [-10.55, -5.27, -1.61], // Plantation
    [3.98, 0.32, 1.66], // Power Grid
    [4.92, 1.9, 6.6], // Power Plant
    [-13.79, 8.62, 1.46], // Predators
    [-19.95, 9.59, 3.51], // Protected Valley
    [9.69, 0.64, -0.08], // Rad-Chem Factory
    [2.36, 0.0, 0.48], // Regolith Eaters
    [-3.53, -1.49, -2.09], // Release of Inert Gases
    [-32.82, 13.37, 7.1], // Research Outpost
    [3.45, 8.3, -5.72], // Rover Construction
    [6.5, 0.5, 3.31], // Search For Life
    [-2.78, -3.02, 2.49], // Shuttles
    [1.78, 9.43, 2.1], // Small Animals
    [6.59, 2.41, 3.2], // Soil Factory
    [1.4, -2.05, -0.04], // Solar Power
    [2.25, -2.44, -4.11], // Solar Wind Power
    [2.91, 3.23, 3.34], // Soletta
    [2.82, 3.21, -1.19], // Space Mirrors
    [3.24, 3.83, 1.38], // Special Design
    [5.18, 0.44, 3.13], // Steelworks
    [3.93, -8.57, -10.64], // Strip Mine
    [-4.0, -0.32, -4.32], // Subterranean Reservoir
    [4.0, 1.69, 1.08], // Symbiotic Fungus
    [1.71, -3.98, -2.88], // Tectonic Stress Power
    [-16.56, -4.34, -10.06], // Towing A Comet
    [5.0, -0.54, -6.0], // Trees
    [5.74, -9.89, -9.23], // Tundra Farming
    [-3.77, -1.97, 2.3], // Underground City
    [4.13, 2.11, 3.23], // Underground Detonations
    [7.15, -3.05, 1.64], // Urbanized Area
    [16.65, 3.03, 0.39], // Water Import From Europa
    [0.23, 2.58, 1.92], // Water Splitting Plant
    [-7.33, -5.33, -0.29], // Wave Power
    [12.11, 5.38, 0.33], // Windmills
    [2.76, 0.93, -0.13], // Worms
    [10.27, -2.46, -1.14], // Zeppelins
    [9.63, -7.62, -0.53], // Acquired Company
    [-0.13, -9.06, 2.33], // Advanced Alloys
    [-5.1, 3.82, 2.06], // AI Central
    [11.76, 8.39, 2.74], // Anti-Gravity Technology
    [-9.02, -7.24, -3.14], // Asteroid Mining Consortium
    [9.06, -0.99, 0.16], // Bribed Committee
    [0.62, -1.27, 10.5], // Building Industries
    [-2.87, 11.5, -6.57], // Business Contacts
    [1.85, 2.04, 1.31], // Business Network
    [-13.56, -4.46, 1.35], // Callisto Penal Mines
    [8.22, 2.69, 2.15], // Caretaker Contract
    [-1.38, -11.61, -2.03], // Cartel
    [-1.65, -5.4, 4.6], // CEO's Favorite Project
    [-9.05, -3.34, -12.06], // Commercial District
    [-2.69, -10.17, 0.77], // Corporate Stronghold
    [2.89, -1.94, 2.35], // Development Center
    [-12.24, 5.58, 12.54], // Earth Catapult
    [-1.23, -8.82, 3.74], // Earth Office
    [-1.48, -9.32, 6.11], // Electro Catapult
    [5.51, 0.48, 2.36], // Energy Tapping
    [1.61, -1.93, -3.1], // Fuel Factory
    [4.08, -10.2, -9.48], // Gene Repair
    [4.31, -0.09, 10.61], // Great Escarpment Consortium
    [3.85, -0.81, 2.25], // Hackers
    [-9.95, 0.57, 4.14], // Hired Raiders
    [-1.6, -13.59, -7.32], // Indentured Workers
    [2.7, -9.47, -11.06], // Industrial Center
    [4.73, -4.59, -3.68], // Interstellar Colony Ship
    [-2.29, 8.68, 2.35], // Invention Contest
    [6.23, 0.72, 2.5], // Inventors' Guild
    [6.19, 2.43, -4.17], // Investment Loan
    [1.97, -2.95, -11.27], // Io Mining Industries
    [11.71, 0.72, -0.01], // Lagrange Observatory
    [-18.87, -0.47, 0.63], // Land Claim
    [5.14, -0.81, -1.77], // Lightning Harvest
    [4.72, -1.25, -8.06], // Mars University
    [5.13, 13.54, 1.37], // Mass Converter
    [17.83, 4.26, 4.26], // Media Archives
    [-1.55, -12.45, 1.15], // Media Group
    [6.71, 7.91, 1.12], // Medical Lab
    [-8.47, -7.02, 12.94], // Mine
    [-11.14, 2.67, 4.78], // Mineral Deposit
    [-10.63, 7.52, 12.76], // Mining Area
    [-0.7, -3.46, 1.4], // Miranda Resort
    [1.01, -22.84, -7.43], // Olympus Conference
    [6.62, -2.81, 0.52], // Physics Complex
    [-4.13, 2.48, 1.09], // Power Infrastructure
    [3.77, 1.51, -0.02], // Power Supply Consortium
    [-4.88, -10.89, -2.0], // Protected Habitats
    [4.57, 0.18, -4.51], // Quantum Extractor
    [-5.95, -3.3, -0.19], // Rad-Suits
    [10.24, 10.2, 7.14], // Research
    [0.91, 1.5, 4.02], // Restricted Area
    [5.35, -17.28, -11.86], // Robotic Workforce
    [-19.65, -5.79, 2.45], // Sabotage
    [4.41, 1.5, 0.05], // Satellites
    [7.27, 1.95, 2.21], // Security Fleet
    [-12.28, -11.98, -5.92], // Space Elevator
    [5.21, 0.09, 2.94], // Space Station
    [9.55, -4.66, 1.31], // Sponsors
    [0.82, -1.16, 1.67], // Standard Technology
    [-0.82, 0.31, 1.8], // Tardigrades
    [2.74, 11.96, -5.55], // Technology Demonstration
    [22.61, 3.69, 2.38], // Terraforming Ganymede
    [5.53, 0.36, 3.13], // Titanium Mine
    [5.15, -4.02, 0.27], // Toll Station
    [7.61, -2.41, 1.3], // Trans-Neptune Probe
    [-1.85, -5.41, 0.2], // Tropical Resort
    [1.3, -0.96, -5.39], // Vesta Shipyard
    [-5.03, 9.03, 5.3], // Viral Enhancers
    [-21.0, -8.54, 3.91], // Virus
    [0.0, 0.0, 0.0], // Penguins
    [0.0, 0.0, 0.0], // Self-replicating Robots
    [0.0, 0.0, 0.0], // Small Asteroid
    [0.0, 0.0, 0.0], // Snow Algae
    [0.0, 0.0, 0.0], // Dusk Laser Mining
    [0.0, 0.0, 0.0], // Mercurian Alloys
    [0.0, 0.0, 0.0], // Rego Plastics
    [0.0, 0.0, 0.0], // Interplanetary Trade
    [0.0, 0.0, 0.0], // Orbital Cleanup
    [0.0, 0.0, 0.0], // Project Inspection
    [0.0, 0.0, 0.0], // Hi-Tech Lab
    [0.0, 0.0, 0.0], // Energy Market
    [0.0, 0.0, 0.0], // Law Suit
    [0.0, 0.0, 0.0], // Stanford Torus
    [0.0, 0.0, 0.0], // Asteroid Hollowing
    [0.0, 0.0, 0.0], // Asteroid Rights
    [0.0, 0.0, 0.0], // Comet Aiming
    [0.0, 0.0, 0.0], // Cutting Edge Technology
    [0.0, 0.0, 0.0], // Crash Site Cleanup
    [0.0, 0.0, 0.0], // Directed Impactors
    [0.0, 0.0, 0.0], // Field-Capped City
    [0.0, 0.0, 0.0], // Magnetic Shield
    [0.0, 0.0, 0.0], // Meltworks
    [0.0, 0.0, 0.0], // Mohole Lake
    [0.0, 0.0, 0.0], // Diversity Support
    [0.0, 0.0, 0.0], // Jovian Embassy
    [0.0, 0.0, 0.0], // Topsoil Contract
    [0.0, 0.0, 0.0], // Imported Nutrients
    [0.0, 0.0, 0.0], // Asteroid Deflection System
    [0.0, 0.0, 0.0], // Sub-Crust Measurements
    [0.0, 0.0, 0.0], // Potatoes
    [0.0, 0.0, 0.0], // Meat Industry
    [0.0, 0.0, 0.0], // Advertising
    [0.0, 0.0, 0.0], // Deimos Down:promo
    [0.0, 0.0, 0.0], // Great Dam:promo
    [0.0, 0.0, 0.0], // Magnetic Field Generators:promo
    [0.0, 0.0, 0.0], // Saturn Surfing
    [0.0, 0.0, 0.0], // Bio Printing Facility
    [0.0, 0.0, 0.0], // Bactoviral Research
    [0.0, 0.0, 0.0], // Harvest
    [0.0, 0.0, 0.0], // Outdoor Sports
    [0.0, 0.0, 0.0], // 16 Psyche
    [0.0, 0.0, 0.0], // Robot Pollinators
    [0.0, 0.0, 0.0], // Supercapacitors
    [0.0, 0.0, 0.0], // Aqueduct Systems
    [0.0, 0.0, 0.0], // Astra Mechanica
    [0.0, 0.0, 0.0], // St. Joseph of Cupertino Mission
    [0.0, 0.0, 0.0], // Carbon Nanosystems
    [0.0, 0.0, 0.0], // Cyberia Systems
    [0.0, 0.0, 0.0], // Hermetic Order of Mars
    [0.0, 0.0, 0.0], // Homeostasis Bureau
    [0.0, 0.0, 0.0], // Kaguya Tech
    [0.0, 0.0, 0.0], // Mars Nomads
    [0.0, 0.0, 0.0], // Neptunian Power Consultants
    [0.0, 0.0, 0.0], // Martian Lumber Corp
    [0.0, 0.0, 0.0], // Red Ships
    [0.0, 0.0, 0.0], // Solar Logistics
    [0.0, 0.0, 0.0], // Teslaract
    [0.0, 0.0, 0.0], // Directed Heat Usage
    [0.0, 0.0, 0.0], // Icy Impactors
    [0.0, 0.0, 0.0], // Soil Enrichment
    [0.0, 0.0, 0.0], // City Parks
    [0.0, 0.0, 0.0], // Supermarkets
    [0.0, 0.0, 0.0], // Hospitals
    [0.0, 0.0, 0.0], // Casinos
    [0.0, 0.0, 0.0], // Public Baths
    [0.0, 0.0, 0.0], // Protected Growth
    [0.0, 0.0, 0.0], // Vermin
    [0.0, 0.0, 0.0], // Public Plans
    [0.0, 0.0, 0.0], // Static Harvesting
    [0.0, 0.0, 0.0], // Weather Balloons
    [0.0, 0.0, 0.0], // Sterling Vents
    [0.0, 0.0, 0.0], // Shipment to Earth
    [0.0, 0.0, 0.0], // SF Memorial
    [0.0, 0.0, 0.0], // House Printing
    [0.0, 0.0, 0.0], // Space Hotels
    [0.0, 0.0, 0.0], // Martian Survey
    [0.0, 0.0, 0.0], // Research Coordination
    [0.0, 0.0, 0.0], // Lava Tube Settlement
    [0.0, 0.0, 0.0], // Psychrophiles
    [0.0, 0.0, 0.0], // Ishtar Expedition
    [0.0, 0.0, 0.0], // Cloud Tourism
    [0.0, 0.0, 0.0], // Floating Refinery
    [0.0, 0.0, 0.0], // Stratospheric Expedition
    [0.0, 0.0, 0.0], // Unexpected Application
    [0.0, 0.0, 0.0], // Venus Orbital Survey
    [0.0, 0.0, 0.0], // Venus Shuttles
    [0.0, 0.0, 0.0], // Aerial Mappers
    [0.0, 0.0, 0.0], // Aerosport Tournament
    [0.0, 0.0, 0.0], // Air-Scrapping Expedition
    [0.0, 0.0, 0.0], // Atalanta Planitia Lab
    [0.0, 0.0, 0.0], // Atmoscoop
    [0.0, 0.0, 0.0], // Comet for Venus
    [0.0, 0.0, 0.0], // Corroder Suits
    [0.0, 0.0, 0.0], // Dawn City
    [0.0, 0.0, 0.0], // Deuterium Export
    [0.0, 0.0, 0.0], // Dirigibles
    [0.0, 0.0, 0.0], // Extractor Balloons
    [0.0, 0.0, 0.0], // Extremophiles
    [0.0, 0.0, 0.0], // Floating Habs
    [0.0, 0.0, 0.0], // Forced Precipitation
    [0.0, 0.0, 0.0], // Freyja Biodomes
    [0.0, 0.0, 0.0], // Giant Solar Shade
    [0.0, 0.0, 0.0], // GHG Import From Venus
    [0.0, 0.0, 0.0], // Gyropolis
    [0.0, 0.0, 0.0], // Hydrogen to Venus
    [0.0, 0.0, 0.0], // Io Sulphur Research
    [0.0, 0.0, 0.0], // Ishtar Mining
    [0.0, 0.0, 0.0], // Jet Stream Microscrappers
    [0.0, 0.0, 0.0], // Luna Metropolis
    [0.0, 0.0, 0.0], // Local Shading
    [0.0, 0.0, 0.0], // Maxwell Base
    [0.0, 0.0, 0.0], // Rotator Impacts
    [0.0, 0.0, 0.0], // Sister Planet Support
    [0.0, 0.0, 0.0], // Solarnet
    [0.0, 0.0, 0.0], // Spin-Inducing Asteroid
    [0.0, 0.0, 0.0], // Sponsored Academies
    [0.0, 0.0, 0.0], // Stratopolis
    [0.0, 0.0, 0.0], // Stratospheric Birds
    [0.0, 0.0, 0.0], // Sulphur-Eating Bacteria
    [0.0, 0.0, 0.0], // Sulphur Exports
    [0.0, 0.0, 0.0], // Terraforming Contract
    [0.0, 0.0, 0.0], // Thermophiles
    [0.0, 0.0, 0.0], // Venus Governor
    [0.0, 0.0, 0.0], // Venusian Animals
    [0.0, 0.0, 0.0], // Venusian Insects
    [0.0, 0.0, 0.0], // Venusian Plants
    [0.0, 0.0, 0.0], // Venus Magnetizer
    [0.0, 0.0, 0.0], // Venus Soils
    [0.0, 0.0, 0.0], // Venus Waystation
    [0.0, 0.0, 0.0], // Water to Venus
    [0.0, 0.0, 0.0], // Luxury Foods
    [0.0, 0.0, 0.0], // Neutralizer Factory
    [0.0, 0.0, 0.0], // Orbital Reflectors
    [0.0, 0.0, 0.0], // Omnicourt
    [0.0, 0.0, 0.0], // Mining Quota
    [0.0, 0.0, 0.0], // Ceres Tech Market
    [0.0, 0.0, 0.0], // L1 Trade Terminal
    [0.0, 0.0, 0.0], // Microgravity Nutrition
    [0.0, 0.0, 0.0], // Soil Studies
    [0.0, 0.0, 0.0], // Venus Allies
    [0.0, 0.0, 0.0], // Venus Trade Hub
    [0.0, 0.0, 0.0], // Airliners
    [0.0, 0.0, 0.0], // Air Raid
    [0.0, 0.0, 0.0], // Atmo Collectors
    [0.0, 0.0, 0.0], // Community Services
    [0.0, 0.0, 0.0], // Conscription
    [0.0, 0.0, 0.0], // Corona Extractor
    [0.0, 0.0, 0.0], // Cryo-Sleep
    [0.0, 0.0, 0.0], // Earth Elevator
    [0.0, 0.0, 0.0], // Ecology Research
    [0.0, 0.0, 0.0], // Floater Leasing
    [0.0, 0.0, 0.0], // Floater Prototypes
    [0.0, 0.0, 0.0], // Floater Technology
    [0.0, 0.0, 0.0], // Galilean Waystation
    [0.0, 0.0, 0.0], // Heavy Taxation
    [0.0, 0.0, 0.0], // Ice Moon Colony
    [0.0, 0.0, 0.0], // Impactor Swarm
    [0.0, 0.0, 0.0], // Interplanetary Colony Ship
    [0.0, 0.0, 0.0], // Jovian Lanterns
    [0.0, 0.0, 0.0], // Jupiter Floating Station
    [0.0, 0.0, 0.0], // Luna Governor
    [0.0, 0.0, 0.0], // Lunar Exports
    [0.0, 0.0, 0.0], // Lunar Mining
    [0.0, 0.0, 0.0], // Martian Zoo
    [0.0, 0.0, 0.0], // Market Manipulation
    [0.0, 0.0, 0.0], // Mining Colony
    [0.0, 0.0, 0.0], // Minority Refuge
    [0.0, 0.0, 0.0], // Molecular Printing
    [0.0, 0.0, 0.0], // Nitrogen from Titan
    [0.0, 0.0, 0.0], // Pioneer Settlement
    [0.0, 0.0, 0.0], // Productive Outpost
    [0.0, 0.0, 0.0], // Quantum Communications
    [0.0, 0.0, 0.0], // Red Spot Observatory
    [0.0, 0.0, 0.0], // Research Colony
    [0.0, 0.0, 0.0], // Rim Freighters
    [0.0, 0.0, 0.0], // Refugee Camps
    [0.0, 0.0, 0.0], // Solar Probe
    [0.0, 0.0, 0.0], // Solar Reflectors
    [0.0, 0.0, 0.0], // Sky Docks
    [0.0, 0.0, 0.0], // Space Port
    [0.0, 0.0, 0.0], // Space Port Colony
    [0.0, 0.0, 0.0], // Spin-off Department
    [0.0, 0.0, 0.0], // Sub-zero Salt Fish
    [0.0, 0.0, 0.0], // Titan Air-scrapping
    [0.0, 0.0, 0.0], // Titan Floating Launch-pad
    [0.0, 0.0, 0.0], // Titan Shuttles
    [0.0, 0.0, 0.0], // Trading Colony
    [0.0, 0.0, 0.0], // Trade Envoys
    [0.0, 0.0, 0.0], // Urban Decomposers
    [0.0, 0.0, 0.0], // Warp Drive
    [0.0, 0.0, 0.0], // Summit Logistics
    [0.0, 0.0, 0.0], // Red Appeasement
    [0.0, 0.0, 0.0], // GHG Shipment
    [0.0, 0.0, 0.0], // Sponsoring Nation
    [0.0, 0.0, 0.0], // Colonial Representation
    [0.0, 0.0, 0.0], // Envoys From Venus
    [0.0, 0.0, 0.0], // Colonial Envoys
    [0.0, 0.0, 0.0], // Special Permit
    [0.0, 0.0, 0.0], // Frontier Town
    [0.0, 0.0, 0.0], // Jovian Envoys
    [0.0, 0.0, 0.0], // WG Project
    [0.0, 0.0, 0.0], // Aerial Lenses
    [0.0, 0.0, 0.0], // Banned Delegate
    [0.0, 0.0, 0.0], // Cultural Metropolis
    [0.0, 0.0, 0.0], // Diaspora Movement
    [0.0, 0.0, 0.0], // Event Analysts
    [0.0, 0.0, 0.0], // GMO Contract
    [0.0, 0.0, 0.0], // Martian Media Center
    [0.0, 0.0, 0.0], // Parliament Hall
    [0.0, 0.0, 0.0], // PR Office
    [0.0, 0.0, 0.0], // Political Alliance
    [0.0, 0.0, 0.0], // Public Celebrations
    [0.0, 0.0, 0.0], // Recruitment
    [0.0, 0.0, 0.0], // Red Tourism Wave
    [0.0, 0.0, 0.0], // Sponsored Mohole
    [0.0, 0.0, 0.0], // Supported Research
    [0.0, 0.0, 0.0], // Wildlife Dome
    [0.0, 0.0, 0.0], // Vote Of No Confidence
];

/// `Mind::draft` for games of 2.
const DUEL_DRAFT: [[f64; 3]; CARDS_LEARNED] = [
    [-6.05, 0.2, 0.83], // Adaptation Technology
    [3.89, -15.9, -9.71], // Adapted Lichen
    [16.38, -2.44, -2.84], // Advanced Ecosystems
    [7.5, 1.63, 1.98], // Aerobraked Ammonia Asteroid
    [-17.32, -2.55, 2.07], // Ants
    [5.68, 2.28, 2.52], // Aquifer Pumping
    [1.17, 1.94, -6.45], // Algae
    [1.2, 0.39, -2.58], // ArchaeBacteria
    [-7.86, 7.64, -27.88], // Arctic Algae
    [-0.14, -1.17, -0.01], // Artificial Lake
    [7.32, -11.07, -0.62], // Artificial Photosynthesis
    [-25.28, -2.63, -8.39], // Asteroid
    [-5.54, -10.24, -5.69], // Asteroid Mining
    [9.64, -1.68, -6.21], // Beam From A Thorium Asteroid
    [-22.95, -4.8, -2.33], // Big Asteroid
    [1.62, 9.55, -1.2], // Biomass Combustors
    [1.89, 20.61, -1.21], // Birds
    [0.03, 2.14, 2.4], // Black Polar Dust
    [10.22, -5.69, 0.41], // Breathing Filters
    [-6.78, 10.85, -7.37], // Bushes
    [0.31, 6.22, 2.29], // Capital
    [-2.1, 2.47, 3.86], // Carbonate Processing
    [2.35, -1.54, -8.47], // Cloud Seeding
    [3.61, -10.34, -9.57], // Colonizer Training Camp
    [-14.35, 0.71, -13.17], // Comet
    [6.37, 5.35, -19.47], // Convoy From Europa
    [-3.1, -10.14, 7.22], // Cupola City
    [-45.99, -7.23, -3.66], // Decomposers
    [-10.19, -23.86, -13.86], // Deep Well Heating
    [-39.59, -7.7, 1.83], // Deimos Down
    [5.32, -3.3, 16.24], // Designed Microorganisms
    [0.23, 4.68, 2.27], // Domed Crater
    [8.46, 1.96, 1.61], // Dust Seals
    [-16.25, 2.83, 5.7], // Ecological Zone
    [8.8, -3.28, 2.72], // Energy Saving
    [-16.38, -3.85, -1.44], // Eos Chasma National Park
    [0.99, -0.51, 3.27], // Equatorial Magnetizer
    [5.92, -6.23, 2.25], // Extreme-Cold Fungus
    [14.75, 17.93, -2.17], // Farming
    [-14.16, 18.31, -3.31], // Fish
    [4.48, 1.05, -4.23], // Flooding
    [-30.55, -3.63, 2.89], // Food Factory
    [7.98, -5.64, -1.83], // Fusion Power
    [5.77, -2.89, -7.25], // Fueled Generators
    [21.48, -4.61, -2.21], // Ganymede Colony
    [4.99, -10.86, -1.94], // Geothermal Power
    [1.75, 3.41, 3.31], // GHG Factories
    [3.53, -1.1, -3.67], // GHG Producing Bacteria
    [-50.16, 1.58, 0.56], // Giant Ice Asteroid
    [7.2, -6.93, -1.78], // Giant Space Mirror
    [-13.55, -3.88, -7.38], // Grass
    [-1.69, -1.86, 1.48], // Great Dam
    [21.51, -8.96, -5.08], // Greenhouses
    [-24.99, 5.06, -3.85], // Heather
    [1.15, 0.88, -5.49], // Heat Trappers
    [-9.76, 1.98, -2.17], // Herbivores
    [-19.52, -1.04, -5.87], // Ice Asteroid
    [5.16, 0.42, 2.53], // Ice Cap Melting
    [18.83, 2.37, -0.03], // Immigrant City
    [22.79, -1.93, -3.88], // Immigration Shuttles
    [-7.21, -8.78, -20.52], // Imported GHG
    [4.33, 1.46, -10.58], // Imported Hydrogen
    [20.67, -9.6, -4.05], // Imported Nitrogen
    [3.73, 1.58, 0.55], // Import of Advanced GHG
    [2.66, -23.57, 11.02], // Industrial Microbes
    [17.38, 12.38, -0.98], // Insects
    [3.25, -1.68, 2.2], // Insulation
    [2.88, -2.22, 1.67], // Ironworks
    [-3.31, 21.81, -12.47], // Kelp Farming
    [11.02, 13.62, 0.77], // Lake Marineris
    [59.76, 30.17, 11.81], // Large Convoy
    [-26.24, 0.25, -5.27], // Lava Flows
    [0.4, -4.71, -3.18], // Lichen
    [-27.88, -17.67, -14.65], // Livestock
    [-16.21, 0.71, 3.39], // Local Heat Trapping
    [7.24, 0.23, -6.02], // Lunar Beam
    [5.89, -0.42, 1.94], // Magnetic Field Dome
    [-0.62, -6.89, 1.3], // Magnetic Field Generators
    [7.98, 28.52, 4.52], // Mangrove
    [2.13, 1.89, 3.92], // Martian Rails
    [3.96, 4.37, -3.76], // Methane From Titan
    [5.5, 1.01, 3.55], // Micro-Mills
    [-18.3, -4.65, -10.99], // Mining Expedition
    [9.17, -15.73, -8.14], // Mining Rights
    [5.5, -11.3, -12.49], // Mohole Area
    [6.37, -8.31, -5.5], // Moss
    [-10.95, 11.17, 17.79], // Natural Preserve
    [9.5, -0.59, 2.94], // Nitrite Reducing Bacteria
    [7.22, 23.41, -4.82], // Nitrogen-Rich Asteroid
    [-6.23, 6.73, 1.47], // Nitrophilic Moss
    [-9.49, -15.77, 2.03], // Noctis City
    [-17.39, -9.95, -1.37], // Noctis Farming
    [6.96, -1.84, 0.94], // Nuclear Power
    [-19.27, 19.44, 31.4], // Nuclear Zone
    [28.11, 28.97, 1.67], // Open City
    [-1.82, 0.94, 4.92], // Optimal Aerobraking
    [5.55, -6.2, 1.96], // Ore Processor
    [-6.66, -1.15, -1.44], // Permafrost Extraction
    [5.01, -9.09, -6.92], // Peroxide Power
    [5.53, 21.84, 2.14], // Pets
    [-0.54, -0.71, 1.77], // Phobos Space Haven
    [-25.28, -7.07, -2.76], // Plantation
    [-0.05, -3.04, 2.16], // Power Grid
    [-2.66, -7.03, 8.88], // Power Plant
    [-8.7, 9.79, 0.83], // Predators
    [-29.94, 9.45, 4.34], // Protected Valley
    [-0.54, -0.95, 0.34], // Rad-Chem Factory
    [9.93, -4.63, -0.32], // Regolith Eaters
    [-14.27, -0.19, -2.68], // Release of Inert Gases
    [-21.79, 27.75, 11.94], // Research Outpost
    [14.87, 5.8, -0.9], // Rover Construction
    [7.3, -2.23, 3.07], // Search For Life
    [3.83, -3.72, 2.67], // Shuttles
    [4.99, 15.85, -1.69], // Small Animals
    [5.94, 3.31, 3.74], // Soil Factory
    [-7.03, -5.01, 2.14], // Solar Power
    [4.56, -5.35, -0.82], // Solar Wind Power
    [4.0, 2.32, 1.41], // Soletta
    [6.89, 1.5, 0.4], // Space Mirrors
    [7.92, 2.23, 2.44], // Special Design
    [1.54, -6.81, 3.43], // Steelworks
    [1.32, -7.43, -14.61], // Strip Mine
    [-0.82, -0.8, -6.32], // Subterranean Reservoir
    [-1.11, 1.5, 3.51], // Symbiotic Fungus
    [2.58, -7.94, -1.48], // Tectonic Stress Power
    [-23.13, -5.58, -12.65], // Towing A Comet
    [7.35, 5.86, -10.68], // Trees
    [1.63, -9.79, -13.45], // Tundra Farming
    [-0.93, -5.95, 2.07], // Underground City
    [-1.15, 2.61, 3.21], // Underground Detonations
    [-9.93, -5.4, 0.23], // Urbanized Area
    [15.98, -2.0, -1.84], // Water Import From Europa
    [0.68, 0.18, 3.01], // Water Splitting Plant
    [-2.08, -5.66, -1.21], // Wave Power
    [6.83, 1.06, -0.24], // Windmills
    [3.03, 3.63, 0.06], // Worms
    [21.88, -1.05, 0.18], // Zeppelins
    [8.85, -5.18, 6.75], // Acquired Company
    [-11.3, -15.22, -4.5], // Advanced Alloys
    [-2.79, 26.0, 10.58], // AI Central
    [17.24, 24.26, 3.06], // Anti-Gravity Technology
    [-15.09, -5.27, -1.81], // Asteroid Mining Consortium
    [2.42, -2.93, 1.67], // Bribed Committee
    [8.04, -8.04, 7.58], // Building Industries
    [18.5, 25.98, 4.91], // Business Contacts
    [-0.45, 2.23, 3.37], // Business Network
    [-14.97, -6.09, 0.12], // Callisto Penal Mines
    [-1.64, 2.91, 3.25], // Caretaker Contract
    [4.63, -5.34, -0.47], // Cartel
    [-4.17, -4.97, 3.27], // CEO's Favorite Project
    [0.64, -7.74, -6.03], // Commercial District
    [-1.58, -9.57, 5.94], // Corporate Stronghold
    [0.08, 10.13, 19.15], // Development Center
    [-24.9, 29.61, 18.02], // Earth Catapult
    [-12.62, -8.78, 0.86], // Earth Office
    [2.61, -18.77, -8.01], // Electro Catapult
    [2.16, 3.33, 10.35], // Energy Tapping
    [11.96, -3.97, 3.35], // Fuel Factory
    [11.93, -7.15, -9.9], // Gene Repair
    [3.86, -0.91, 11.4], // Great Escarpment Consortium
    [8.8, -5.55, 26.45], // Hackers
    [-18.66, 2.88, 8.48], // Hired Raiders
    [-2.78, -12.91, -13.64], // Indentured Workers
    [-13.43, -17.07, -17.33], // Industrial Center
    [12.31, -5.79, -2.96], // Interstellar Colony Ship
    [7.49, 24.26, 10.1], // Invention Contest
    [3.9, -0.33, 3.94], // Inventors' Guild
    [-10.51, -9.53, -3.24], // Investment Loan
    [9.92, -10.48, -21.91], // Io Mining Industries
    [7.32, 7.6, 1.77], // Lagrange Observatory
    [-18.19, -1.75, 0.54], // Land Claim
    [4.17, -0.61, -2.55], // Lightning Harvest
    [16.95, 11.62, 4.63], // Mars University
    [12.22, 33.58, 10.81], // Mass Converter
    [13.75, -1.19, 1.88], // Media Archives
    [-14.04, -4.13, 2.66], // Media Group
    [32.41, 17.47, 8.0], // Medical Lab
    [-2.68, -21.64, 1.21], // Mine
    [-19.52, -4.62, 5.77], // Mineral Deposit
    [-18.16, 2.99, 15.34], // Mining Area
    [6.57, 5.51, 1.32], // Miranda Resort
    [3.23, -28.57, 6.5], // Olympus Conference
    [3.6, -3.58, 2.61], // Physics Complex
    [-4.68, 0.87, 1.97], // Power Infrastructure
    [1.87, 0.82, 2.35], // Power Supply Consortium
    [4.62, -7.08, 1.58], // Protected Habitats
    [11.38, 1.41, -2.68], // Quantum Extractor
    [-12.46, -5.22, -0.03], // Rad-Suits
    [23.98, 26.78, 12.78], // Research
    [-5.96, 14.97, 23.06], // Restricted Area
    [5.48, -16.81, -14.76], // Robotic Workforce
    [-18.01, 3.52, 5.2], // Sabotage
    [2.75, 2.21, 1.66], // Satellites
    [5.79, 0.52, 2.24], // Security Fleet
    [-2.89, -26.88, -24.3], // Space Elevator
    [3.54, -1.99, 3.56], // Space Station
    [8.81, -10.02, 10.69], // Sponsors
    [3.39, -1.35, 3.5], // Standard Technology
    [1.08, -2.5, 4.79], // Tardigrades
    [16.86, 29.92, 0.19], // Technology Demonstration
    [37.39, 2.43, -0.34], // Terraforming Ganymede
    [11.88, -6.92, -0.9], // Titanium Mine
    [6.44, -1.74, 3.77], // Toll Station
    [15.85, -0.85, 1.24], // Trans-Neptune Probe
    [-6.17, -4.68, 1.68], // Tropical Resort
    [6.44, -0.42, -2.73], // Vesta Shipyard
    [-7.49, 20.73, 3.95], // Viral Enhancers
    [-43.18, -20.21, 1.34], // Virus
    [0.0, 0.0, 0.0], // Penguins
    [0.0, 0.0, 0.0], // Self-replicating Robots
    [0.0, 0.0, 0.0], // Small Asteroid
    [0.0, 0.0, 0.0], // Snow Algae
    [0.0, 0.0, 0.0], // Dusk Laser Mining
    [0.0, 0.0, 0.0], // Mercurian Alloys
    [0.0, 0.0, 0.0], // Rego Plastics
    [0.0, 0.0, 0.0], // Interplanetary Trade
    [0.0, 0.0, 0.0], // Orbital Cleanup
    [0.0, 0.0, 0.0], // Project Inspection
    [0.0, 0.0, 0.0], // Hi-Tech Lab
    [0.0, 0.0, 0.0], // Energy Market
    [0.0, 0.0, 0.0], // Law Suit
    [0.0, 0.0, 0.0], // Stanford Torus
    [0.0, 0.0, 0.0], // Asteroid Hollowing
    [0.0, 0.0, 0.0], // Asteroid Rights
    [0.0, 0.0, 0.0], // Comet Aiming
    [0.0, 0.0, 0.0], // Cutting Edge Technology
    [0.0, 0.0, 0.0], // Crash Site Cleanup
    [0.0, 0.0, 0.0], // Directed Impactors
    [0.0, 0.0, 0.0], // Field-Capped City
    [0.0, 0.0, 0.0], // Magnetic Shield
    [0.0, 0.0, 0.0], // Meltworks
    [0.0, 0.0, 0.0], // Mohole Lake
    [0.0, 0.0, 0.0], // Diversity Support
    [0.0, 0.0, 0.0], // Jovian Embassy
    [0.0, 0.0, 0.0], // Topsoil Contract
    [0.0, 0.0, 0.0], // Imported Nutrients
    [0.0, 0.0, 0.0], // Asteroid Deflection System
    [0.0, 0.0, 0.0], // Sub-Crust Measurements
    [0.0, 0.0, 0.0], // Potatoes
    [0.0, 0.0, 0.0], // Meat Industry
    [0.0, 0.0, 0.0], // Advertising
    [0.0, 0.0, 0.0], // Deimos Down:promo
    [0.0, 0.0, 0.0], // Great Dam:promo
    [0.0, 0.0, 0.0], // Magnetic Field Generators:promo
    [0.0, 0.0, 0.0], // Saturn Surfing
    [0.0, 0.0, 0.0], // Bio Printing Facility
    [0.0, 0.0, 0.0], // Bactoviral Research
    [0.0, 0.0, 0.0], // Harvest
    [0.0, 0.0, 0.0], // Outdoor Sports
    [0.0, 0.0, 0.0], // 16 Psyche
    [0.0, 0.0, 0.0], // Robot Pollinators
    [0.0, 0.0, 0.0], // Supercapacitors
    [0.0, 0.0, 0.0], // Aqueduct Systems
    [0.0, 0.0, 0.0], // Astra Mechanica
    [0.0, 0.0, 0.0], // St. Joseph of Cupertino Mission
    [0.0, 0.0, 0.0], // Carbon Nanosystems
    [0.0, 0.0, 0.0], // Cyberia Systems
    [0.0, 0.0, 0.0], // Hermetic Order of Mars
    [0.0, 0.0, 0.0], // Homeostasis Bureau
    [0.0, 0.0, 0.0], // Kaguya Tech
    [0.0, 0.0, 0.0], // Mars Nomads
    [0.0, 0.0, 0.0], // Neptunian Power Consultants
    [0.0, 0.0, 0.0], // Martian Lumber Corp
    [0.0, 0.0, 0.0], // Red Ships
    [0.0, 0.0, 0.0], // Solar Logistics
    [0.0, 0.0, 0.0], // Teslaract
    [0.0, 0.0, 0.0], // Directed Heat Usage
    [0.0, 0.0, 0.0], // Icy Impactors
    [0.0, 0.0, 0.0], // Soil Enrichment
    [0.0, 0.0, 0.0], // City Parks
    [0.0, 0.0, 0.0], // Supermarkets
    [0.0, 0.0, 0.0], // Hospitals
    [0.0, 0.0, 0.0], // Casinos
    [0.0, 0.0, 0.0], // Public Baths
    [0.0, 0.0, 0.0], // Protected Growth
    [0.0, 0.0, 0.0], // Vermin
    [0.0, 0.0, 0.0], // Public Plans
    [0.0, 0.0, 0.0], // Static Harvesting
    [0.0, 0.0, 0.0], // Weather Balloons
    [0.0, 0.0, 0.0], // Sterling Vents
    [0.0, 0.0, 0.0], // Shipment to Earth
    [0.0, 0.0, 0.0], // SF Memorial
    [0.0, 0.0, 0.0], // House Printing
    [0.0, 0.0, 0.0], // Space Hotels
    [0.0, 0.0, 0.0], // Martian Survey
    [0.0, 0.0, 0.0], // Research Coordination
    [0.0, 0.0, 0.0], // Lava Tube Settlement
    [0.0, 0.0, 0.0], // Psychrophiles
    [0.0, 0.0, 0.0], // Ishtar Expedition
    [0.0, 0.0, 0.0], // Cloud Tourism
    [0.0, 0.0, 0.0], // Floating Refinery
    [0.0, 0.0, 0.0], // Stratospheric Expedition
    [0.0, 0.0, 0.0], // Unexpected Application
    [0.0, 0.0, 0.0], // Venus Orbital Survey
    [0.0, 0.0, 0.0], // Venus Shuttles
    [0.0, 0.0, 0.0], // Aerial Mappers
    [0.0, 0.0, 0.0], // Aerosport Tournament
    [0.0, 0.0, 0.0], // Air-Scrapping Expedition
    [0.0, 0.0, 0.0], // Atalanta Planitia Lab
    [0.0, 0.0, 0.0], // Atmoscoop
    [0.0, 0.0, 0.0], // Comet for Venus
    [0.0, 0.0, 0.0], // Corroder Suits
    [0.0, 0.0, 0.0], // Dawn City
    [0.0, 0.0, 0.0], // Deuterium Export
    [0.0, 0.0, 0.0], // Dirigibles
    [0.0, 0.0, 0.0], // Extractor Balloons
    [0.0, 0.0, 0.0], // Extremophiles
    [0.0, 0.0, 0.0], // Floating Habs
    [0.0, 0.0, 0.0], // Forced Precipitation
    [0.0, 0.0, 0.0], // Freyja Biodomes
    [0.0, 0.0, 0.0], // Giant Solar Shade
    [0.0, 0.0, 0.0], // GHG Import From Venus
    [0.0, 0.0, 0.0], // Gyropolis
    [0.0, 0.0, 0.0], // Hydrogen to Venus
    [0.0, 0.0, 0.0], // Io Sulphur Research
    [0.0, 0.0, 0.0], // Ishtar Mining
    [0.0, 0.0, 0.0], // Jet Stream Microscrappers
    [0.0, 0.0, 0.0], // Luna Metropolis
    [0.0, 0.0, 0.0], // Local Shading
    [0.0, 0.0, 0.0], // Maxwell Base
    [0.0, 0.0, 0.0], // Rotator Impacts
    [0.0, 0.0, 0.0], // Sister Planet Support
    [0.0, 0.0, 0.0], // Solarnet
    [0.0, 0.0, 0.0], // Spin-Inducing Asteroid
    [0.0, 0.0, 0.0], // Sponsored Academies
    [0.0, 0.0, 0.0], // Stratopolis
    [0.0, 0.0, 0.0], // Stratospheric Birds
    [0.0, 0.0, 0.0], // Sulphur-Eating Bacteria
    [0.0, 0.0, 0.0], // Sulphur Exports
    [0.0, 0.0, 0.0], // Terraforming Contract
    [0.0, 0.0, 0.0], // Thermophiles
    [0.0, 0.0, 0.0], // Venus Governor
    [0.0, 0.0, 0.0], // Venusian Animals
    [0.0, 0.0, 0.0], // Venusian Insects
    [0.0, 0.0, 0.0], // Venusian Plants
    [0.0, 0.0, 0.0], // Venus Magnetizer
    [0.0, 0.0, 0.0], // Venus Soils
    [0.0, 0.0, 0.0], // Venus Waystation
    [0.0, 0.0, 0.0], // Water to Venus
    [0.0, 0.0, 0.0], // Luxury Foods
    [0.0, 0.0, 0.0], // Neutralizer Factory
    [0.0, 0.0, 0.0], // Orbital Reflectors
    [0.0, 0.0, 0.0], // Omnicourt
    [0.0, 0.0, 0.0], // Mining Quota
    [0.0, 0.0, 0.0], // Ceres Tech Market
    [0.0, 0.0, 0.0], // L1 Trade Terminal
    [0.0, 0.0, 0.0], // Microgravity Nutrition
    [0.0, 0.0, 0.0], // Soil Studies
    [0.0, 0.0, 0.0], // Venus Allies
    [0.0, 0.0, 0.0], // Venus Trade Hub
    [0.0, 0.0, 0.0], // Airliners
    [0.0, 0.0, 0.0], // Air Raid
    [0.0, 0.0, 0.0], // Atmo Collectors
    [0.0, 0.0, 0.0], // Community Services
    [0.0, 0.0, 0.0], // Conscription
    [0.0, 0.0, 0.0], // Corona Extractor
    [0.0, 0.0, 0.0], // Cryo-Sleep
    [0.0, 0.0, 0.0], // Earth Elevator
    [0.0, 0.0, 0.0], // Ecology Research
    [0.0, 0.0, 0.0], // Floater Leasing
    [0.0, 0.0, 0.0], // Floater Prototypes
    [0.0, 0.0, 0.0], // Floater Technology
    [0.0, 0.0, 0.0], // Galilean Waystation
    [0.0, 0.0, 0.0], // Heavy Taxation
    [0.0, 0.0, 0.0], // Ice Moon Colony
    [0.0, 0.0, 0.0], // Impactor Swarm
    [0.0, 0.0, 0.0], // Interplanetary Colony Ship
    [0.0, 0.0, 0.0], // Jovian Lanterns
    [0.0, 0.0, 0.0], // Jupiter Floating Station
    [0.0, 0.0, 0.0], // Luna Governor
    [0.0, 0.0, 0.0], // Lunar Exports
    [0.0, 0.0, 0.0], // Lunar Mining
    [0.0, 0.0, 0.0], // Martian Zoo
    [0.0, 0.0, 0.0], // Market Manipulation
    [0.0, 0.0, 0.0], // Mining Colony
    [0.0, 0.0, 0.0], // Minority Refuge
    [0.0, 0.0, 0.0], // Molecular Printing
    [0.0, 0.0, 0.0], // Nitrogen from Titan
    [0.0, 0.0, 0.0], // Pioneer Settlement
    [0.0, 0.0, 0.0], // Productive Outpost
    [0.0, 0.0, 0.0], // Quantum Communications
    [0.0, 0.0, 0.0], // Red Spot Observatory
    [0.0, 0.0, 0.0], // Research Colony
    [0.0, 0.0, 0.0], // Rim Freighters
    [0.0, 0.0, 0.0], // Refugee Camps
    [0.0, 0.0, 0.0], // Solar Probe
    [0.0, 0.0, 0.0], // Solar Reflectors
    [0.0, 0.0, 0.0], // Sky Docks
    [0.0, 0.0, 0.0], // Space Port
    [0.0, 0.0, 0.0], // Space Port Colony
    [0.0, 0.0, 0.0], // Spin-off Department
    [0.0, 0.0, 0.0], // Sub-zero Salt Fish
    [0.0, 0.0, 0.0], // Titan Air-scrapping
    [0.0, 0.0, 0.0], // Titan Floating Launch-pad
    [0.0, 0.0, 0.0], // Titan Shuttles
    [0.0, 0.0, 0.0], // Trading Colony
    [0.0, 0.0, 0.0], // Trade Envoys
    [0.0, 0.0, 0.0], // Urban Decomposers
    [0.0, 0.0, 0.0], // Warp Drive
    [0.0, 0.0, 0.0], // Summit Logistics
    [0.0, 0.0, 0.0], // Red Appeasement
    [0.0, 0.0, 0.0], // GHG Shipment
    [0.0, 0.0, 0.0], // Sponsoring Nation
    [0.0, 0.0, 0.0], // Colonial Representation
    [0.0, 0.0, 0.0], // Envoys From Venus
    [0.0, 0.0, 0.0], // Colonial Envoys
    [0.0, 0.0, 0.0], // Special Permit
    [0.0, 0.0, 0.0], // Frontier Town
    [0.0, 0.0, 0.0], // Jovian Envoys
    [0.0, 0.0, 0.0], // WG Project
    [0.0, 0.0, 0.0], // Aerial Lenses
    [0.0, 0.0, 0.0], // Banned Delegate
    [0.0, 0.0, 0.0], // Cultural Metropolis
    [0.0, 0.0, 0.0], // Diaspora Movement
    [0.0, 0.0, 0.0], // Event Analysts
    [0.0, 0.0, 0.0], // GMO Contract
    [0.0, 0.0, 0.0], // Martian Media Center
    [0.0, 0.0, 0.0], // Parliament Hall
    [0.0, 0.0, 0.0], // PR Office
    [0.0, 0.0, 0.0], // Political Alliance
    [0.0, 0.0, 0.0], // Public Celebrations
    [0.0, 0.0, 0.0], // Recruitment
    [0.0, 0.0, 0.0], // Red Tourism Wave
    [0.0, 0.0, 0.0], // Sponsored Mohole
    [0.0, 0.0, 0.0], // Supported Research
    [0.0, 0.0, 0.0], // Wildlife Dome
    [0.0, 0.0, 0.0], // Vote Of No Confidence
];

/// How the generations that are left follow from the steps of the parameters that are left, for 2 to 5 players.
///
/// The last row isn't from games of people: it is the one for 4 players, changed by as much as games of bots with 5 players differ from those with 4.
pub const LENGTH: [[f64; 5]; 4] = [
    [-0.452, 0.464, -0.00316, 0.0439, -0.0229],
    [0.197, 0.393, -0.00298, -0.0222, -0.0222],
    [-0.766, 0.368, -0.00256, 0.0756, -0.0233],
    [-0.3486, 0.3162, -0.0021, 0.0154, -0.022],
];
/// The steps at which it is even that this generation is the last one, and how fast that falls with more of them.
pub const END: [[f64; 2]; 4] = [[3.9, 1.95], [4.5, 2.0], [5.2, 2.35], [5.4, 2.65]];

/// What a player plays in a generation with 0 to 11 more to come.
pub const USUAL: [[f64; 12]; PLAYS] = [
    [1.12, 1.09, 1.05, 1.01, 0.96, 0.89, 0.80, 0.74, 0.66, 0.64, 0.62, 0.66], // building
    [1.29, 1.02, 0.90, 0.77, 0.66, 0.57, 0.50, 0.42, 0.40, 0.38, 0.37, 0.37], // space
    [0.68, 0.68, 0.68, 0.66, 0.62, 0.57, 0.47, 0.39, 0.36, 0.33, 0.30, 0.31], // science
    [0.27, 0.34, 0.36, 0.38, 0.36, 0.33, 0.27, 0.24, 0.21, 0.20, 0.18, 0.16], // power
    [0.71, 0.47, 0.43, 0.39, 0.33, 0.33, 0.33, 0.30, 0.30, 0.31, 0.34, 0.35], // earth
    [0.43, 0.26, 0.21, 0.18, 0.17, 0.15, 0.14, 0.12, 0.10, 0.09, 0.10, 0.09], // jovian
    [0.83, 0.73, 0.60, 0.45, 0.32, 0.21, 0.15, 0.11, 0.07, 0.07, 0.07, 0.06], // plant
    [0.27, 0.23, 0.22, 0.20, 0.15, 0.14, 0.11, 0.10, 0.09, 0.11, 0.10, 0.12], // microbe
    [0.42, 0.36, 0.23, 0.14, 0.07, 0.04, 0.03, 0.03, 0.02, 0.02, 0.02, 0.02], // animal
    [0.63, 0.45, 0.36, 0.29, 0.24, 0.21, 0.17, 0.16, 0.14, 0.14, 0.19, 0.25], // cities
    [0.63, 0.45, 0.36, 0.29, 0.24, 0.21, 0.17, 0.16, 0.14, 0.14, 0.19, 0.25], // wild: the game takes cities for what isn't counted
    [1.07, 0.86, 0.77, 0.65, 0.55, 0.48, 0.44, 0.38, 0.38, 0.37, 0.36, 0.37], // events
    [4.62, 4.28, 3.89, 3.41, 2.94, 2.56, 2.25, 1.98, 1.80, 1.75, 1.70, 1.75], // cards
    [0.60, 0.47, 0.41, 0.33, 0.28, 0.24, 0.21, 0.17, 0.17, 0.16, 0.16, 0.17], // space events
    [1.65, 1.02, 0.78, 0.61, 0.51, 0.43, 0.39, 0.31, 0.29, 0.26, 0.28, 0.27], // dear cards and projects
    [0.80, 0.38, 0.22, 0.14, 0.12, 0.10, 0.08, 0.09, 0.09, 0.09, 0.11, 0.13], // standard projects
    [2.34, 1.04, 0.72, 0.51, 0.36, 0.26, 0.17, 0.13, 0.10, 0.06, 0.05, 0.04], // greeneries
    [0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.40, 0.30, 0.30, 0.30, 0.30, 0.30], // Venus: a guess, nobody has counted it yet
];

/// The part of the deck of each kind, 0 where the hand says nothing.
pub const IN_DECK: [f64; PLAYS] = [0.32, 0.12, 0.14, 0.13, 0.06, 0.06, 0.10, 0.07, 0.04, 0.06, 0.0, 0.18, 0.0, 0.08, 0.15, 0.0, 0.0, 0.14];

/// How many times as many a player plays who owns a card that pays for them.
pub const COLLECTED: [f64; PLAYS] = [1.2, 1.5, 1.4, 1.7, 1.5, 2.0, 1.4, 1.9, 1.3, 1.0, 1.0, 1.4, 1.1, 1.6, 1.1, 1.5, 1.0, 1.4];

/// How many more of a tag people play later for each time the usual number that they have after generation 4, by tag.
pub const KEEPS_COMING: [f64; 13] = [0.21, 0.26, 0.12, 0.06, 0.14, 0.52, 0.04, 0.03, 0.03, 0.0, 0.0, 0.0, 0.1];

/// Directions that players go, see `plan.rs`.
pub const WAYS: usize = 5;

/// M€ for each step. By column: the tags science, Jovian, space, building, plant, Earth, power, city; events, actions, drawn cards, plants, energy
/// taken, metal made, temperature and oceans, city tiles, animals.
pub const SHIFT: [[f64; 17]; WAYS] = [
    [0.00, 0.00, 0.90, 0.00, -0.70, 0.90, 0.00, 0.00, 0.70, 0.80, 0.40, 0.00, 0.00, 0.00, -1.30, -0.60, 0.00],
    [0.00, 0.00, 0.00, 0.30, 0.00, 0.00, 0.50, 0.00, 0.00, 0.00, 0.00, 0.00, 1.00, 0.00, -0.30, 0.00, 0.00],
    [0.00, 1.70, 1.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.90, 0.00, 0.00, 1.00, -0.80, 0.00, 0.00],
    [0.00, -1.10, 0.00, 0.00, 0.00, 0.00, 0.00, 0.90, 0.00, 0.00, 0.00, 0.60, -0.40, -0.70, 0.00, 0.60, 0.70],
    [0.00, 0.00, 0.00, 0.50, 0.00, 0.00, 0.00, 0.70, -0.50, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.50, 0.00],
];
/// How a direction is read from production, tags (in the order of `tag`), events, actions, other cards, their cost, greeneries and cities.
pub const PART: [[f64; 22]; WAYS] = [
    [0.02, -0.09, -0.04, -0.03, -0.01, -0.14, 0.02, -0.00, 0.20, -0.05, 0.23, -0.08, -0.08, 0.15, 0.42, 0.04, 0.17, 0.36, -0.02, -0.00, -0.12, -0.15],
    [-0.02, 0.17, -0.04, 0.05, 0.09, 0.08, 0.16, -0.05, 0.02, 0.34, -0.09, -0.10, 0.10, 0.01, -0.30, 0.17, -0.01, -0.04, 0.16, 0.00, -0.06, -0.12],
    [0.01, -0.05, 0.33, 0.03, -0.05, 0.05, -0.06, 0.28, -0.00, -0.10, 0.01, 0.41, 0.09, -0.02, -0.02, 0.10, -0.01, -0.04, 0.10, 0.00, -0.04, -0.13],
    [-0.00, 0.02, 0.05, 0.28, -0.08, 0.03, -0.02, -0.01, -0.01, -0.11, -0.09, 0.08, 0.75, 0.37, 0.36, 0.17, -0.00, -0.06, 0.17, 0.00, 0.34, -0.08],
    [0.09, 0.01, -0.02, -0.06, -0.10, -0.10, 0.03, -0.00, -0.03, -0.15, 0.11, -0.02, -0.03, -0.16, 0.01, 0.39, 0.04, 0.03, 0.01, 0.00, 0.12, 0.60],
];
/// Mean and spread of that sum after 0 to 12 generations.
pub const PLACE: [[(f64, f64); 13]; WAYS] = [
    [(-0.01, 0.16), (0.22, 0.51), (0.45, 0.69), (0.69, 0.85), (0.95, 1.00), (1.25, 1.18), (1.59, 1.38), (1.98, 1.59), (2.44, 1.85), (3.00, 2.15), (3.67, 2.48), (4.48, 2.81), (5.03, 3.11)],
    [(0.10, 0.19), (0.46, 0.53), (0.80, 0.70), (1.18, 0.85), (1.61, 1.00), (2.09, 1.15), (2.64, 1.31), (3.22, 1.47), (3.84, 1.64), (4.50, 1.82), (5.22, 2.06), (5.87, 2.34), (6.39, 2.67)],
    [(0.10, 0.27), (0.38, 0.53), (0.60, 0.69), (0.87, 0.84), (1.17, 1.00), (1.50, 1.17), (1.85, 1.36), (2.26, 1.54), (2.73, 1.74), (3.31, 1.95), (3.97, 2.21), (4.70, 2.48), (5.34, 2.94)],
    [(0.10, 0.36), (0.36, 0.53), (0.60, 0.66), (0.88, 0.81), (1.24, 1.00), (1.69, 1.26), (2.26, 1.57), (3.01, 1.95), (4.04, 2.43), (5.35, 2.87), (6.88, 3.26), (8.41, 3.58), (10.28, 3.86)],
    [(-0.02, 0.12), (0.19, 0.53), (0.30, 0.67), (0.44, 0.84), (0.59, 1.00), (0.79, 1.17), (1.03, 1.33), (1.35, 1.51), (1.74, 1.67), (2.25, 1.84), (2.98, 2.06), (3.90, 2.29), (4.92, 2.63)],
];
