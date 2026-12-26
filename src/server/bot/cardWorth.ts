/*
 * What a card is worth to a player in M€, from the effects it declares.
 *
 * A changed cost, amount, tag, requirement or point value moves the worth by itself. Cards whose effect is written as
 * code have a line in SPECIAL or USES, and those that react to other cards one in `triggers`. When the code of such a
 * card changes, its lines have to change too.
 */
import {IPlayer} from '@/server/IPlayer';
import {ICard} from '@/server/cards/ICard';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {AddResource, Behavior} from '@/server/behavior/Behavior';
import {Countable} from '@/server/behavior/Countable';
import {Counter} from '@/server/behavior/Counter';
import {CardName} from '@/common/cards/CardName';
import {CardType} from '@/common/cards/CardType';
import {CardResource} from '@/common/CardResource';
import {Tag} from '@/common/cards/Tag';
import {CardRequirementDescriptor} from '@/common/cards/CardRequirementDescriptor';
import {PRODUCTION_MINIMUMS} from '@/common/constants';
import {printedCardName} from '@/common/cards/CardRebalance';
import {MilestoneName} from '@/common/ma/MilestoneName';
import {AwardName} from '@/common/ma/AwardName';
import {Units} from '@/common/Units';
import {asArray} from '@/common/utils/utils';
import {CardRequirements} from '@/server/cards/requirements/CardRequirements';
import {Prices, Unit, View} from './View';

const UNITS: ReadonlyArray<Unit> = Units.keys;
// Cards a strong player plays per generation, by tag and by type, counted in the recorded games
const PLAYS = 2.83;
const PLAYS_BY_TAG: Partial<Record<Tag, number>> = {
  [Tag.BUILDING]: 0.87, [Tag.SPACE]: 0.66, [Tag.EARTH]: 0.39, [Tag.MICROBE]: 0.17, [Tag.SCIENCE]: 0.55, [Tag.JOVIAN]: 0.18, [Tag.CITY]: 0.2,
  [Tag.PLANT]: 0.33, [Tag.POWER]: 0.28, [Tag.ANIMAL]: 0.13,
};
const EVENTS = 0.57;
const SPACE_EVENTS = 0.29;
const BIG_CARDS = 0.35; // 20 M€ or more, with standard projects
const JOVIAN_PER_GENERATION = 0.25; // for a player who collects them

type Situation = {view: View, player: IPlayer, card: ICard, p: Prices};

const TOURNAMENT_SUFFIX = ':tournament';

function isTournament(card: ICard): boolean {
  return card.name.endsWith(TOURNAMENT_SUFFIX);
}

/** The name of the printed card that `card` is, or is a rebalanced or tournament copy of. */
function printedName(card: ICard): CardName {
  return isTournament(card) ? card.name.slice(0, -TOURNAMENT_SUFFIX.length) as CardName : printedCardName(card.name);
}

/** The line of `card` in `table`: its own, or the one of the printed card. */
function lineOf<T>(table: Partial<Record<CardName, T>>, card: ICard): T | undefined {
  return table[card.name] ?? table[printedName(card)];
}

/** Whether `player` has played the card `name` or a copy of it with another cost or text. */
export function hasPlayed(player: IPlayer, name: CardName): boolean {
  return player.playedCards.some((card) => printedName(card) === name);
}

/** Expected plays with this tag per generation: usual ones, a little more if the player already has many. */
function pace(player: IPlayer, tag: Tag): number {
  const usual = PLAYS_BY_TAG[tag] ?? 0.1;
  const own = player.tags.count(tag, 'raw') / Math.max(4, player.game.generation);
  return 0.6 * usual + 0.4 * Math.max(usual, own);
}

function countOf(s: Situation, countable: Countable): number {
  return typeof countable === 'number' ? countable : new Counter(s.player, s.card).count(countable);
}

const othersHave = (player: IPlayer, test: (other: IPlayer) => boolean): boolean => player.opponents.some(test);

/** Points per resource on the card and what else a resource there buys. `later` false: only for one that comes now. */
export function resourceWorth(view: View, card: ICard, p: Prices): number {
  let value = 0;
  const points = card.victoryPoints;
  if (typeof points === 'object' && points !== null && points.resourcesHere !== undefined) {
    value = (points.each ?? 1) / (points.per ?? 1) * p.vp;
  }
  for (const branch of card.actionBehavior?.or?.behaviors ?? []) {
    const spent = branch.spend?.resourcesHere;
    if (spent) {
      value = Math.max(value, effects({view, player: view.player, card, p}, {...branch, spend: undefined}) / spent);
    }
  }
  const name = printedName(card);
  if (name === CardName.OLYMPUS_CONFERENCE) {
    value = Math.max(value, 0.8 * p.card);
  }
  if (name === CardName.SEARCH_FOR_LIFE) {
    value = card.resourceCount === 0 ? 3 * p.vp : 0;
  }
  if (name === CardName.RECYCLON) {
    value = Math.max(value, p.production.plants / 3);
  }
  return value + view.push('Excentric');
}

// Cities whose code takes the energy production. The others declare it.
const HIDDEN_ENERGY: ReadonlySet<string> = new Set([CardName.NOCTIS_CITY, CardName.URBANIZED_AREA, CardName.IMMIGRANT_CITY]);
export function energyTaken(card: ICard): number {
  const change = card.behavior?.production?.energy;
  return HIDDEN_ENERGY.has(printedName(card)) ? 1 : typeof change === 'number' ? Math.max(0, -change) : 0;
}

/** What `count` more energy production or tags of a kind bring closer: a part of the best card in hand that waits for them. */
export function missingWorth(view: View, what: 'energy' | Tag, count: number): number {
  if (count <= 0) {
    return 0;
  }
  let found = view.missing.get(what);
  if (found === undefined) {
    found = {worth: 0, count: 0};
    view.missing.set(what, found); // also keeps the search below from asking again
    const {player} = view;
    for (const card of player.cardsInHand) {
      const missing = what === 'energy' ? energyTaken(card) - player.production.energy :
        Math.max(0, ...card.requirements.map((need) => need.tag === what && need.max !== true ? (need.count ?? 1) - player.tags.count(what) : 0));
      if (missing > 0) {
        const net = (gain(view, card, Math.min(1, view.remaining)) - player.getCardCost(card)) / missing;
        if (net > found.worth) {
          found = {worth: net, count: missing};
        }
      }
    }
    view.missing.set(what, found);
  }
  return view.w.enable * found.worth * Math.min(count, found.count);
}

/** The best of the player's cards for a resource of this type. */
function bestHolder(s: Situation, type: CardResource | undefined, least = 0): number {
  let best = 0;
  for (const card of [...s.player.playedCards, s.card]) {
    if (card.resourceType !== undefined && (type === undefined || card.resourceType === type) && card.resourceCount >= least && (least === 0 || card !== s.card)) {
      best = Math.max(best, resourceWorth(s.view, card, s.p));
    }
  }
  return best;
}

function goalOfTr(view: View, steps: number): number {
  return steps * (view.step('Terraformer') + view.push('Benefactor'));
}

/** What these changes of production add to milestones and awards that ask for production. */
export function productionGoals(view: View, change: Partial<Units>): number {
  const {production} = view.player;
  const raised = UNITS.filter((unit) => (change[unit] ?? 0) > 0);
  const highest = Math.max(...UNITS.map((unit) => production[unit]));
  const higher = Math.max(0, ...raised.map((unit) => production[unit] + (change[unit] ?? 0) - highest));
  return raised.filter((unit) => production[unit] <= 0).length * view.step('Generalist') + higher * view.step('Specialist') +
    (change.energy ?? 0) * (view.step('Energizer') + view.push('Industrialist')) + (change.steel ?? 0) * view.push('Industrialist');
}

/** What the effects of a behavior are worth. */
export function effects(s: Situation, b: Behavior): number {
  const {view, player, p} = s;
  const w = view.w;
  let value = 0;
  if (b.or !== undefined) {
    value += Math.max(...b.or.behaviors.map((one) => effects(s, one)));
  }
  if (b.spend !== undefined) {
    for (const unit of UNITS) {
      const amount = b.spend[unit];
      if (amount) {
        const metal = unit === 'megacredits' && (b.spend.canUseTitanium && player.titanium > 0 || b.spend.canUseSteel && player.steel > 0);
        value -= amount * p.stock[unit] * (metal ? 0.9 : 1);
      }
    }
  }
  if (b.production !== undefined) {
    const change: Partial<Units> = {};
    for (const unit of UNITS) {
      const countable = b.production[unit];
      if (countable !== undefined) {
        const count = countOf(s, countable);
        change[unit] = count;
        value += count * p.production[unit] * (count < 0 && unit === 'energy' ? w.energyLoss : 1);
        if (unit === 'energy') {
          value += missingWorth(view, 'energy', count);
        } else if (unit === 'megacredits') {
          value += count * view.push('Banker');
        }
      }
    }
    value += productionGoals(view, change);
  }
  if (b.stock !== undefined) {
    for (const unit of UNITS) {
      const countable = b.stock[unit];
      if (countable !== undefined) {
        value += countOf(s, countable) * (p.stock[unit] + (unit === 'steel' || unit === 'titanium' ? 0.3 * view.push('Miner') : 0));
      }
    }
  }
  if (b.addResources !== undefined) {
    value += countOf(s, b.addResources) * resourceWorth(view, s.card, p);
  }
  if (b.addResourcesToAnyCard !== undefined) {
    for (const one of asArray<AddResource>(b.addResourcesToAnyCard)) {
      value += countOf(s, one.count) * bestHolder(s, one.type, one.min);
    }
  }
  if (b.removeResourcesFromAnyCard !== undefined) {
    const {type} = b.removeResourcesFromAnyCard;
    const targets = othersHave(player, (other) => other.playedCards.some((card) => card.resourceType === type && card.resourceCount > 0));
    // Without a target the player would have to take from themselves
    value += targets ? 0.5 * view.hurt * p.vp : -0.5 * p.vp;
  }
  if (b.decreaseAnyProduction !== undefined) {
    const {type, count} = b.decreaseAnyProduction;
    const hit = othersHave(player, (other) => other.production[type] >= count);
    value += count * p.production[type] * (hit ? view.hurt : -0.5);
  }
  if (b.removeAnyPlants !== undefined) {
    const most = Math.max(0, ...player.opponents.map((other) => other.plants));
    value += Math.min(b.removeAnyPlants, Math.max(most, p === view.prices() ? 0 : 2)) * p.stock.plants * view.hurt;
  }
  if (b.tr !== undefined) {
    const steps = countOf(s, b.tr);
    value += steps * p.tr + goalOfTr(view, steps);
  }
  if (b.global?.temperature !== undefined) {
    value += raise(view, p, 'temperature', b.global.temperature);
  }
  if (b.global?.oxygen !== undefined) {
    value += raise(view, p, 'oxygen', b.global.oxygen);
  }
  if (b.ocean !== undefined) {
    value += oceans(view, p, b.ocean.count ?? 1);
    if (b.ocean.on === 'land') {
      value -= 2;
    }
  }
  if (b.city !== undefined) {
    value += b.city.space !== undefined ? 1 + view.step('Mayor') : view.tile('city', view.remaining - p.n);
  }
  if (b.greenery !== undefined) {
    value += view.tile('greenery', view.remaining - p.n);
  }
  if (b.tile !== undefined) {
    const points = s.card.victoryPoints;
    const next = typeof points === 'object' && points !== null && points.nextToThis !== undefined;
    if (next && points.cities !== undefined) {
      value += view.bestSpot('cityNeighbour');
    } else if (next && points.oceans !== undefined) {
      value += view.bestSpot('oceanNeighbour') + view.step('Mayor');
    } else {
      value += b.tile.on === 'ocean' ? 1.5 : Math.max(0, 0.7 * view.bestSpot('other'));
    }
  }
  if (b.steelValue !== undefined) {
    value += player.steel * 0.8 + (player.production.steel + 0.3) * p.t;
  }
  if (b.titaniumValue !== undefined) {
    value += player.titanium * 0.8 + (player.production.titanium + 0.3) * p.t;
  }
  if (b.drawCard !== undefined) {
    if (typeof b.drawCard === 'number') {
      value += b.drawCard * p.card;
    } else {
      const seen = countOf(s, b.drawCard.count);
      const kept = b.drawCard.keep ?? seen;
      const each = b.drawCard.pay ? Math.max(0, 0.55 * (p.card + 1) - 0.4) : p.card;
      value += kept * each + (seen - kept) * w.keepBonus * p.card / w.card;
    }
  }
  if (b.greeneryDiscount !== undefined) {
    value += (player.production.plants + 1) * p.t * p.stock.plants / 7;
  }
  return value;
}

/** Steps of temperature or oxygen, with what the track gives on the way. */
export function raise(view: View, p: Prices, what: 'temperature' | 'oxygen', wanted: number): number {
  if (wanted < 0) {
    return 0;
  }
  const left = view.left[what];
  const steps = Math.min(wanted, left);
  let value = steps * p[what] + goalOfTr(view, steps);
  if (p === view.prices()) {
    if (what === 'temperature') {
      const from = view.game.getTemperature();
      const passes = (level: number) => from < level && from + 2 * steps >= level;
      value += (passes(-24) ? p.production.heat : 0) + (passes(-20) ? p.production.heat : 0) + (passes(0) ? p.ocean : 0);
    } else {
      const from = view.game.getOxygenLevel();
      value += from < 8 && from + steps >= 8 ? p.temperature : 0;
    }
  }
  return value;
}

export function oceans(view: View, p: Prices, wanted: number): number {
  const count = Math.min(wanted, view.left.oceans);
  const algae = hasPlayed(view.player, CardName.ARCTIC_ALGAE) ? 2 * p.stock.plants : 0;
  return count * (p.ocean + algae) + goalOfTr(view, count);
}

/** One use of a card's action, 0 if it isn't worth doing. */
export function useWorth(view: View, card: ICard, p: Prices): number {
  const s = {view, player: view.player, card, p};
  const special = lineOf(USES, card);
  if (special !== undefined) {
    return special(s);
  }
  const action = card.actionBehavior;
  if (action === undefined) {
    return 0;
  }
  if (action.or !== undefined) {
    return Math.max(0, ...action.or.behaviors.map((branch) => branch.spend?.resourcesHere ? 0 : effects(s, branch)));
  }
  return Math.max(0, effects(s, action));
}

/** In what part of the generations the player will have what the action takes. Money is there, but it has other uses. */
function fed(s: Situation): number {
  const action = s.card.actionBehavior;
  const {production} = s.player;
  const own = s.card.behavior?.production;
  let share = 1;
  for (const branch of action?.or === undefined ? [action] : []) {
    for (const unit of UNITS) {
      const need = branch?.spend?.[unit] ?? 0;
      if (need > 0 && unit !== 'megacredits') {
        const declared = own?.[unit];
        const made = production[unit] + (unit === 'heat' ? production.energy : 0) + (typeof declared === 'number' ? declared : 0);
        share = Math.min(share, (made + (unit === 'energy' ? 0.2 : 0.1) * s.p.n + 0.2) / need);
      } else if (need > 3) {
        share = Math.min(share, 0.6);
      }
    }
    const loss = branch?.production?.energy;
    if (typeof loss === 'number' && loss < 0) {
      share = Math.min(share, (production.energy + 0.25 * s.p.n) / (s.p.n + 1));
    }
  }
  if (printedName(s.card) === CardName.ELECTRO_CATAPULT) {
    share = Math.min(1, 0.3 + 0.5 * production.steel + 0.3 * production.plants);
  }
  return Math.max(0, Math.min(1, share));
}

/** An action every generation from the play on. Its later uses are priced as they are worth then. */
function actionWorth(s: Situation): number {
  const {view, card, p} = s;
  const delay = view.remaining - p.n;
  const once = useWorth(view, card, p);
  const middle = useWorth(view, card, view.prices(delay + p.n / 2));
  const last = useWorth(view, card, view.prices(delay + p.n));
  if (once + middle + last <= 0) {
    return 0;
  }
  const {discount} = view.w;
  const mean = (once + 4 * middle * Math.pow(discount, p.n / 2) + last * Math.pow(discount, p.n)) / 6;
  const points = typeof card.victoryPoints === 'object' && card.victoryPoints?.resourcesHere !== undefined;
  return (once + p.n * mean) * (points ? view.w.animalUse : view.w.actionUse) * fed(s);
}

type Special = (s: Situation) => number;
const drain = (unit: Unit, count: number, steal: boolean): Special => ({view, player, p}) => {
  const hit = othersHave(player, (other) => other.production[unit] >= (unit === 'megacredits' ? count - 5 : count));
  return hit ? count * p.production[unit] * (view.hurt + (steal ? 1 : 0)) : 0;
};
const whenPlayed = (tag: Tag, each: (s: Situation) => number): Special => (s) => pace(s.player, tag) * s.p.t * each(s);

/** Uses of actions written as code. */
const USES: Partial<Record<CardName, Special>> = {
  [CardName.SEARCH_FOR_LIFE]: ({card, p}) => card.resourceCount > 0 ? 0 : 0.085 * 3 * p.vp - p.stock.megacredits,
  [CardName.EXTREME_COLD_FUNGUS]: (s) => Math.max(s.p.stock.plants, 2 * bestHolder(s, CardResource.MICROBE)),
  [CardName.POWER_INFRASTRUCTURE]: ({player, p, view}) => (p === view.prices() ? player.energy : player.production.energy + 0.5) * Math.max(0, p.stock.megacredits - p.stock.energy),
  [CardName.POWER_INFRASTRUCTURE_REBALANCED]: ({player, p, view}) => {
    const energy = p === view.prices() ? player.energy : player.production.energy + 0.5;
    return energy > 0 ? energy * Math.max(0, p.stock.megacredits - p.stock.energy) + 2 * p.stock.megacredits : 0;
  },
  [CardName.UNITED_NATIONS_MARS_INITIATIVE]: ({p}) => p.tr - 3 * p.stock.megacredits,
  [CardName.FACTORUM]: ({player, p}) => Math.max(player.energy === 0 ? p.production.energy : 0, p.card - 3 * p.stock.megacredits),
  [CardName.UTOPIA_INVEST]: ({player, p}) => Math.max(0, ...UNITS
    .filter((unit) => player.production[unit] > PRODUCTION_MINIMUMS[unit])
    .map((unit) => 4 * p.stock[unit] - p.production[unit])),
};

/** Effects written as code. They come on top of what the card declares. */
const SPECIAL: Partial<Record<CardName, Special>> = {
  [CardName.ADAPTATION_TECHNOLOGY]: ({p}) => 0.5 * p.t,
  [CardName.SPECIAL_DESIGN]: () => 1,
  [CardName.ARCTIC_ALGAE]: ({view, p}) => 2 * p.stock.plants * view.left.oceans * 0.85 * Math.min(1, p.n / 2),
  [CardName.DECOMPOSERS]: (s) => (1 + (pace(s.player, Tag.PLANT) + pace(s.player, Tag.MICROBE) + pace(s.player, Tag.ANIMAL)) * s.p.n) * resourceWorth(s.view, s.card, s.p),
  [CardName.ECOLOGICAL_ZONE]: (s) => (2 + (pace(s.player, Tag.PLANT) + pace(s.player, Tag.ANIMAL)) * s.p.n) * resourceWorth(s.view, s.card, s.p),
  [CardName.HERBIVORES]: (s) => 0.6 * s.p.n * resourceWorth(s.view, s.card, s.p),
  [CardName.PETS]: (s) => s.view.citiesPerGeneration * s.p.n * resourceWorth(s.view, s.card, s.p),
  [CardName.FLOODING]: (s) => oceans(s.view, s.p, 1) + 4 * s.view.hurt * s.p.stock.megacredits,
  [CardName.IMMIGRANT_CITY]: (s) => s.view.tile('city', s.view.remaining - s.p.n) - s.p.production.energy * s.view.w.energyLoss - 2 * s.p.production.megacredits +
    (1 + s.view.citiesPerGeneration * s.p.n * 0.5) * s.p.production.megacredits,
  [CardName.ROVER_CONSTRUCTION]: ({view, p}) => 2 * view.citiesPerGeneration * p.t,
  [CardName.IMPORTED_HYDROGEN]: (s) => Math.max(3 * s.p.stock.plants, 3 * bestHolder(s, CardResource.MICROBE), 2 * bestHolder(s, CardResource.ANIMAL)),
  [CardName.LARGE_CONVOY]: (s) => Math.max(5 * s.p.stock.plants, 4 * bestHolder(s, CardResource.ANIMAL)),
  [CardName.LOCAL_HEAT_TRAPPING]: (s) => Math.max(4 * s.p.stock.plants, 2 * bestHolder(s, CardResource.ANIMAL)) - 5 * s.p.stock.heat,
  [CardName.INSULATION]: ({player, p}) => player.production.heat * Math.max(0, p.production.megacredits - p.production.heat),
  [CardName.MINING_RIGHTS]: ({p}) => p.production.steel + 0.4 * (p.production.titanium - p.production.steel) + 3,
  [CardName.MINING_AREA]: ({p}) => p.production.steel + 0.3 * (p.production.titanium - p.production.steel) + 3,
  [CardName.MOSS]: ({p}) => -p.stock.plants,
  [CardName.NITROPHILIC_MOSS]: ({p}) => -2 * p.stock.plants,
  [CardName.NITROGEN_RICH_ASTEROID]: ({player, p, view}) => (player.tags.count(Tag.PLANT) + (view.remaining - p.n) * 0.4 >= 3 ? 4 : 1) * p.production.plants,
  [CardName.NOCTIS_CITY]: ({view, p}) => view.tile('city', view.remaining - p.n) - p.production.energy * view.w.energyLoss,
  [CardName.URBANIZED_AREA]: ({view, p}) => view.tile('city', view.remaining - p.n) - p.production.energy * view.w.energyLoss,
  [CardName.OPTIMAL_AEROBRAKING]: ({p}) => SPACE_EVENTS * p.t * (3 + 3 * p.stock.heat),
  [CardName.OPTIMAL_AEROBRAKING_REBALANCED]: ({p}) => SPACE_EVENTS * p.t * (2 + 3 * p.stock.heat),
  [CardName.MEDIA_GROUP]: ({p}) => EVENTS * p.t * 3,
  [CardName.MEDIA_GROUP_REBALANCED]: ({p}) => EVENTS * p.t * 2,
  [CardName.VIRAL_ENHANCERS]: (s) => (1 + (pace(s.player, Tag.PLANT) + pace(s.player, Tag.MICROBE) + pace(s.player, Tag.ANIMAL)) * s.p.t) * s.p.stock.plants,
  [CardName.MARS_UNIVERSITY]: whenPlayed(Tag.SCIENCE, ({p}) => 0.45 * p.card),
  [CardName.OLYMPUS_CONFERENCE]: whenPlayed(Tag.SCIENCE, ({p}) => 0.5 * p.card),
  [CardName.STANDARD_TECHNOLOGY]: ({p}) => 0.25 * 3 * p.t,
  [CardName.ASTEROID_MINING_CONSORTIUM]: drain('titanium', 1, true),
  [CardName.GREAT_ESCARPMENT_CONSORTIUM]: drain('steel', 1, true),
  [CardName.ENERGY_TAPPING]: drain('energy', 1, true),
  [CardName.POWER_SUPPLY_CONSORTIUM]: drain('energy', 1, true),
  [CardName.HACKERS]: drain('megacredits', 2, false),
  [CardName.HIRED_RAIDERS]: ({view, player, p}) => 3 * p.stock.megacredits * (1 + view.hurt) + (othersHave(player, (other) => other.steel > 1) ? 0.5 : 0),
  [CardName.SABOTAGE]: ({view, p}) => 7 * view.hurt * p.stock.megacredits,
  [CardName.VIRUS]: ({view, player, p}) => view.hurt * Math.max(0, ...player.opponents.map((other) => Math.min(5, other.plants))) * p.stock.plants,
  [CardName.INDENTURED_WORKERS]: ({view, player, p}) => p === view.prices() && !player.cardsInHand.some((card) => card.cost >= 8) ? 0 : 8 * p.stock.megacredits,
  [CardName.INDUSTRIAL_CENTER]: ({view}) => Math.max(0, view.bestSpot('other')),
  [CardName.LAND_CLAIM]: ({p}) => 0.4 * p.vp,
  [CardName.PROTECTED_HABITATS]: ({player, p}) => 0.35 * p.t * Math.min(3, 0.5 + 0.5 * player.production.plants),
  [CardName.TERRAFORMING_GANYMEDE]: ({player, p}) => (player.tags.count(Tag.JOVIAN) + 1) * p.tr,
  [CardName.ROBOTIC_WORKFORCE]: (s) => {
    let best = s.p === s.view.prices() ? 0 : 1.5 * s.p.production.megacredits;
    for (const card of s.player.playedCards) {
      if (card.tags.includes(Tag.BUILDING) && card.behavior?.production !== undefined) {
        best = Math.max(best, effects({...s, card}, {production: card.behavior.production}));
      }
    }
    return best;
  },
  // Corporations
  [CardName.CREDICOR]: ({p}) => 4 * BIG_CARDS * p.t,
  [CardName.ECOLINE]: ({p}) => 2 * p.t * p.stock.plants / 7,
  [CardName.HELION]: ({p}) => 0.6 * p.t,
  [CardName.INTERPLANETARY_CINEMATICS]: ({p}) => 2 * EVENTS * p.t,
  [CardName.INVENTRIX]: ({p}) => 0.4 * p.t,
  [CardName.MINING_GUILD]: ({p}) => 0.25 * p.n * p.production.steel * 0.5,
  [CardName.THARSIS_REPUBLIC]: ({view, p}) => 0.12 * p.n * 3 + view.citiesPerGeneration * p.n * 0.5 * p.production.megacredits,
  [CardName.SATURN_SYSTEMS]: ({p}) => (1 + 0.4 * p.n * 0.5) * p.production.megacredits,
  // Tournament corporations. Those above that have a tournament copy with the same effect stand for both.
  [CardName.INVENTRIX_TOURNAMENT]: ({p}) => 3 * p.card + 0.4 * p.t,
  [CardName.TERACTOR_TOURNAMENT]: () => 0,
  [CardName.PHOBOLOG_TOURNAMENT]: ({p}) => 10 * p.stock.megacredits, // its own titanium is worth more too
  [CardName.SAGITTA_FRONTIER_SERVICES_TOURNAMENT]: ({p}) => p.card + PLAYS * (0.08 * 4 + 0.5) * p.t,
  [CardName.NIRGAL_ENTERPRISES_TOURNAMENT]: ({p}) => 2 * 8 * p.stock.megacredits,
  [CardName.RECYCLON_TOURNAMENT]: ({player, p}) => (1 + pace(player, Tag.BUILDING) * p.n * 0.5) / 3 * p.production.plants,
  [CardName.MANUTECH_TOURNAMENT]: ({p}) => p.stock.steel + p.stock.plants + 2 * p.t,
  [CardName.PALLADIN_SHIPPING_TOURNAMENT]: ({p}) => SPACE_EVENTS * p.n * p.stock.titanium,
  [CardName.ECOTEC_TOURNAMENT]: ({player, p}) => (2 + (pace(player, Tag.PLANT) + pace(player, Tag.MICROBE) + pace(player, Tag.ANIMAL)) * p.n) * p.stock.plants,
  [CardName.UNITED_NATIONS_MARS_INITIATIVE_TOURNAMENT]: ({view, p}) => oceans(view, p, 1) + view.tile('city', 0) + view.tile('greenery', 0) - 3 * p.card,
};

/** What Manutech gains with the production that a card declares. */
function gainedWithProduction(card: ICard, p: Prices): number {
  return UNITS.reduce((sum, unit) => {
    const change = card.behavior?.production?.[unit];
    return typeof change === 'number' && change > 0 ? sum + change * p.stock[unit] : sum;
  }, 0);
}

/** What cards in play pay when this card is played. */
function triggers({view, player, card, p}: Situation): number {
  let value = 0;
  const count = (tag: Tag) => card.tags.filter((own) => own === tag).length;
  const life = count(Tag.PLANT) + count(Tag.MICROBE) + count(Tag.ANIMAL);
  const event = card.type === CardType.EVENT;
  const tags = card.tags.length + (event ? 1 : 0);
  for (const own of player.playedCards) {
    switch (printedName(own)) {
    case CardName.OLYMPUS_CONFERENCE: value += count(Tag.SCIENCE) * 0.5 * p.card; break;
    case CardName.MARS_UNIVERSITY: value += count(Tag.SCIENCE) * 0.45 * p.card; break;
    case CardName.VIRAL_ENHANCERS: value += life * p.stock.plants; break;
    case CardName.DECOMPOSERS: value += life * resourceWorth(view, own, p); break;
    case CardName.ECOLOGICAL_ZONE: value += (count(Tag.PLANT) + count(Tag.ANIMAL)) * resourceWorth(view, own, p); break;
    case CardName.MEDIA_GROUP: value += event ? own.name === CardName.MEDIA_GROUP_REBALANCED ? 2 : 3 : 0; break;
    case CardName.OPTIMAL_AEROBRAKING: value += event && count(Tag.SPACE) > 0 ? (own.name === CardName.OPTIMAL_AEROBRAKING_REBALANCED ? 2 : 3) + 3 * p.stock.heat : 0; break;
    case CardName.INTERPLANETARY_CINEMATICS: value += event ? 2 : 0; break;
    case CardName.CREDICOR: value += (card.cost ?? 0) >= 20 ? 4 : 0; break;
    case CardName.SATURN_SYSTEMS: value += count(Tag.JOVIAN) * p.production.megacredits; break;
    case CardName.SAGITTA_FRONTIER_SERVICES: value += tags === 0 ? 4 : tags === 1 ? 1 : 0; break;
    case CardName.RECYCLON: value += count(Tag.BUILDING) * p.production.plants / 3; break;
    case CardName.PALLADIN_SHIPPING: value += event && count(Tag.SPACE) > 0 ? p.stock.titanium : 0; break;
    case CardName.ECOTEC: value += life * p.stock.plants; break;
    case CardName.MANUTECH: value += gainedWithProduction(card, p); break;
    }
    // Cards in play that count tags at the end
    const points = own.victoryPoints;
    if (typeof points === 'object' && points !== null && points.tag !== undefined && !Array.isArray(points.tag)) {
      value += count(points.tag) * (points.each ?? 1) / (points.per ?? 1) * p.vp;
    }
  }
  return value;
}

function tagWorth({view, card, p}: Situation): number {
  if (card.type === CardType.EVENT) {
    return 0;
  }
  const {w} = view;
  let value = 0;
  for (const tag of card.tags) {
    switch (tag) {
    case Tag.SCIENCE: value += w.tagScience; break;
    case Tag.JOVIAN: value += w.tagJovian; break;
    case Tag.EARTH: value += w.tagEarth; break;
    case Tag.PLANT: case Tag.MICROBE: value += w.tagPlant; break;
    case Tag.POWER: value += w.tagPower; break;
    case Tag.BUILDING: value += view.step('Builder'); break;
    default: value += w.tagOther;
    }
  }
  value *= Math.min(1, p.n / 6);
  for (const tag of new Set(card.tags)) {
    const count = card.tags.filter((other) => other === tag).length;
    value += missingWorth(view, tag, count) + (tag === Tag.SCIENCE ? count * view.push('Scientist') : 0);
  }
  return value;
}

type Asks = Partial<Record<MilestoneName | AwardName, (card: ICard, player: IPlayer) => number>>;
const tagsOf = (card: ICard, ...tags: Array<Tag>) => card.type === CardType.EVENT ? 0 : card.tags.filter((tag) => tags.includes(tag)).length;

/** How many steps a played card is to the milestones that count cards or tags. The others are in `View.step`'s callers. */
const MILESTONE_CARDS: Asks = {
  'Ecologist': (card) => tagsOf(card, Tag.PLANT, Tag.MICROBE, Tag.ANIMAL),
  'Rim Settler': (card) => tagsOf(card, Tag.JOVIAN),
  'Diversifier': (card, player) => card.type === CardType.EVENT ? 0 : [...new Set(card.tags)].filter((tag) => player.tags.count(tag, 'raw') === 0).length,
  'Tactician': (card) => card.type !== CardType.EVENT && card.requirements.length > 0 ? 1 : 0,
  'Tycoon': (card) => card.type === CardType.ACTIVE || card.type === CardType.AUTOMATED ? 1 : 0,
  'Legend': (card) => card.type === CardType.EVENT ? 1 : 0,
};
/** The same for awards. */
const AWARD_CARDS: Asks = {
  'Contractor': (card) => tagsOf(card, Tag.BUILDING),
  'Space Baron': (card) => tagsOf(card, Tag.SPACE),
  'Magnate': (card) => card.type === CardType.AUTOMATED ? 1 : 0,
  'Celebrity': (card) => card.type !== CardType.EVENT && (card.cost ?? 0) >= 20 ? 1 : 0,
};

/** What playing the card adds to milestones and awards that count cards or tags. */
function cardGoals({view, player, card}: Situation): number {
  let value = 0;
  for (const {name} of player.game.milestones) {
    value += view.step(name) * (MILESTONE_CARDS[name]?.(card, player) ?? 0);
  }
  for (const {award} of player.game.fundedAwards) {
    value += view.push(award.name) * (AWARD_CARDS[award.name]?.(card, player) ?? 0);
  }
  return value;
}

/** Points printed on the card, or counted at the end from what will probably be there then. */
function points({view, player, card, p}: Situation): number {
  const vp = card.victoryPoints;
  if (typeof vp === 'number') {
    return vp * p.vp;
  }
  if (typeof vp !== 'object' || vp === null || vp.resourcesHere !== undefined || vp.nextToThis !== undefined) {
    return 0; // counted with the resources, with the place, or in USES
  }
  let count = new Counter(player, card).count({...vp, per: 1, each: 1}, 'vps');
  if (vp.cities !== undefined) {
    count += view.citiesPerGeneration * p.n;
  }
  if (vp.tag !== undefined) {
    count += JOVIAN_PER_GENERATION * p.n + 0.4 * player.cardsInHand.filter((other) => other !== card && other.tags.includes(vp.tag as Tag)).length;
  }
  return Math.max(0, count - (vp.per === undefined || vp.per === 1 ? 0 : (vp.per - 1) / 2)) * (vp.each ?? 1) / (vp.per ?? 1) * p.vp;
}

/** What the card brings if it is played `delay` generations from now, in M€ of that time, before its price. */
export function gain(view: View, card: ICard, delay = 0, tasted = true): number {
  const s: Situation = {view, player: view.player, card, p: view.prices(delay)};
  // Printed corporations have a learned number of their own, which holds their action
  let value = points(s) + (card.type === CardType.CORPORATION && !isTournament(card) ? 0 : actionWorth(s)) + triggers(s) + tagWorth(s) + cardGoals(s);
  if (card.behavior !== undefined) {
    value += effects(s, card.behavior);
  }
  value += lineOf(SPECIAL, card)?.(s) ?? 0;
  for (const discount of card.cardDiscount === undefined ? [] : asArray(card.cardDiscount)) {
    const plays = discount.tag === undefined ? PLAYS : pace(view.player, discount.tag);
    value += discount.amount * plays * s.p.t * 0.95;
  }
  return tasted ? value + tasteOf(view, card, s.p.n) : value;
}

/** The learned part: M€ that the card is better than its effects say, for an early and for a late play. */
function tasteOf(view: View, card: ICard, n: number): number {
  const taste = view.mind.taste[printedName(card)];
  if (taste === undefined) {
    return 0;
  }
  const early = Math.min(1, n / 10);
  return view.w.taste * (early * taste[0] + (1 - early) * taste[1]);
}

/** Generations until the card can be played, and the chance that it still is. Infinity if never. */
export function wait(view: View, card: IProjectCard): {delay: number, chance: number} {
  let delay = 0;
  let chance = 1;
  const {player, w} = view;
  for (const need of card.requirements) {
    const found = waitFor(view, card, need);
    delay = Math.max(delay, found.delay);
    chance *= found.chance;
  }
  const production = card.behavior?.production;
  if (production !== undefined) {
    for (const unit of UNITS) {
      const change = production[unit];
      if (typeof change === 'number' && change < 0 && unit !== 'energy') {
        const missing = -change - player.production[unit] - (unit === 'megacredits' ? 5 : 0);
        if (missing > 0) {
          delay = Math.max(delay, 0.8 * missing + 0.4);
          chance *= Math.pow(0.9, missing);
        }
      }
    }
  }
  const energy = energyTaken(card) - player.production.energy;
  if (energy > 0) {
    delay = Math.max(delay, 0.6 * energy + 0.4);
    chance *= Math.pow(0.9, energy);
  }
  return {delay, chance: chance * Math.pow(w.waitTrust, delay)};
}

function waitFor(view: View, card: IProjectCard, need: CardRequirementDescriptor): {delay: number, chance: number} {
  const {player, game, w} = view;
  const met = CardRequirements.compile([need]).satisfies(player, card);
  const time = view.remaining + 0.7;
  if (need.max === true) {
    return met ? {delay: 0, chance: 1} : {delay: Infinity, chance: 0};
  }
  if (met) {
    return {delay: 0, chance: 1};
  }
  const count = need.count ?? 1;
  const until = (steps: number, left: number) => {
    const share = steps / Math.max(1, left);
    return {delay: time * Math.pow(Math.min(1, share), w.paceCurve), chance: 1};
  };
  if (need.oxygen !== undefined) {
    return until(need.oxygen - game.getOxygenLevel(), view.left.oxygen);
  }
  if (need.temperature !== undefined) {
    return until((need.temperature - game.getTemperature()) / 2, view.left.temperature);
  }
  if (need.oceans !== undefined) {
    return until(need.oceans - 9 + view.left.oceans, view.left.oceans);
  }
  if (need.tag !== undefined) {
    const missing = count - player.tags.count(need.tag);
    const inHand = player.cardsInHand.filter((other) => other !== card && other.type !== CardType.EVENT && other.tags.includes(need.tag as Tag)).length;
    const far = Math.max(0, missing - 0.7 * inHand);
    return {delay: 0.5 + w.tagWait * far, chance: Math.pow(w.tagTrust, missing)};
  }
  return {delay: 1.5, chance: 0.7};
}

/**
 * What having the card is worth in M€ now without the learned part, and how much of the learned part counts.
 * It is played as soon as it can be, or a generation later if that is better. `weight` is 0 if it can't be played any more.
 */
export function prospect(view: View, card: IProjectCard): {value: number, weight: number, n: number} {
  const {w, player} = view;
  const {delay, chance} = wait(view, card);
  if (delay > view.remaining + 0.3 || chance <= 0) {
    return {value: 0, weight: 0, n: 0};
  }
  let cost = player.getCardCost(card);
  const metal = card.tags.includes(Tag.BUILDING) ? player.steel + 2 * player.production.steel : card.tags.includes(Tag.SPACE) ? 1.5 * (player.titanium + 2 * player.production.titanium) : 0;
  cost -= w.metalFit * Math.min(cost, 2 * metal);
  const at = (when: number, trust: number) => {
    const weight = trust * chance * Math.pow(w.discount, when);
    return {value: weight * (gain(view, card, when, false) - w.dearBuy * cost * (when === 0 ? view.money : 1)), weight, n: view.prices(when).n};
  };
  const first = at(delay, 1);
  if (delay + 1 <= view.remaining) {
    const second = at(delay + 1, 0.95);
    return second.value > first.value && second.value > 0 ? second : first;
  }
  return first;
}

/** What having the card is worth, in M€ now. Never below 0: it doesn't have to be played. */
export function potential(view: View, card: IProjectCard): number {
  const {value, weight, n} = prospect(view, card);
  return weight === 0 ? 0 : Math.max(0, value + weight * tasteOf(view, card, n));
}
