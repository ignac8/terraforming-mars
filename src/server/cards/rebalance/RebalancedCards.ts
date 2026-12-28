import {CardName} from '@/common/cards/CardName';
import {CardRebalance, printedCardName} from '@/common/cards/CardRebalance';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {CardManifest} from '@/server/cards/ModuleManifest';
import {BASE_CARD_MANIFEST, CORP_ERA_CARD_MANIFEST} from '@/server/cards/StandardCardManifests';
import {DustSealsRebalanced} from './DustSealsRebalanced';
import {EarthOfficeRebalanced} from './EarthOfficeRebalanced';
import {MediaGroupRebalanced} from './MediaGroupRebalanced';
import {OptimalAerobrakingRebalanced} from './OptimalAerobrakingRebalanced';
import {PowerInfrastructureRebalanced} from './PowerInfrastructureRebalanced';
import {SpaceMirrorsRebalanced} from './SpaceMirrorsRebalanced';
import {UndergroundDetonationsRebalanced} from './UndergroundDetonationsRebalanced';

type ProjectCardFactory = new () => IProjectCard;

type RebalancedCard = {
  name: CardName;
  /** The lowest `cardRebalance` that uses this card. */
  level: Exclude<CardRebalance, 0>;
} & (
  /** The new cost. The rest of the card is as printed. */
  {cost: number} |
  /** The card with its new text. */
  {Factory: ProjectCardFactory}
);

/** Every rebalanced card. /proposal shows the same list. */
export const REBALANCED_CARDS: ReadonlyArray<RebalancedCard> = [
  {name: CardName.MICRO_MILLS_REBALANCED, level: 1, cost: 1},
  {name: CardName.CARBONATE_PROCESSING_REBALANCED, level: 1, cost: 4},
  {name: CardName.SOLETTA_REBALANCED, level: 1, cost: 27},
  {name: CardName.UNDERGROUND_DETONATIONS_REBALANCED, level: 1, Factory: UndergroundDetonationsRebalanced},
  {name: CardName.BLACK_POLAR_DUST_REBALANCED, level: 1, cost: 13},
  {name: CardName.SPACE_MIRRORS_REBALANCED, level: 1, Factory: SpaceMirrorsRebalanced},
  {name: CardName.ADAPTED_LICHEN_REBALANCED, level: 1, cost: 7},
  {name: CardName.SOIL_FACTORY_REBALANCED, level: 1, cost: 6},
  {name: CardName.HACKERS_REBALANCED, level: 1, cost: 1},
  {name: CardName.SPECIAL_DESIGN_REBALANCED, level: 1, cost: 2},
  {name: CardName.ARCTIC_ALGAE_REBALANCED, level: 1, cost: 16},
  {name: CardName.RESEARCH_OUTPOST_REBALANCED, level: 1, cost: 24},
  {name: CardName.GIANT_ICE_ASTEROID_REBALANCED, level: 1, cost: 40},
  {name: CardName.EARTH_CATAPULT_REBALANCED, level: 1, cost: 30},
  {name: CardName.MARS_UNIVERSITY_REBALANCED, level: 1, cost: 10},
  {name: CardName.AEROBRAKED_AMMONIA_ASTEROID_REBALANCED, level: 2, cost: 22},
  {name: CardName.LUNAR_BEAM_REBALANCED, level: 2, cost: 10},
  {name: CardName.POWER_GRID_REBALANCED, level: 2, cost: 14},
  {name: CardName.SOLAR_POWER_REBALANCED, level: 2, cost: 9},
  {name: CardName.POWER_INFRASTRUCTURE_REBALANCED, level: 2, Factory: PowerInfrastructureRebalanced},
  {name: CardName.MAGNETIC_FIELD_DOME_REBALANCED, level: 2, cost: 3},
  {name: CardName.MAGNETIC_FIELD_GENERATORS_REBALANCED, level: 2, cost: 16},
  {name: CardName.FOOD_FACTORY_REBALANCED, level: 2, cost: 9},
  {name: CardName.DUST_SEALS_REBALANCED, level: 2, Factory: DustSealsRebalanced},
  {name: CardName.SECURITY_FLEET_REBALANCED, level: 2, cost: 8},
  {name: CardName.GREENHOUSES_REBALANCED, level: 2, cost: 8},
  {name: CardName.ECOLOGICAL_ZONE_REBALANCED, level: 2, cost: 14},
  {name: CardName.AI_CENTRAL_REBALANCED, level: 2, cost: 25},
  {name: CardName.ADVANCED_ALLOYS_REBALANCED, level: 2, cost: 12},
  {name: CardName.MEDIA_GROUP_REBALANCED, level: 2, Factory: MediaGroupRebalanced},
  {name: CardName.OPTIMAL_AEROBRAKING_REBALANCED, level: 2, Factory: OptimalAerobrakingRebalanced},
  {name: CardName.GHG_FACTORIES_REBALANCED, level: 3, cost: 9},
  {name: CardName.TROPICAL_RESORT_REBALANCED, level: 3, cost: 12},
  {name: CardName.FUSION_POWER_REBALANCED, level: 3, cost: 12},
  {name: CardName.TECTONIC_STRESS_POWER_REBALANCED, level: 3, cost: 17},
  {name: CardName.ARCHAEBACTERIA_REBALANCED, level: 3, cost: 5},
  {name: CardName.WORMS_REBALANCED, level: 3, cost: 6},
  {name: CardName.EXTREME_COLD_FUNGUS_REBALANCED, level: 3, cost: 11},
  {name: CardName.AQUIFER_PUMPING_REBALANCED, level: 3, cost: 15},
  {name: CardName.RELEASE_OF_INERT_GASES_REBALANCED, level: 3, cost: 13},
  {name: CardName.GHG_PRODUCING_BACTERIA_REBALANCED, level: 3, cost: 6},
  {name: CardName.REGOLITH_EATERS_REBALANCED, level: 3, cost: 10},
  {name: CardName.NITRITE_REDUCING_BACTERIA_REBALANCED, level: 3, cost: 10},
  {name: CardName.WATER_SPLITTING_PLANT_REBALANCED, level: 3, cost: 11},
  {name: CardName.ADAPTATION_TECHNOLOGY_REBALANCED, level: 3, cost: 9},
  {name: CardName.RAD_SUITS_REBALANCED, level: 3, cost: 5},
  {name: CardName.KELP_FARMING_REBALANCED, level: 3, cost: 22},
  {name: CardName.ADVANCED_ECOSYSTEMS_REBALANCED, level: 3, cost: 12},
  {name: CardName.NOCTIS_CITY_REBALANCED, level: 3, cost: 19},
  {name: CardName.NUCLEAR_ZONE_REBALANCED, level: 3, cost: 12},
  {name: CardName.DEIMOS_DOWN_REBALANCED, level: 3, cost: 33},
  {name: CardName.NITROGEN_RICH_ASTEROID_REBALANCED, level: 3, cost: 36},
  {name: CardName.IMPORTED_HYDROGEN_REBALANCED, level: 3, cost: 17},
  {name: CardName.LARGE_CONVOY_REBALANCED, level: 3, cost: 38},
  {name: CardName.ELECTRO_CATAPULT_REBALANCED, level: 3, cost: 19},
  {name: CardName.SPACE_ELEVATOR_REBALANCED, level: 3, cost: 29},
  {name: CardName.STRIP_MINE_REBALANCED, level: 3, cost: 26},
  {name: CardName.ANTI_GRAVITY_TECHNOLOGY_REBALANCED, level: 3, cost: 20},
  {name: CardName.OLYMPUS_CONFERENCE_REBALANCED, level: 3, cost: 11},
  {name: CardName.RESEARCH_REBALANCED, level: 3, cost: 12},
  {name: CardName.MASS_CONVERTER_REBALANCED, level: 3, cost: 14},
  {name: CardName.MINING_AREA_REBALANCED, level: 3, cost: 6},
  {name: CardName.EARTH_OFFICE_REBALANCED, level: 3, Factory: EarthOfficeRebalanced},
  {name: CardName.NATURAL_PRESERVE_REBALANCED, level: 3, cost: 11},
  {name: CardName.IMPORT_OF_ADVANCED_GHG_REBALANCED, level: 3, cost: 7},
];

/**
 * Cards that are no longer rebalanced. Games that were dealt one still have to load.
 *
 * They are as printed, also the cost: the rules of the bots know no other copy of them.
 */
export const RETIRED_CARDS: ReadonlyArray<CardName> = [
  CardName.LICHEN_REBALANCED,
  CardName.INSECTS_REBALANCED,
  CardName.ENERGY_SAVING_REBALANCED,
];

/** The printed card that `name` is a copy of, with another name and perhaps another cost. */
function copyOfPrinted(name: CardName, cost?: number): ProjectCardFactory {
  const printed = printedCardName(name);
  const spec = BASE_CARD_MANIFEST.projectCards[printed] ?? CORP_ERA_CARD_MANIFEST.projectCards[printed];
  if (spec === undefined) {
    throw new Error(`No printed card for ${name}`);
  }
  return class extends spec.Factory {
    public override get name() {
      return name;
    }
    public override get cost() {
      return cost ?? super.cost;
    }
  };
}

/** The rebalanced cards. No deck includes them by itself: `GameCards` puts them in place of the printed cards. */
export const REBALANCED_PROJECT_CARDS: CardManifest<IProjectCard> = Object.fromEntries([
  ...REBALANCED_CARDS.map((card) => [
    card.name,
    {Factory: 'Factory' in card ? card.Factory : copyOfPrinted(card.name, card.cost), instantiate: false},
  ]),
  ...RETIRED_CARDS.map((name) => [name, {Factory: copyOfPrinted(name), instantiate: false}]),
]);
