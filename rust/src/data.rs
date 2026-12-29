// Made by ts/cards.ts from the code of the game. Don't edit it.
#![cfg_attr(rustfmt, rustfmt_skip)]
use std::ops::Range;

use crate::def::{Count::*, *};

/// Cards of games without expansions, which have the first numbers: the projects, then the corporations.
pub const USUAL: usize = 236;
pub const USUAL_PROJECTS: usize = 208;
/// The numbers of all cards of a kind, in the order of the decks.
pub const PROJECTS: [Range<u16>; 21] = [0..208, 319..326, 395..396, 525..526, 461..462, 526..527, 462..463, 396..397, 527..533, 397..398, 533..535, 463..465, 398..400, 465..466, 400..402, 466..467, 535..536, 402..451, 467..516, 536..553, 236..309];
pub const PRELUDES: [Range<u16>; 19] = [336..372, 456..457, 372..373, 521..522, 558..559, 522..523, 373..375, 559..560, 375..378, 523..524, 457..458, 378..381, 560..561, 381..385, 458..460, 385..393, 460..461, 524..525, 393..395];
pub const CORPORATIONS: [Range<u16>; 6] = [208..220, 326..336, 451..456, 516..521, 553..558, 309..319];
pub const TOURNAMENT_CORPORATIONS: [Range<u16>; 1] = [220..236];
/// Cards of a deck that these games shuffle but never use. Each takes one random number.
pub const OTHER_SHUFFLED: usize = 0;
/// Preludes that the game shuffles if no module has any.
pub const PRELUDES_WITHOUT_MODULE: usize = 35;
/// Kinds of tags on the cards of the decks, without wild and event tags. With Venus it is one more.
pub const TAGS_IN_GAME: i16 = 10;
/// In the order of the game: without Venus and Colonies, with Venus, with Colonies and with both.
pub static STANDARD_PROJECTS: [&[(Project, u8)]; 4] = [&[(Project::PowerPlant, 11), (Project::Asteroid, 14), (Project::Aquifer, 18), (Project::Greenery, 23), (Project::City, 25)], &[(Project::PowerPlant, 11), (Project::Asteroid, 14), (Project::AirScrapping, 15), (Project::Aquifer, 18), (Project::Greenery, 23), (Project::City, 25)], &[(Project::PowerPlant, 11), (Project::Asteroid, 14), (Project::Colony, 17), (Project::Aquifer, 18), (Project::Greenery, 23), (Project::City, 25)], &[(Project::PowerPlant, 11), (Project::Asteroid, 14), (Project::AirScrapping, 15), (Project::Colony, 17), (Project::Aquifer, 18), (Project::Greenery, 23), (Project::City, 25)]];

/// The colony tiles in the order in which the game deals them.
pub static COLONIES: [Printed; 11] = [
    Printed { name: "Ceres", build: [(Benefit::Production(1), 1), (Benefit::Production(1), 1), (Benefit::Production(1), 1)], trade: [(Benefit::Stock(1), 1), (Benefit::Stock(1), 2), (Benefit::Stock(1), 3), (Benefit::Stock(1), 4), (Benefit::Stock(1), 6), (Benefit::Stock(1), 8), (Benefit::Stock(1), 10)], owner: (Benefit::Stock(1), 2), sleeps: None, asks: false },
    Printed { name: "Enceladus", build: [(Benefit::Add(Store::Microbe), 3), (Benefit::Add(Store::Microbe), 3), (Benefit::Add(Store::Microbe), 3)], trade: [(Benefit::Add(Store::Microbe), 0), (Benefit::Add(Store::Microbe), 1), (Benefit::Add(Store::Microbe), 2), (Benefit::Add(Store::Microbe), 3), (Benefit::Add(Store::Microbe), 4), (Benefit::Add(Store::Microbe), 4), (Benefit::Add(Store::Microbe), 5)], owner: (Benefit::Add(Store::Microbe), 1), sleeps: Some(Store::Microbe), asks: false },
    Printed { name: "Europa", build: [(Benefit::Ocean, 1), (Benefit::Ocean, 1), (Benefit::Ocean, 1)], trade: [(Benefit::Production(0), 1), (Benefit::Production(0), 1), (Benefit::Production(4), 1), (Benefit::Production(4), 1), (Benefit::Production(3), 1), (Benefit::Production(3), 1), (Benefit::Production(3), 1)], owner: (Benefit::Stock(0), 1), sleeps: None, asks: true },
    Printed { name: "Ganymede", build: [(Benefit::Production(3), 1), (Benefit::Production(3), 1), (Benefit::Production(3), 1)], trade: [(Benefit::Stock(3), 0), (Benefit::Stock(3), 1), (Benefit::Stock(3), 2), (Benefit::Stock(3), 3), (Benefit::Stock(3), 4), (Benefit::Stock(3), 5), (Benefit::Stock(3), 6)], owner: (Benefit::Stock(3), 1), sleeps: None, asks: false },
    Printed { name: "Io", build: [(Benefit::Production(5), 1), (Benefit::Production(5), 1), (Benefit::Production(5), 1)], trade: [(Benefit::Stock(5), 2), (Benefit::Stock(5), 3), (Benefit::Stock(5), 4), (Benefit::Stock(5), 6), (Benefit::Stock(5), 8), (Benefit::Stock(5), 10), (Benefit::Stock(5), 13)], owner: (Benefit::Stock(5), 2), sleeps: None, asks: false },
    Printed { name: "Luna", build: [(Benefit::Production(0), 2), (Benefit::Production(0), 2), (Benefit::Production(0), 2)], trade: [(Benefit::Stock(0), 1), (Benefit::Stock(0), 2), (Benefit::Stock(0), 4), (Benefit::Stock(0), 7), (Benefit::Stock(0), 10), (Benefit::Stock(0), 13), (Benefit::Stock(0), 17)], owner: (Benefit::Stock(0), 2), sleeps: None, asks: false },
    Printed { name: "Miranda", build: [(Benefit::Add(Store::Animal), 1), (Benefit::Add(Store::Animal), 1), (Benefit::Add(Store::Animal), 1)], trade: [(Benefit::Add(Store::Animal), 0), (Benefit::Add(Store::Animal), 1), (Benefit::Add(Store::Animal), 1), (Benefit::Add(Store::Animal), 2), (Benefit::Add(Store::Animal), 2), (Benefit::Add(Store::Animal), 3), (Benefit::Add(Store::Animal), 3)], owner: (Benefit::Draw, 1), sleeps: Some(Store::Animal), asks: false },
    Printed { name: "Titan", build: [(Benefit::Add(Store::Floater), 3), (Benefit::Add(Store::Floater), 3), (Benefit::Add(Store::Floater), 3)], trade: [(Benefit::Add(Store::Floater), 0), (Benefit::Add(Store::Floater), 1), (Benefit::Add(Store::Floater), 1), (Benefit::Add(Store::Floater), 2), (Benefit::Add(Store::Floater), 3), (Benefit::Add(Store::Floater), 3), (Benefit::Add(Store::Floater), 4)], owner: (Benefit::Add(Store::Floater), 1), sleeps: Some(Store::Floater), asks: false },
    Printed { name: "Callisto", build: [(Benefit::Production(4), 1), (Benefit::Production(4), 1), (Benefit::Production(4), 1)], trade: [(Benefit::Stock(4), 0), (Benefit::Stock(4), 2), (Benefit::Stock(4), 3), (Benefit::Stock(4), 5), (Benefit::Stock(4), 7), (Benefit::Stock(4), 10), (Benefit::Stock(4), 13)], owner: (Benefit::Stock(4), 3), sleeps: None, asks: false },
    Printed { name: "Pluto", build: [(Benefit::Draw, 2), (Benefit::Draw, 2), (Benefit::Draw, 2)], trade: [(Benefit::Draw, 0), (Benefit::Draw, 1), (Benefit::Draw, 2), (Benefit::Draw, 2), (Benefit::Draw, 3), (Benefit::Draw, 3), (Benefit::Draw, 4)], owner: (Benefit::DrawAndDiscard, 1), sleeps: None, asks: false },
    Printed { name: "Triton", build: [(Benefit::Stock(2), 3), (Benefit::Stock(2), 3), (Benefit::Stock(2), 3)], trade: [(Benefit::Stock(2), 0), (Benefit::Stock(2), 1), (Benefit::Stock(2), 1), (Benefit::Stock(2), 2), (Benefit::Stock(2), 3), (Benefit::Stock(2), 4), (Benefit::Stock(2), 5)], owner: (Benefit::Stock(2), 1), sleeps: None, asks: false },
];
/// The number of the tile that some cards name.
pub const LUNA: u8 = 5;

/// The number of each card, the same for a printed card and its changed copies.
pub mod card {
    use crate::def::Card;
    pub const ADAPTATION_TECHNOLOGY: Card = Card(0);
    pub const ADAPTED_LICHEN: Card = Card(1);
    pub const ADVANCED_ECOSYSTEMS: Card = Card(2);
    pub const AEROBRAKED_AMMONIA_ASTEROID: Card = Card(3);
    pub const ANTS: Card = Card(4);
    pub const AQUIFER_PUMPING: Card = Card(5);
    pub const ALGAE: Card = Card(6);
    pub const ARCHAEBACTERIA: Card = Card(7);
    pub const ARCTIC_ALGAE: Card = Card(8);
    pub const ARTIFICIAL_LAKE: Card = Card(9);
    pub const ARTIFICIAL_PHOTOSYNTHESIS: Card = Card(10);
    pub const ASTEROID: Card = Card(11);
    pub const ASTEROID_MINING: Card = Card(12);
    pub const BEAM_FROM_A_THORIUM_ASTEROID: Card = Card(13);
    pub const BIG_ASTEROID: Card = Card(14);
    pub const BIOMASS_COMBUSTORS: Card = Card(15);
    pub const BIRDS: Card = Card(16);
    pub const BLACK_POLAR_DUST: Card = Card(17);
    pub const BREATHING_FILTERS: Card = Card(18);
    pub const BUSHES: Card = Card(19);
    pub const CAPITAL: Card = Card(20);
    pub const CARBONATE_PROCESSING: Card = Card(21);
    pub const CLOUD_SEEDING: Card = Card(22);
    pub const COLONIZER_TRAINING_CAMP: Card = Card(23);
    pub const COMET: Card = Card(24);
    pub const CONVOY_FROM_EUROPA: Card = Card(25);
    pub const CUPOLA_CITY: Card = Card(26);
    pub const DECOMPOSERS: Card = Card(27);
    pub const DEEP_WELL_HEATING: Card = Card(28);
    pub const DEIMOS_DOWN: Card = Card(29);
    pub const DESIGNED_MICROORGANISMS: Card = Card(30);
    pub const DOMED_CRATER: Card = Card(31);
    pub const DUST_SEALS: Card = Card(32);
    pub const ECOLOGICAL_ZONE: Card = Card(33);
    pub const ENERGY_SAVING: Card = Card(34);
    pub const EOS_CHASMA_NATIONAL_PARK: Card = Card(35);
    pub const EQUATORIAL_MAGNETIZER: Card = Card(36);
    pub const EXTREME_COLD_FUNGUS: Card = Card(37);
    pub const FARMING: Card = Card(38);
    pub const FISH: Card = Card(39);
    pub const FLOODING: Card = Card(40);
    pub const FOOD_FACTORY: Card = Card(41);
    pub const FUSION_POWER: Card = Card(42);
    pub const FUELED_GENERATORS: Card = Card(43);
    pub const GANYMEDE_COLONY: Card = Card(44);
    pub const GEOTHERMAL_POWER: Card = Card(45);
    pub const GHG_FACTORIES: Card = Card(46);
    pub const GHG_PRODUCING_BACTERIA: Card = Card(47);
    pub const GIANT_ICE_ASTEROID: Card = Card(48);
    pub const GIANT_SPACE_MIRROR: Card = Card(49);
    pub const GRASS: Card = Card(50);
    pub const GREAT_DAM: Card = Card(51);
    pub const GREENHOUSES: Card = Card(52);
    pub const HEATHER: Card = Card(53);
    pub const HEAT_TRAPPERS: Card = Card(54);
    pub const HERBIVORES: Card = Card(55);
    pub const ICE_ASTEROID: Card = Card(56);
    pub const ICE_CAP_MELTING: Card = Card(57);
    pub const IMMIGRANT_CITY: Card = Card(58);
    pub const IMMIGRATION_SHUTTLES: Card = Card(59);
    pub const IMPORTED_GHG: Card = Card(60);
    pub const IMPORTED_HYDROGEN: Card = Card(61);
    pub const IMPORTED_NITROGEN: Card = Card(62);
    pub const IMPORT_OF_ADVANCED_GHG: Card = Card(63);
    pub const INDUSTRIAL_MICROBES: Card = Card(64);
    pub const INSECTS: Card = Card(65);
    pub const INSULATION: Card = Card(66);
    pub const IRONWORKS: Card = Card(67);
    pub const KELP_FARMING: Card = Card(68);
    pub const LAKE_MARINERIS: Card = Card(69);
    pub const LARGE_CONVOY: Card = Card(70);
    pub const LAVA_FLOWS: Card = Card(71);
    pub const LICHEN: Card = Card(72);
    pub const LIVESTOCK: Card = Card(73);
    pub const LOCAL_HEAT_TRAPPING: Card = Card(74);
    pub const LUNAR_BEAM: Card = Card(75);
    pub const MAGNETIC_FIELD_DOME: Card = Card(76);
    pub const MAGNETIC_FIELD_GENERATORS: Card = Card(77);
    pub const MANGROVE: Card = Card(78);
    pub const MARTIAN_RAILS: Card = Card(79);
    pub const METHANE_FROM_TITAN: Card = Card(80);
    pub const MICRO_MILLS: Card = Card(81);
    pub const MINING_EXPEDITION: Card = Card(82);
    pub const MINING_RIGHTS: Card = Card(83);
    pub const MOHOLE_AREA: Card = Card(84);
    pub const MOSS: Card = Card(85);
    pub const NATURAL_PRESERVE: Card = Card(86);
    pub const NITRITE_REDUCING_BACTERIA: Card = Card(87);
    pub const NITROGEN_RICH_ASTEROID: Card = Card(88);
    pub const NITROPHILIC_MOSS: Card = Card(89);
    pub const NOCTIS_CITY: Card = Card(90);
    pub const NOCTIS_FARMING: Card = Card(91);
    pub const NUCLEAR_POWER: Card = Card(92);
    pub const NUCLEAR_ZONE: Card = Card(93);
    pub const OPEN_CITY: Card = Card(94);
    pub const OPTIMAL_AEROBRAKING: Card = Card(95);
    pub const ORE_PROCESSOR: Card = Card(96);
    pub const PERMAFROST_EXTRACTION: Card = Card(97);
    pub const PEROXIDE_POWER: Card = Card(98);
    pub const PETS: Card = Card(99);
    pub const PHOBOS_SPACE_HAVEN: Card = Card(100);
    pub const PLANTATION: Card = Card(101);
    pub const POWER_GRID: Card = Card(102);
    pub const POWER_PLANT: Card = Card(103);
    pub const PREDATORS: Card = Card(104);
    pub const PROTECTED_VALLEY: Card = Card(105);
    pub const RAD_CHEM_FACTORY: Card = Card(106);
    pub const REGOLITH_EATERS: Card = Card(107);
    pub const RELEASE_OF_INERT_GASES: Card = Card(108);
    pub const RESEARCH_OUTPOST: Card = Card(109);
    pub const ROVER_CONSTRUCTION: Card = Card(110);
    pub const SEARCH_FOR_LIFE: Card = Card(111);
    pub const SHUTTLES: Card = Card(112);
    pub const SMALL_ANIMALS: Card = Card(113);
    pub const SOIL_FACTORY: Card = Card(114);
    pub const SOLAR_POWER: Card = Card(115);
    pub const SOLAR_WIND_POWER: Card = Card(116);
    pub const SOLETTA: Card = Card(117);
    pub const SPACE_MIRRORS: Card = Card(118);
    pub const SPECIAL_DESIGN: Card = Card(119);
    pub const STEELWORKS: Card = Card(120);
    pub const STRIP_MINE: Card = Card(121);
    pub const SUBTERRANEAN_RESERVOIR: Card = Card(122);
    pub const SYMBIOTIC_FUNGUS: Card = Card(123);
    pub const TECTONIC_STRESS_POWER: Card = Card(124);
    pub const TOWING_A_COMET: Card = Card(125);
    pub const TREES: Card = Card(126);
    pub const TUNDRA_FARMING: Card = Card(127);
    pub const UNDERGROUND_CITY: Card = Card(128);
    pub const UNDERGROUND_DETONATIONS: Card = Card(129);
    pub const URBANIZED_AREA: Card = Card(130);
    pub const WATER_IMPORT_FROM_EUROPA: Card = Card(131);
    pub const WATER_SPLITTING_PLANT: Card = Card(132);
    pub const WAVE_POWER: Card = Card(133);
    pub const WINDMILLS: Card = Card(134);
    pub const WORMS: Card = Card(135);
    pub const ZEPPELINS: Card = Card(136);
    pub const ACQUIRED_COMPANY: Card = Card(137);
    pub const ADVANCED_ALLOYS: Card = Card(138);
    pub const AI_CENTRAL: Card = Card(139);
    pub const ANTI_GRAVITY_TECHNOLOGY: Card = Card(140);
    pub const ASTEROID_MINING_CONSORTIUM: Card = Card(141);
    pub const BRIBED_COMMITTEE: Card = Card(142);
    pub const BUILDING_INDUSTRIES: Card = Card(143);
    pub const BUSINESS_CONTACTS: Card = Card(144);
    pub const BUSINESS_NETWORK: Card = Card(145);
    pub const CALLISTO_PENAL_MINES: Card = Card(146);
    pub const CARETAKER_CONTRACT: Card = Card(147);
    pub const CARTEL: Card = Card(148);
    pub const CEOS_FAVORITE_PROJECT: Card = Card(149);
    pub const COMMERCIAL_DISTRICT: Card = Card(150);
    pub const CORPORATE_STRONGHOLD: Card = Card(151);
    pub const DEVELOPMENT_CENTER: Card = Card(152);
    pub const EARTH_CATAPULT: Card = Card(153);
    pub const EARTH_OFFICE: Card = Card(154);
    pub const ELECTRO_CATAPULT: Card = Card(155);
    pub const ENERGY_TAPPING: Card = Card(156);
    pub const FUEL_FACTORY: Card = Card(157);
    pub const GENE_REPAIR: Card = Card(158);
    pub const GREAT_ESCARPMENT_CONSORTIUM: Card = Card(159);
    pub const HACKERS: Card = Card(160);
    pub const HIRED_RAIDERS: Card = Card(161);
    pub const INDENTURED_WORKERS: Card = Card(162);
    pub const INDUSTRIAL_CENTER: Card = Card(163);
    pub const INTERSTELLAR_COLONY_SHIP: Card = Card(164);
    pub const INVENTION_CONTEST: Card = Card(165);
    pub const INVENTORS_GUILD: Card = Card(166);
    pub const INVESTMENT_LOAN: Card = Card(167);
    pub const IO_MINING_INDUSTRIES: Card = Card(168);
    pub const LAGRANGE_OBSERVATORY: Card = Card(169);
    pub const LAND_CLAIM: Card = Card(170);
    pub const LIGHTNING_HARVEST: Card = Card(171);
    pub const MARS_UNIVERSITY: Card = Card(172);
    pub const MASS_CONVERTER: Card = Card(173);
    pub const MEDIA_ARCHIVES: Card = Card(174);
    pub const MEDIA_GROUP: Card = Card(175);
    pub const MEDICAL_LAB: Card = Card(176);
    pub const MINE: Card = Card(177);
    pub const MINERAL_DEPOSIT: Card = Card(178);
    pub const MINING_AREA: Card = Card(179);
    pub const MIRANDA_RESORT: Card = Card(180);
    pub const OLYMPUS_CONFERENCE: Card = Card(181);
    pub const PHYSICS_COMPLEX: Card = Card(182);
    pub const POWER_INFRASTRUCTURE: Card = Card(183);
    pub const POWER_SUPPLY_CONSORTIUM: Card = Card(184);
    pub const PROTECTED_HABITATS: Card = Card(185);
    pub const QUANTUM_EXTRACTOR: Card = Card(186);
    pub const RAD_SUITS: Card = Card(187);
    pub const RESEARCH: Card = Card(188);
    pub const RESTRICTED_AREA: Card = Card(189);
    pub const ROBOTIC_WORKFORCE: Card = Card(190);
    pub const SABOTAGE: Card = Card(191);
    pub const SATELLITES: Card = Card(192);
    pub const SECURITY_FLEET: Card = Card(193);
    pub const SPACE_ELEVATOR: Card = Card(194);
    pub const SPACE_STATION: Card = Card(195);
    pub const SPONSORS: Card = Card(196);
    pub const STANDARD_TECHNOLOGY: Card = Card(197);
    pub const TARDIGRADES: Card = Card(198);
    pub const TECHNOLOGY_DEMONSTRATION: Card = Card(199);
    pub const TERRAFORMING_GANYMEDE: Card = Card(200);
    pub const TITANIUM_MINE: Card = Card(201);
    pub const TOLL_STATION: Card = Card(202);
    pub const TRANS_NEPTUNE_PROBE: Card = Card(203);
    pub const TROPICAL_RESORT: Card = Card(204);
    pub const VESTA_SHIPYARD: Card = Card(205);
    pub const VIRAL_ENHANCERS: Card = Card(206);
    pub const VIRUS: Card = Card(207);
    pub const CREDICOR: Card = Card(208);
    pub const ECOLINE: Card = Card(209);
    pub const HELION: Card = Card(210);
    pub const INTERPLANETARY_CINEMATICS: Card = Card(211);
    pub const INVENTRIX: Card = Card(212);
    pub const MINING_GUILD: Card = Card(213);
    pub const PHOBOLOG: Card = Card(214);
    pub const THARSIS_REPUBLIC: Card = Card(215);
    pub const THORGATE: Card = Card(216);
    pub const UNITED_NATIONS_MARS_INITIATIVE: Card = Card(217);
    pub const SATURN_SYSTEMS: Card = Card(218);
    pub const TERACTOR: Card = Card(219);
    pub const INVENTRIX_TOURNAMENT: Card = Card(220);
    pub const SAGITTA_FRONTIER_SERVICES_TOURNAMENT: Card = Card(221);
    pub const PHOBOLOG_TOURNAMENT: Card = Card(222);
    pub const CREDICOR_TOURNAMENT: Card = Card(223);
    pub const TERACTOR_TOURNAMENT: Card = Card(224);
    pub const FACTORUM_TOURNAMENT: Card = Card(225);
    pub const ECOLINE_TOURNAMENT: Card = Card(226);
    pub const NIRGAL_ENTERPRISES_TOURNAMENT: Card = Card(227);
    pub const RECYCLON_TOURNAMENT: Card = Card(228);
    pub const INTERPLANETARY_CINEMATICS_TOURNAMENT: Card = Card(229);
    pub const MANUTECH_TOURNAMENT: Card = Card(230);
    pub const CHEUNG_SHING_MARS_TOURNAMENT: Card = Card(231);
    pub const PALLADIN_SHIPPING_TOURNAMENT: Card = Card(232);
    pub const ECOTEC_TOURNAMENT: Card = Card(233);
    pub const UNITED_NATIONS_MARS_INITIATIVE_TOURNAMENT: Card = Card(234);
    pub const UTOPIA_INVEST_TOURNAMENT: Card = Card(235);
    pub const PENGUINS: Card = Card(236);
    pub const SELF_REPLICATING_ROBOTS: Card = Card(237);
    pub const SMALL_ASTEROID: Card = Card(238);
    pub const SNOW_ALGAE: Card = Card(239);
    pub const DUSK_LASER_MINING: Card = Card(240);
    pub const MERCURIAN_ALLOYS: Card = Card(241);
    pub const REGO_PLASTICS: Card = Card(242);
    pub const INTERPLANETARY_TRADE: Card = Card(243);
    pub const ORBITAL_CLEANUP: Card = Card(244);
    pub const PROJECT_INSPECTION: Card = Card(245);
    pub const HI_TECH_LAB: Card = Card(246);
    pub const ENERGY_MARKET: Card = Card(247);
    pub const LAW_SUIT: Card = Card(248);
    pub const STANFORD_TORUS: Card = Card(249);
    pub const ASTEROID_HOLLOWING: Card = Card(250);
    pub const ASTEROID_RIGHTS: Card = Card(251);
    pub const COMET_AIMING: Card = Card(252);
    pub const CUTTING_EDGE_TECHNOLOGY: Card = Card(253);
    pub const CRASH_SITE_CLEANUP: Card = Card(254);
    pub const DIRECTED_IMPACTORS: Card = Card(255);
    pub const FIELD_CAPPED_CITY: Card = Card(256);
    pub const MAGNETIC_SHIELD: Card = Card(257);
    pub const MELTWORKS: Card = Card(258);
    pub const MOHOLE_LAKE: Card = Card(259);
    pub const DIVERSITY_SUPPORT: Card = Card(260);
    pub const JOVIAN_EMBASSY: Card = Card(261);
    pub const TOPSOIL_CONTRACT: Card = Card(262);
    pub const IMPORTED_NUTRIENTS: Card = Card(263);
    pub const ASTEROID_DEFLECTION_SYSTEM: Card = Card(264);
    pub const SUB_CRUST_MEASUREMENTS: Card = Card(265);
    pub const POTATOES: Card = Card(266);
    pub const MEAT_INDUSTRY: Card = Card(267);
    pub const ADVERTISING: Card = Card(268);
    pub const DEIMOS_DOWN_PROMO: Card = Card(269);
    pub const GREAT_DAM_PROMO: Card = Card(270);
    pub const MAGNETIC_FIELD_GENERATORS_PROMO: Card = Card(271);
    pub const SATURN_SURFING: Card = Card(272);
    pub const BIO_PRINTING_FACILITY: Card = Card(273);
    pub const BACTOVIRAL_RESEARCH: Card = Card(274);
    pub const HARVEST: Card = Card(275);
    pub const OUTDOOR_SPORTS: Card = Card(276);
    pub const PSYCHE: Card = Card(277);
    pub const ROBOT_POLLINATORS: Card = Card(278);
    pub const SUPERCAPACITORS: Card = Card(279);
    pub const AQUEDUCT_SYSTEMS: Card = Card(280);
    pub const ASTRA_MECHANICA: Card = Card(281);
    pub const ST_JOSEPH_OF_CUPERTINO_MISSION: Card = Card(282);
    pub const CARBON_NANOSYSTEMS: Card = Card(283);
    pub const CYBERIA_SYSTEMS: Card = Card(284);
    pub const HERMETIC_ORDER_OF_MARS: Card = Card(285);
    pub const HOMEOSTASIS_BUREAU: Card = Card(286);
    pub const KAGUYA_TECH: Card = Card(287);
    pub const MARS_NOMADS: Card = Card(288);
    pub const NEPTUNIAN_POWER_CONSULTANTS: Card = Card(289);
    pub const MARTIAN_LUMBER_CORP: Card = Card(290);
    pub const RED_SHIPS: Card = Card(291);
    pub const SOLAR_LOGISTICS: Card = Card(292);
    pub const TESLARACT: Card = Card(293);
    pub const DIRECTED_HEAT_USAGE: Card = Card(294);
    pub const ICY_IMPACTORS: Card = Card(295);
    pub const SOIL_ENRICHMENT: Card = Card(296);
    pub const CITY_PARKS: Card = Card(297);
    pub const SUPERMARKETS: Card = Card(298);
    pub const HOSPITALS: Card = Card(299);
    pub const CASINOS: Card = Card(300);
    pub const PUBLIC_BATHS: Card = Card(301);
    pub const PROTECTED_GROWTH: Card = Card(302);
    pub const VERMIN: Card = Card(303);
    pub const PUBLIC_PLANS: Card = Card(304);
    pub const STATIC_HARVESTING: Card = Card(305);
    pub const WEATHER_BALLOONS: Card = Card(306);
    pub const STERLING_VENTS: Card = Card(307);
    pub const SHIPMENT_TO_EARTH: Card = Card(308);
    pub const ARCADIAN_COMMUNITIES: Card = Card(309);
    pub const ASTRODRILL: Card = Card(310);
    pub const FACTORUM: Card = Card(311);
    pub const PHARMACY_UNION: Card = Card(312);
    pub const PHILARES: Card = Card(313);
    pub const MONS_INSURANCE: Card = Card(314);
    pub const RECYCLON: Card = Card(315);
    pub const SPLICE: Card = Card(316);
    pub const TYCHO_MAGNETICS: Card = Card(317);
    pub const KUIPER_COOPERATIVE: Card = Card(318);
    pub const SF_MEMORIAL: Card = Card(319);
    pub const HOUSE_PRINTING: Card = Card(320);
    pub const SPACE_HOTELS: Card = Card(321);
    pub const MARTIAN_SURVEY: Card = Card(322);
    pub const RESEARCH_COORDINATION: Card = Card(323);
    pub const LAVA_TUBE_SETTLEMENT: Card = Card(324);
    pub const PSYCHROPHILES: Card = Card(325);
    pub const CHEUNG_SHING_MARS: Card = Card(326);
    pub const POINT_LUNA: Card = Card(327);
    pub const ROBINSON_INDUSTRIES: Card = Card(328);
    pub const VALLEY_TRUST: Card = Card(329);
    pub const VITOR: Card = Card(330);
    pub const NIRGAL_ENTERPRISES: Card = Card(331);
    pub const PALLADIN_SHIPPING: Card = Card(332);
    pub const SAGITTA_FRONTIER_SERVICES: Card = Card(333);
    pub const ECOTEC: Card = Card(334);
    pub const SPIRE: Card = Card(335);
    pub const ALLIED_BANK: Card = Card(336);
    pub const BIOSPHERE_SUPPORT: Card = Card(337);
    pub const AQUIFER_TURBINES: Card = Card(338);
    pub const MOHOLE_EXCAVATION: Card = Card(339);
    pub const EARLY_SETTLEMENT: Card = Card(340);
    pub const BIOFUELS: Card = Card(341);
    pub const POWER_GENERATION: Card = Card(342);
    pub const SELF_SUFFICIENT_SETTLEMENT: Card = Card(343);
    pub const MINING_OPERATIONS: Card = Card(344);
    pub const UNMI_CONTRACTOR: Card = Card(345);
    pub const DOME_FARMING: Card = Card(346);
    pub const BUSINESS_EMPIRE: Card = Card(347);
    pub const DONATION: Card = Card(348);
    pub const NITROGEN_SHIPMENT: Card = Card(349);
    pub const SMELTING_PLANT: Card = Card(350);
    pub const SUPPLIER: Card = Card(351);
    pub const SUPPLY_DROP: Card = Card(352);
    pub const GREAT_AQUIFER: Card = Card(353);
    pub const BIOLAB: Card = Card(354);
    pub const MARTIAN_INDUSTRIES: Card = Card(355);
    pub const IO_RESEARCH_OUTPOST: Card = Card(356);
    pub const POLAR_INDUSTRIES: Card = Card(357);
    pub const SOCIETY_SUPPORT: Card = Card(358);
    pub const GALILEAN_MINING: Card = Card(359);
    pub const HUGE_ASTEROID: Card = Card(360);
    pub const METALS_COMPANY: Card = Card(361);
    pub const LOAN: Card = Card(362);
    pub const MOHOLE: Card = Card(363);
    pub const METAL_RICH_ASTEROID: Card = Card(364);
    pub const ORBITAL_CONSTRUCTION_YARD: Card = Card(365);
    pub const ACQUIRED_SPACE_AGENCY: Card = Card(366);
    pub const RESEARCH_NETWORK: Card = Card(367);
    pub const ECCENTRIC_SPONSOR: Card = Card(368);
    pub const ECOLOGY_EXPERTS: Card = Card(369);
    pub const EXPERIMENTAL_FOREST: Card = Card(370);
    pub const APPLIED_SCIENCE: Card = Card(371);
    pub const BOARD_OF_DIRECTORS: Card = Card(372);
    pub const FLOATING_TRADE_HUB: Card = Card(373);
    pub const FOCUSED_ORGANIZATION: Card = Card(374);
    pub const INDUSTRIAL_COMPLEX: Card = Card(375);
    pub const MAIN_BELT_ASTEROIDS: Card = Card(376);
    pub const NOBEL_PRIZE: Card = Card(377);
    pub const PRESERVATION_PROGRAM: Card = Card(378);
    pub const PROJECT_EDEN: Card = Card(379);
    pub const RECESSION: Card = Card(380);
    pub const SOIL_BACTERIA: Card = Card(381);
    pub const SPACE_LANES: Card = Card(382);
    pub const SUITABLE_INFRASTRUCTURE: Card = Card(383);
    pub const TERRAFORMING_DEAL: Card = Card(384);
    pub const WORLD_GOVERNMENT_ADVISOR: Card = Card(385);
    pub const NEW_PARTNER: Card = Card(386);
    pub const MERGER: Card = Card(387);
    pub const CORPORATE_ARCHIVES: Card = Card(388);
    pub const DOUBLE_DOWN: Card = Card(389);
    pub const HEAD_START: Card = Card(390);
    pub const ANTI_DESERTIFICATION_TECHNIQUES: Card = Card(391);
    pub const ESTABLISHED_METHODS: Card = Card(392);
    pub const ALBEDO_PLANTS: Card = Card(393);
    pub const BOOM_TOWN: Card = Card(394);
    pub const ISHTAR_EXPEDITION: Card = Card(395);
    pub const CLOUD_TOURISM: Card = Card(396);
    pub const FLOATING_REFINERY: Card = Card(397);
    pub const STRATOSPHERIC_EXPEDITION: Card = Card(398);
    pub const UNEXPECTED_APPLICATION: Card = Card(399);
    pub const VENUS_ORBITAL_SURVEY: Card = Card(400);
    pub const VENUS_SHUTTLES: Card = Card(401);
    pub const AERIAL_MAPPERS: Card = Card(402);
    pub const AEROSPORT_TOURNAMENT: Card = Card(403);
    pub const AIR_SCRAPPING_EXPEDITION: Card = Card(404);
    pub const ATALANTA_PLANITIA_LAB: Card = Card(405);
    pub const ATMOSCOOP: Card = Card(406);
    pub const COMET_FOR_VENUS: Card = Card(407);
    pub const CORRODER_SUITS: Card = Card(408);
    pub const DAWN_CITY: Card = Card(409);
    pub const DEUTERIUM_EXPORT: Card = Card(410);
    pub const DIRIGIBLES: Card = Card(411);
    pub const EXTRACTOR_BALLOONS: Card = Card(412);
    pub const EXTREMOPHILES: Card = Card(413);
    pub const FLOATING_HABS: Card = Card(414);
    pub const FORCED_PRECIPITATION: Card = Card(415);
    pub const FREYJA_BIODOMES: Card = Card(416);
    pub const GIANT_SOLAR_SHADE: Card = Card(417);
    pub const GHG_IMPORT_FROM_VENUS: Card = Card(418);
    pub const GYROPOLIS: Card = Card(419);
    pub const HYDROGEN_TO_VENUS: Card = Card(420);
    pub const IO_SULPHUR_RESEARCH: Card = Card(421);
    pub const ISHTAR_MINING: Card = Card(422);
    pub const JET_STREAM_MICROSCRAPPERS: Card = Card(423);
    pub const LUNA_METROPOLIS: Card = Card(424);
    pub const LOCAL_SHADING: Card = Card(425);
    pub const MAXWELL_BASE: Card = Card(426);
    pub const ROTATOR_IMPACTS: Card = Card(427);
    pub const SISTER_PLANET_SUPPORT: Card = Card(428);
    pub const SOLARNET: Card = Card(429);
    pub const SPIN_INDUCING_ASTEROID: Card = Card(430);
    pub const SPONSORED_ACADEMIES: Card = Card(431);
    pub const STRATOPOLIS: Card = Card(432);
    pub const STRATOSPHERIC_BIRDS: Card = Card(433);
    pub const SULPHUR_EATING_BACTERIA: Card = Card(434);
    pub const SULPHUR_EXPORTS: Card = Card(435);
    pub const TERRAFORMING_CONTRACT: Card = Card(436);
    pub const THERMOPHILES: Card = Card(437);
    pub const VENUS_GOVERNOR: Card = Card(438);
    pub const VENUSIAN_ANIMALS: Card = Card(439);
    pub const VENUSIAN_INSECTS: Card = Card(440);
    pub const VENUSIAN_PLANTS: Card = Card(441);
    pub const VENUS_MAGNETIZER: Card = Card(442);
    pub const VENUS_SOILS: Card = Card(443);
    pub const VENUS_WAYSTATION: Card = Card(444);
    pub const WATER_TO_VENUS: Card = Card(445);
    pub const LUXURY_FOODS: Card = Card(446);
    pub const NEUTRALIZER_FACTORY: Card = Card(447);
    pub const ORBITAL_REFLECTORS: Card = Card(448);
    pub const OMNICOURT: Card = Card(449);
    pub const MINING_QUOTA: Card = Card(450);
    pub const APHRODITE: Card = Card(451);
    pub const CELESTIC: Card = Card(452);
    pub const MANUTECH: Card = Card(453);
    pub const MORNING_STAR_INC: Card = Card(454);
    pub const VIRON: Card = Card(455);
    pub const ATMOSPHERIC_ENHANCERS: Card = Card(456);
    pub const PLANETARY_ALLIANCE: Card = Card(457);
    pub const VENUS_CONTRACT: Card = Card(458);
    pub const VENUS_L1_SHADE: Card = Card(459);
    pub const GIANT_SOLAR_COLLECTOR: Card = Card(460);
    pub const CERES_TECH_MARKET: Card = Card(461);
    pub const L1_TRADE_TERMINAL: Card = Card(462);
    pub const MICROGRAVITY_NUTRITION: Card = Card(463);
    pub const SOIL_STUDIES: Card = Card(464);
    pub const VENUS_ALLIES: Card = Card(465);
    pub const VENUS_TRADE_HUB: Card = Card(466);
    pub const AIRLINERS: Card = Card(467);
    pub const AIR_RAID: Card = Card(468);
    pub const ATMO_COLLECTORS: Card = Card(469);
    pub const COMMUNITY_SERVICES: Card = Card(470);
    pub const CONSCRIPTION: Card = Card(471);
    pub const CORONA_EXTRACTOR: Card = Card(472);
    pub const CRYO_SLEEP: Card = Card(473);
    pub const EARTH_ELEVATOR: Card = Card(474);
    pub const ECOLOGY_RESEARCH: Card = Card(475);
    pub const FLOATER_LEASING: Card = Card(476);
    pub const FLOATER_PROTOTYPES: Card = Card(477);
    pub const FLOATER_TECHNOLOGY: Card = Card(478);
    pub const GALILEAN_WAYSTATION: Card = Card(479);
    pub const HEAVY_TAXATION: Card = Card(480);
    pub const ICE_MOON_COLONY: Card = Card(481);
    pub const IMPACTOR_SWARM: Card = Card(482);
    pub const INTERPLANETARY_COLONY_SHIP: Card = Card(483);
    pub const JOVIAN_LANTERNS: Card = Card(484);
    pub const JUPITER_FLOATING_STATION: Card = Card(485);
    pub const LUNA_GOVERNOR: Card = Card(486);
    pub const LUNAR_EXPORTS: Card = Card(487);
    pub const LUNAR_MINING: Card = Card(488);
    pub const MARTIAN_ZOO: Card = Card(489);
    pub const MARKET_MANIPULATION: Card = Card(490);
    pub const MINING_COLONY: Card = Card(491);
    pub const MINORITY_REFUGE: Card = Card(492);
    pub const MOLECULAR_PRINTING: Card = Card(493);
    pub const NITROGEN_FROM_TITAN: Card = Card(494);
    pub const PIONEER_SETTLEMENT: Card = Card(495);
    pub const PRODUCTIVE_OUTPOST: Card = Card(496);
    pub const QUANTUM_COMMUNICATIONS: Card = Card(497);
    pub const RED_SPOT_OBSERVATORY: Card = Card(498);
    pub const RESEARCH_COLONY: Card = Card(499);
    pub const RIM_FREIGHTERS: Card = Card(500);
    pub const REFUGEE_CAMPS: Card = Card(501);
    pub const SOLAR_PROBE: Card = Card(502);
    pub const SOLAR_REFLECTORS: Card = Card(503);
    pub const SKY_DOCKS: Card = Card(504);
    pub const SPACE_PORT: Card = Card(505);
    pub const SPACE_PORT_COLONY: Card = Card(506);
    pub const SPIN_OFF_DEPARTMENT: Card = Card(507);
    pub const SUB_ZERO_SALT_FISH: Card = Card(508);
    pub const TITAN_AIR_SCRAPPING: Card = Card(509);
    pub const TITAN_FLOATING_LAUNCH_PAD: Card = Card(510);
    pub const TITAN_SHUTTLES: Card = Card(511);
    pub const TRADING_COLONY: Card = Card(512);
    pub const TRADE_ENVOYS: Card = Card(513);
    pub const URBAN_DECOMPOSERS: Card = Card(514);
    pub const WARP_DRIVE: Card = Card(515);
    pub const ARIDOR: Card = Card(516);
    pub const ARKLIGHT: Card = Card(517);
    pub const POLYPHEMOS: Card = Card(518);
    pub const POSEIDON: Card = Card(519);
    pub const STORMCRAFT_INCORPORATED: Card = Card(520);
    pub const COLONY_TRADE_HUB: Card = Card(521);
    pub const EARLY_COLONIZATION: Card = Card(522);
    pub const OLD_MINING_COLONY: Card = Card(523);
    pub const STRATEGIC_BASE_PLANNING: Card = Card(524);
    pub const SUMMIT_LOGISTICS: Card = Card(525);
    pub const RED_APPEASEMENT: Card = Card(526);
    pub const GHG_SHIPMENT: Card = Card(527);
    pub const SPONSORING_NATION: Card = Card(528);
    pub const COLONIAL_REPRESENTATION: Card = Card(529);
    pub const ENVOYS_FROM_VENUS: Card = Card(530);
    pub const COLONIAL_ENVOYS: Card = Card(531);
    pub const SPECIAL_PERMIT: Card = Card(532);
    pub const FRONTIER_TOWN: Card = Card(533);
    pub const JOVIAN_ENVOYS: Card = Card(534);
    pub const WG_PROJECT: Card = Card(535);
    pub const AERIAL_LENSES: Card = Card(536);
    pub const BANNED_DELEGATE: Card = Card(537);
    pub const CULTURAL_METROPOLIS: Card = Card(538);
    pub const DIASPORA_MOVEMENT: Card = Card(539);
    pub const EVENT_ANALYSTS: Card = Card(540);
    pub const GMO_CONTRACT: Card = Card(541);
    pub const MARTIAN_MEDIA_CENTER: Card = Card(542);
    pub const PARLIAMENT_HALL: Card = Card(543);
    pub const PR_OFFICE: Card = Card(544);
    pub const POLITICAL_ALLIANCE: Card = Card(545);
    pub const PUBLIC_CELEBRATIONS: Card = Card(546);
    pub const RECRUITMENT: Card = Card(547);
    pub const RED_TOURISM_WAVE: Card = Card(548);
    pub const SPONSORED_MOHOLE: Card = Card(549);
    pub const SUPPORTED_RESEARCH: Card = Card(550);
    pub const WILDLIFE_DOME: Card = Card(551);
    pub const VOTE_OF_NO_CONFIDENCE: Card = Card(552);
    pub const LAKEFRONT_RESORTS: Card = Card(553);
    pub const PRISTAR: Card = Card(554);
    pub const TERRALABS_RESEARCH: Card = Card(555);
    pub const UTOPIA_INVEST: Card = Card(556);
    pub const SEPTEM_TRIBUS: Card = Card(557);
    pub const CORRIDORS_OF_POWER: Card = Card(558);
    pub const HIGH_CIRCLES: Card = Card(559);
    pub const RISE_TO_POWER: Card = Card(560);
}

/// The cards that place a city off Mars, in the order of `OFF_MARS` in src/server/bot/BotWords.ts.
pub const CITIES_OFF_MARS: [Card; 7] = [card::GANYMEDE_COLONY, card::PHOBOS_SPACE_HAVEN, card::STANFORD_TORUS, card::LUNA_METROPOLIS, card::DAWN_CITY, card::STRATOPOLIS, card::MAXWELL_BASE];

/// Every printed card and corporation by its number, then the changed copies.
pub static DEFS: [Def; 626] = [
    Def { name: "Adaptation Technology", cost: 12, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), easier: Some(Easier { steps: 2, what: None, next_only: false }), shows_points: true, ..Def::NONE },
    Def { name: "Adapted Lichen", cost: 9, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Advanced Ecosystems", cost: 11, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(6), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(8), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(7), count: 1, max: false, all: false }], points: Points::N(3), shows_points: true, ..Def::NONE },
    Def { name: "Aerobraked Ammonia Asteroid", cost: 26, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(3)])), add_to_any: &[AddTo { store: Some(Store::Microbe), count: N(2), ..AddTo::NONE }], ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Ants", cost: 9, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 4, max: false, all: false }], action: Some(&Behavior { add_here: Some(N(1)), remove_from_any: Some((Store::Microbe, N(1), Whose::All)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), store: Some(Store::Microbe), shows_points: true, ..Def::NONE },
    Def { name: "Aquifer Pumping", cost: 18, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [8, 0, 0, 0, 0, 0], steel_too: true, ..Spend::NONE }), oceans: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Algae", cost: 10, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 5, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "ArchaeBacteria", cost: 6, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -18, max: true, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Arctic Algae", cost: 12, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -12, max: true, all: false }], behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Artificial Lake", cost: 15, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -6, max: false, all: false }], behavior: Some(&Behavior { oceans: 1, ocean_on: Place::Land, ..Behavior::NONE }), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Artificial Photosynthesis", cost: 12, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { or: &[Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(2), N(0)])), ..Behavior::NONE }, Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Asteroid", cost: 14, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(2), N(0), N(0), N(0)])), remove_plants: 3, temperature: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Asteroid Mining", cost: 30, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(2), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Beam From A Thorium Asteroid", cost: 32, kind: Kind::Automated, tags: tags([0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(5), count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(3), N(3)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Big Asteroid", cost: 27, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(4), N(0), N(0), N(0)])), remove_plants: 4, temperature: 2, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Biomass Combustors", cost: 4, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 6, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(2), N(0)])), decrease_any: Some((3, 1)), ..Behavior::NONE }), points: Points::N(-1), ..Def::NONE },
    Def { name: "Birds", cost: 10, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 13, max: false, all: false }], behavior: Some(&Behavior { decrease_any: Some((3, 2)), ..Behavior::NONE }), action: Some(&Behavior { add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, ..Counter::NONE }), store: Some(Store::Animal), shows_points: true, ..Def::NONE },
    Def { name: "Black Polar Dust", cost: 15, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-2), N(0), N(0), N(0), N(0), N(3)])), oceans: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Breathing Filters", cost: 11, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 7, max: false, all: false }], points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Bushes", cost: 10, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -10, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Capital", cost: 26, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 4, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(5), N(0), N(0), N(0), N(-2), N(0)])), tile: Some((3, Place::City)), ..Behavior::NONE }), points: Points::Of(&Counter { oceans: true, next_to_this: true, ..Counter::NONE }), shows_points: true, ..Def::NONE },
    Def { name: "Carbonate Processing", cost: 6, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(3)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Cloud Seeding", cost: 11, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 3, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(-1), N(0), N(0), N(2), N(0), N(0)])), decrease_any: Some((5, 1)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Colonizer Training Camp", cost: 8, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 5, max: true, all: false }], points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Comet", cost: 21, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { remove_plants: 3, temperature: 1, oceans: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Convoy From Europa", cost: 15, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { oceans: 1, draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Cupola City", cost: 16, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 9, max: true, all: false }], behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(-1), N(0)])), city: Some(Place::City), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Decomposers", cost: 5, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 3, max: false, all: false }], points: Points::Of(&Counter { here: true, per: 3, ..Counter::NONE }), store: Some(Store::Microbe), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Deep Well Heating", cost: 13, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), temperature: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Deimos Down", cost: 31, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(4), N(0), N(0), N(0), N(0)])), remove_plants: 8, temperature: 3, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Designed Microorganisms", cost: 16, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -14, max: true, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Domed Crater", cost: 24, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 7, max: true, all: false }], behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(-1), N(0)])), stock: Some(units([N(0), N(0), N(0), N(3), N(0), N(0)])), city: Some(Place::City), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Dust Seals", cost: 2, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 3, max: true, all: false }], points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Ecological Zone", cost: 12, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Greeneries, count: 1, max: false, all: false }], points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), store: Some(Store::Animal), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Energy Saving", cost: 15, kind: Kind::Automated, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), Of(&Counter { cities: Some(Where::Everywhere), ..Counter::NONE }), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Eos Chasma National Park", cost: 16, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -12, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(3), N(0), N(0)])), add_to_any: &[AddTo { store: Some(Store::Animal), count: N(1), ..AddTo::NONE }], ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Equatorial Magnetizer", cost: 11, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(0)])), tr: Some(N(1)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Extreme-Cold Fungus", cost: 13, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -10, max: true, all: false }], coded: true, ..Def::NONE },
    Def { name: "Farming", cost: 16, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: 4, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(2), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Fish", cost: 9, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: 2, max: false, all: false }], behavior: Some(&Behavior { decrease_any: Some((3, 1)), ..Behavior::NONE }), action: Some(&Behavior { add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, ..Counter::NONE }), store: Some(Store::Animal), shows_points: true, ..Def::NONE },
    Def { name: "Flooding", cost: 7, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(-1), raises: Some(Raises { rating: 0, steps: [0, 0, 1, 0] }), coded: true, ..Def::NONE },
    Def { name: "Food Factory", cost: 12, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(4), N(0), N(0), N(-1), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Fusion Power", cost: 14, kind: Kind::Automated, tags: tags([1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(3), count: 2, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(3), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Fueled Generators", cost: 1, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-1), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Ganymede Colony", cost: 20, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { city_at: Some(0), ..Behavior::NONE }), points: Points::Of(&Counter { tags: 32, ..Counter::NONE }), shows_points: true, ..Def::NONE },
    Def { name: "Geothermal Power", cost: 11, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(2), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "GHG Factories", cost: 11, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(4)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "GHG Producing Bacteria", cost: 8, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 4, max: false, all: false }], action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 2, ..Spend::NONE }), temperature: 1, ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), store: Some(Store::Microbe), ..Def::NONE },
    Def { name: "Giant Ice Asteroid", cost: 36, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { remove_plants: 6, temperature: 2, oceans: 2, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Giant Space Mirror", cost: 17, kind: Kind::Automated, tags: tags([0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(3), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Grass", cost: 11, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -16, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(3), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Great Dam", cost: 12, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 4, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(2), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Greenhouses", cost: 6, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), Of(&Counter { cities: Some(Where::Everywhere), ..Counter::NONE }), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Heather", cost: 6, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -14, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Heat Trappers", cost: 6, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), decrease_any: Some((5, 2)), ..Behavior::NONE }), points: Points::N(-1), ..Def::NONE },
    Def { name: "Herbivores", cost: 12, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 8, max: false, all: false }], behavior: Some(&Behavior { add_here: Some(N(1)), decrease_any: Some((3, 1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), store: Some(Store::Animal), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Ice Asteroid", cost: 23, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { oceans: 2, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Ice Cap Melting", cost: 5, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: 2, max: false, all: false }], behavior: Some(&Behavior { oceans: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Immigrant City", cost: 13, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Immigration Shuttles", cost: 31, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(5), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::Of(&Counter { cities: Some(Where::Everywhere), all: Some(true), per: 3, ..Counter::NONE }), shows_points: true, ..Def::NONE },
    Def { name: "Imported GHG", cost: 7, kind: Kind::Event, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(1)])), stock: Some(units([N(0), N(0), N(0), N(0), N(0), N(3)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Imported Hydrogen", cost: 16, kind: Kind::Event, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { oceans: 1, ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Imported Nitrogen", cost: 23, kind: Kind::Event, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), N(4), N(0), N(0)])), add_to_any: &[AddTo { store: Some(Store::Microbe), count: N(3), ..AddTo::NONE }, AddTo { store: Some(Store::Animal), count: N(2), ..AddTo::NONE }], tr: Some(N(1)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Import of Advanced GHG", cost: 9, kind: Kind::Event, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(2)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Industrial Microbes", cost: 12, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Insects", cost: 9, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 6, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), Of(&Counter { tags: 64, ..Counter::NONE }), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Insulation", cost: 2, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Ironworks", cost: 11, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 4, 0], ..Spend::NONE }), stock: Some(units([N(0), N(1), N(0), N(0), N(0), N(0)])), oxygen: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Kelp Farming", cost: 17, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 6, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(3), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Lake Marineris", cost: 18, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: 0, max: false, all: false }], behavior: Some(&Behavior { oceans: 2, ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Large Convoy", cost: 36, kind: Kind::Event, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { oceans: 1, draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(2), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Lava Flows", cost: 18, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { temperature: 2, tile: Some((7, Place::Volcanic)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Lichen", cost: 7, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -24, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Livestock", cost: 13, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 9, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(-1), N(0), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, ..Counter::NONE }), store: Some(Store::Animal), shows_points: true, ..Def::NONE },
    Def { name: "Local Heat Trapping", cost: 1, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), reserved_heat: 5, coded: true, ..Def::NONE },
    Def { name: "Lunar Beam", cost: 13, kind: Kind::Automated, tags: tags([0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-2), N(0), N(0), N(0), N(2), N(2)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Magnetic Field Dome", cost: 5, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(-2), N(0)])), tr: Some(N(1)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Magnetic Field Generators", cost: 20, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(2), N(-4), N(0)])), tr: Some(N(3)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Mangrove", cost: 12, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: 4, max: false, all: false }], behavior: Some(&Behavior { greenery: Some(Place::Ocean), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Martian Rails", cost: 13, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 1, 0], ..Spend::NONE }), stock: Some(units([Of(&Counter { cities: Some(Where::OnMars), ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Methane From Titan", cost: 28, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 2, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(2), N(0), N(2)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Micro-Mills", cost: 3, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(1)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Mining Expedition", cost: 12, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(2), N(0), N(0), N(0), N(0)])), remove_plants: 2, oxygen: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Mining Rights", cost: 9, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Mohole Area", cost: 20, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(4)])), tile: Some((10, Place::Ocean)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Moss", cost: 4, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 3, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Natural Preserve", cost: 9, kind: Kind::Automated, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 4, max: true, all: false }], behavior: Some(&Behavior { production: Some(units([N(1), N(0), N(0), N(0), N(0), N(0)])), tile: Some((11, Place::Isolated)), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Nitrite Reducing Bacteria", cost: 11, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_here: Some(N(3)), ..Behavior::NONE }), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 3, ..Spend::NONE }), tr: Some(N(1)), ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), store: Some(Store::Microbe), ..Def::NONE },
    Def { name: "Nitrogen-Rich Asteroid", cost: 31, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tr: Some(N(2)), temperature: 1, ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Nitrophilic Moss", cost: 8, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 3, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Noctis City", cost: 18, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Noctis Farming", cost: 10, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -20, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(1), N(0), N(0), N(0), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Nuclear Power", cost: 10, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-2), N(0), N(0), N(0), N(3), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Nuclear Zone", cost: 10, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { temperature: 2, tile: Some((12, Place::Land)), ..Behavior::NONE }), points: Points::N(-2), ..Def::NONE },
    Def { name: "Open City", cost: 23, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 12, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(4), N(0), N(0), N(0), N(-1), N(0)])), stock: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), city: Some(Place::City), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Optimal Aerobraking", cost: 7, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Ore Processor", cost: 13, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 4, 0], ..Spend::NONE }), stock: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), oxygen: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Permafrost Extraction", cost: 8, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -8, max: false, all: false }], behavior: Some(&Behavior { oceans: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Peroxide Power", cost: 7, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-1), N(0), N(0), N(0), N(2), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Pets", cost: 10, kind: Kind::Active, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0]), behavior: Some(&Behavior { add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), store: Some(Store::Animal), protected: true, coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Phobos Space Haven", cost: 25, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), city_at: Some(1), ..Behavior::NONE }), points: Points::N(3), shows_points: true, ..Def::NONE },
    Def { name: "Plantation", cost: 15, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 2, max: false, all: false }], behavior: Some(&Behavior { greenery: Some(Place::Greenery), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Power Grid", cost: 18, kind: Kind::Automated, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), Of(&Counter { tags: 8, ..Counter::NONE }), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Power Plant", cost: 4, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Predators", cost: 14, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 11, max: false, all: false }], action: Some(&Behavior { add_here: Some(N(1)), remove_from_any: Some((Store::Animal, N(1), Whose::All)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, ..Counter::NONE }), store: Some(Store::Animal), shows_points: true, ..Def::NONE },
    Def { name: "Protected Valley", cost: 23, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), greenery: Some(Place::Ocean), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Rad-Chem Factory", cost: 8, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(0)])), tr: Some(N(2)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Regolith Eaters", cost: 13, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 2, ..Spend::NONE }), oxygen: 1, ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), store: Some(Store::Microbe), ..Def::NONE },
    Def { name: "Release of Inert Gases", cost: 14, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tr: Some(N(2)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Research Outpost", cost: 18, kind: Kind::Active, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { city: Some(Place::Isolated), ..Behavior::NONE }), discounts: &[Discount { tag: None, amount: 1, once: false }], ..Def::NONE },
    Def { name: "Rover Construction", cost: 8, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Search For Life", cost: 3, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 6, max: true, all: false }], points: Points::Code, store: Some(Store::Science), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Shuttles", cost: 10, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 5, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), points: Points::N(1), discounts: &[Discount { tag: Some(1), amount: 2, once: false }], shows_points: true, ..Def::NONE },
    Def { name: "Small Animals", cost: 6, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 6, max: false, all: false }], behavior: Some(&Behavior { decrease_any: Some((3, 1)), ..Behavior::NONE }), action: Some(&Behavior { add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), store: Some(Store::Animal), shows_points: true, ..Def::NONE },
    Def { name: "Soil Factory", cost: 9, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(-1), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Solar Power", cost: 11, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Solar Wind Power", cost: 11, kind: Kind::Automated, tags: tags([0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), stock: Some(units([N(0), N(0), N(2), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Soletta", cost: 35, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(7)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Space Mirrors", cost: 3, kind: Kind::Active, tags: tags([0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [7, 0, 0, 0, 0, 0], ..Spend::NONE }), production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Special Design", cost: 4, kind: Kind::Event, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), easier: Some(Easier { steps: 2, what: None, next_only: true }), ..Def::NONE },
    Def { name: "Steelworks", cost: 15, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 4, 0], ..Spend::NONE }), stock: Some(units([N(0), N(2), N(0), N(0), N(0), N(0)])), oxygen: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Strip Mine", cost: 25, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(2), N(1), N(0), N(-2), N(0)])), oxygen: 2, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Subterranean Reservoir", cost: 11, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { oceans: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Symbiotic Fungus", cost: 4, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -14, max: false, all: false }], action: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Microbe), count: N(1), ..AddTo::NONE }], ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Tectonic Stress Power", cost: 18, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 2, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(3), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Towing A Comet", cost: 23, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), oxygen: 1, oceans: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Trees", cost: 13, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -4, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(3), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Tundra Farming", cost: 16, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -6, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(1), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Underground City", cost: 18, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(2), N(0), N(0), N(-2), N(0)])), city: Some(Place::City), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Underground Detonations", cost: 6, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [10, 0, 0, 0, 0, 0], ..Spend::NONE }), production: Some(units([N(0), N(0), N(0), N(0), N(0), N(2)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Urbanized Area", cost: 10, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Water Import From Europa", cost: 25, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [12, 0, 0, 0, 0, 0], titanium_too: true, ..Spend::NONE }), oceans: 1, ..Behavior::NONE }), points: Points::Of(&Counter { tags: 32, ..Counter::NONE }), shows_points: true, ..Def::NONE },
    Def { name: "Water Splitting Plant", cost: 12, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 2, max: false, all: false }], action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 3, 0], ..Spend::NONE }), oxygen: 1, ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Wave Power", cost: 8, kind: Kind::Automated, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 3, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Windmills", cost: 6, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 7, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Worms", cost: 8, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 4, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), Of(&Counter { tags: 128, per: 2, ..Counter::NONE }), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Zeppelins", cost: 13, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 5, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([Of(&Counter { cities: Some(Where::OnMars), ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Acquired Company", cost: 10, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Advanced Alloys", cost: 9, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { titanium_value: 1, steel_value: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "AI Central", cost: 21, kind: Kind::Active, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 3, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Anti-Gravity Technology", cost: 14, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 7, max: false, all: false }], points: Points::N(3), discounts: &[Discount { tag: None, amount: 2, once: false }], shows_points: true, ..Def::NONE },
    Def { name: "Asteroid Mining Consortium", cost: 13, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Production(2), count: 1, max: false, all: false }], points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Bribed Committee", cost: 7, kind: Kind::Event, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tr: Some(N(2)), ..Behavior::NONE }), points: Points::N(-2), ..Def::NONE },
    Def { name: "Building Industries", cost: 6, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(2), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Business Contacts", cost: 7, kind: Kind::Event, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { draw: Some(Draw { count: N(4), keep: 2, ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Business Network", cost: 4, kind: Kind::Active, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-1), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { draw: Some(Draw { count: N(1), pay: true, ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Callisto Penal Mines", cost: 24, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Caretaker Contract", cost: 3, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: 0, max: false, all: false }], action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 0, 8], ..Spend::NONE }), tr: Some(N(1)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Cartel", cost: 8, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([Of(&Counter { tags: 16, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "CEO's Favorite Project", cost: 1, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_to_any: &[AddTo { count: N(1), min: 1, must: true, robots: true, ..AddTo::NONE }], ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Commercial District", cost: 16, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(4), N(0), N(0), N(0), N(-1), N(0)])), tile: Some((4, Place::Land)), ..Behavior::NONE }), points: Points::Of(&Counter { cities: Some(Where::Everywhere), next_to_this: true, ..Counter::NONE }), shows_points: true, ..Def::NONE },
    Def { name: "Corporate Stronghold", cost: 11, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(-1), N(0)])), city: Some(Place::City), ..Behavior::NONE }), points: Points::N(-2), ..Def::NONE },
    Def { name: "Development Center", cost: 11, kind: Kind::Active, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 1, 0], ..Spend::NONE }), draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Earth Catapult", cost: 23, kind: Kind::Active, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(2), discounts: &[Discount { tag: None, amount: 2, once: false }], shows_points: true, ..Def::NONE },
    Def { name: "Earth Office", cost: 1, kind: Kind::Active, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), discounts: &[Discount { tag: Some(4), amount: 3, once: false }], ..Def::NONE },
    Def { name: "Electro Catapult", cost: 17, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 8, max: true, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { units: [0, 0, 0, 1, 0, 0], ..Spend::NONE }), stock: Some(units([N(7), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { spend: Some(Spend { units: [0, 1, 0, 0, 0, 0], ..Spend::NONE }), stock: Some(units([N(7), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Energy Tapping", cost: 3, kind: Kind::Automated, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(-1), coded: true, ..Def::NONE },
    Def { name: "Fuel Factory", cost: 6, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(1), N(0), N(1), N(0), N(-1), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Gene Repair", cost: 12, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 3, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Great Escarpment Consortium", cost: 6, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Production(1), count: 1, max: false, all: false }], coded: true, ..Def::NONE },
    Def { name: "Hackers", cost: 3, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), points: Points::N(-1), coded: true, ..Def::NONE },
    Def { name: "Hired Raiders", cost: 1, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Indentured Workers", kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(-1), coded: true, ..Def::NONE },
    Def { name: "Industrial Center", cost: 4, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [7, 0, 0, 0, 0, 0], ..Spend::NONE }), production: Some(units([N(0), N(1), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Interstellar Colony Ship", cost: 24, kind: Kind::Event, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 5, max: false, all: false }], points: Points::N(4), shows_points: true, ..Def::NONE },
    Def { name: "Invention Contest", cost: 2, kind: Kind::Event, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { draw: Some(Draw { count: N(3), keep: 1, ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Inventors' Guild", cost: 9, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { draw: Some(Draw { count: N(1), pay: true, ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Investment Loan", cost: 3, kind: Kind::Event, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-1), N(0), N(0), N(0), N(0), N(0)])), stock: Some(units([N(10), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Io Mining Industries", cost: 41, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(2), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::Of(&Counter { tags: 32, ..Counter::NONE }), shows_points: true, ..Def::NONE },
    Def { name: "Lagrange Observatory", cost: 9, kind: Kind::Automated, tags: tags([0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Land Claim", cost: 1, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Lightning Harvest", cost: 8, kind: Kind::Automated, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 3, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(1), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Mars University", cost: 8, kind: Kind::Active, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Mass Converter", cost: 8, kind: Kind::Active, tags: tags([0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 5, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(6), N(0)])), ..Behavior::NONE }), discounts: &[Discount { tag: Some(1), amount: 2, once: true }], ..Def::NONE },
    Def { name: "Media Archives", cost: 8, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([Of(&Counter { events: true, all: Some(true), ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Media Group", cost: 6, kind: Kind::Active, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Medical Lab", cost: 13, kind: Kind::Automated, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([Of(&Counter { tags: 1, per: 2, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Mine", cost: 4, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Mineral Deposit", cost: 5, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(5), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Mining Area", cost: 4, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Miranda Resort", cost: 12, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([Of(&Counter { tags: 16, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Olympus Conference", cost: 10, kind: Kind::Active, tags: tags([1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), store: Some(Store::Science), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Physics Complex", cost: 12, kind: Kind::Active, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 6, 0], ..Spend::NONE }), add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, each: 2, ..Counter::NONE }), store: Some(Store::Science), shows_points: true, ..Def::NONE },
    Def { name: "Power Infrastructure", cost: 4, kind: Kind::Active, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Power Supply Consortium", cost: 5, kind: Kind::Automated, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(3), count: 2, max: false, all: false }], coded: true, ..Def::NONE },
    Def { name: "Protected Habitats", cost: 5, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), ..Def::NONE },
    Def { name: "Quantum Extractor", cost: 13, kind: Kind::Active, tags: tags([0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 4, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(4), N(0)])), ..Behavior::NONE }), discounts: &[Discount { tag: Some(1), amount: 2, once: false }], ..Def::NONE },
    Def { name: "Rad-Suits", cost: 6, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Cities, count: 2, max: false, all: true }], behavior: Some(&Behavior { production: Some(units([N(1), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Research", cost: 11, kind: Kind::Automated, tags: tags([0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Restricted Area", cost: 11, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tile: Some((13, Place::Land)), ..Behavior::NONE }), action: Some(&Behavior { spend: Some(Spend { units: [2, 0, 0, 0, 0, 0], ..Spend::NONE }), draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Robotic Workforce", cost: 9, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Sabotage", cost: 1, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Satellites", cost: 10, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([Of(&Counter { tags: 2, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Security Fleet", cost: 12, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 1, 0, 0, 0], ..Spend::NONE }), add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, ..Counter::NONE }), store: Some(Store::Fighter), shows_points: true, ..Def::NONE },
    Def { name: "Space Elevator", cost: 27, kind: Kind::Active, tags: tags([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { spend: Some(Spend { units: [0, 1, 0, 0, 0, 0], ..Spend::NONE }), stock: Some(units([N(5), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Space Station", cost: 10, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), discounts: &[Discount { tag: Some(1), amount: 2, once: false }], shows_points: true, ..Def::NONE },
    Def { name: "Sponsors", cost: 6, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Standard Technology", cost: 6, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Tardigrades", cost: 4, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), action: Some(&Behavior { add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 4, ..Counter::NONE }), store: Some(Store::Microbe), shows_points: true, ..Def::NONE },
    Def { name: "Technology Demonstration", cost: 5, kind: Kind::Event, tags: tags([0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Terraforming Ganymede", cost: 33, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(2), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Titanium Mine", cost: 7, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Toll Station", cost: 12, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([Of(&Counter { tags: 2, others: true, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Trans-Neptune Probe", cost: 6, kind: Kind::Automated, tags: tags([0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Tropical Resort", cost: 13, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(0), N(-2)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Vesta Shipyard", cost: 15, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Viral Enhancers", cost: 9, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Virus", cost: 1, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "CrediCor", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), start_money: 57, coded: true, ..Def::NONE },
    Def { name: "Ecoline", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(3), N(0), N(0)])), greenery_discount: 1, ..Behavior::NONE }), start_money: 36, ..Def::NONE },
    Def { name: "Helion", kind: Kind::Corporation, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(3)])), ..Behavior::NONE }), start_money: 42, coded: true, ..Def::NONE },
    Def { name: "Interplanetary Cinematics", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(20), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), start_money: 30, coded: true, ..Def::NONE },
    Def { name: "Inventrix", kind: Kind::Corporation, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), first: Some(&Behavior { draw: Some(Draw { count: N(3), ..Draw::NONE }), ..Behavior::NONE }), easier: Some(Easier { steps: 2, what: None, next_only: false }), start_money: 45, ..Def::NONE },
    Def { name: "Mining Guild", kind: Kind::Corporation, tags: tags([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(0), N(0), N(0)])), stock: Some(units([N(0), N(5), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), start_money: 30, coded: true, ..Def::NONE },
    Def { name: "PhoboLog", kind: Kind::Corporation, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(10), N(0), N(0), N(0)])), titanium_value: 1, ..Behavior::NONE }), start_money: 23, ..Def::NONE },
    Def { name: "Tharsis Republic", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), first: Some(&Behavior { city: Some(Place::City), ..Behavior::NONE }), start_money: 40, coded: true, ..Def::NONE },
    Def { name: "ThorGate", kind: Kind::Corporation, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), discounts: &[Discount { tag: Some(3), amount: 3, once: false }], start_money: 48, coded: true, ..Def::NONE },
    Def { name: "United Nations Mars Initiative", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), start_money: 40, coded: true, ..Def::NONE },
    Def { name: "Saturn Systems", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), ..Behavior::NONE }), start_money: 42, coded: true, ..Def::NONE },
    Def { name: "Teractor", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), discounts: &[Discount { tag: Some(4), amount: 3, once: false }], start_money: 60, ..Def::NONE },
    Def { name: "Inventrix:tournament", kind: Kind::Corporation, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(2), N(0), N(0), N(0), N(0)])), stock: Some(units([N(0), N(4), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), first: Some(&Behavior { draw: Some(Draw { count: N(3), ..Draw::NONE }), ..Behavior::NONE }), easier: Some(Easier { steps: 2, what: None, next_only: false }), start_money: 45, ..Def::NONE },
    Def { name: "Sagitta Frontier Services:tournament", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(4), N(0), N(0), N(1), N(1), N(0)])), ..Behavior::NONE }), start_money: 35, coded: true, ..Def::NONE },
    Def { name: "PhoboLog:tournament", kind: Kind::Corporation, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), stock: Some(units([N(0), N(0), N(10), N(0), N(0), N(0)])), tr: Some(N(1)), titanium_value: 1, ..Behavior::NONE }), start_money: 28, ..Def::NONE },
    Def { name: "CrediCor:tournament", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(0), N(0), N(2)])), stock: Some(units([N(0), N(0), N(0), N(0), N(0), N(2)])), ..Behavior::NONE }), start_money: 57, coded: true, ..Def::NONE },
    Def { name: "Teractor:tournament", kind: Kind::Corporation, tags: tags([0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), draw: Some(Draw { count: N(3), ..Draw::NONE }), ..Behavior::NONE }), discounts: &[Discount { tag: Some(4), amount: 3, once: false }], start_money: 60, ..Def::NONE },
    Def { name: "Factorum:tournament", kind: Kind::Corporation, tags: tags([1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(4), N(1), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), start_money: 40, coded: true, ..Def::NONE },
    Def { name: "Ecoline:tournament", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(1), N(1), N(1), N(2), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(3), N(0), N(0)])), greenery_discount: 1, ..Behavior::NONE }), start_money: 36, ..Def::NONE },
    Def { name: "Nirgal Enterprises:tournament", kind: Kind::Corporation, tags: tags([2, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(1), N(1), N(3)])), stock: Some(units([N(0), N(0), N(0), N(0), N(0), N(3)])), ..Behavior::NONE }), start_money: 30, ..Def::NONE },
    Def { name: "Recyclon:tournament", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-1), N(1), N(0), N(1), N(1), N(1)])), ..Behavior::NONE }), store: Some(Store::Microbe), start_money: 38, coded: true, ..Def::NONE },
    Def { name: "Interplanetary Cinematics:tournament", kind: Kind::Corporation, tags: tags([2, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(1), N(0)])), stock: Some(units([N(0), N(20), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }), start_money: 30, coded: true, ..Def::NONE },
    Def { name: "Manutech:tournament", kind: Kind::Corporation, tags: tags([2, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(1), N(0), N(0)])), city: Some(Place::City), ..Behavior::NONE }), start_money: 35, coded: true, ..Def::NONE },
    Def { name: "Cheung Shing MARS:tournament", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), discounts: &[Discount { tag: Some(0), amount: 2, once: false }], start_money: 65, ..Def::NONE },
    Def { name: "Palladin Shipping:tournament", kind: Kind::Corporation, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(1), N(0), N(0), N(0), N(0), N(0)])), stock: Some(units([N(0), N(0), N(5), N(0), N(0), N(0)])), draw: Some(Draw { count: N(3), ..Draw::NONE }), ..Behavior::NONE }), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 2, 0, 0, 0], ..Spend::NONE }), temperature: 1, ..Behavior::NONE }), start_money: 36, coded: true, ..Def::NONE },
    Def { name: "EcoTec:tournament", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(1), N(1), N(0)])), ..Behavior::NONE }), start_money: 48, coded: true, ..Def::NONE },
    Def { name: "United Nations Mars Initiative:tournament", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0]), start_money: 40, coded: true, ..Def::NONE },
    Def { name: "Utopia Invest:tournament", kind: Kind::Corporation, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(1), N(0), N(2), N(0)])), stock: Some(units([N(0), N(4), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { or: &[Behavior { production: Some(units([N(-1), N(0), N(0), N(0), N(0), N(0)])), stock: Some(units([N(4), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { production: Some(units([N(0), N(-1), N(0), N(0), N(0), N(0)])), stock: Some(units([N(0), N(4), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { production: Some(units([N(0), N(0), N(-1), N(0), N(0), N(0)])), stock: Some(units([N(0), N(0), N(4), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { production: Some(units([N(0), N(0), N(0), N(-1), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(4), N(0), N(0)])), ..Behavior::NONE }, Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(0)])), stock: Some(units([N(0), N(0), N(0), N(0), N(4), N(0)])), ..Behavior::NONE }, Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(-1)])), stock: Some(units([N(0), N(0), N(0), N(0), N(0), N(4)])), ..Behavior::NONE }], ..Behavior::NONE }), start_money: 40, ..Def::NONE },
    Def { name: "Penguins", cost: 7, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 8, max: false, all: false }], action: Some(&Behavior { add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, ..Counter::NONE }), store: Some(Store::Animal), shows_points: true, ..Def::NONE },
    Def { name: "Self-replicating Robots", cost: 7, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 2, max: false, all: false }], coded: true, ..Def::NONE },
    Def { name: "Small Asteroid", cost: 10, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { remove_plants: 2, temperature: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Snow Algae", cost: 12, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 2, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(1)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Dusk Laser Mining", cost: 8, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 2, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(-1), N(0)])), stock: Some(units([N(0), N(0), N(4), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Mercurian Alloys", cost: 3, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 2, max: false, all: false }], behavior: Some(&Behavior { titanium_value: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Rego Plastics", cost: 10, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { steel_value: 1, ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Interplanetary Trade", cost: 27, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Orbital Cleanup", cost: 14, kind: Kind::Active, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { stock: Some(units([Of(&Counter { tags: 4, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Project Inspection", kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Hi-Tech Lab", cost: 17, kind: Kind::Active, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Energy Market", cost: 3, kind: Kind::Active, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Law Suit", cost: 2, kind: Kind::Event, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::Code, coded: true, ..Def::NONE },
    Def { name: "Stanford Torus", cost: 12, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { city_at: Some(2), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Asteroid Hollowing", cost: 16, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 1, 0, 0, 0], ..Spend::NONE }), production: Some(units([N(1), N(0), N(0), N(0), N(0), N(0)])), add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), store: Some(Store::Asteroid), shows_points: true, ..Def::NONE },
    Def { name: "Asteroid Rights", cost: 10, kind: Kind::Active, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_here: Some(N(2)), ..Behavior::NONE }), store: Some(Store::Asteroid), coded: true, ..Def::NONE },
    Def { name: "Comet Aiming", cost: 17, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), oceans: 1, ..Behavior::NONE }, Behavior { spend: Some(Spend { units: [0, 0, 1, 0, 0, 0], ..Spend::NONE }), add_to_any: &[AddTo { store: Some(Store::Asteroid), count: N(1), must: true, ..AddTo::NONE }], ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), store: Some(Store::Asteroid), ..Def::NONE },
    Def { name: "Cutting Edge Technology", cost: 12, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Crash Site Cleanup", cost: 4, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::PlantsRemoved, count: 1, max: false, all: false }], points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Directed Impactors", cost: 8, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), temperature: 1, ..Behavior::NONE }, Behavior { spend: Some(Spend { units: [6, 0, 0, 0, 0, 0], titanium_too: true, ..Spend::NONE }), add_to_any: &[AddTo { store: Some(Store::Asteroid), count: N(1), ..AddTo::NONE }], ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), store: Some(Store::Asteroid), ..Def::NONE },
    Def { name: "Field-Capped City", cost: 29, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(1), N(0)])), stock: Some(units([N(0), N(0), N(0), N(3), N(0), N(0)])), city: Some(Place::City), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Magnetic Shield", cost: 24, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(3), count: 3, max: false, all: false }], behavior: Some(&Behavior { tr: Some(N(4)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Meltworks", cost: 4, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 0, 5], ..Spend::NONE }), stock: Some(units([N(0), N(3), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Mohole Lake", cost: 31, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), N(3), N(0), N(0)])), temperature: 1, oceans: 1, ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Diversity Support", cost: 1, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::ResourceTypes, count: 9, max: false, all: false }], behavior: Some(&Behavior { tr: Some(N(1)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Jovian Embassy", cost: 14, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tr: Some(N(1)), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Topsoil Contract", cost: 8, kind: Kind::Active, tags: tags([0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), N(3), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Imported Nutrients", cost: 14, kind: Kind::Event, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), N(4), N(0), N(0)])), add_to_any: &[AddTo { store: Some(Store::Microbe), count: N(4), ..AddTo::NONE }], ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Asteroid Deflection System", cost: 13, kind: Kind::Active, tags: tags([1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, ..Counter::NONE }), store: Some(Store::Asteroid), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Sub-Crust Measurements", cost: 20, kind: Kind::Active, tags: tags([1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 2, max: false, all: false }], action: Some(&Behavior { draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Potatoes", cost: 2, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Meat Industry", cost: 5, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Advertising", cost: 4, kind: Kind::Active, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Deimos Down:promo", cost: 31, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(4), N(0), N(0), N(0), N(0)])), remove_plants: 6, temperature: 3, tile: Some((14, Place::AwayFromCities)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Great Dam:promo", cost: 15, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 4, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(2), N(0)])), ..Behavior::NONE }), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Magnetic Field Generators:promo", cost: 22, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(2), N(-4), N(0)])), tr: Some(N(3)), tile: Some((16, Place::Land)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Saturn Surfing", cost: 13, kind: Kind::Active, tags: tags([0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_here: Some(Of(&Counter { tags: 16, ..Counter::NONE })), ..Behavior::NONE }), points: Points::N(1), about_floaters: true, store: Some(Store::Floater), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Bio Printing Facility", cost: 7, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 2, 0], ..Spend::NONE }), add_to_any: &[AddTo { store: Some(Store::Animal), count: N(1), must: true, ..AddTo::NONE }], ..Behavior::NONE }, Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 2, 0], ..Spend::NONE }), stock: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Bactoviral Research", cost: 10, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Microbe), count: Of(&Counter { tags: 4, ..Counter::NONE }), ..AddTo::NONE }], draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Harvest", cost: 4, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Greeneries, count: 3, max: false, all: false }], behavior: Some(&Behavior { stock: Some(units([N(12), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Outdoor Sports", cost: 8, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Cities, count: 1, max: false, all: true }, Requirement { kind: Needs::Level(Parameter::Oceans), count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "16 Psyche", cost: 31, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(2), N(0), N(0), N(0)])), stock: Some(units([N(0), N(0), N(3), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Robot Pollinators", cost: 9, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 4, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), Of(&Counter { tags: 64, ..Counter::NONE }), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Supercapacitors", cost: 4, kind: Kind::Active, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(1), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Aqueduct Systems", cost: 9, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Cities, count: 1, max: false, all: false }, Requirement { kind: Needs::Level(Parameter::Oceans), count: 1, max: false, all: false }], behavior: Some(&Behavior { draw: Some(Draw { count: N(3), tag: Some(0), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Astra Mechanica", cost: 7, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "St. Joseph of Cupertino Mission", cost: 7, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::Code, coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Carbon Nanosystems", cost: 14, kind: Kind::Active, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), store: Some(Store::Graphene), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Cyberia Systems", cost: 16, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Hermetic Order of Mars", cost: 10, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 4, max: true, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Homeostasis Bureau", cost: 16, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(2)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Kaguya Tech", cost: 10, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Mars Nomads", cost: 13, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Neptunian Power Consultants", cost: 14, kind: Kind::Active, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::Of(&Counter { here: true, ..Counter::NONE }), store: Some(Store::Hydroelectric), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Martian Lumber Corp", cost: 6, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Greeneries, count: 2, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Red Ships", cost: 2, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 4, max: false, all: false }], coded: true, ..Def::NONE },
    Def { name: "Solar Logistics", cost: 20, kind: Kind::Active, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(2), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), discounts: &[Discount { tag: Some(4), amount: 2, once: false }], coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Teslaract", cost: 14, kind: Kind::Active, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tr: Some(N(1)), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Directed Heat Usage", cost: 1, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 0, 3], ..Spend::NONE }), stock: Some(units([N(4), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 0, 3], ..Spend::NONE }), stock: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }], ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Icy Impactors", cost: 15, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), oceans: 1, ocean_by_first: true, ..Behavior::NONE }, Behavior { spend: Some(Spend { units: [10, 0, 0, 0, 0, 0], titanium_too: true, ..Spend::NONE }), add_here: Some(N(2)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), store: Some(Store::Asteroid), ..Def::NONE },
    Def { name: "Soil Enrichment", cost: 6, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "City Parks", cost: 7, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Cities, count: 3, max: false, all: false }], behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Supermarkets", cost: 9, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Cities, count: 2, max: false, all: true }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Hospitals", cost: 8, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { spend: Some(Spend { from_any: Some(Store::Disease), ..Spend::NONE }), stock: Some(units([Of(&Counter { cities: Some(Where::Everywhere), ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), store: Some(Store::Disease), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Casinos", cost: 5, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Cities, count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(4), N(0), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Public Baths", cost: 6, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 6, max: false, all: false }], behavior: Some(&Behavior { stock: Some(units([N(6), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Protected Growth", cost: 2, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 7, max: true, all: false }], behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), Of(&Counter { tags: 8, ..Counter::NONE }), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Vermin", cost: 8, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0]), action: Some(&Behavior { or: &[Behavior { add_here: Some(N(1)), ..Behavior::NONE }, Behavior { add_to_any: &[AddTo { store: Some(Store::Microbe), count: N(1), must: true, ..AddTo::NONE }], ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), points: Points::Code, store: Some(Store::Animal), coded: true, ..Def::NONE },
    Def { name: "Public Plans", cost: 7, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Static Harvesting", cost: 5, kind: Kind::Automated, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 3, max: true, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), stock: Some(units([Of(&Counter { tags: 1, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Weather Balloons", cost: 11, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), stock: Some(units([Of(&Counter { cities: Some(Where::OnMars), ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), about_floaters: true, store: Some(Store::Floater), ..Def::NONE },
    Def { name: "Sterling Vents", cost: 5, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(2), N(-2)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Shipment to Earth", cost: 17, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([Of(&Counter { tags: 16, each: 2, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), tr: Some(N(3)), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Arcadian Communities", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(10), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), start_money: 40, coded: true, ..Def::NONE },
    Def { name: "AstroDrill", kind: Kind::Corporation, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_here: Some(N(3)), ..Behavior::NONE }), store: Some(Store::Asteroid), start_money: 35, coded: true, ..Def::NONE },
    Def { name: "Factorum", kind: Kind::Corporation, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), start_money: 37, coded: true, ..Def::NONE },
    Def { name: "Pharmacy Union", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { draw: Some(Draw { count: N(1), tag: Some(2), ..Draw::NONE }), ..Behavior::NONE }), store: Some(Store::Disease), start_money: 54, coded: true, ..Def::NONE },
    Def { name: "Philares", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), first: Some(&Behavior { greenery: Some(Place::Greenery), ..Behavior::NONE }), start_money: 47, coded: true, ..Def::NONE },
    Def { name: "Mons Insurance", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(4), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), start_money: 48, coded: true, ..Def::NONE },
    Def { name: "Recyclon", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), store: Some(Store::Microbe), start_money: 38, coded: true, ..Def::NONE },
    Def { name: "Splice", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), first: Some(&Behavior { draw: Some(Draw { count: N(1), tag: Some(7), ..Draw::NONE }), ..Behavior::NONE }), start_money: 44, coded: true, ..Def::NONE },
    Def { name: "Tycho Magnetics", kind: Kind::Corporation, tags: tags([0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), start_money: 42, coded: true, ..Def::NONE },
    Def { name: "Kuiper Cooperative", kind: Kind::Corporation, tags: tags([0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { add_here: Some(Of(&Counter { tags: 2, ..Counter::NONE })), ..Behavior::NONE }), store: Some(Store::Asteroid), start_money: 33, ..Def::NONE },
    Def { name: "SF Memorial", cost: 7, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "House Printing", cost: 10, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Space Hotels", cost: 12, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(4), count: 2, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(4), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Martian Survey", cost: 9, kind: Kind::Event, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 4, max: true, all: false }], behavior: Some(&Behavior { draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Research Coordination", cost: 4, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0]), ..Def::NONE },
    Def { name: "Lava Tube Settlement", cost: 15, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Psychrophiles", cost: 2, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -20, max: true, all: false }], action: Some(&Behavior { add_here: Some(N(1)), ..Behavior::NONE }), store: Some(Store::Microbe), ..Def::NONE },
    Def { name: "Cheung Shing MARS", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), discounts: &[Discount { tag: Some(0), amount: 2, once: false }], start_money: 44, ..Def::NONE },
    Def { name: "Point Luna", kind: Kind::Corporation, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), ..Behavior::NONE }), start_money: 38, coded: true, ..Def::NONE },
    Def { name: "Robinson Industries", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), start_money: 47, coded: true, ..Def::NONE },
    Def { name: "Valley Trust", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), discounts: &[Discount { tag: Some(2), amount: 2, once: false }], start_money: 37, coded: true, ..Def::NONE },
    Def { name: "Vitor", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), start_money: 48, coded: true, ..Def::NONE },
    Def { name: "Nirgal Enterprises", kind: Kind::Corporation, tags: tags([1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(1), N(1), N(0)])), ..Behavior::NONE }), start_money: 30, ..Def::NONE },
    Def { name: "Palladin Shipping", kind: Kind::Corporation, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(5), N(0), N(0), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 2, 0, 0, 0], ..Spend::NONE }), temperature: 1, ..Behavior::NONE }), start_money: 36, coded: true, ..Def::NONE },
    Def { name: "Sagitta Frontier Services", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), start_money: 31, coded: true, ..Def::NONE },
    Def { name: "EcoTec", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), start_money: 42, coded: true, ..Def::NONE },
    Def { name: "Spire", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0]), store: Some(Store::Science), start_money: 50, coded: true, ..Def::NONE },
    Def { name: "Allied Bank", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(4), N(0), N(0), N(0), N(0), N(0)])), stock: Some(units([N(3), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Biosphere Support", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-1), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Aquifer Turbines", kind: Kind::Prelude, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(2), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Mohole Excavation", kind: Kind::Prelude, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(0), N(0), N(2)])), stock: Some(units([N(0), N(0), N(0), N(0), N(0), N(2)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Early Settlement", kind: Kind::Prelude, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), city: Some(Place::City), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Biofuels", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(1), N(0)])), stock: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Power Generation", kind: Kind::Prelude, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(3), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Self-Sufficient Settlement", kind: Kind::Prelude, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), city: Some(Place::City), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Mining Operations", kind: Kind::Prelude, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(2), N(0), N(0), N(0), N(0)])), stock: Some(units([N(0), N(4), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "UNMI Contractor", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tr: Some(N(3)), draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Dome Farming", kind: Kind::Prelude, tags: tags([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Business Empire", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(6), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Donation", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(21), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Nitrogen Shipment", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), stock: Some(units([N(5), N(0), N(0), N(0), N(0), N(0)])), tr: Some(N(1)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Smelting Plant", kind: Kind::Prelude, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(5), N(0), N(0), N(0), N(0)])), oxygen: 2, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Supplier", kind: Kind::Prelude, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(2), N(0)])), stock: Some(units([N(0), N(4), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Supply Drop", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(8), N(3), N(3), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Great Aquifer", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { oceans: 2, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Biolab", kind: Kind::Prelude, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), draw: Some(Draw { count: N(3), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Martian Industries", kind: Kind::Prelude, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(0), N(1), N(0)])), stock: Some(units([N(6), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Io Research Outpost", kind: Kind::Prelude, tags: tags([0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Polar Industries", kind: Kind::Prelude, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(2)])), oceans: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Society Support", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-1), N(0), N(0), N(1), N(1), N(1)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Galilean Mining", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(2), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Huge Asteroid", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { temperature: 3, ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Metals Company", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(1), N(1), N(1), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Loan", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-2), N(0), N(0), N(0), N(0), N(0)])), stock: Some(units([N(30), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Mohole", kind: Kind::Prelude, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(3)])), stock: Some(units([N(0), N(0), N(0), N(0), N(0), N(3)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Metal-Rich Asteroid", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(4), N(4), N(0), N(0), N(0)])), temperature: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Orbital Construction Yard", kind: Kind::Prelude, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), stock: Some(units([N(0), N(0), N(4), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Acquired Space Agency", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(6), N(0), N(0), N(0)])), draw: Some(Draw { count: N(2), tag: Some(1), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Research Network", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(1), N(0), N(0), N(0), N(0), N(0)])), draw: Some(Draw { count: N(3), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Eccentric Sponsor", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Ecology Experts", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Experimental Forest", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { greenery: Some(Place::Greenery), draw: Some(Draw { count: N(2), tag: Some(6), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Applied Science", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0]), behavior: Some(&Behavior { add_here: Some(N(6)), ..Behavior::NONE }), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), any_resource: 1, ..Behavior::NONE }, Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), add_to_any: &[AddTo { count: N(1), min: 1, must: true, robots: true, ..AddTo::NONE }], ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), store: Some(Store::Science), ..Def::NONE },
    Def { name: "Board of Directors", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_here: Some(N(4)), ..Behavior::NONE }), store: Some(Store::Director), coded: true, ..Def::NONE },
    Def { name: "Floating Trade Hub", kind: Kind::Prelude, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), about_floaters: true, store: Some(Store::Floater), coded: true, ..Def::NONE },
    Def { name: "Focused Organization", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { draw: Some(Draw { count: N(1), ..Draw::NONE }), any_resource: 1, ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Industrial Complex", kind: Kind::Prelude, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Main Belt Asteroids", kind: Kind::Prelude, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Asteroid), count: N(1), ..AddTo::NONE }], ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), store: Some(Store::Asteroid), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Nobel Prize", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(5), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(2), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Preservation Program", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), raises: Some(Raises { rating: 5, steps: [0, 0, 0, 0] }), coded: true, ..Def::NONE },
    Def { name: "Project Eden", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0]), raises: Some(Raises { rating: 0, steps: [0, 1, 1, 0] }), coded: true, ..Def::NONE },
    Def { name: "Recession", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(10), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Soil Bacteria", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), N(3), N(0), N(0)])), draw: Some(Draw { count: N(2), tag: Some(7), ..Draw::NONE }), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Space Lanes", kind: Kind::Prelude, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(3), N(0), N(0), N(0)])), ..Behavior::NONE }), discounts: &[Discount { tag: Some(5), amount: 2, once: false }, Discount { tag: Some(4), amount: 2, once: false }, Discount { tag: Some(12), amount: 2, once: false }], ..Def::NONE },
    Def { name: "Suitable Infrastructure", kind: Kind::Prelude, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(5), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Terraforming Deal", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "World Government Advisor", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tr: Some(N(2)), draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "New Partner", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(1), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Merger", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Corporate Archives", kind: Kind::Prelude, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(13), N(0), N(0), N(0), N(0), N(0)])), draw: Some(Draw { count: N(7), keep: 2, ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Double Down", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Head Start", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(2), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Anti-desertification Techniques", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(1), N(0), N(0)])), stock: Some(units([N(3), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Established Methods", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(30), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Albedo Plants", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Boom Town", kind: Kind::Prelude, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(2), N(0), N(0), N(0)])), titanium_value: -1, ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Ishtar Expedition", cost: 6, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 10, max: false, all: false }], behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(3), N(0), N(0), N(0)])), draw: Some(Draw { count: N(2), tag: Some(12), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Cloud Tourism", cost: 11, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1]), action: Some(&Behavior { add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 3, ..Counter::NONE }), about_floaters: true, store: Some(Store::Floater), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Floating Refinery", cost: 7, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { add_here: Some(Of(&Counter { tags: 4096, ..Counter::NONE })), ..Behavior::NONE }), action: Some(&Behavior { or: &[Behavior { stock: Some(units([N(2), N(0), N(1), N(0), N(0), N(0)])), remove_from_any: Some((Store::Floater, N(2), Whose::Own)), ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), about_floaters: true, store: Some(Store::Floater), ..Def::NONE },
    Def { name: "Stratospheric Expedition", cost: 12, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(2), ..AddTo::NONE }], draw: Some(Draw { count: N(2), tag: Some(12), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(1), about_floaters: true, shows_points: true, ..Def::NONE },
    Def { name: "Unexpected Application", cost: 4, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { spend: Some(Spend { cards: 1, ..Spend::NONE }), venus: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Venus Orbital Survey", cost: 18, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), coded: true, ..Def::NONE },
    Def { name: "Venus Shuttles", cost: 9, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(2), tag: Some(12), ..AddTo::NONE }], ..Behavior::NONE }), about_floaters: true, coded: true, ..Def::NONE },
    Def { name: "Aerial Mappers", cost: 11, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }, Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(1), ..AddTo::NONE }], ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), points: Points::N(1), about_floaters: true, store: Some(Store::Floater), shows_points: true, ..Def::NONE },
    Def { name: "Aerosport Tournament", cost: 7, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Stored(Store::Floater), count: 5, max: false, all: false }], behavior: Some(&Behavior { stock: Some(units([Of(&Counter { cities: Some(Where::Everywhere), ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), about_floaters: true, shows_points: true, ..Def::NONE },
    Def { name: "Air-Scrapping Expedition", cost: 13, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { venus: 1, ..Behavior::NONE }), about_floaters: true, coded: true, ..Def::NONE },
    Def { name: "Atalanta Planitia Lab", cost: 10, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Tag(2), count: 3, max: false, all: false }], behavior: Some(&Behavior { draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Atmoscoop", cost: 22, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 3, max: false, all: false }], behavior: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(2), ..AddTo::NONE }], ..Behavior::NONE }), points: Points::N(1), about_floaters: true, coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Comet for Venus", cost: 11, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { venus: 1, ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Corroder Suits", cost: 8, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), add_to_any: &[AddTo { count: N(1), tag: Some(12), ..AddTo::NONE }], ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Dawn City", cost: 15, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 4, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(-1), N(0)])), city_at: Some(4), ..Behavior::NONE }), points: Points::N(3), shows_points: true, ..Def::NONE },
    Def { name: "Deuterium Export", cost: 11, kind: Kind::Active, tags: tags([0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), about_floaters: true, store: Some(Store::Floater), ..Def::NONE },
    Def { name: "Dirigibles", cost: 11, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), action: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(1), must: true, ..AddTo::NONE }], ..Behavior::NONE }), about_floaters: true, store: Some(Store::Floater), ..Def::NONE },
    Def { name: "Extractor Balloons", cost: 21, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { add_here: Some(N(3)), ..Behavior::NONE }), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 2, ..Spend::NONE }), venus: 1, ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), about_floaters: true, store: Some(Store::Floater), ..Def::NONE },
    Def { name: "Extremophiles", cost: 3, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Tag(2), count: 2, max: false, all: false }], action: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Microbe), count: N(1), ..AddTo::NONE }], ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 3, ..Counter::NONE }), store: Some(Store::Microbe), shows_points: true, ..Def::NONE },
    Def { name: "Floating Habs", cost: 5, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Tag(2), count: 2, max: false, all: false }], action: Some(&Behavior { spend: Some(Spend { units: [2, 0, 0, 0, 0, 0], ..Spend::NONE }), add_to_any: &[AddTo { store: Some(Store::Floater), count: N(1), ..AddTo::NONE }], ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), about_floaters: true, store: Some(Store::Floater), shows_points: true, ..Def::NONE },
    Def { name: "Forced Precipitation", cost: 8, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 2, ..Spend::NONE }), venus: 1, ..Behavior::NONE }, Behavior { spend: Some(Spend { units: [2, 0, 0, 0, 0, 0], ..Spend::NONE }), add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), about_floaters: true, store: Some(Store::Floater), ..Def::NONE },
    Def { name: "Freyja Biodomes", cost: 14, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 10, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), points: Points::N(2), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Giant Solar Shade", cost: 27, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { venus: 3, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "GHG Import From Venus", cost: 23, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(3)])), venus: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Gyropolis", cost: 20, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([Of(&Counter { tags: 4112, ..Counter::NONE }), N(0), N(0), N(0), N(-2), N(0)])), city: Some(Place::City), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Hydrogen to Venus", cost: 11, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: Of(&Counter { tags: 32, ..Counter::NONE }), tag: Some(12), ..AddTo::NONE }], venus: 1, ..Behavior::NONE }), about_floaters: true, ..Def::NONE },
    Def { name: "Io Sulphur Research", cost: 17, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(2), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Ishtar Mining", cost: 5, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 8, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Jet Stream Microscrappers", cost: 12, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 2, ..Spend::NONE }), venus: 1, ..Behavior::NONE }, Behavior { spend: Some(Spend { units: [0, 0, 1, 0, 0, 0], ..Spend::NONE }), add_here: Some(N(2)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), about_floaters: true, store: Some(Store::Floater), ..Def::NONE },
    Def { name: "Luna Metropolis", cost: 21, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([Of(&Counter { tags: 16, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), city_at: Some(3), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Local Shading", cost: 4, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), production: Some(units([N(1), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), about_floaters: true, store: Some(Store::Floater), ..Def::NONE },
    Def { name: "Maxwell Base", cost: 18, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 12, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(0)])), city_at: Some(6), ..Behavior::NONE }), action: Some(&Behavior { add_to_any: &[AddTo { count: N(1), must: true, tag: Some(12), ..AddTo::NONE }], ..Behavior::NONE }), points: Points::N(3), shows_points: true, ..Def::NONE },
    Def { name: "Rotator Impacts", cost: 6, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 14, max: true, all: false }], action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), venus: 1, ..Behavior::NONE }, Behavior { spend: Some(Spend { units: [6, 0, 0, 0, 0, 0], titanium_too: true, ..Spend::NONE }), add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), store: Some(Store::Asteroid), ..Def::NONE },
    Def { name: "Sister Planet Support", cost: 7, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Tag(12), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(4), count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Solarnet", cost: 7, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(12), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(4), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(5), count: 1, max: false, all: false }], behavior: Some(&Behavior { draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Spin-Inducing Asteroid", cost: 16, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 10, max: true, all: false }], behavior: Some(&Behavior { venus: 2, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Sponsored Academies", cost: 9, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Stratopolis", cost: 22, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Tag(2), count: 2, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), city_at: Some(5), ..Behavior::NONE }), action: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(2), tag: Some(12), ..AddTo::NONE }], ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 3, ..Counter::NONE }), about_floaters: true, store: Some(Store::Floater), shows_points: true, ..Def::NONE },
    Def { name: "Stratospheric Birds", cost: 12, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 12, max: false, all: false }], action: Some(&Behavior { add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, ..Counter::NONE }), about_floaters: true, store: Some(Store::Animal), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Sulphur-Eating Bacteria", cost: 6, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 6, max: false, all: false }], store: Some(Store::Microbe), coded: true, ..Def::NONE },
    Def { name: "Sulphur Exports", cost: 21, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { production: Some(units([Of(&Counter { tags: 4096, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), venus: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Terraforming Contract", cost: 8, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Rating, count: 25, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(4), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Thermophiles", cost: 9, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 6, max: false, all: false }], action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 2, ..Spend::NONE }), venus: 1, ..Behavior::NONE }, Behavior { add_to_any: &[AddTo { store: Some(Store::Microbe), count: N(1), tag: Some(12), ..AddTo::NONE }], ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), store: Some(Store::Microbe), ..Def::NONE },
    Def { name: "Venus Governor", cost: 4, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]), requirements: &[Requirement { kind: Needs::Tag(12), count: 2, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Venusian Animals", cost: 15, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 18, max: false, all: false }], points: Points::Of(&Counter { here: true, ..Counter::NONE }), store: Some(Store::Animal), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Venusian Insects", cost: 5, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 12, max: false, all: false }], action: Some(&Behavior { add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), store: Some(Store::Microbe), shows_points: true, ..Def::NONE },
    Def { name: "Venusian Plants", cost: 13, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 16, max: false, all: false }], behavior: Some(&Behavior { venus: 1, ..Behavior::NONE }), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Venus Magnetizer", cost: 7, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 10, max: false, all: false }], action: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(0)])), venus: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Venus Soils", cost: 20, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), add_to_any: &[AddTo { store: Some(Store::Microbe), count: N(2), ..AddTo::NONE }], venus: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Venus Waystation", cost: 9, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), points: Points::N(1), discounts: &[Discount { tag: Some(12), amount: 2, once: false }], shows_points: true, ..Def::NONE },
    Def { name: "Water to Venus", cost: 9, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { venus: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Luxury Foods", cost: 8, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(12), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(4), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(5), count: 1, max: false, all: false }], points: Points::N(2), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Neutralizer Factory", cost: 7, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Level(Parameter::Venus), count: 10, max: false, all: false }], behavior: Some(&Behavior { venus: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Orbital Reflectors", cost: 26, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(2)])), venus: 2, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Omnicourt", cost: 11, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(12), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(4), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(5), count: 1, max: false, all: false }], behavior: Some(&Behavior { tr: Some(N(2)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Mining Quota", cost: 5, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(12), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(4), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(5), count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(2), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Aphrodite", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), start_money: 47, ..Def::NONE },
    Def { name: "Celestic", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), action: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(1), ..AddTo::NONE }], ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 3, ..Counter::NONE }), about_floaters: true, store: Some(Store::Floater), start_money: 42, coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Manutech", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), start_money: 35, coded: true, ..Def::NONE },
    Def { name: "Morning Star Inc.", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), first: Some(&Behavior { draw: Some(Draw { count: N(3), tag: Some(12), ..Draw::NONE }), ..Behavior::NONE }), easier: Some(Easier { steps: 2, what: Some(Parameter::Venus), next_only: false }), start_money: 50, ..Def::NONE },
    Def { name: "Viron", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), start_money: 48, coded: true, ..Def::NONE },
    Def { name: "Atmospheric Enhancers", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { or: &[Behavior { temperature: 2, ..Behavior::NONE }, Behavior { oxygen: 2, ..Behavior::NONE }, Behavior { venus: 2, ..Behavior::NONE }], ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Planetary Alliance", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { tr: Some(N(2)), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Venus Contract", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { tr: Some(N(1)), draw: Some(Draw { count: N(1), tag: Some(12), ..Draw::NONE }), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Venus L1 Shade", kind: Kind::Prelude, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { venus: 3, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Giant Solar Collector", kind: Kind::Prelude, tags: tags([0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(2), N(0)])), venus: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Ceres Tech Market", cost: 12, kind: Kind::Active, tags: tags([0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([Of(&Counter { colonies: true, each: 2, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "L1 Trade Terminal", cost: 25, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { trade_offset: 2, ..Behavior::NONE }), points: Points::N(2), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Microgravity Nutrition", cost: 11, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([Of(&Counter { colonies: true, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Soil Studies", cost: 13, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -4, max: true, all: false }], behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), Of(&Counter { tags: 4160, colonies: true, ..Counter::NONE }), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Venus Allies", cost: 30, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), behavior: Some(&Behavior { stock: Some(units([Of(&Counter { colonies: true, each: 4, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), venus: 2, ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Venus Trade Hub", cost: 12, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Tag(12), count: 2, max: false, all: false }], points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Airliners", cost: 11, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Stored(Store::Floater), count: 3, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), add_to_any: &[AddTo { store: Some(Store::Floater), count: N(2), ..AddTo::NONE }], ..Behavior::NONE }), points: Points::N(1), about_floaters: true, shows_points: true, ..Def::NONE },
    Def { name: "Air Raid", kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), about_floaters: true, coded: true, ..Def::NONE },
    Def { name: "Atmo Collectors", cost: 15, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(2), ..AddTo::NONE }], ..Behavior::NONE }), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), stock: Some(units([N(0), N(0), N(2), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), stock: Some(units([N(0), N(0), N(0), N(0), N(3), N(0)])), ..Behavior::NONE }, Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), stock: Some(units([N(0), N(0), N(0), N(0), N(0), N(4)])), ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), about_floaters: true, store: Some(Store::Floater), ..Def::NONE },
    Def { name: "Community Services", cost: 13, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Conscription", cost: 5, kind: Kind::Event, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(4), count: 2, max: false, all: false }], points: Points::N(-1), coded: true, ..Def::NONE },
    Def { name: "Corona Extractor", cost: 10, kind: Kind::Automated, tags: tags([0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 4, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(4), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Cryo-Sleep", cost: 10, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { trade_discount: 1, ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Earth Elevator", cost: 43, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(3), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(4), shows_points: true, ..Def::NONE },
    Def { name: "Ecology Research", cost: 21, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), Of(&Counter { colonies: true, ..Counter::NONE }), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Floater Leasing", cost: 3, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([Of(&Counter { stored: Some(Store::Floater), per: 3, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), about_floaters: true, ..Def::NONE },
    Def { name: "Floater Prototypes", cost: 2, kind: Kind::Event, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(2), ..AddTo::NONE }], ..Behavior::NONE }), about_floaters: true, ..Def::NONE },
    Def { name: "Floater Technology", cost: 7, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(1), ..AddTo::NONE }], ..Behavior::NONE }), about_floaters: true, ..Def::NONE },
    Def { name: "Galilean Waystation", cost: 15, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([Of(&Counter { tags: 32, all: Some(true), ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Heavy Taxation", cost: 3, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(4), count: 2, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), stock: Some(units([N(4), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(-1), ..Def::NONE },
    Def { name: "Ice Moon Colony", cost: 23, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { oceans: 1, colony: Some(false), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Impactor Swarm", cost: 11, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(5), count: 2, max: false, all: false }], behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), N(0), N(0), N(12)])), remove_plants: 2, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Interplanetary Colony Ship", cost: 12, kind: Kind::Event, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { colony: Some(false), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Jovian Lanterns", cost: 20, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(5), count: 1, max: false, all: false }], behavior: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(2), ..AddTo::NONE }], tr: Some(N(1)), ..Behavior::NONE }), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 1, 0, 0, 0], ..Spend::NONE }), add_here: Some(N(2)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), about_floaters: true, store: Some(Store::Floater), shows_points: true, ..Def::NONE },
    Def { name: "Jupiter Floating Station", cost: 9, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 3, max: false, all: false }], points: Points::N(1), about_floaters: true, store: Some(Store::Floater), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Luna Governor", cost: 4, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(4), count: 3, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Lunar Exports", cost: 19, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { or: &[Behavior { production: Some(units([N(5), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { production: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }], ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Lunar Mining", cost: 11, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), Of(&Counter { tags: 16, per: 2, ..Counter::NONE }), N(0), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Martian Zoo", cost: 12, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Cities, count: 2, max: false, all: true }], points: Points::N(1), store: Some(Store::Animal), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Market Manipulation", cost: 1, kind: Kind::Event, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Mining Colony", cost: 20, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), colony: Some(false), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Minority Refuge", cost: 5, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Molecular Printing", cost: 11, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([Of(&Counter { cities: Some(Where::Everywhere), colonies: true, all: Some(true), ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Nitrogen from Titan", cost: 25, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(2), tag: Some(5), ..AddTo::NONE }], tr: Some(N(2)), ..Behavior::NONE }), points: Points::N(1), about_floaters: true, shows_points: true, ..Def::NONE },
    Def { name: "Pioneer Settlement", cost: 13, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Colonies, count: 1, max: true, all: false }], points: Points::N(2), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Productive Outpost", kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Quantum Communications", cost: 8, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 4, max: false, all: false }], points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Red Spot Observatory", cost: 17, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 3, max: false, all: false }], behavior: Some(&Behavior { draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 1, ..Spend::NONE }), draw: Some(Draw { count: N(1), ..Draw::NONE }), ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), points: Points::N(2), about_floaters: true, store: Some(Store::Floater), shows_points: true, ..Def::NONE },
    Def { name: "Research Colony", cost: 20, kind: Kind::Automated, tags: tags([0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { draw: Some(Draw { count: N(2), ..Draw::NONE }), colony: Some(true), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Rim Freighters", cost: 4, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { trade_discount: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Refugee Camps", cost: 10, kind: Kind::Active, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { production: Some(units([N(-1), N(0), N(0), N(0), N(0), N(0)])), add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, ..Counter::NONE }), store: Some(Store::Camp), shows_points: true, ..Def::NONE },
    Def { name: "Solar Probe", cost: 9, kind: Kind::Event, tags: tags([0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { draw: Some(Draw { count: Of(&Counter { tags: 4, per: 3, ..Counter::NONE }), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Solar Reflectors", cost: 23, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(5)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Sky Docks", cost: 18, kind: Kind::Active, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(4), count: 2, max: false, all: false }], behavior: Some(&Behavior { fleets: 1, ..Behavior::NONE }), points: Points::N(2), discounts: &[Discount { tag: None, amount: 1, once: false }], shows_points: true, ..Def::NONE },
    Def { name: "Space Port", cost: 22, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Colonies, count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(4), N(0), N(0), N(0), N(-1), N(0)])), city: Some(Place::City), fleets: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Space Port Colony", cost: 27, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Colonies, count: 1, max: false, all: false }], behavior: Some(&Behavior { colony: Some(true), fleets: 1, ..Behavior::NONE }), points: Points::Of(&Counter { colonies: true, all: Some(true), per: 2, ..Counter::NONE }), shows_points: true, ..Def::NONE },
    Def { name: "Spin-off Department", cost: 10, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Sub-zero Salt Fish", cost: 5, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -6, max: false, all: false }], behavior: Some(&Behavior { decrease_any: Some((3, 1)), ..Behavior::NONE }), action: Some(&Behavior { add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), store: Some(Store::Animal), shows_points: true, ..Def::NONE },
    Def { name: "Titan Air-scrapping", cost: 21, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 2, ..Spend::NONE }), tr: Some(N(1)), ..Behavior::NONE }, Behavior { spend: Some(Spend { units: [0, 0, 1, 0, 0, 0], ..Spend::NONE }), add_here: Some(N(2)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), points: Points::N(2), about_floaters: true, store: Some(Store::Floater), shows_points: true, ..Def::NONE },
    Def { name: "Titan Floating Launch-pad", cost: 18, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(2), tag: Some(5), ..AddTo::NONE }], ..Behavior::NONE }), points: Points::N(1), about_floaters: true, store: Some(Store::Floater), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Titan Shuttles", cost: 23, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), about_floaters: true, store: Some(Store::Floater), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Trading Colony", cost: 18, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { colony: Some(false), trade_offset: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Trade Envoys", cost: 6, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { trade_offset: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Urban Decomposers", cost: 6, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Colonies, count: 1, max: false, all: false }, Requirement { kind: Needs::Cities, count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), add_to_any: &[AddTo { store: Some(Store::Microbe), count: N(2), ..AddTo::NONE }], ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Warp Drive", cost: 14, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 5, max: false, all: false }], points: Points::N(2), discounts: &[Discount { tag: Some(1), amount: 4, once: false }], shows_points: true, ..Def::NONE },
    Def { name: "Aridor", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), start_money: 40, coded: true, ..Def::NONE },
    Def { name: "Arklight", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), store: Some(Store::Animal), start_money: 45, coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Polyphemos", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(5), N(0), N(0), N(0), N(0), N(0)])), stock: Some(units([N(0), N(0), N(5), N(0), N(0), N(0)])), ..Behavior::NONE }), start_money: 50, card_price: 5, ..Def::NONE },
    Def { name: "Poseidon", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), first: Some(&Behavior { colony: Some(false), ..Behavior::NONE }), start_money: 45, coded: true, ..Def::NONE },
    Def { name: "Stormcraft Incorporated", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { add_to_any: &[AddTo { store: Some(Store::Floater), count: N(1), ..AddTo::NONE }], ..Behavior::NONE }), about_floaters: true, store: Some(Store::Floater), start_money: 48, coded: true, ..Def::NONE },
    Def { name: "Colony Trade Hub", kind: Kind::Prelude, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), stock: Some(units([N(0), N(0), N(2), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Early Colonization", kind: Kind::Prelude, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), N(0), N(3), N(0)])), colony: Some(false), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Old Mining Colony", kind: Kind::Prelude, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), colony: Some(false), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Strategic Base Planning", kind: Kind::Prelude, tags: tags([1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { city: Some(Place::City), colony: Some(false), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Summit Logistics", cost: 10, kind: Kind::Automated, tags: tags([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Scientists), count: 1, max: false, all: false }], behavior: Some(&Behavior { stock: Some(units([Of(&Counter { tags: 4144, colonies: true, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Red Appeasement", kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Reds), count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "GHG Shipment", cost: 3, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Kelvinists), count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(1)])), stock: Some(units([N(0), N(0), N(0), N(0), N(0), Of(&Counter { stored: Some(Store::Floater), ..Counter::NONE })])), ..Behavior::NONE }), about_floaters: true, ..Def::NONE },
    Def { name: "Sponsoring Nation", cost: 21, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(4), count: 4, max: false, all: false }], behavior: Some(&Behavior { tr: Some(N(3)), delegates: Some(N(2)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Colonial Representation", cost: 10, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([Of(&Counter { colonies: true, each: 3, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), influence: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Envoys From Venus", cost: 1, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), requirements: &[Requirement { kind: Needs::Tag(12), count: 3, max: false, all: false }], behavior: Some(&Behavior { delegates: Some(N(2)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Colonial Envoys", cost: 4, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Unity), count: 1, max: false, all: false }], behavior: Some(&Behavior { delegates: Some(Of(&Counter { colonies: true, ..Counter::NONE })), many_parties: true, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Special Permit", cost: 5, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Greens), count: 1, max: false, all: false }], coded: true, ..Def::NONE },
    Def { name: "Frontier Town", cost: 11, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::MarsFirst), count: 1, max: false, all: false }], coded: true, ..Def::NONE },
    Def { name: "Jovian Envoys", cost: 2, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(5), count: 2, max: false, all: false }], behavior: Some(&Behavior { delegates: Some(N(2)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "WG Project", cost: 9, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Chairman, count: 1, max: false, all: false }], coded: true, ..Def::NONE },
    Def { name: "Aerial Lenses", cost: 2, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Kelvinists), count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(2)])), remove_plants: 2, ..Behavior::NONE }), points: Points::N(-1), ..Def::NONE },
    Def { name: "Banned Delegate", kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Chairman, count: 1, max: false, all: false }], coded: true, ..Def::NONE },
    Def { name: "Cultural Metropolis", cost: 20, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Unity), count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(-1), N(0)])), city: Some(Place::City), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Diaspora Movement", cost: 7, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Reds), count: 1, max: false, all: false }], behavior: Some(&Behavior { stock: Some(units([Of(&Counter { tags: 32, all: Some(true), ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Event Analysts", cost: 5, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Scientists), count: 1, max: false, all: false }], behavior: Some(&Behavior { influence: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "GMO Contract", cost: 3, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Greens), count: 1, max: false, all: false }], coded: true, ..Def::NONE },
    Def { name: "Martian Media Center", cost: 7, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::MarsFirst), count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { spend: Some(Spend { units: [3, 0, 0, 0, 0, 0], ..Spend::NONE }), delegates: Some(N(1)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Parliament Hall", cost: 8, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::MarsFirst), count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([Of(&Counter { tags: 1, per: 3, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "PR Office", cost: 7, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Unity), count: 1, max: false, all: false }], behavior: Some(&Behavior { stock: Some(units([Of(&Counter { tags: 16, ..Counter::NONE }), N(0), N(0), N(0), N(0), N(0)])), tr: Some(N(1)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Political Alliance", cost: 4, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::PartyLeaders, count: 2, max: false, all: false }], behavior: Some(&Behavior { tr: Some(N(1)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Public Celebrations", cost: 8, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Chairman, count: 1, max: false, all: false }], points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Recruitment", cost: 2, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Red Tourism Wave", cost: 3, kind: Kind::Event, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Reds), count: 1, max: false, all: false }], coded: true, ..Def::NONE },
    Def { name: "Sponsored Mohole", cost: 5, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Kelvinists), count: 1, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(2)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Supported Research", cost: 3, kind: Kind::Automated, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Scientists), count: 1, max: false, all: false }], behavior: Some(&Behavior { draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Wildlife Dome", cost: 15, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Party(Party::Greens), count: 1, max: false, all: false }], behavior: Some(&Behavior { greenery: Some(Place::Greenery), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Vote Of No Confidence", cost: 5, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::PartyLeaders, count: 1, max: false, all: false }], raises: Some(Raises { rating: 1, steps: [0, 0, 0, 0] }), coded: true, ..Def::NONE },
    Def { name: "Lakefront Resorts", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), start_money: 54, coded: true, ..Def::NONE },
    Def { name: "Pristar", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tr: Some(N(-2)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, ..Counter::NONE }), store: Some(Store::Preservation), start_money: 53, coded: true, shows_points: true, ..Def::NONE },
    Def { name: "TerraLabs Research", kind: Kind::Corporation, tags: tags([0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tr: Some(N(-1)), ..Behavior::NONE }), start_money: 14, card_price: 1, ..Def::NONE },
    Def { name: "Utopia Invest", kind: Kind::Corporation, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(1), N(1), N(0), N(0), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { or: &[Behavior { production: Some(units([N(-1), N(0), N(0), N(0), N(0), N(0)])), stock: Some(units([N(4), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { production: Some(units([N(0), N(-1), N(0), N(0), N(0), N(0)])), stock: Some(units([N(0), N(4), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { production: Some(units([N(0), N(0), N(-1), N(0), N(0), N(0)])), stock: Some(units([N(0), N(0), N(4), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { production: Some(units([N(0), N(0), N(0), N(-1), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(4), N(0), N(0)])), ..Behavior::NONE }, Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(0)])), stock: Some(units([N(0), N(0), N(0), N(0), N(4), N(0)])), ..Behavior::NONE }, Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(-1)])), stock: Some(units([N(0), N(0), N(0), N(0), N(0), N(4)])), ..Behavior::NONE }], ..Behavior::NONE }), start_money: 40, ..Def::NONE },
    Def { name: "Septem Tribus", kind: Kind::Corporation, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0]), start_money: 36, coded: true, ..Def::NONE },
    Def { name: "Corridors of Power", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(4), N(0), N(0), N(0), N(0), N(0)])), tr: Some(N(1)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "High Circles", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tr: Some(N(1)), delegates: Some(N(2)), influence: 1, ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Rise To Power", kind: Kind::Prelude, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(0), N(0)])), delegates: Some(N(3)), many_parties: true, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Micro-Mills:rebalanced", cost: 1, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(1)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Carbonate Processing:rebalanced", cost: 4, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(3)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Soletta:rebalanced", cost: 27, kind: Kind::Automated, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(7)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Underground Detonations:rebalanced", cost: 4, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [6, 0, 0, 0, 0, 0], ..Spend::NONE }), production: Some(units([N(0), N(0), N(0), N(0), N(0), N(2)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Black Polar Dust:rebalanced", cost: 13, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-2), N(0), N(0), N(0), N(0), N(3)])), oceans: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Space Mirrors:rebalanced", cost: 3, kind: Kind::Active, tags: tags([0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [4, 0, 0, 0, 0, 0], ..Spend::NONE }), production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Adapted Lichen:rebalanced", cost: 7, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Soil Factory:rebalanced", cost: 6, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(-1), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Hackers:rebalanced", cost: 1, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), points: Points::N(-1), coded: true, ..Def::NONE },
    Def { name: "Special Design:rebalanced", cost: 2, kind: Kind::Event, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), easier: Some(Easier { steps: 2, what: None, next_only: true }), ..Def::NONE },
    Def { name: "Arctic Algae:rebalanced", cost: 16, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -12, max: true, all: false }], behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Research Outpost:rebalanced", cost: 24, kind: Kind::Active, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { city: Some(Place::Isolated), ..Behavior::NONE }), discounts: &[Discount { tag: None, amount: 1, once: false }], ..Def::NONE },
    Def { name: "Giant Ice Asteroid:rebalanced", cost: 40, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { remove_plants: 6, temperature: 2, oceans: 2, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Earth Catapult:rebalanced", cost: 30, kind: Kind::Active, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(2), discounts: &[Discount { tag: None, amount: 2, once: false }], shows_points: true, ..Def::NONE },
    Def { name: "Mars University:rebalanced", cost: 10, kind: Kind::Active, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Aerobraked Ammonia Asteroid:rebalanced", cost: 22, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(3)])), add_to_any: &[AddTo { store: Some(Store::Microbe), count: N(2), ..AddTo::NONE }], ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Lunar Beam:rebalanced", cost: 10, kind: Kind::Automated, tags: tags([0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(-2), N(0), N(0), N(0), N(2), N(2)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Power Grid:rebalanced", cost: 14, kind: Kind::Automated, tags: tags([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), Of(&Counter { tags: 8, ..Counter::NONE }), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Solar Power:rebalanced", cost: 9, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(1), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Power Infrastructure:rebalanced", cost: 4, kind: Kind::Active, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Magnetic Field Dome:rebalanced", cost: 3, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(-2), N(0)])), tr: Some(N(1)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Magnetic Field Generators:rebalanced", cost: 16, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(2), N(-4), N(0)])), tr: Some(N(3)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Food Factory:rebalanced", cost: 9, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(4), N(0), N(0), N(-1), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Dust Seals:rebalanced", cost: 2, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 5, max: true, all: false }], points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Security Fleet:rebalanced", cost: 8, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 1, 0, 0, 0], ..Spend::NONE }), add_here: Some(N(1)), ..Behavior::NONE }), points: Points::Of(&Counter { here: true, ..Counter::NONE }), store: Some(Store::Fighter), shows_points: true, ..Def::NONE },
    Def { name: "Greenhouses:rebalanced", cost: 8, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(0), N(0), Of(&Counter { cities: Some(Where::Everywhere), ..Counter::NONE }), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Ecological Zone:rebalanced", cost: 14, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Greeneries, count: 1, max: false, all: false }], points: Points::Of(&Counter { here: true, per: 2, ..Counter::NONE }), store: Some(Store::Animal), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "AI Central:rebalanced", cost: 25, kind: Kind::Active, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 3, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Advanced Alloys:rebalanced", cost: 12, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { titanium_value: 1, steel_value: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Media Group:rebalanced", cost: 6, kind: Kind::Active, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Optimal Aerobraking:rebalanced", cost: 7, kind: Kind::Active, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "GHG Factories:rebalanced", cost: 9, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(4)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Tropical Resort:rebalanced", cost: 12, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(0), N(-2)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Fusion Power:rebalanced", cost: 12, kind: Kind::Automated, tags: tags([1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(3), count: 2, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(3), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Tectonic Stress Power:rebalanced", cost: 17, kind: Kind::Automated, tags: tags([1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 2, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(3), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "ArchaeBacteria:rebalanced", cost: 5, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -18, max: true, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(1), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Worms:rebalanced", cost: 6, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 4, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), Of(&Counter { tags: 128, per: 2, ..Counter::NONE }), N(0), N(0)])), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Extreme-Cold Fungus:rebalanced", cost: 11, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Temperature), count: -10, max: true, all: false }], coded: true, ..Def::NONE },
    Def { name: "Aquifer Pumping:rebalanced", cost: 15, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), action: Some(&Behavior { spend: Some(Spend { units: [8, 0, 0, 0, 0, 0], steel_too: true, ..Spend::NONE }), oceans: 1, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Release of Inert Gases:rebalanced", cost: 13, kind: Kind::Event, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tr: Some(N(2)), ..Behavior::NONE }), ..Def::NONE },
    Def { name: "GHG Producing Bacteria:rebalanced", cost: 6, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 4, max: false, all: false }], action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 2, ..Spend::NONE }), temperature: 1, ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), store: Some(Store::Microbe), ..Def::NONE },
    Def { name: "Regolith Eaters:rebalanced", cost: 10, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 2, ..Spend::NONE }), oxygen: 1, ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), store: Some(Store::Microbe), ..Def::NONE },
    Def { name: "Nitrite Reducing Bacteria:rebalanced", cost: 10, kind: Kind::Active, tags: tags([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { add_here: Some(N(3)), ..Behavior::NONE }), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { here: 3, ..Spend::NONE }), tr: Some(N(1)), ..Behavior::NONE }, Behavior { add_here: Some(N(1)), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), store: Some(Store::Microbe), ..Def::NONE },
    Def { name: "Water Splitting Plant:rebalanced", cost: 11, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 2, max: false, all: false }], action: Some(&Behavior { spend: Some(Spend { units: [0, 0, 0, 0, 3, 0], ..Spend::NONE }), oxygen: 1, ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Adaptation Technology:rebalanced", cost: 9, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), easier: Some(Easier { steps: 2, what: None, next_only: false }), shows_points: true, ..Def::NONE },
    Def { name: "Rad-Suits:rebalanced", cost: 5, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Cities, count: 2, max: false, all: true }], behavior: Some(&Behavior { production: Some(units([N(1), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Kelp Farming:rebalanced", cost: 22, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oceans), count: 6, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(2), N(0), N(0), N(3), N(0), N(0)])), stock: Some(units([N(0), N(0), N(0), N(2), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Advanced Ecosystems:rebalanced", cost: 12, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(6), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(8), count: 1, max: false, all: false }, Requirement { kind: Needs::Tag(7), count: 1, max: false, all: false }], points: Points::N(3), shows_points: true, ..Def::NONE },
    Def { name: "Noctis City:rebalanced", cost: 19, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(3), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Nuclear Zone:rebalanced", cost: 12, kind: Kind::Automated, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { temperature: 2, tile: Some((12, Place::Land)), ..Behavior::NONE }), points: Points::N(-2), ..Def::NONE },
    Def { name: "Deimos Down:rebalanced", cost: 33, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { stock: Some(units([N(0), N(4), N(0), N(0), N(0), N(0)])), remove_plants: 8, temperature: 3, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Nitrogen-Rich Asteroid:rebalanced", cost: 36, kind: Kind::Event, tags: tags([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { tr: Some(N(2)), temperature: 1, ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Imported Hydrogen:rebalanced", cost: 17, kind: Kind::Event, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { oceans: 1, ..Behavior::NONE }), coded: true, ..Def::NONE },
    Def { name: "Large Convoy:rebalanced", cost: 38, kind: Kind::Event, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { oceans: 1, draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(2), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Electro Catapult:rebalanced", cost: 19, kind: Kind::Active, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 8, max: true, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(-1), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { or: &[Behavior { spend: Some(Spend { units: [0, 0, 0, 1, 0, 0], ..Spend::NONE }), stock: Some(units([N(7), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }, Behavior { spend: Some(Spend { units: [0, 1, 0, 0, 0, 0], ..Spend::NONE }), stock: Some(units([N(7), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }], or_auto: true, ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Space Elevator:rebalanced", cost: 29, kind: Kind::Active, tags: tags([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(1), N(0), N(0), N(0)])), ..Behavior::NONE }), action: Some(&Behavior { spend: Some(Spend { units: [0, 1, 0, 0, 0, 0], ..Spend::NONE }), stock: Some(units([N(5), N(0), N(0), N(0), N(0), N(0)])), ..Behavior::NONE }), points: Points::N(2), shows_points: true, ..Def::NONE },
    Def { name: "Strip Mine:rebalanced", cost: 26, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(2), N(1), N(0), N(-2), N(0)])), oxygen: 2, ..Behavior::NONE }), ..Def::NONE },
    Def { name: "Anti-Gravity Technology:rebalanced", cost: 20, kind: Kind::Active, tags: tags([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 7, max: false, all: false }], points: Points::N(3), discounts: &[Discount { tag: None, amount: 2, once: false }], shows_points: true, ..Def::NONE },
    Def { name: "Olympus Conference:rebalanced", cost: 11, kind: Kind::Active, tags: tags([1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), points: Points::N(1), store: Some(Store::Science), coded: true, shows_points: true, ..Def::NONE },
    Def { name: "Research:rebalanced", cost: 12, kind: Kind::Automated, tags: tags([0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { draw: Some(Draw { count: N(2), ..Draw::NONE }), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Mass Converter:rebalanced", cost: 14, kind: Kind::Active, tags: tags([0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Tag(2), count: 5, max: false, all: false }], behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(6), N(0)])), ..Behavior::NONE }), discounts: &[Discount { tag: Some(1), amount: 2, once: true }], ..Def::NONE },
    Def { name: "Mining Area:rebalanced", cost: 6, kind: Kind::Automated, tags: tags([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), coded: true, ..Def::NONE },
    Def { name: "Earth Office:rebalanced", cost: 1, kind: Kind::Active, tags: tags([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), discounts: &[Discount { tag: Some(4), amount: 2, once: false }], ..Def::NONE },
    Def { name: "Natural Preserve:rebalanced", cost: 11, kind: Kind::Automated, tags: tags([1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), requirements: &[Requirement { kind: Needs::Level(Parameter::Oxygen), count: 4, max: true, all: false }], behavior: Some(&Behavior { production: Some(units([N(1), N(0), N(0), N(0), N(0), N(0)])), tile: Some((11, Place::Isolated)), ..Behavior::NONE }), points: Points::N(1), shows_points: true, ..Def::NONE },
    Def { name: "Import of Advanced GHG:rebalanced", cost: 7, kind: Kind::Event, tags: tags([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), behavior: Some(&Behavior { production: Some(units([N(0), N(0), N(0), N(0), N(0), N(2)])), ..Behavior::NONE }), ..Def::NONE },
];

/// Which row of `DEFS` a card has in a game with card rebalance 0 to 3.
pub static ROWS: [[u16; 561]; 4] = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 191, 192, 193, 194, 195, 196, 197, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225, 226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255, 256, 257, 258, 259, 260, 261, 262, 263, 264, 265, 266, 267, 268, 269, 270, 271, 272, 273, 274, 275, 276, 277, 278, 279, 280, 281, 282, 283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 293, 294, 295, 296, 297, 298, 299, 300, 301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311, 312, 313, 314, 315, 316, 317, 318, 319, 320, 321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 331, 332, 333, 334, 335, 336, 337, 338, 339, 340, 341, 342, 343, 344, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354, 355, 356, 357, 358, 359, 360, 361, 362, 363, 364, 365, 366, 367, 368, 369, 370, 371, 372, 373, 374, 375, 376, 377, 378, 379, 380, 381, 382, 383, 384, 385, 386, 387, 388, 389, 390, 391, 392, 393, 394, 395, 396, 397, 398, 399, 400, 401, 402, 403, 404, 405, 406, 407, 408, 409, 410, 411, 412, 413, 414, 415, 416, 417, 418, 419, 420, 421, 422, 423, 424, 425, 426, 427, 428, 429, 430, 431, 432, 433, 434, 435, 436, 437, 438, 439, 440, 441, 442, 443, 444, 445, 446, 447, 448, 449, 450, 451, 452, 453, 454, 455, 456, 457, 458, 459, 460, 461, 462, 463, 464, 465, 466, 467, 468, 469, 470, 471, 472, 473, 474, 475, 476, 477, 478, 479, 480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493, 494, 495, 496, 497, 498, 499, 500, 501, 502, 503, 504, 505, 506, 507, 508, 509, 510, 511, 512, 513, 514, 515, 516, 517, 518, 519, 520, 521, 522, 523, 524, 525, 526, 527, 528, 529, 530, 531, 532, 533, 534, 535, 536, 537, 538, 539, 540, 541, 542, 543, 544, 545, 546, 547, 548, 549, 550, 551, 552, 553, 554, 555, 556, 557, 558, 559, 560],
    [0, 567, 2, 3, 4, 5, 6, 7, 571, 9, 10, 11, 12, 13, 14, 15, 16, 565, 18, 19, 20, 562, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 573, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 561, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 572, 110, 111, 112, 113, 568, 115, 116, 563, 566, 570, 120, 121, 122, 123, 124, 125, 126, 127, 128, 564, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 574, 154, 155, 156, 157, 158, 159, 569, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 575, 173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 191, 192, 193, 194, 195, 196, 197, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225, 226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255, 256, 257, 258, 259, 260, 261, 262, 263, 264, 265, 266, 267, 268, 269, 270, 271, 272, 273, 274, 275, 276, 277, 278, 279, 280, 281, 282, 283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 293, 294, 295, 296, 297, 298, 299, 300, 301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311, 312, 313, 314, 315, 316, 317, 318, 319, 320, 321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 331, 332, 333, 334, 335, 336, 337, 338, 339, 340, 341, 342, 343, 344, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354, 355, 356, 357, 358, 359, 360, 361, 362, 363, 364, 365, 366, 367, 368, 369, 370, 371, 372, 373, 374, 375, 376, 377, 378, 379, 380, 381, 382, 383, 384, 385, 386, 387, 388, 389, 390, 391, 392, 393, 394, 395, 396, 397, 398, 399, 400, 401, 402, 403, 404, 405, 406, 407, 408, 409, 410, 411, 412, 413, 414, 415, 416, 417, 418, 419, 420, 421, 422, 423, 424, 425, 426, 427, 428, 429, 430, 431, 432, 433, 434, 435, 436, 437, 438, 439, 440, 441, 442, 443, 444, 445, 446, 447, 448, 449, 450, 451, 452, 453, 454, 455, 456, 457, 458, 459, 460, 461, 462, 463, 464, 465, 466, 467, 468, 469, 470, 471, 472, 473, 474, 475, 476, 477, 478, 479, 480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493, 494, 495, 496, 497, 498, 499, 500, 501, 502, 503, 504, 505, 506, 507, 508, 509, 510, 511, 512, 513, 514, 515, 516, 517, 518, 519, 520, 521, 522, 523, 524, 525, 526, 527, 528, 529, 530, 531, 532, 533, 534, 535, 536, 537, 538, 539, 540, 541, 542, 543, 544, 545, 546, 547, 548, 549, 550, 551, 552, 553, 554, 555, 556, 557, 558, 559, 560],
    [0, 567, 2, 576, 4, 5, 6, 7, 571, 9, 10, 11, 12, 13, 14, 15, 16, 565, 18, 19, 20, 562, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 584, 587, 34, 35, 36, 37, 38, 39, 40, 583, 42, 43, 44, 45, 46, 47, 573, 49, 50, 51, 586, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 577, 581, 582, 78, 79, 80, 561, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 591, 96, 97, 98, 99, 100, 101, 578, 103, 104, 105, 106, 107, 108, 572, 110, 111, 112, 113, 568, 579, 116, 563, 566, 570, 120, 121, 122, 123, 124, 125, 126, 127, 128, 564, 130, 131, 132, 133, 134, 135, 136, 137, 589, 588, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 574, 154, 155, 156, 157, 158, 159, 569, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 575, 173, 174, 590, 176, 177, 178, 179, 180, 181, 182, 580, 184, 185, 186, 187, 188, 189, 190, 191, 192, 585, 194, 195, 196, 197, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225, 226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255, 256, 257, 258, 259, 260, 261, 262, 263, 264, 265, 266, 267, 268, 269, 270, 271, 272, 273, 274, 275, 276, 277, 278, 279, 280, 281, 282, 283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 293, 294, 295, 296, 297, 298, 299, 300, 301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311, 312, 313, 314, 315, 316, 317, 318, 319, 320, 321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 331, 332, 333, 334, 335, 336, 337, 338, 339, 340, 341, 342, 343, 344, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354, 355, 356, 357, 358, 359, 360, 361, 362, 363, 364, 365, 366, 367, 368, 369, 370, 371, 372, 373, 374, 375, 376, 377, 378, 379, 380, 381, 382, 383, 384, 385, 386, 387, 388, 389, 390, 391, 392, 393, 394, 395, 396, 397, 398, 399, 400, 401, 402, 403, 404, 405, 406, 407, 408, 409, 410, 411, 412, 413, 414, 415, 416, 417, 418, 419, 420, 421, 422, 423, 424, 425, 426, 427, 428, 429, 430, 431, 432, 433, 434, 435, 436, 437, 438, 439, 440, 441, 442, 443, 444, 445, 446, 447, 448, 449, 450, 451, 452, 453, 454, 455, 456, 457, 458, 459, 460, 461, 462, 463, 464, 465, 466, 467, 468, 469, 470, 471, 472, 473, 474, 475, 476, 477, 478, 479, 480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493, 494, 495, 496, 497, 498, 499, 500, 501, 502, 503, 504, 505, 506, 507, 508, 509, 510, 511, 512, 513, 514, 515, 516, 517, 518, 519, 520, 521, 522, 523, 524, 525, 526, 527, 528, 529, 530, 531, 532, 533, 534, 535, 536, 537, 538, 539, 540, 541, 542, 543, 544, 545, 546, 547, 548, 549, 550, 551, 552, 553, 554, 555, 556, 557, 558, 559, 560],
    [605, 567, 608, 576, 4, 599, 6, 596, 571, 9, 10, 11, 12, 13, 14, 15, 16, 565, 18, 19, 20, 562, 22, 23, 24, 25, 26, 27, 28, 611, 30, 31, 584, 587, 34, 35, 36, 598, 38, 39, 40, 583, 594, 43, 44, 45, 592, 601, 573, 49, 50, 51, 586, 53, 54, 55, 56, 57, 58, 59, 60, 613, 62, 625, 64, 65, 66, 67, 607, 69, 614, 71, 72, 73, 74, 577, 581, 582, 78, 79, 80, 561, 82, 83, 84, 85, 624, 603, 612, 89, 609, 91, 92, 610, 94, 591, 96, 97, 98, 99, 100, 101, 578, 103, 104, 105, 106, 602, 600, 572, 110, 111, 112, 113, 568, 579, 116, 563, 566, 570, 120, 617, 122, 123, 595, 125, 126, 127, 128, 564, 130, 131, 604, 133, 134, 597, 136, 137, 589, 588, 618, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 574, 623, 615, 156, 157, 158, 159, 569, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 575, 621, 174, 590, 176, 177, 178, 622, 180, 619, 182, 580, 184, 185, 186, 606, 620, 189, 190, 191, 192, 585, 616, 195, 196, 197, 198, 199, 200, 201, 202, 203, 593, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225, 226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255, 256, 257, 258, 259, 260, 261, 262, 263, 264, 265, 266, 267, 268, 269, 270, 271, 272, 273, 274, 275, 276, 277, 278, 279, 280, 281, 282, 283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 293, 294, 295, 296, 297, 298, 299, 300, 301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311, 312, 313, 314, 315, 316, 317, 318, 319, 320, 321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 331, 332, 333, 334, 335, 336, 337, 338, 339, 340, 341, 342, 343, 344, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354, 355, 356, 357, 358, 359, 360, 361, 362, 363, 364, 365, 366, 367, 368, 369, 370, 371, 372, 373, 374, 375, 376, 377, 378, 379, 380, 381, 382, 383, 384, 385, 386, 387, 388, 389, 390, 391, 392, 393, 394, 395, 396, 397, 398, 399, 400, 401, 402, 403, 404, 405, 406, 407, 408, 409, 410, 411, 412, 413, 414, 415, 416, 417, 418, 419, 420, 421, 422, 423, 424, 425, 426, 427, 428, 429, 430, 431, 432, 433, 434, 435, 436, 437, 438, 439, 440, 441, 442, 443, 444, 445, 446, 447, 448, 449, 450, 451, 452, 453, 454, 455, 456, 457, 458, 459, 460, 461, 462, 463, 464, 465, 466, 467, 468, 469, 470, 471, 472, 473, 474, 475, 476, 477, 478, 479, 480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493, 494, 495, 496, 497, 498, 499, 500, 501, 502, 503, 504, 505, 506, 507, 508, 509, 510, 511, 512, 513, 514, 515, 516, 517, 518, 519, 520, 521, 522, 523, 524, 525, 526, 527, 528, 529, 530, 531, 532, 533, 534, 535, 536, 537, 538, 539, 540, 541, 542, 543, 544, 545, 546, 547, 548, 549, 550, 551, 552, 553, 554, 555, 556, 557, 558, 559, 560],
];

/// The expansions with cards that are here, as bits of `Setup::modules`.
pub mod module {
    pub const PRELUDE: u8 = 1;
    pub const PRELUDE_2: u8 = 2;
    pub const PROMO: u8 = 4;
    pub const VENUS: u8 = 8;
    pub const COLONIES: u8 = 16;
    pub const TURMOIL: u8 = 32;
    /// Stands for an expansion that these rules don't know yet, so no game has it.
    pub const UNKNOWN: u8 = 128;
    /// The game's names for them, in the order of the bits.
    pub const NAMES: [&str; 6] = ["prelude", "prelude2", "promo", "venus", "colonies", "turmoil"];
}

/// The modules that a game needs to have a card, and those that take it out again, as bits of `module`.
pub static MODULES: [(u8, u8); 561] = [(0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 4), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 4), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 4), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (2, 0), (2, 0), (2, 0), (2, 0), (2, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (1, 0), (2, 0), (2, 0), (2, 0), (2, 0), (2, 0), (2, 0), (2, 0), (2, 0), (2, 0), (2, 0), (2, 0), (2, 0), (2, 0), (2, 0), (2, 0), (4, 0), (4, 0), (4, 0), (5, 0), (4, 0), (4, 0), (4, 0), (4, 0), (4, 0), (10, 0), (10, 0), (10, 0), (10, 0), (10, 0), (10, 0), (10, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (8, 0), (10, 0), (10, 0), (10, 0), (10, 0), (12, 0), (18, 0), (18, 0), (18, 0), (26, 0), (26, 0), (26, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (16, 0), (18, 0), (18, 0), (18, 0), (20, 0), (34, 0), (34, 0), (34, 0), (34, 0), (50, 0), (42, 0), (50, 0), (34, 0), (34, 0), (34, 0), (34, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (32, 0), (34, 0), (34, 0), (34, 0)];

/// The global events of Turmoil in the order of the deck before it is shuffled.
pub static EVENTS: [EventDef; 36] = [
    EventDef { name: "Jovian Tax Rights", revealed: Party::Scientists, current: Party::Unity, needs: module::COLONIES },
    EventDef { name: "Microgravity Health Problems", revealed: Party::MarsFirst, current: Party::Scientists, needs: module::COLONIES },
    EventDef { name: "Cloud Societies", revealed: Party::Unity, current: Party::Reds, needs: module::VENUS | module::COLONIES },
    EventDef { name: "Corrosive Rain", revealed: Party::Kelvinists, current: Party::Greens, needs: module::VENUS | module::COLONIES },
    EventDef { name: "Venus Infrastructure", revealed: Party::MarsFirst, current: Party::Unity, needs: module::VENUS },
    EventDef { name: "Sponsored Projects", revealed: Party::Scientists, current: Party::Greens, needs: 0 },
    EventDef { name: "Asteroid Mining", revealed: Party::Reds, current: Party::Unity, needs: 0 },
    EventDef { name: "Generous Funding", revealed: Party::Kelvinists, current: Party::Unity, needs: 0 },
    EventDef { name: "Successful Organisms", revealed: Party::MarsFirst, current: Party::Scientists, needs: 0 },
    EventDef { name: "Productivity", revealed: Party::Scientists, current: Party::MarsFirst, needs: 0 },
    EventDef { name: "Homeworld Support", revealed: Party::Reds, current: Party::Unity, needs: 0 },
    EventDef { name: "Volcanic Eruptions", revealed: Party::Scientists, current: Party::Kelvinists, needs: 0 },
    EventDef { name: "Diversity", revealed: Party::Scientists, current: Party::Scientists, needs: 0 },
    EventDef { name: "Improved Energy Templates", revealed: Party::Scientists, current: Party::Kelvinists, needs: 0 },
    EventDef { name: "Interplanetary Trade", revealed: Party::Unity, current: Party::Unity, needs: 0 },
    EventDef { name: "Celebrity Leaders", revealed: Party::Unity, current: Party::Greens, needs: 0 },
    EventDef { name: "Spin-Off Products", revealed: Party::Greens, current: Party::Scientists, needs: 0 },
    EventDef { name: "Election", revealed: Party::Greens, current: Party::MarsFirst, needs: 0 },
    EventDef { name: "Aquifer Released by Public Council", revealed: Party::MarsFirst, current: Party::Greens, needs: 0 },
    EventDef { name: "Scientific Community", revealed: Party::Reds, current: Party::Scientists, needs: 0 },
    EventDef { name: "Strong Society", revealed: Party::Reds, current: Party::MarsFirst, needs: 0 },
    EventDef { name: "Global Dust Storm", revealed: Party::Kelvinists, current: Party::Greens, needs: 0 },
    EventDef { name: "Eco Sabotage", revealed: Party::Greens, current: Party::Reds, needs: 0 },
    EventDef { name: "Miners On Strike", revealed: Party::MarsFirst, current: Party::Greens, needs: 0 },
    EventDef { name: "Mud Slides", revealed: Party::Kelvinists, current: Party::Greens, needs: 0 },
    EventDef { name: "Revolution", revealed: Party::Unity, current: Party::MarsFirst, needs: 0 },
    EventDef { name: "Riots", revealed: Party::MarsFirst, current: Party::Reds, needs: 0 },
    EventDef { name: "Sabotage", revealed: Party::Unity, current: Party::Reds, needs: 0 },
    EventDef { name: "Snow Cover", revealed: Party::Kelvinists, current: Party::Kelvinists, needs: 0 },
    EventDef { name: "Pandemic", revealed: Party::Greens, current: Party::MarsFirst, needs: 0 },
    EventDef { name: "War on Earth", revealed: Party::MarsFirst, current: Party::Kelvinists, needs: 0 },
    EventDef { name: "Paradigm Breakdown", revealed: Party::Kelvinists, current: Party::Reds, needs: 0 },
    EventDef { name: "Dry Deserts", revealed: Party::Reds, current: Party::Unity, needs: 0 },
    EventDef { name: "Red Influence", revealed: Party::Kelvinists, current: Party::Reds, needs: 0 },
    EventDef { name: "Solarnet Shutdown", revealed: Party::Scientists, current: Party::MarsFirst, needs: 0 },
    EventDef { name: "Solar Flare", revealed: Party::Unity, current: Party::Kelvinists, needs: 0 },
];

/// The numbers of the events.
pub mod event {
    use crate::def::Event;
    pub const JOVIAN_TAX_RIGHTS: Event = Event(0);
    pub const MICROGRAVITY_HEALTH_PROBLEMS: Event = Event(1);
    pub const CLOUD_SOCIETIES: Event = Event(2);
    pub const CORROSIVE_RAIN: Event = Event(3);
    pub const VENUS_INFRASTRUCTURE: Event = Event(4);
    pub const SPONSORED_PROJECTS: Event = Event(5);
    pub const ASTEROID_MINING: Event = Event(6);
    pub const GENEROUS_FUNDING: Event = Event(7);
    pub const SUCCESSFUL_ORGANISMS: Event = Event(8);
    pub const PRODUCTIVITY: Event = Event(9);
    pub const HOMEWORLD_SUPPORT: Event = Event(10);
    pub const VOLCANIC_ERUPTIONS: Event = Event(11);
    pub const DIVERSITY: Event = Event(12);
    pub const IMPROVED_ENERGY_TEMPLATES: Event = Event(13);
    pub const INTERPLANETARY_TRADE: Event = Event(14);
    pub const CELEBRITY_LEADERS: Event = Event(15);
    pub const SPIN_OFF_PRODUCTS: Event = Event(16);
    pub const ELECTION: Event = Event(17);
    pub const AQUIFER_RELEASED_BY_PUBLIC_COUNCIL: Event = Event(18);
    pub const SCIENTIFIC_COMMUNITY: Event = Event(19);
    pub const STRONG_SOCIETY: Event = Event(20);
    pub const GLOBAL_DUST_STORM: Event = Event(21);
    pub const ECO_SABOTAGE: Event = Event(22);
    pub const MINERS_ON_STRIKE: Event = Event(23);
    pub const MUD_SLIDES: Event = Event(24);
    pub const REVOLUTION: Event = Event(25);
    pub const RIOTS: Event = Event(26);
    pub const SABOTAGE: Event = Event(27);
    pub const SNOW_COVER: Event = Event(28);
    pub const PANDEMIC: Event = Event(29);
    pub const WAR_ON_EARTH: Event = Event(30);
    pub const PARADIGM_BREAKDOWN: Event = Event(31);
    pub const DRY_DESERTS: Event = Event(32);
    pub const RED_INFLUENCE: Event = Event(33);
    pub const SOLARNET_SHUTDOWN: Event = Event(34);
    pub const SOLAR_FLARE: Event = Event(35);
}
/// How many maps this program knows.
pub const MAPS: usize = if cfg!(feature = "big") { 7 } else { 3 };

pub static BOARDS: [Board; MAPS] = [
    Board {
        name: "Tharsis",
        land: 0x3fffe3fc77ffef94,
        ocean: 0x40001c0388001068,
        volcanic: 0x10102100,
        south: 0x7fffffe000000000,
        bottom: 0x7ff0000000000000,
        edge: 0x7e183030181830fc,
        noctis: Some(30),
        costly: 0x0,
        cost: 0,
        colony: None,
        delegates: &[],
        bonus: for_spaces([[0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 2, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0, 0, 0, 0]], [0; bonus::COUNT]),
        next: for_spaces([0x0, 0x0, 0x188, 0x314, 0x628, 0xc50, 0x1820, 0x6104, 0xc28c, 0x18518, 0x30a30, 0x61460, 0xc0840, 0x304080, 0x60a180, 0xc14300, 0x1828600, 0x3050c00, 0x60a1800, 0xc041000, 0x30202000, 0x60506000, 0xc0a0c000, 0x181418000, 0x302830000, 0x605060000, 0xc0a0c0000, 0x1804080000, 0x2020100000, 0x6050300000, 0xc0a0600000, 0x18140c00000, 0x30281800000, 0x60503000000, 0xc0a06000000, 0x18140c000000, 0x100808000000, 0x204030000000, 0x60a060000000, 0xc140c0000000, 0x1828180000000, 0x3050300000000, 0x60a0600000000, 0xc140c00000000, 0x8081800000000, 0x10406000000000, 0x30a0c000000000, 0x61418000000000, 0xc2830000000000, 0x185060000000000, 0x30a0c0000000000, 0x204180000000000, 0x420600000000000, 0xc50c00000000000, 0x18a1800000000000, 0x3143000000000000, 0x6286000000000000, 0x410c000000000000, 0x830000000000000, 0x1460000000000000, 0x28c0000000000000, 0x5180000000000000, 0x2300000000000000], 0),
        max: [8, 14, 9, 30],
        track: [&[(-24, TrackBonus::HeatProduction), (-20, TrackBonus::HeatProduction), (0, TrackBonus::Ocean)], &[(8, TrackBonus::Temperature)], &[], &[(8, TrackBonus::Card), (16, TrackBonus::Rating)]],
        goals: GoalSet {
            milestones: Few::of([Milestone::Terraformer, Milestone::Mayor, Milestone::Gardener, Milestone::Builder, Milestone::Planner]),
            awards: Few::of([Award::Landlord, Award::Scientist, Award::Banker, Award::Thermalist, Award::Miner]),
        },
    },
    Board {
        name: "Hellas",
        land: 0x7fffd3f1f9efdf78,
        ocean: 0x2c0e06102084,
        volcanic: 0x0,
        south: 0x7fffffe000000000,
        bottom: 0x7ff0000000000000,
        edge: 0x7e183030181830fc,
        noctis: None,
        costly: 0x1000000000000000,
        cost: 6,
        colony: None,
        delegates: &[],
        bonus: for_spaces([[0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [1, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [1, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 1, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 3, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 2, 0, 0, 0, 0, 0], [0, 0, 0, 2, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 2, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 1, 0, 0, 0], [0, 0, 0, 2, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0]], [0; bonus::COUNT]),
        next: for_spaces([0x0, 0x0, 0x188, 0x314, 0x628, 0xc50, 0x1820, 0x6104, 0xc28c, 0x18518, 0x30a30, 0x61460, 0xc0840, 0x304080, 0x60a180, 0xc14300, 0x1828600, 0x3050c00, 0x60a1800, 0xc041000, 0x30202000, 0x60506000, 0xc0a0c000, 0x181418000, 0x302830000, 0x605060000, 0xc0a0c0000, 0x1804080000, 0x2020100000, 0x6050300000, 0xc0a0600000, 0x18140c00000, 0x30281800000, 0x60503000000, 0xc0a06000000, 0x18140c000000, 0x100808000000, 0x204030000000, 0x60a060000000, 0xc140c0000000, 0x1828180000000, 0x3050300000000, 0x60a0600000000, 0xc140c00000000, 0x8081800000000, 0x10406000000000, 0x30a0c000000000, 0x61418000000000, 0xc2830000000000, 0x185060000000000, 0x30a0c0000000000, 0x204180000000000, 0x420600000000000, 0xc50c00000000000, 0x18a1800000000000, 0x3143000000000000, 0x6286000000000000, 0x410c000000000000, 0x830000000000000, 0x1460000000000000, 0x28c0000000000000, 0x5180000000000000, 0x2300000000000000], 0),
        max: [8, 14, 9, 30],
        track: [&[(-24, TrackBonus::HeatProduction), (-20, TrackBonus::HeatProduction), (0, TrackBonus::Ocean)], &[(8, TrackBonus::Temperature)], &[], &[(8, TrackBonus::Card), (16, TrackBonus::Rating)]],
        goals: GoalSet {
            milestones: Few::of([Milestone::Diversifier, Milestone::Tactician, Milestone::PolarExplorer, Milestone::Energizer, Milestone::RimSettler]),
            awards: Few::of([Award::Cultivator, Award::Magnate, Award::SpaceBaron, Award::Excentric, Award::Contractor]),
        },
    },
    Board {
        name: "Elysium",
        land: 0x7fffffff7979f3c0,
        ocean: 0x86860c3c,
        volcanic: 0x1000082080,
        south: 0x7fffffe000000000,
        bottom: 0x7ff0000000000000,
        edge: 0x7e183030181830fc,
        noctis: None,
        costly: 0x0,
        cost: 0,
        colony: None,
        delegates: &[],
        bonus: for_spaces([[0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 3, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [1, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 3, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 1, 1, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0]], [0; bonus::COUNT]),
        next: for_spaces([0x0, 0x0, 0x188, 0x314, 0x628, 0xc50, 0x1820, 0x6104, 0xc28c, 0x18518, 0x30a30, 0x61460, 0xc0840, 0x304080, 0x60a180, 0xc14300, 0x1828600, 0x3050c00, 0x60a1800, 0xc041000, 0x30202000, 0x60506000, 0xc0a0c000, 0x181418000, 0x302830000, 0x605060000, 0xc0a0c0000, 0x1804080000, 0x2020100000, 0x6050300000, 0xc0a0600000, 0x18140c00000, 0x30281800000, 0x60503000000, 0xc0a06000000, 0x18140c000000, 0x100808000000, 0x204030000000, 0x60a060000000, 0xc140c0000000, 0x1828180000000, 0x3050300000000, 0x60a0600000000, 0xc140c00000000, 0x8081800000000, 0x10406000000000, 0x30a0c000000000, 0x61418000000000, 0xc2830000000000, 0x185060000000000, 0x30a0c0000000000, 0x204180000000000, 0x420600000000000, 0xc50c00000000000, 0x18a1800000000000, 0x3143000000000000, 0x6286000000000000, 0x410c000000000000, 0x830000000000000, 0x1460000000000000, 0x28c0000000000000, 0x5180000000000000, 0x2300000000000000], 0),
        max: [8, 14, 9, 30],
        track: [&[(-24, TrackBonus::HeatProduction), (-20, TrackBonus::HeatProduction), (0, TrackBonus::Ocean)], &[(8, TrackBonus::Temperature)], &[], &[(8, TrackBonus::Card), (16, TrackBonus::Rating)]],
        goals: GoalSet {
            milestones: Few::of([Milestone::Generalist, Milestone::Specialist, Milestone::Ecologist, Milestone::Tycoon, Milestone::Legend]),
            awards: Few::of([Award::Celebrity, Award::Industrialist, Award::DesertSettler, Award::EstateDealer, Award::Benefactor]),
        },
    },
    #[cfg(feature = "big")]
    Board {
        name: "Utopia Planitia",
        land: 0x5f3e7f77f8efdffc,
        ocean: 0x20c1808807102000,
        volcanic: 0x0,
        south: 0x7fffffe000000000,
        bottom: 0x7ff0000000000000,
        edge: 0x7e183030181830fc,
        noctis: None,
        costly: 0x0,
        cost: 0,
        colony: None,
        delegates: &[],
        bonus: for_spaces([[0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 2, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 2, 0], [0, 0, 0, 0, 1, 0, 0, 2, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 3, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 2, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 1, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 1, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 2, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [1, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0]], [0; bonus::COUNT]),
        next: for_spaces([0x0, 0x0, 0x188, 0x314, 0x628, 0xc50, 0x1820, 0x6104, 0xc28c, 0x18518, 0x30a30, 0x61460, 0xc0840, 0x304080, 0x60a180, 0xc14300, 0x1828600, 0x3050c00, 0x60a1800, 0xc041000, 0x30202000, 0x60506000, 0xc0a0c000, 0x181418000, 0x302830000, 0x605060000, 0xc0a0c0000, 0x1804080000, 0x2020100000, 0x6050300000, 0xc0a0600000, 0x18140c00000, 0x30281800000, 0x60503000000, 0xc0a06000000, 0x18140c000000, 0x100808000000, 0x204030000000, 0x60a060000000, 0xc140c0000000, 0x1828180000000, 0x3050300000000, 0x60a0600000000, 0xc140c00000000, 0x8081800000000, 0x10406000000000, 0x30a0c000000000, 0x61418000000000, 0xc2830000000000, 0x185060000000000, 0x30a0c0000000000, 0x204180000000000, 0x420600000000000, 0xc50c00000000000, 0x18a1800000000000, 0x3143000000000000, 0x6286000000000000, 0x410c000000000000, 0x830000000000000, 0x1460000000000000, 0x28c0000000000000, 0x5180000000000000, 0x2300000000000000], 0),
        max: [8, 14, 9, 30],
        track: [&[(-24, TrackBonus::HeatProduction), (-20, TrackBonus::HeatProduction), (0, TrackBonus::Ocean)], &[(8, TrackBonus::Temperature)], &[], &[(8, TrackBonus::Card), (16, TrackBonus::Rating)]],
        goals: GoalSet {
            milestones: Few::of([Milestone::LandSpecialist, Milestone::Pioneer, Milestone::Trader, Milestone::Smith, Milestone::Researcher]),
            awards: Few::of([Award::Suburbian, Award::Investor, Award::Botanist, Award::Incorporator, Award::Metropolist]),
        },
    },
    #[cfg(feature = "big")]
    Board {
        name: "Vastitas Borealis",
        land: 0x7ffe78f1bfbf3ffc,
        ocean: 0x1870e4040c000,
        volcanic: 0x200000101010,
        south: 0x7fffffe000000000,
        bottom: 0x7ff0000000000000,
        edge: 0x7e183030181830fc,
        noctis: None,
        costly: 0x100000000,
        cost: 4,
        colony: None,
        delegates: &[(27, 1), (58, 1)],
        bonus: for_spaces([[0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 1, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 2, 0, 0, 0, 0], [0, 0, 0, 0, 2, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 2, 0, 0, 0, 0, 0], [0, 0, 1, 2, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 2, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [1, 0, 1, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0]], [0; bonus::COUNT]),
        next: for_spaces([0x0, 0x0, 0x188, 0x314, 0x628, 0xc50, 0x1820, 0x6104, 0xc28c, 0x18518, 0x30a30, 0x61460, 0xc0840, 0x304080, 0x60a180, 0xc14300, 0x1828600, 0x3050c00, 0x60a1800, 0xc041000, 0x30202000, 0x60506000, 0xc0a0c000, 0x181418000, 0x302830000, 0x605060000, 0xc0a0c0000, 0x1804080000, 0x2020100000, 0x6050300000, 0xc0a0600000, 0x18140c00000, 0x30281800000, 0x60503000000, 0xc0a06000000, 0x18140c000000, 0x100808000000, 0x204030000000, 0x60a060000000, 0xc140c0000000, 0x1828180000000, 0x3050300000000, 0x60a0600000000, 0xc140c00000000, 0x8081800000000, 0x10406000000000, 0x30a0c000000000, 0x61418000000000, 0xc2830000000000, 0x185060000000000, 0x30a0c0000000000, 0x204180000000000, 0x420600000000000, 0xc50c00000000000, 0x18a1800000000000, 0x3143000000000000, 0x6286000000000000, 0x410c000000000000, 0x830000000000000, 0x1460000000000000, 0x28c0000000000000, 0x5180000000000000, 0x2300000000000000], 0),
        max: [8, 14, 9, 30],
        track: [&[(-24, TrackBonus::HeatProduction), (-20, TrackBonus::HeatProduction), (0, TrackBonus::Ocean)], &[(8, TrackBonus::Temperature)], &[], &[(8, TrackBonus::Card), (16, TrackBonus::Rating)]],
        goals: GoalSet {
            milestones: Few::of([Milestone::Agronomist, Milestone::VSpacefarer, Milestone::Geologist, Milestone::Engineer, Milestone::Farmer]),
            awards: Few::of([Award::Traveller, Award::Landscaper, Award::Highlander, Award::Promoter, Award::Blacksmith]),
        },
    },
    #[cfg(feature = "big")]
    Board {
        name: "Terra Cimmeria",
        land: 0x21e7ffefffffef38,
        ocean: 0x5e180010000010c4,
        volcanic: 0x2004100010,
        south: 0x7fffffe000000000,
        bottom: 0x7ff0000000000000,
        edge: 0x7e183030181830fc,
        noctis: None,
        costly: 0x0,
        cost: 0,
        colony: Some(15),
        delegates: &[],
        bonus: for_spaces([[0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 2, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0]], [0; bonus::COUNT]),
        next: for_spaces([0x0, 0x0, 0x188, 0x314, 0x628, 0xc50, 0x1820, 0x6104, 0xc28c, 0x18518, 0x30a30, 0x61460, 0xc0840, 0x304080, 0x60a180, 0xc14300, 0x1828600, 0x3050c00, 0x60a1800, 0xc041000, 0x30202000, 0x60506000, 0xc0a0c000, 0x181418000, 0x302830000, 0x605060000, 0xc0a0c0000, 0x1804080000, 0x2020100000, 0x6050300000, 0xc0a0600000, 0x18140c00000, 0x30281800000, 0x60503000000, 0xc0a06000000, 0x18140c000000, 0x100808000000, 0x204030000000, 0x60a060000000, 0xc140c0000000, 0x1828180000000, 0x3050300000000, 0x60a0600000000, 0xc140c00000000, 0x8081800000000, 0x10406000000000, 0x30a0c000000000, 0x61418000000000, 0xc2830000000000, 0x185060000000000, 0x30a0c0000000000, 0x204180000000000, 0x420600000000000, 0xc50c00000000000, 0x18a1800000000000, 0x3143000000000000, 0x6286000000000000, 0x410c000000000000, 0x830000000000000, 0x1460000000000000, 0x28c0000000000000, 0x5180000000000000, 0x2300000000000000], 0),
        max: [8, 14, 9, 30],
        track: [&[(-24, TrackBonus::HeatProduction), (-20, TrackBonus::HeatProduction), (0, TrackBonus::Ocean)], &[(8, TrackBonus::Temperature)], &[], &[(8, TrackBonus::Card), (16, TrackBonus::Rating)]],
        goals: GoalSet {
            milestones: Few::of([Milestone::Planetologist, Milestone::Architect, Milestone::Coastguard, Milestone::CForester, Milestone::Fundraiser]),
            awards: Few::of([Award::Electrician, Award::Founder, Award::Mogul, Award::AZoologist, Award::Forecaster]),
        },
    },
    #[cfg(feature = "big")]
    Board {
        name: "Amazonis Planitia",
        land: 0x1ffefefeff6f3deffeef1efc,
        ocean: 0x101010090c2100110e100,
        volcanic: 0x4080a00000000100000000,
        south: 0x1fffffffffe0000000000000,
        bottom: 0x1fff00000000000000000000,
        edge: 0x1fc18180c030060180c0c1fc,
        noctis: None,
        costly: 0x0,
        cost: 0,
        colony: None,
        delegates: &[(9, 1), (69, 2), (71, 1)],
        bonus: for_spaces([[0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 2, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 1, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 1], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 1], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [1, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 2, 0], [0, 0, 0, 0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 0, 0, 0, 2, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 2, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 0, 0, 0, 2, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 1], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 3, 0, 0, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 1, 0, 0, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0]], [0; bonus::COUNT]),
        next: for_spaces([0x0, 0x0, 0x308, 0x614, 0xc28, 0x1850, 0x30a0, 0x6040, 0x18204, 0x3050c, 0x60a18, 0xc1430, 0x182860, 0x3050c0, 0x602080, 0x1810100, 0x3028300, 0x6050600, 0xc0a0c00, 0x18141800, 0x30283000, 0x60506000, 0xc0204000, 0x301008000, 0x602818000, 0xc05030000, 0x180a060000, 0x30140c0000, 0x6028180000, 0xc050300000, 0x180a0600000, 0x30040400000, 0xc0200800000, 0x180501800000, 0x300a03000000, 0x601406000000, 0xc0280c000000, 0x1805018000000, 0x300a030000000, 0x6014060000000, 0xc0280c0000000, 0x18010080000000, 0x20080100000000, 0x60140300000000, 0xc0280600000000, 0x180500c00000000, 0x300a01800000000, 0x601403000000000, 0xc02806000000000, 0x180500c000000000, 0x300a018000000000, 0x6014030000000000, 0x4008020000000000, 0x80400c0000000000, 0x180a0180000000000, 0x30140300000000000, 0x60280600000000000, 0xc0500c00000000000, 0x180a01800000000000, 0x301403000000000000, 0x602806000000000000, 0xc0500c000000000000, 0x802018000000000000, 0x1010060000000000000, 0x30280c0000000000000, 0x6050180000000000000, 0xc0a0300000000000000, 0x18140600000000000000, 0x30280c00000000000000, 0x60501800000000000000, 0xc0a03000000000000000, 0x80406000000000000000, 0x102018000000000000000, 0x305030000000000000000, 0x60a060000000000000000, 0xc140c0000000000000000, 0x1828180000000000000000, 0x3050300000000000000000, 0x60a0600000000000000000, 0x4040c00000000000000000, 0x8203000000000000000000, 0x18506000000000000000000, 0x30a0c000000000000000000, 0x61418000000000000000000, 0xc2830000000000000000000, 0x185060000000000000000000, 0x1020c0000000000000000000, 0x10300000000000000000000, 0x28600000000000000000000, 0x50c00000000000000000000, 0xa1800000000000000000000, 0x143000000000000000000000, 0x86000000000000000000000], 0),
        max: [14, 18, 11, 33],
        track: [&[(-24, TrackBonus::HeatProduction), (-20, TrackBonus::HeatProduction), (-12, TrackBonus::PlantProduction), (0, TrackBonus::Ocean)], &[(7, TrackBonus::Card), (11, TrackBonus::Temperature)], &[], &[(8, TrackBonus::Card), (16, TrackBonus::Colony), (22, TrackBonus::Rating)]],
        goals: GoalSet {
            milestones: Few::of([Milestone::Terran, Milestone::Landshaper, Milestone::Merchant3, Milestone::Sponsor, Milestone::Lobbyist]),
            awards: Few::of([Award::Collector, Award::Innovator, Award::Constructor, Award::Manufacturer, Award::Physicist]),
        },
    },
];
