// Made by ts/cards.ts from the code of the game. Don't edit it.
#![cfg_attr(rustfmt, rustfmt_skip)]
use crate::data::MAPS;
use crate::def::{SPACES, for_spaces};

pub struct Extra {
    /// The tags in the order of the card. Sums of numbers with many digits depend on it.
    pub tags: &'static [u8],
    /// The options of `behavior` and `action`: a number for the title, and what an option with this title is worth if it isn't one of the last card.
    pub play: &'static [(u8, f64)],
    pub action: &'static [(u8, f64)],
}

/// By the rows of `data::DEFS`.
pub static EXTRAS: [Extra; 626] = [
    Extra { tags: &[2], play: &[], action: &[] }, // Adaptation Technology
    Extra { tags: &[6], play: &[], action: &[] }, // Adapted Lichen
    Extra { tags: &[6, 7, 8], play: &[], action: &[] }, // Advanced Ecosystems
    Extra { tags: &[1], play: &[], action: &[] }, // Aerobraked Ammonia Asteroid
    Extra { tags: &[7], play: &[], action: &[] }, // Ants
    Extra { tags: &[0], play: &[], action: &[] }, // Aquifer Pumping
    Extra { tags: &[6], play: &[], action: &[] }, // Algae
    Extra { tags: &[7], play: &[], action: &[] }, // ArchaeBacteria
    Extra { tags: &[6], play: &[], action: &[] }, // Arctic Algae
    Extra { tags: &[0], play: &[], action: &[] }, // Artificial Lake
    Extra { tags: &[2], play: &[(0, 1.0), (1, 1.0)], action: &[] }, // Artificial Photosynthesis
    Extra { tags: &[1], play: &[], action: &[] }, // Asteroid
    Extra { tags: &[5, 1], play: &[], action: &[] }, // Asteroid Mining
    Extra { tags: &[5, 1, 3], play: &[], action: &[] }, // Beam From A Thorium Asteroid
    Extra { tags: &[1], play: &[], action: &[] }, // Big Asteroid
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Biomass Combustors
    Extra { tags: &[8], play: &[], action: &[] }, // Birds
    Extra { tags: &[], play: &[], action: &[] }, // Black Polar Dust
    Extra { tags: &[2], play: &[], action: &[] }, // Breathing Filters
    Extra { tags: &[6], play: &[], action: &[] }, // Bushes
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Capital
    Extra { tags: &[0], play: &[], action: &[] }, // Carbonate Processing
    Extra { tags: &[], play: &[], action: &[] }, // Cloud Seeding
    Extra { tags: &[5, 0], play: &[], action: &[] }, // Colonizer Training Camp
    Extra { tags: &[1], play: &[], action: &[] }, // Comet
    Extra { tags: &[1], play: &[], action: &[] }, // Convoy From Europa
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Cupola City
    Extra { tags: &[7], play: &[], action: &[] }, // Decomposers
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Deep Well Heating
    Extra { tags: &[1], play: &[], action: &[] }, // Deimos Down
    Extra { tags: &[2, 7], play: &[], action: &[] }, // Designed Microorganisms
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Domed Crater
    Extra { tags: &[], play: &[], action: &[] }, // Dust Seals
    Extra { tags: &[8, 6], play: &[], action: &[] }, // Ecological Zone
    Extra { tags: &[3], play: &[], action: &[] }, // Energy Saving
    Extra { tags: &[6, 0], play: &[], action: &[] }, // Eos Chasma National Park
    Extra { tags: &[0], play: &[], action: &[] }, // Equatorial Magnetizer
    Extra { tags: &[7], play: &[], action: &[] }, // Extreme-Cold Fungus
    Extra { tags: &[6], play: &[], action: &[] }, // Farming
    Extra { tags: &[8], play: &[], action: &[] }, // Fish
    Extra { tags: &[], play: &[], action: &[] }, // Flooding
    Extra { tags: &[0], play: &[], action: &[] }, // Food Factory
    Extra { tags: &[2, 3, 0], play: &[], action: &[] }, // Fusion Power
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Fueled Generators
    Extra { tags: &[5, 1, 9], play: &[], action: &[] }, // Ganymede Colony
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Geothermal Power
    Extra { tags: &[0], play: &[], action: &[] }, // GHG Factories
    Extra { tags: &[2, 7], play: &[], action: &[(2, 1.0), (3, 0.1)] }, // GHG Producing Bacteria
    Extra { tags: &[1], play: &[], action: &[] }, // Giant Ice Asteroid
    Extra { tags: &[3, 1], play: &[], action: &[] }, // Giant Space Mirror
    Extra { tags: &[6], play: &[], action: &[] }, // Grass
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Great Dam
    Extra { tags: &[6, 0], play: &[], action: &[] }, // Greenhouses
    Extra { tags: &[6], play: &[], action: &[] }, // Heather
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Heat Trappers
    Extra { tags: &[8], play: &[], action: &[] }, // Herbivores
    Extra { tags: &[1], play: &[], action: &[] }, // Ice Asteroid
    Extra { tags: &[], play: &[], action: &[] }, // Ice Cap Melting
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Immigrant City
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Immigration Shuttles
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Imported GHG
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Imported Hydrogen
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Imported Nitrogen
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Import of Advanced GHG
    Extra { tags: &[7, 0], play: &[], action: &[] }, // Industrial Microbes
    Extra { tags: &[7], play: &[], action: &[] }, // Insects
    Extra { tags: &[], play: &[], action: &[] }, // Insulation
    Extra { tags: &[0], play: &[], action: &[] }, // Ironworks
    Extra { tags: &[6], play: &[], action: &[] }, // Kelp Farming
    Extra { tags: &[], play: &[], action: &[] }, // Lake Marineris
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Large Convoy
    Extra { tags: &[], play: &[], action: &[] }, // Lava Flows
    Extra { tags: &[6], play: &[], action: &[] }, // Lichen
    Extra { tags: &[8], play: &[], action: &[] }, // Livestock
    Extra { tags: &[], play: &[], action: &[] }, // Local Heat Trapping
    Extra { tags: &[4, 3], play: &[], action: &[] }, // Lunar Beam
    Extra { tags: &[0], play: &[], action: &[] }, // Magnetic Field Dome
    Extra { tags: &[0], play: &[], action: &[] }, // Magnetic Field Generators
    Extra { tags: &[6], play: &[], action: &[] }, // Mangrove
    Extra { tags: &[0], play: &[], action: &[] }, // Martian Rails
    Extra { tags: &[5, 1], play: &[], action: &[] }, // Methane From Titan
    Extra { tags: &[], play: &[], action: &[] }, // Micro-Mills
    Extra { tags: &[], play: &[], action: &[] }, // Mining Expedition
    Extra { tags: &[0], play: &[], action: &[] }, // Mining Rights
    Extra { tags: &[0], play: &[], action: &[] }, // Mohole Area
    Extra { tags: &[6], play: &[], action: &[] }, // Moss
    Extra { tags: &[2, 0], play: &[], action: &[] }, // Natural Preserve
    Extra { tags: &[7], play: &[], action: &[(4, 1.0), (3, 0.1)] }, // Nitrite Reducing Bacteria
    Extra { tags: &[1], play: &[], action: &[] }, // Nitrogen-Rich Asteroid
    Extra { tags: &[6], play: &[], action: &[] }, // Nitrophilic Moss
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Noctis City
    Extra { tags: &[6, 0], play: &[], action: &[] }, // Noctis Farming
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Nuclear Power
    Extra { tags: &[4], play: &[], action: &[] }, // Nuclear Zone
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Open City
    Extra { tags: &[1], play: &[], action: &[] }, // Optimal Aerobraking
    Extra { tags: &[0], play: &[], action: &[] }, // Ore Processor
    Extra { tags: &[], play: &[], action: &[] }, // Permafrost Extraction
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Peroxide Power
    Extra { tags: &[4, 8], play: &[], action: &[] }, // Pets
    Extra { tags: &[1, 9], play: &[], action: &[] }, // Phobos Space Haven
    Extra { tags: &[6], play: &[], action: &[] }, // Plantation
    Extra { tags: &[3], play: &[], action: &[] }, // Power Grid
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Power Plant
    Extra { tags: &[8], play: &[], action: &[] }, // Predators
    Extra { tags: &[6, 0], play: &[], action: &[] }, // Protected Valley
    Extra { tags: &[0], play: &[], action: &[] }, // Rad-Chem Factory
    Extra { tags: &[2, 7], play: &[], action: &[(5, 1.0), (3, 0.1)] }, // Regolith Eaters
    Extra { tags: &[], play: &[], action: &[] }, // Release of Inert Gases
    Extra { tags: &[2, 9, 0], play: &[], action: &[] }, // Research Outpost
    Extra { tags: &[0], play: &[], action: &[] }, // Rover Construction
    Extra { tags: &[2], play: &[], action: &[] }, // Search For Life
    Extra { tags: &[1], play: &[], action: &[] }, // Shuttles
    Extra { tags: &[8], play: &[], action: &[] }, // Small Animals
    Extra { tags: &[0], play: &[], action: &[] }, // Soil Factory
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Solar Power
    Extra { tags: &[2, 1, 3], play: &[], action: &[] }, // Solar Wind Power
    Extra { tags: &[1], play: &[], action: &[] }, // Soletta
    Extra { tags: &[3, 1], play: &[], action: &[] }, // Space Mirrors
    Extra { tags: &[2], play: &[], action: &[] }, // Special Design
    Extra { tags: &[0], play: &[], action: &[] }, // Steelworks
    Extra { tags: &[0], play: &[], action: &[] }, // Strip Mine
    Extra { tags: &[], play: &[], action: &[] }, // Subterranean Reservoir
    Extra { tags: &[7], play: &[], action: &[] }, // Symbiotic Fungus
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Tectonic Stress Power
    Extra { tags: &[1], play: &[], action: &[] }, // Towing A Comet
    Extra { tags: &[6], play: &[], action: &[] }, // Trees
    Extra { tags: &[6], play: &[], action: &[] }, // Tundra Farming
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Underground City
    Extra { tags: &[0], play: &[], action: &[] }, // Underground Detonations
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Urbanized Area
    Extra { tags: &[5, 1], play: &[], action: &[] }, // Water Import From Europa
    Extra { tags: &[0], play: &[], action: &[] }, // Water Splitting Plant
    Extra { tags: &[3], play: &[], action: &[] }, // Wave Power
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Windmills
    Extra { tags: &[7], play: &[], action: &[] }, // Worms
    Extra { tags: &[], play: &[], action: &[] }, // Zeppelins
    Extra { tags: &[4], play: &[], action: &[] }, // Acquired Company
    Extra { tags: &[2], play: &[], action: &[] }, // Advanced Alloys
    Extra { tags: &[2, 0], play: &[], action: &[] }, // AI Central
    Extra { tags: &[2], play: &[], action: &[] }, // Anti-Gravity Technology
    Extra { tags: &[5], play: &[], action: &[] }, // Asteroid Mining Consortium
    Extra { tags: &[4], play: &[], action: &[] }, // Bribed Committee
    Extra { tags: &[0], play: &[], action: &[] }, // Building Industries
    Extra { tags: &[4], play: &[], action: &[] }, // Business Contacts
    Extra { tags: &[4], play: &[], action: &[] }, // Business Network
    Extra { tags: &[5, 1], play: &[], action: &[] }, // Callisto Penal Mines
    Extra { tags: &[], play: &[], action: &[] }, // Caretaker Contract
    Extra { tags: &[4], play: &[], action: &[] }, // Cartel
    Extra { tags: &[], play: &[], action: &[] }, // CEO's Favorite Project
    Extra { tags: &[0], play: &[], action: &[] }, // Commercial District
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Corporate Stronghold
    Extra { tags: &[2, 0], play: &[], action: &[] }, // Development Center
    Extra { tags: &[4], play: &[], action: &[] }, // Earth Catapult
    Extra { tags: &[4], play: &[], action: &[] }, // Earth Office
    Extra { tags: &[0], play: &[], action: &[(6, 1.0), (7, 1.0)] }, // Electro Catapult
    Extra { tags: &[3], play: &[], action: &[] }, // Energy Tapping
    Extra { tags: &[0], play: &[], action: &[] }, // Fuel Factory
    Extra { tags: &[2], play: &[], action: &[] }, // Gene Repair
    Extra { tags: &[], play: &[], action: &[] }, // Great Escarpment Consortium
    Extra { tags: &[], play: &[], action: &[] }, // Hackers
    Extra { tags: &[], play: &[], action: &[] }, // Hired Raiders
    Extra { tags: &[], play: &[], action: &[] }, // Indentured Workers
    Extra { tags: &[0], play: &[], action: &[] }, // Industrial Center
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Interstellar Colony Ship
    Extra { tags: &[2], play: &[], action: &[] }, // Invention Contest
    Extra { tags: &[2], play: &[], action: &[] }, // Inventors' Guild
    Extra { tags: &[4], play: &[], action: &[] }, // Investment Loan
    Extra { tags: &[5, 1], play: &[], action: &[] }, // Io Mining Industries
    Extra { tags: &[2, 1], play: &[], action: &[] }, // Lagrange Observatory
    Extra { tags: &[], play: &[], action: &[] }, // Land Claim
    Extra { tags: &[3], play: &[], action: &[] }, // Lightning Harvest
    Extra { tags: &[2, 0], play: &[], action: &[] }, // Mars University
    Extra { tags: &[2, 3], play: &[], action: &[] }, // Mass Converter
    Extra { tags: &[4], play: &[], action: &[] }, // Media Archives
    Extra { tags: &[4], play: &[], action: &[] }, // Media Group
    Extra { tags: &[2, 0], play: &[], action: &[] }, // Medical Lab
    Extra { tags: &[0], play: &[], action: &[] }, // Mine
    Extra { tags: &[], play: &[], action: &[] }, // Mineral Deposit
    Extra { tags: &[0], play: &[], action: &[] }, // Mining Area
    Extra { tags: &[5, 1], play: &[], action: &[] }, // Miranda Resort
    Extra { tags: &[2, 4, 0], play: &[], action: &[] }, // Olympus Conference
    Extra { tags: &[2, 0], play: &[], action: &[] }, // Physics Complex
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Power Infrastructure
    Extra { tags: &[3], play: &[], action: &[] }, // Power Supply Consortium
    Extra { tags: &[], play: &[], action: &[] }, // Protected Habitats
    Extra { tags: &[2, 3], play: &[], action: &[] }, // Quantum Extractor
    Extra { tags: &[], play: &[], action: &[] }, // Rad-Suits
    Extra { tags: &[2, 2], play: &[], action: &[] }, // Research
    Extra { tags: &[2], play: &[], action: &[] }, // Restricted Area
    Extra { tags: &[2], play: &[], action: &[] }, // Robotic Workforce
    Extra { tags: &[], play: &[], action: &[] }, // Sabotage
    Extra { tags: &[1], play: &[], action: &[] }, // Satellites
    Extra { tags: &[1], play: &[], action: &[] }, // Security Fleet
    Extra { tags: &[1, 0], play: &[], action: &[] }, // Space Elevator
    Extra { tags: &[1], play: &[], action: &[] }, // Space Station
    Extra { tags: &[4], play: &[], action: &[] }, // Sponsors
    Extra { tags: &[2], play: &[], action: &[] }, // Standard Technology
    Extra { tags: &[7], play: &[], action: &[] }, // Tardigrades
    Extra { tags: &[2, 1], play: &[], action: &[] }, // Technology Demonstration
    Extra { tags: &[5, 1], play: &[], action: &[] }, // Terraforming Ganymede
    Extra { tags: &[0], play: &[], action: &[] }, // Titanium Mine
    Extra { tags: &[1], play: &[], action: &[] }, // Toll Station
    Extra { tags: &[2, 1], play: &[], action: &[] }, // Trans-Neptune Probe
    Extra { tags: &[0], play: &[], action: &[] }, // Tropical Resort
    Extra { tags: &[5, 1], play: &[], action: &[] }, // Vesta Shipyard
    Extra { tags: &[2, 7], play: &[], action: &[] }, // Viral Enhancers
    Extra { tags: &[7], play: &[], action: &[] }, // Virus
    Extra { tags: &[], play: &[], action: &[] }, // CrediCor
    Extra { tags: &[6], play: &[], action: &[] }, // Ecoline
    Extra { tags: &[1], play: &[], action: &[] }, // Helion
    Extra { tags: &[0], play: &[], action: &[] }, // Interplanetary Cinematics
    Extra { tags: &[2], play: &[], action: &[] }, // Inventrix
    Extra { tags: &[0, 0], play: &[], action: &[] }, // Mining Guild
    Extra { tags: &[1], play: &[], action: &[] }, // PhoboLog
    Extra { tags: &[0], play: &[], action: &[] }, // Tharsis Republic
    Extra { tags: &[3], play: &[], action: &[] }, // ThorGate
    Extra { tags: &[4], play: &[], action: &[] }, // United Nations Mars Initiative
    Extra { tags: &[5], play: &[], action: &[] }, // Saturn Systems
    Extra { tags: &[4], play: &[], action: &[] }, // Teractor
    Extra { tags: &[0, 2], play: &[], action: &[] }, // Inventrix:tournament
    Extra { tags: &[6, 0], play: &[], action: &[] }, // Sagitta Frontier Services:tournament
    Extra { tags: &[1], play: &[], action: &[] }, // PhoboLog:tournament
    Extra { tags: &[0], play: &[], action: &[] }, // CrediCor:tournament
    Extra { tags: &[2, 4], play: &[], action: &[] }, // Teractor:tournament
    Extra { tags: &[4, 3, 0], play: &[], action: &[] }, // Factorum:tournament
    Extra { tags: &[6], play: &[], action: &[] }, // Ecoline:tournament
    Extra { tags: &[6, 3, 0, 0], play: &[], action: &[] }, // Nirgal Enterprises:tournament
    Extra { tags: &[7, 0], play: &[], action: &[] }, // Recyclon:tournament
    Extra { tags: &[7, 0, 0], play: &[], action: &[] }, // Interplanetary Cinematics:tournament
    Extra { tags: &[9, 0, 0], play: &[], action: &[] }, // Manutech:tournament
    Extra { tags: &[0], play: &[], action: &[] }, // Cheung Shing MARS:tournament
    Extra { tags: &[10, 1], play: &[], action: &[] }, // Palladin Shipping:tournament
    Extra { tags: &[0, 7, 6], play: &[], action: &[] }, // EcoTec:tournament
    Extra { tags: &[9, 6, 4], play: &[], action: &[] }, // United Nations Mars Initiative:tournament
    Extra { tags: &[3, 0], play: &[], action: &[(8, 1.0), (9, 1.0), (10, 1.0), (11, 1.0), (12, 1.0), (13, 1.0)] }, // Utopia Invest:tournament
    Extra { tags: &[8], play: &[], action: &[] }, // Penguins
    Extra { tags: &[], play: &[], action: &[] }, // Self-replicating Robots
    Extra { tags: &[1], play: &[], action: &[] }, // Small Asteroid
    Extra { tags: &[6], play: &[], action: &[] }, // Snow Algae
    Extra { tags: &[1], play: &[], action: &[] }, // Dusk Laser Mining
    Extra { tags: &[1], play: &[], action: &[] }, // Mercurian Alloys
    Extra { tags: &[0], play: &[], action: &[] }, // Rego Plastics
    Extra { tags: &[1], play: &[], action: &[] }, // Interplanetary Trade
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Orbital Cleanup
    Extra { tags: &[], play: &[], action: &[] }, // Project Inspection
    Extra { tags: &[2, 0], play: &[], action: &[] }, // Hi-Tech Lab
    Extra { tags: &[3], play: &[], action: &[] }, // Energy Market
    Extra { tags: &[4], play: &[], action: &[] }, // Law Suit
    Extra { tags: &[1, 9], play: &[], action: &[] }, // Stanford Torus
    Extra { tags: &[1], play: &[], action: &[] }, // Asteroid Hollowing
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Asteroid Rights
    Extra { tags: &[1], play: &[], action: &[(14, 1.0), (15, 1.0)] }, // Comet Aiming
    Extra { tags: &[2], play: &[], action: &[] }, // Cutting Edge Technology
    Extra { tags: &[], play: &[], action: &[] }, // Crash Site Cleanup
    Extra { tags: &[1], play: &[], action: &[(16, 1.0), (17, 1.0)] }, // Directed Impactors
    Extra { tags: &[9, 0, 3], play: &[], action: &[] }, // Field-Capped City
    Extra { tags: &[1], play: &[], action: &[] }, // Magnetic Shield
    Extra { tags: &[0], play: &[], action: &[] }, // Meltworks
    Extra { tags: &[0], play: &[], action: &[] }, // Mohole Lake
    Extra { tags: &[], play: &[], action: &[] }, // Diversity Support
    Extra { tags: &[5, 0], play: &[], action: &[] }, // Jovian Embassy
    Extra { tags: &[7, 4], play: &[], action: &[] }, // Topsoil Contract
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Imported Nutrients
    Extra { tags: &[1, 4, 0], play: &[], action: &[] }, // Asteroid Deflection System
    Extra { tags: &[2, 0, 4], play: &[], action: &[] }, // Sub-Crust Measurements
    Extra { tags: &[6], play: &[], action: &[] }, // Potatoes
    Extra { tags: &[0], play: &[], action: &[] }, // Meat Industry
    Extra { tags: &[4], play: &[], action: &[] }, // Advertising
    Extra { tags: &[1], play: &[], action: &[] }, // Deimos Down:promo
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Great Dam:promo
    Extra { tags: &[0], play: &[], action: &[] }, // Magnetic Field Generators:promo
    Extra { tags: &[5, 4], play: &[], action: &[] }, // Saturn Surfing
    Extra { tags: &[0], play: &[], action: &[(18, 1.0), (19, 1.0)] }, // Bio Printing Facility
    Extra { tags: &[7, 2], play: &[], action: &[] }, // Bactoviral Research
    Extra { tags: &[6], play: &[], action: &[] }, // Harvest
    Extra { tags: &[], play: &[], action: &[] }, // Outdoor Sports
    Extra { tags: &[1], play: &[], action: &[] }, // 16 Psyche
    Extra { tags: &[], play: &[], action: &[] }, // Robot Pollinators
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Supercapacitors
    Extra { tags: &[0], play: &[], action: &[] }, // Aqueduct Systems
    Extra { tags: &[2], play: &[], action: &[] }, // Astra Mechanica
    Extra { tags: &[], play: &[], action: &[] }, // St. Joseph of Cupertino Mission
    Extra { tags: &[2, 0], play: &[], action: &[] }, // Carbon Nanosystems
    Extra { tags: &[], play: &[], action: &[] }, // Cyberia Systems
    Extra { tags: &[], play: &[], action: &[] }, // Hermetic Order of Mars
    Extra { tags: &[0], play: &[], action: &[] }, // Homeostasis Bureau
    Extra { tags: &[9, 6], play: &[], action: &[] }, // Kaguya Tech
    Extra { tags: &[], play: &[], action: &[] }, // Mars Nomads
    Extra { tags: &[3], play: &[], action: &[] }, // Neptunian Power Consultants
    Extra { tags: &[0, 6], play: &[], action: &[] }, // Martian Lumber Corp
    Extra { tags: &[], play: &[], action: &[] }, // Red Ships
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Solar Logistics
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Teslaract
    Extra { tags: &[], play: &[], action: &[(20, 1.0), (21, 1.0)] }, // Directed Heat Usage
    Extra { tags: &[1], play: &[], action: &[(22, 1.0), (23, 1.0)] }, // Icy Impactors
    Extra { tags: &[7, 6], play: &[], action: &[] }, // Soil Enrichment
    Extra { tags: &[6], play: &[], action: &[] }, // City Parks
    Extra { tags: &[], play: &[], action: &[] }, // Supermarkets
    Extra { tags: &[0], play: &[], action: &[] }, // Hospitals
    Extra { tags: &[0], play: &[], action: &[] }, // Casinos
    Extra { tags: &[0], play: &[], action: &[] }, // Public Baths
    Extra { tags: &[6], play: &[], action: &[] }, // Protected Growth
    Extra { tags: &[7, 8], play: &[], action: &[(24, 0.1), (25, 0.1)] }, // Vermin
    Extra { tags: &[], play: &[], action: &[] }, // Public Plans
    Extra { tags: &[3], play: &[], action: &[] }, // Static Harvesting
    Extra { tags: &[2], play: &[], action: &[(26, 1.0), (27, 0.1)] }, // Weather Balloons
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Sterling Vents
    Extra { tags: &[1], play: &[], action: &[] }, // Shipment to Earth
    Extra { tags: &[], play: &[], action: &[] }, // Arcadian Communities
    Extra { tags: &[1], play: &[], action: &[] }, // AstroDrill
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Factorum
    Extra { tags: &[7, 7], play: &[], action: &[] }, // Pharmacy Union
    Extra { tags: &[0], play: &[], action: &[] }, // Philares
    Extra { tags: &[], play: &[], action: &[] }, // Mons Insurance
    Extra { tags: &[7, 0], play: &[], action: &[] }, // Recyclon
    Extra { tags: &[7], play: &[], action: &[] }, // Splice
    Extra { tags: &[3, 2], play: &[], action: &[] }, // Tycho Magnetics
    Extra { tags: &[1, 1], play: &[], action: &[] }, // Kuiper Cooperative
    Extra { tags: &[0], play: &[], action: &[] }, // SF Memorial
    Extra { tags: &[0], play: &[], action: &[] }, // House Printing
    Extra { tags: &[1, 4], play: &[], action: &[] }, // Space Hotels
    Extra { tags: &[2], play: &[], action: &[] }, // Martian Survey
    Extra { tags: &[10], play: &[], action: &[] }, // Research Coordination
    Extra { tags: &[0, 9], play: &[], action: &[] }, // Lava Tube Settlement
    Extra { tags: &[7], play: &[], action: &[] }, // Psychrophiles
    Extra { tags: &[0], play: &[], action: &[] }, // Cheung Shing MARS
    Extra { tags: &[1, 4], play: &[], action: &[] }, // Point Luna
    Extra { tags: &[], play: &[], action: &[] }, // Robinson Industries
    Extra { tags: &[4], play: &[], action: &[] }, // Valley Trust
    Extra { tags: &[4], play: &[], action: &[] }, // Vitor
    Extra { tags: &[3, 6, 0], play: &[], action: &[] }, // Nirgal Enterprises
    Extra { tags: &[1], play: &[], action: &[] }, // Palladin Shipping
    Extra { tags: &[], play: &[], action: &[] }, // Sagitta Frontier Services
    Extra { tags: &[7, 6], play: &[], action: &[] }, // EcoTec
    Extra { tags: &[9, 4], play: &[], action: &[] }, // Spire
    Extra { tags: &[4], play: &[], action: &[] }, // Allied Bank
    Extra { tags: &[6], play: &[], action: &[] }, // Biosphere Support
    Extra { tags: &[3], play: &[], action: &[] }, // Aquifer Turbines
    Extra { tags: &[0], play: &[], action: &[] }, // Mohole Excavation
    Extra { tags: &[0, 9], play: &[], action: &[] }, // Early Settlement
    Extra { tags: &[7], play: &[], action: &[] }, // Biofuels
    Extra { tags: &[3], play: &[], action: &[] }, // Power Generation
    Extra { tags: &[0, 9], play: &[], action: &[] }, // Self-Sufficient Settlement
    Extra { tags: &[0], play: &[], action: &[] }, // Mining Operations
    Extra { tags: &[4], play: &[], action: &[] }, // UNMI Contractor
    Extra { tags: &[6, 0], play: &[], action: &[] }, // Dome Farming
    Extra { tags: &[4], play: &[], action: &[] }, // Business Empire
    Extra { tags: &[], play: &[], action: &[] }, // Donation
    Extra { tags: &[], play: &[], action: &[] }, // Nitrogen Shipment
    Extra { tags: &[0], play: &[], action: &[] }, // Smelting Plant
    Extra { tags: &[3], play: &[], action: &[] }, // Supplier
    Extra { tags: &[], play: &[], action: &[] }, // Supply Drop
    Extra { tags: &[], play: &[], action: &[] }, // Great Aquifer
    Extra { tags: &[2], play: &[], action: &[] }, // Biolab
    Extra { tags: &[0], play: &[], action: &[] }, // Martian Industries
    Extra { tags: &[5, 2], play: &[], action: &[] }, // Io Research Outpost
    Extra { tags: &[0], play: &[], action: &[] }, // Polar Industries
    Extra { tags: &[], play: &[], action: &[] }, // Society Support
    Extra { tags: &[5], play: &[], action: &[] }, // Galilean Mining
    Extra { tags: &[], play: &[], action: &[] }, // Huge Asteroid
    Extra { tags: &[], play: &[], action: &[] }, // Metals Company
    Extra { tags: &[], play: &[], action: &[] }, // Loan
    Extra { tags: &[0], play: &[], action: &[] }, // Mohole
    Extra { tags: &[], play: &[], action: &[] }, // Metal-Rich Asteroid
    Extra { tags: &[1], play: &[], action: &[] }, // Orbital Construction Yard
    Extra { tags: &[], play: &[], action: &[] }, // Acquired Space Agency
    Extra { tags: &[10], play: &[], action: &[] }, // Research Network
    Extra { tags: &[], play: &[], action: &[] }, // Eccentric Sponsor
    Extra { tags: &[6, 7], play: &[], action: &[] }, // Ecology Experts
    Extra { tags: &[6], play: &[], action: &[] }, // Experimental Forest
    Extra { tags: &[10], play: &[], action: &[(28, 1.0), (29, 1.0)] }, // Applied Science
    Extra { tags: &[4], play: &[], action: &[] }, // Board of Directors
    Extra { tags: &[1], play: &[], action: &[] }, // Floating Trade Hub
    Extra { tags: &[], play: &[], action: &[] }, // Focused Organization
    Extra { tags: &[0], play: &[], action: &[] }, // Industrial Complex
    Extra { tags: &[1], play: &[], action: &[] }, // Main Belt Asteroids
    Extra { tags: &[10], play: &[], action: &[] }, // Nobel Prize
    Extra { tags: &[], play: &[], action: &[] }, // Preservation Program
    Extra { tags: &[9, 6], play: &[], action: &[] }, // Project Eden
    Extra { tags: &[], play: &[], action: &[] }, // Recession
    Extra { tags: &[7], play: &[], action: &[] }, // Soil Bacteria
    Extra { tags: &[1], play: &[], action: &[] }, // Space Lanes
    Extra { tags: &[0], play: &[], action: &[] }, // Suitable Infrastructure
    Extra { tags: &[4], play: &[], action: &[] }, // Terraforming Deal
    Extra { tags: &[4], play: &[], action: &[] }, // World Government Advisor
    Extra { tags: &[], play: &[], action: &[] }, // New Partner
    Extra { tags: &[], play: &[], action: &[] }, // Merger
    Extra { tags: &[2], play: &[], action: &[] }, // Corporate Archives
    Extra { tags: &[], play: &[], action: &[] }, // Double Down
    Extra { tags: &[], play: &[], action: &[] }, // Head Start
    Extra { tags: &[7, 6], play: &[], action: &[] }, // Anti-desertification Techniques
    Extra { tags: &[], play: &[], action: &[] }, // Established Methods
    Extra { tags: &[6], play: &[], action: &[] }, // Albedo Plants
    Extra { tags: &[0, 9], play: &[], action: &[] }, // Boom Town
    Extra { tags: &[12], play: &[], action: &[] }, // Ishtar Expedition
    Extra { tags: &[5, 12], play: &[], action: &[] }, // Cloud Tourism
    Extra { tags: &[12], play: &[], action: &[(30, 1.0), (31, 0.1)] }, // Floating Refinery
    Extra { tags: &[12, 1], play: &[], action: &[] }, // Stratospheric Expedition
    Extra { tags: &[12], play: &[], action: &[] }, // Unexpected Application
    Extra { tags: &[12, 1], play: &[], action: &[] }, // Venus Orbital Survey
    Extra { tags: &[12], play: &[], action: &[] }, // Venus Shuttles
    Extra { tags: &[12], play: &[], action: &[(32, 1.0), (33, 0.1)] }, // Aerial Mappers
    Extra { tags: &[], play: &[], action: &[] }, // Aerosport Tournament
    Extra { tags: &[12], play: &[], action: &[] }, // Air-Scrapping Expedition
    Extra { tags: &[12, 2], play: &[], action: &[] }, // Atalanta Planitia Lab
    Extra { tags: &[5, 1], play: &[], action: &[] }, // Atmoscoop
    Extra { tags: &[1], play: &[], action: &[] }, // Comet for Venus
    Extra { tags: &[12], play: &[], action: &[] }, // Corroder Suits
    Extra { tags: &[9, 1], play: &[], action: &[] }, // Dawn City
    Extra { tags: &[1, 12, 3], play: &[], action: &[(34, 1.0), (31, 0.1)] }, // Deuterium Export
    Extra { tags: &[12], play: &[], action: &[] }, // Dirigibles
    Extra { tags: &[12], play: &[], action: &[(35, 1.0), (36, 0.1)] }, // Extractor Balloons
    Extra { tags: &[12, 7], play: &[], action: &[] }, // Extremophiles
    Extra { tags: &[12], play: &[], action: &[] }, // Floating Habs
    Extra { tags: &[12], play: &[], action: &[(37, 1.0), (38, 1.0)] }, // Forced Precipitation
    Extra { tags: &[6, 12], play: &[], action: &[] }, // Freyja Biodomes
    Extra { tags: &[1, 12], play: &[], action: &[] }, // Giant Solar Shade
    Extra { tags: &[1, 12], play: &[], action: &[] }, // GHG Import From Venus
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Gyropolis
    Extra { tags: &[1], play: &[], action: &[] }, // Hydrogen to Venus
    Extra { tags: &[2, 5], play: &[], action: &[] }, // Io Sulphur Research
    Extra { tags: &[12], play: &[], action: &[] }, // Ishtar Mining
    Extra { tags: &[12], play: &[], action: &[(39, 1.0), (40, 1.0)] }, // Jet Stream Microscrappers
    Extra { tags: &[9, 1, 4], play: &[], action: &[] }, // Luna Metropolis
    Extra { tags: &[12], play: &[], action: &[(41, 1.0), (31, 0.1)] }, // Local Shading
    Extra { tags: &[9, 12], play: &[], action: &[] }, // Maxwell Base
    Extra { tags: &[1], play: &[], action: &[(42, 1.0), (43, 1.0)] }, // Rotator Impacts
    Extra { tags: &[12, 4], play: &[], action: &[] }, // Sister Planet Support
    Extra { tags: &[], play: &[], action: &[] }, // Solarnet
    Extra { tags: &[1], play: &[], action: &[] }, // Spin-Inducing Asteroid
    Extra { tags: &[4, 2], play: &[], action: &[] }, // Sponsored Academies
    Extra { tags: &[9, 12], play: &[], action: &[] }, // Stratopolis
    Extra { tags: &[12, 8], play: &[], action: &[] }, // Stratospheric Birds
    Extra { tags: &[12, 7], play: &[], action: &[] }, // Sulphur-Eating Bacteria
    Extra { tags: &[12, 1], play: &[], action: &[] }, // Sulphur Exports
    Extra { tags: &[4], play: &[], action: &[] }, // Terraforming Contract
    Extra { tags: &[12, 7], play: &[], action: &[(44, 1.0), (45, 1.0)] }, // Thermophiles
    Extra { tags: &[12, 12], play: &[], action: &[] }, // Venus Governor
    Extra { tags: &[12, 8, 2], play: &[], action: &[] }, // Venusian Animals
    Extra { tags: &[12, 7], play: &[], action: &[] }, // Venusian Insects
    Extra { tags: &[12, 6], play: &[], action: &[] }, // Venusian Plants
    Extra { tags: &[12], play: &[], action: &[] }, // Venus Magnetizer
    Extra { tags: &[12, 6], play: &[], action: &[] }, // Venus Soils
    Extra { tags: &[12, 1], play: &[], action: &[] }, // Venus Waystation
    Extra { tags: &[1], play: &[], action: &[] }, // Water to Venus
    Extra { tags: &[], play: &[], action: &[] }, // Luxury Foods
    Extra { tags: &[12], play: &[], action: &[] }, // Neutralizer Factory
    Extra { tags: &[12, 1], play: &[], action: &[] }, // Orbital Reflectors
    Extra { tags: &[0], play: &[], action: &[] }, // Omnicourt
    Extra { tags: &[0], play: &[], action: &[] }, // Mining Quota
    Extra { tags: &[6, 12], play: &[], action: &[] }, // Aphrodite
    Extra { tags: &[12], play: &[], action: &[] }, // Celestic
    Extra { tags: &[0], play: &[], action: &[] }, // Manutech
    Extra { tags: &[12], play: &[], action: &[] }, // Morning Star Inc.
    Extra { tags: &[7], play: &[], action: &[] }, // Viron
    Extra { tags: &[12], play: &[(46, 1.0), (47, 1.0), (48, 1.0)], action: &[] }, // Atmospheric Enhancers
    Extra { tags: &[4, 5, 12], play: &[], action: &[] }, // Planetary Alliance
    Extra { tags: &[12], play: &[], action: &[] }, // Venus Contract
    Extra { tags: &[1], play: &[], action: &[] }, // Venus L1 Shade
    Extra { tags: &[3, 1], play: &[], action: &[] }, // Giant Solar Collector
    Extra { tags: &[2, 1], play: &[], action: &[] }, // Ceres Tech Market
    Extra { tags: &[1], play: &[], action: &[] }, // L1 Trade Terminal
    Extra { tags: &[7, 6], play: &[], action: &[] }, // Microgravity Nutrition
    Extra { tags: &[7, 6], play: &[], action: &[] }, // Soil Studies
    Extra { tags: &[12, 1], play: &[], action: &[] }, // Venus Allies
    Extra { tags: &[12, 1], play: &[], action: &[] }, // Venus Trade Hub
    Extra { tags: &[], play: &[], action: &[] }, // Airliners
    Extra { tags: &[], play: &[], action: &[] }, // Air Raid
    Extra { tags: &[], play: &[], action: &[(49, 1.0), (50, 1.0), (51, 1.0), (31, 0.1)] }, // Atmo Collectors
    Extra { tags: &[], play: &[], action: &[] }, // Community Services
    Extra { tags: &[4], play: &[], action: &[] }, // Conscription
    Extra { tags: &[1, 3], play: &[], action: &[] }, // Corona Extractor
    Extra { tags: &[2], play: &[], action: &[] }, // Cryo-Sleep
    Extra { tags: &[1, 4], play: &[], action: &[] }, // Earth Elevator
    Extra { tags: &[2, 6, 8, 7], play: &[], action: &[] }, // Ecology Research
    Extra { tags: &[], play: &[], action: &[] }, // Floater Leasing
    Extra { tags: &[2], play: &[], action: &[] }, // Floater Prototypes
    Extra { tags: &[2], play: &[], action: &[] }, // Floater Technology
    Extra { tags: &[1], play: &[], action: &[] }, // Galilean Waystation
    Extra { tags: &[4], play: &[], action: &[] }, // Heavy Taxation
    Extra { tags: &[1], play: &[], action: &[] }, // Ice Moon Colony
    Extra { tags: &[1], play: &[], action: &[] }, // Impactor Swarm
    Extra { tags: &[1, 4], play: &[], action: &[] }, // Interplanetary Colony Ship
    Extra { tags: &[5], play: &[], action: &[] }, // Jovian Lanterns
    Extra { tags: &[5], play: &[], action: &[] }, // Jupiter Floating Station
    Extra { tags: &[4, 4], play: &[], action: &[] }, // Luna Governor
    Extra { tags: &[4, 1], play: &[(52, 1.0), (53, 1.0)], action: &[] }, // Lunar Exports
    Extra { tags: &[4], play: &[], action: &[] }, // Lunar Mining
    Extra { tags: &[8, 0], play: &[], action: &[] }, // Martian Zoo
    Extra { tags: &[4], play: &[], action: &[] }, // Market Manipulation
    Extra { tags: &[1], play: &[], action: &[] }, // Mining Colony
    Extra { tags: &[1], play: &[], action: &[] }, // Minority Refuge
    Extra { tags: &[2], play: &[], action: &[] }, // Molecular Printing
    Extra { tags: &[5, 1], play: &[], action: &[] }, // Nitrogen from Titan
    Extra { tags: &[1], play: &[], action: &[] }, // Pioneer Settlement
    Extra { tags: &[], play: &[], action: &[] }, // Productive Outpost
    Extra { tags: &[], play: &[], action: &[] }, // Quantum Communications
    Extra { tags: &[5, 2], play: &[], action: &[(54, 1.0), (31, 0.1)] }, // Red Spot Observatory
    Extra { tags: &[1, 2], play: &[], action: &[] }, // Research Colony
    Extra { tags: &[1], play: &[], action: &[] }, // Rim Freighters
    Extra { tags: &[4], play: &[], action: &[] }, // Refugee Camps
    Extra { tags: &[1, 2], play: &[], action: &[] }, // Solar Probe
    Extra { tags: &[1], play: &[], action: &[] }, // Solar Reflectors
    Extra { tags: &[1, 4], play: &[], action: &[] }, // Sky Docks
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Space Port
    Extra { tags: &[1], play: &[], action: &[] }, // Space Port Colony
    Extra { tags: &[0], play: &[], action: &[] }, // Spin-off Department
    Extra { tags: &[8], play: &[], action: &[] }, // Sub-zero Salt Fish
    Extra { tags: &[5], play: &[], action: &[(55, 1.0), (56, 1.0)] }, // Titan Air-scrapping
    Extra { tags: &[5], play: &[], action: &[] }, // Titan Floating Launch-pad
    Extra { tags: &[5, 1], play: &[], action: &[] }, // Titan Shuttles
    Extra { tags: &[1], play: &[], action: &[] }, // Trading Colony
    Extra { tags: &[], play: &[], action: &[] }, // Trade Envoys
    Extra { tags: &[7], play: &[], action: &[] }, // Urban Decomposers
    Extra { tags: &[2], play: &[], action: &[] }, // Warp Drive
    Extra { tags: &[], play: &[], action: &[] }, // Aridor
    Extra { tags: &[8], play: &[], action: &[] }, // Arklight
    Extra { tags: &[], play: &[], action: &[] }, // Polyphemos
    Extra { tags: &[], play: &[], action: &[] }, // Poseidon
    Extra { tags: &[5], play: &[], action: &[] }, // Stormcraft Incorporated
    Extra { tags: &[1], play: &[], action: &[] }, // Colony Trade Hub
    Extra { tags: &[1], play: &[], action: &[] }, // Early Colonization
    Extra { tags: &[1], play: &[], action: &[] }, // Old Mining Colony
    Extra { tags: &[9, 0, 1], play: &[], action: &[] }, // Strategic Base Planning
    Extra { tags: &[0, 1], play: &[], action: &[] }, // Summit Logistics
    Extra { tags: &[], play: &[], action: &[] }, // Red Appeasement
    Extra { tags: &[1], play: &[], action: &[] }, // GHG Shipment
    Extra { tags: &[4], play: &[], action: &[] }, // Sponsoring Nation
    Extra { tags: &[], play: &[], action: &[] }, // Colonial Representation
    Extra { tags: &[12], play: &[], action: &[] }, // Envoys From Venus
    Extra { tags: &[], play: &[], action: &[] }, // Colonial Envoys
    Extra { tags: &[6], play: &[], action: &[] }, // Special Permit
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Frontier Town
    Extra { tags: &[], play: &[], action: &[] }, // Jovian Envoys
    Extra { tags: &[4], play: &[], action: &[] }, // WG Project
    Extra { tags: &[], play: &[], action: &[] }, // Aerial Lenses
    Extra { tags: &[], play: &[], action: &[] }, // Banned Delegate
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Cultural Metropolis
    Extra { tags: &[5], play: &[], action: &[] }, // Diaspora Movement
    Extra { tags: &[2], play: &[], action: &[] }, // Event Analysts
    Extra { tags: &[7, 2], play: &[], action: &[] }, // GMO Contract
    Extra { tags: &[0], play: &[], action: &[] }, // Martian Media Center
    Extra { tags: &[0], play: &[], action: &[] }, // Parliament Hall
    Extra { tags: &[4], play: &[], action: &[] }, // PR Office
    Extra { tags: &[], play: &[], action: &[] }, // Political Alliance
    Extra { tags: &[], play: &[], action: &[] }, // Public Celebrations
    Extra { tags: &[], play: &[], action: &[] }, // Recruitment
    Extra { tags: &[4], play: &[], action: &[] }, // Red Tourism Wave
    Extra { tags: &[0], play: &[], action: &[] }, // Sponsored Mohole
    Extra { tags: &[2], play: &[], action: &[] }, // Supported Research
    Extra { tags: &[8, 6, 0], play: &[], action: &[] }, // Wildlife Dome
    Extra { tags: &[], play: &[], action: &[] }, // Vote Of No Confidence
    Extra { tags: &[0], play: &[], action: &[] }, // Lakefront Resorts
    Extra { tags: &[], play: &[], action: &[] }, // Pristar
    Extra { tags: &[2, 4], play: &[], action: &[] }, // TerraLabs Research
    Extra { tags: &[0], play: &[], action: &[(8, 1.0), (9, 1.0), (10, 1.0), (11, 1.0), (12, 1.0), (13, 1.0)] }, // Utopia Invest
    Extra { tags: &[10], play: &[], action: &[] }, // Septem Tribus
    Extra { tags: &[4], play: &[], action: &[] }, // Corridors of Power
    Extra { tags: &[4], play: &[], action: &[] }, // High Circles
    Extra { tags: &[], play: &[], action: &[] }, // Rise To Power
    Extra { tags: &[], play: &[], action: &[] }, // Micro-Mills:rebalanced
    Extra { tags: &[0], play: &[], action: &[] }, // Carbonate Processing:rebalanced
    Extra { tags: &[1], play: &[], action: &[] }, // Soletta:rebalanced
    Extra { tags: &[0], play: &[], action: &[] }, // Underground Detonations:rebalanced
    Extra { tags: &[], play: &[], action: &[] }, // Black Polar Dust:rebalanced
    Extra { tags: &[3, 1], play: &[], action: &[] }, // Space Mirrors:rebalanced
    Extra { tags: &[6], play: &[], action: &[] }, // Adapted Lichen:rebalanced
    Extra { tags: &[0], play: &[], action: &[] }, // Soil Factory:rebalanced
    Extra { tags: &[], play: &[], action: &[] }, // Hackers:rebalanced
    Extra { tags: &[2], play: &[], action: &[] }, // Special Design:rebalanced
    Extra { tags: &[6], play: &[], action: &[] }, // Arctic Algae:rebalanced
    Extra { tags: &[2, 9, 0], play: &[], action: &[] }, // Research Outpost:rebalanced
    Extra { tags: &[1], play: &[], action: &[] }, // Giant Ice Asteroid:rebalanced
    Extra { tags: &[4], play: &[], action: &[] }, // Earth Catapult:rebalanced
    Extra { tags: &[2, 0], play: &[], action: &[] }, // Mars University:rebalanced
    Extra { tags: &[1], play: &[], action: &[] }, // Aerobraked Ammonia Asteroid:rebalanced
    Extra { tags: &[4, 3], play: &[], action: &[] }, // Lunar Beam:rebalanced
    Extra { tags: &[3], play: &[], action: &[] }, // Power Grid:rebalanced
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Solar Power:rebalanced
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Power Infrastructure:rebalanced
    Extra { tags: &[0], play: &[], action: &[] }, // Magnetic Field Dome:rebalanced
    Extra { tags: &[0], play: &[], action: &[] }, // Magnetic Field Generators:rebalanced
    Extra { tags: &[0], play: &[], action: &[] }, // Food Factory:rebalanced
    Extra { tags: &[], play: &[], action: &[] }, // Dust Seals:rebalanced
    Extra { tags: &[1], play: &[], action: &[] }, // Security Fleet:rebalanced
    Extra { tags: &[6, 0], play: &[], action: &[] }, // Greenhouses:rebalanced
    Extra { tags: &[8, 6], play: &[], action: &[] }, // Ecological Zone:rebalanced
    Extra { tags: &[2, 0], play: &[], action: &[] }, // AI Central:rebalanced
    Extra { tags: &[2], play: &[], action: &[] }, // Advanced Alloys:rebalanced
    Extra { tags: &[4], play: &[], action: &[] }, // Media Group:rebalanced
    Extra { tags: &[1], play: &[], action: &[] }, // Optimal Aerobraking:rebalanced
    Extra { tags: &[0], play: &[], action: &[] }, // GHG Factories:rebalanced
    Extra { tags: &[0], play: &[], action: &[] }, // Tropical Resort:rebalanced
    Extra { tags: &[2, 3, 0], play: &[], action: &[] }, // Fusion Power:rebalanced
    Extra { tags: &[3, 0], play: &[], action: &[] }, // Tectonic Stress Power:rebalanced
    Extra { tags: &[7], play: &[], action: &[] }, // ArchaeBacteria:rebalanced
    Extra { tags: &[7], play: &[], action: &[] }, // Worms:rebalanced
    Extra { tags: &[7], play: &[], action: &[] }, // Extreme-Cold Fungus:rebalanced
    Extra { tags: &[0], play: &[], action: &[] }, // Aquifer Pumping:rebalanced
    Extra { tags: &[], play: &[], action: &[] }, // Release of Inert Gases:rebalanced
    Extra { tags: &[2, 7], play: &[], action: &[(2, 1.0), (3, 0.1)] }, // GHG Producing Bacteria:rebalanced
    Extra { tags: &[2, 7], play: &[], action: &[(5, 1.0), (3, 0.1)] }, // Regolith Eaters:rebalanced
    Extra { tags: &[7], play: &[], action: &[(4, 1.0), (3, 0.1)] }, // Nitrite Reducing Bacteria:rebalanced
    Extra { tags: &[0], play: &[], action: &[] }, // Water Splitting Plant:rebalanced
    Extra { tags: &[2], play: &[], action: &[] }, // Adaptation Technology:rebalanced
    Extra { tags: &[], play: &[], action: &[] }, // Rad-Suits:rebalanced
    Extra { tags: &[6], play: &[], action: &[] }, // Kelp Farming:rebalanced
    Extra { tags: &[6, 7, 8], play: &[], action: &[] }, // Advanced Ecosystems:rebalanced
    Extra { tags: &[9, 0], play: &[], action: &[] }, // Noctis City:rebalanced
    Extra { tags: &[4], play: &[], action: &[] }, // Nuclear Zone:rebalanced
    Extra { tags: &[1], play: &[], action: &[] }, // Deimos Down:rebalanced
    Extra { tags: &[1], play: &[], action: &[] }, // Nitrogen-Rich Asteroid:rebalanced
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Imported Hydrogen:rebalanced
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Large Convoy:rebalanced
    Extra { tags: &[0], play: &[], action: &[(6, 1.0), (7, 1.0)] }, // Electro Catapult:rebalanced
    Extra { tags: &[1, 0], play: &[], action: &[] }, // Space Elevator:rebalanced
    Extra { tags: &[0], play: &[], action: &[] }, // Strip Mine:rebalanced
    Extra { tags: &[2], play: &[], action: &[] }, // Anti-Gravity Technology:rebalanced
    Extra { tags: &[2, 4, 0], play: &[], action: &[] }, // Olympus Conference:rebalanced
    Extra { tags: &[2, 2], play: &[], action: &[] }, // Research:rebalanced
    Extra { tags: &[2, 3], play: &[], action: &[] }, // Mass Converter:rebalanced
    Extra { tags: &[0], play: &[], action: &[] }, // Mining Area:rebalanced
    Extra { tags: &[4], play: &[], action: &[] }, // Earth Office:rebalanced
    Extra { tags: &[2, 0], play: &[], action: &[] }, // Natural Preserve:rebalanced
    Extra { tags: &[4, 1], play: &[], action: &[] }, // Import of Advanced GHG:rebalanced
];

/// What each space gives, in the order of the game's lists.
pub static BONUSES: [[&[u8]; SPACES]; MAPS] = [
    for_spaces([&[], &[], &[0, 0], &[0, 0], &[], &[4], &[], &[], &[0], &[], &[], &[], &[4, 4], &[4], &[], &[], &[], &[], &[], &[0], &[2, 1], &[2], &[2], &[2], &[2, 2], &[2], &[2], &[2, 2], &[2, 2], &[2, 2], &[2, 2], &[2, 2], &[2, 2], &[2, 2], &[2, 2], &[2, 2], &[2, 2], &[2], &[2, 2], &[2], &[2], &[2], &[2], &[2], &[2], &[], &[], &[], &[], &[], &[2], &[], &[0, 0], &[], &[4], &[4], &[], &[1], &[0], &[0, 0], &[], &[], &[1, 1]], &[]),
    for_spaces([&[], &[], &[2, 2], &[2, 2], &[2, 2], &[2, 0], &[2], &[2, 2], &[2, 2], &[2], &[2, 0], &[2], &[2], &[2], &[2], &[0], &[0], &[], &[2, 2], &[2, 4], &[2], &[2], &[0], &[0, 0], &[0], &[2], &[2], &[2], &[4], &[], &[], &[0, 0], &[], &[4], &[3, 3, 3], &[], &[2], &[1], &[], &[0], &[], &[], &[], &[0], &[], &[1, 1], &[], &[], &[4], &[], &[], &[1], &[0], &[4], &[3, 3], &[3, 3], &[1], &[1], &[], &[3, 3], &[5], &[3, 3], &[]], &[]),
    for_spaces([&[], &[], &[], &[1], &[4], &[0], &[4], &[1], &[], &[], &[], &[], &[0, 0], &[1, 1], &[], &[4], &[], &[2], &[], &[4, 4, 4], &[2], &[2], &[2], &[2, 2], &[2], &[2], &[2], &[2, 0], &[2, 2], &[2, 2], &[2, 2], &[2, 2], &[2, 2], &[2, 2, 2], &[2, 2], &[2, 2], &[2, 1], &[0], &[2], &[2], &[2], &[2], &[2], &[2], &[], &[1], &[0], &[], &[], &[0], &[], &[], &[0, 0], &[], &[], &[], &[0, 0], &[], &[0], &[], &[4], &[4], &[0, 0]], &[]),
    #[cfg(feature = "big")]
    for_spaces([&[], &[], &[], &[], &[7, 7], &[], &[], &[], &[0, 0], &[7, 7], &[7, 7, 4], &[], &[], &[2, 2, 2], &[], &[0], &[], &[], &[4, 4, 1], &[1, 1], &[2, 4], &[2], &[2], &[2, 2], &[2, 2], &[2], &[2], &[2], &[], &[], &[], &[2], &[2], &[2, 2], &[], &[], &[2, 1], &[0], &[0, 0], &[2, 2], &[2, 2], &[], &[], &[0, 0], &[], &[0], &[], &[], &[2, 2], &[], &[], &[], &[], &[4, 4], &[], &[2, 2], &[0, 1], &[2, 2], &[], &[], &[0, 0], &[2], &[2]], &[]),
    #[cfg(feature = "big")]
    for_spaces([&[], &[], &[2], &[], &[0], &[], &[], &[2, 2], &[2, 2], &[], &[], &[2], &[4], &[4], &[2, 2], &[2, 2], &[2, 2], &[2], &[], &[], &[0, 0], &[1], &[2, 2], &[2], &[], &[4], &[2], &[], &[], &[], &[2], &[2, 2], &[6], &[2, 2], &[2, 2], &[2, 2], &[4, 4], &[4, 4], &[], &[2], &[3, 3], &[3, 3, 2], &[4], &[2], &[1, 1], &[1], &[0], &[], &[3, 3], &[2, 2], &[2], &[], &[2], &[], &[2], &[2, 0], &[0], &[2], &[], &[], &[4], &[0], &[1]], &[]),
    #[cfg(feature = "big")]
    for_spaces([&[], &[], &[], &[2], &[0], &[2], &[2, 2], &[1, 1], &[], &[], &[], &[2, 0], &[2], &[], &[], &[], &[], &[], &[2], &[], &[0], &[], &[0], &[], &[0, 0], &[], &[1, 1], &[4], &[], &[], &[], &[0], &[0], &[4], &[], &[0, 4], &[], &[4, 4], &[], &[1, 0, 0], &[], &[1], &[0, 0], &[], &[0, 0], &[2, 2], &[1], &[], &[2, 0, 0], &[2, 2], &[2], &[2, 2], &[], &[2], &[1], &[4], &[2, 2], &[2, 2], &[2, 2], &[2], &[2], &[2], &[2]], &[]),
    #[cfg(feature = "big")]
    for_spaces([&[], &[], &[0], &[0, 0], &[0], &[4], &[1, 1], &[], &[], &[], &[0], &[], &[2], &[2, 2], &[1, 1], &[0, 0], &[], &[4, 4], &[], &[2], &[], &[], &[], &[1], &[], &[], &[], &[2], &[2], &[2, 2], &[2], &[2, 4], &[0, 0], &[2], &[8], &[2], &[4], &[2], &[2, 2], &[2], &[8], &[2, 2], &[2], &[2], &[2, 2], &[2, 2], &[2, 2], &[2, 2], &[0, 2, 2], &[2], &[], &[2], &[4], &[2], &[2, 2], &[2, 2], &[7, 7], &[7], &[7, 7], &[], &[2], &[2], &[], &[2], &[4, 4], &[2], &[7], &[7, 7], &[2], &[], &[0], &[], &[0, 1], &[], &[1], &[], &[], &[2, 2], &[], &[1], &[], &[], &[8], &[], &[2, 2, 2], &[2, 2], &[0, 0], &[], &[0, 1], &[0, 0], &[], &[2], &[4]], &[]),
];
