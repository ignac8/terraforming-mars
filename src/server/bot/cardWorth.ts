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
import {MAX_OCEAN_TILES, PRODUCTION_MINIMUMS} from '@/common/constants';
import {printedCardName} from '@/common/cards/CardRebalance';
import {Units} from '@/common/Units';
import {asArray, sum} from '@/common/utils/utils';
import {CardRequirements} from '@/server/cards/requirements/CardRequirements';
import {coming, flow, paying, Play, until} from './pace';
import {Prices, Unit, View} from './View';

const UNITS: ReadonlyArray<Unit> = Units.keys;

type Situation = {view: View, player: IPlayer, card: ICard, p: Prices};

const TOURNAMENT_SUFFIX = ':tournament';

export function isTournament(card: ICard): boolean {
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

/** How many of `countable` there will be when the card is played. More of them come until then. */
function countOf(s: Situation, countable: Countable): number {
  if (typeof countable === 'number') {
    return countable;
  }
  const {view, player, card, p} = s;
  const now = new Counter(player, card).count(countable);
  const {remaining} = view;
  if (p.n >= remaining) {
    return now;
  }
  const others = player.opponents.length;
  let more = 0;
  if (countable.tag !== undefined && !Array.isArray(countable.tag)) {
    more = countable.others ? others * coming(view, countable.tag, remaining, p.n) : paying(view, countable.tag, remaining, p.n) * (countable.all ? others + 1 : 1);
  } else if (countable.cities !== undefined) {
    more = coming(view, Tag.CITY, remaining, p.n) * (countable.all === false ? 1 : others + 1);
  } else if (countable.greeneries !== undefined) {
    more = coming(view, 'greenery', remaining, p.n) * (countable.all === false ? 1 : others + 1);
  } else if (countable.eventsPlayed !== undefined) {
    more = coming(view, Tag.EVENT, remaining, p.n) * (countable.all === true ? others + 1 : 1);
  }
  return now + more * (countable.each ?? 1) / (countable.per ?? 1);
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
  return value;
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

/** What the actions in `needs`, best first, bring in a generation with `made` steps of energy production. */
function fedBy(needs: ReadonlyArray<{need: number, worth: number}>, made: number): number {
  let left = Math.max(0, made);
  let sum = 0;
  for (const {need, worth} of needs) {
    // Too little is a part of the way, but no use yet
    sum += left >= need ? worth : 0.5 * worth * left / need;
    left = Math.max(0, left - need);
  }
  return sum;
}

/** What `count` more or less energy production changes for the actions of cards in play. */
export function hungryWorth(view: View, p: Prices, count: number): number {
  const {player, w} = view;
  const needs: Array<{need: number, worth: number}> = [];
  for (const card of player.playedCards) {
    const need = card.actionBehavior?.spend?.energy;
    if (need) {
      const worth = useWorth(view, card, view.prices(view.remaining - p.n / 2)) * (drawsCards(card) ? w.drawUse : w.actionUse);
      if (worth > 0) {
        needs.push({need, worth});
      }
    }
  }
  if (needs.length === 0) {
    return 0;
  }
  needs.sort((a, b) => b.worth / b.need - a.worth / a.need);
  const made = player.production.energy;
  return w.hungry * (fedBy(needs, made + count) - fedBy(needs, made)) * p.t / w.prodMc;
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

/** The resources that Manutech gets with `count` steps of production. */
export function gainedToo(view: View, p: Prices, unit: Unit, count: number): number {
  return count > 0 && view.player.playedCards.has(CardName.MANUTECH_TOURNAMENT) ? count * p.stock[unit] : 0;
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
    for (const unit of UNITS) {
      const countable = b.production[unit];
      if (countable !== undefined) {
        const count = countOf(s, countable);
        value += count * p.production[unit] * (count < 0 && unit === 'energy' ? w.energyLoss : 1) + gainedToo(view, p, unit, count);
        if (count !== 0) {
          value += view.goals.production(unit, Math.round(count));
        }
        if (unit === 'energy') {
          value += missingWorth(view, 'energy', count) + hungryWorth(view, p, count);
        }
      }
    }
  }
  if (b.stock !== undefined) {
    for (const unit of UNITS) {
      const countable = b.stock[unit];
      if (countable !== undefined) {
        value += countOf(s, countable) * p.stock[unit] * (unit === 'megacredits' ? w.cash : w.goods);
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
    // Later there will be somebody
    const hit = p.n < view.remaining || othersHave(player, (other) => other.production[type] >= count);
    value += count * p.production[type] * (hit ? view.hurt : -0.5);
  }
  if (b.removeAnyPlants !== undefined) {
    const most = Math.max(0, ...player.opponents.map((other) => other.plants));
    value += Math.min(b.removeAnyPlants, Math.max(most, p === view.prices() ? 0 : 2)) * p.stock.plants * view.hurt;
  }
  if (b.tr !== undefined) {
    const steps = countOf(s, b.tr);
    value += steps * p.tr + view.goals.rating(Math.round(steps));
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
    value += b.city.space !== undefined ? 1 : view.tile('city', view.remaining - p.n);
  }
  if (b.greenery !== undefined) {
    value += view.tile('greenery', view.remaining - p.n);
  }
  if (b.tile !== undefined) {
    value += w.ownTile;
    const points = s.card.victoryPoints;
    const next = typeof points === 'object' && points !== null && points.nextToThis !== undefined;
    if (next && points.cities !== undefined) {
      value += view.bestSpot('cityNeighbour');
    } else if (next && points.oceans !== undefined) {
      value += view.bestSpot('oceanNeighbour');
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

/** How many of `wanted` steps will still be open if about `left` are expected to be. Others may be faster or slower. */
function stillOpen(wanted: number, left: number): number {
  let sum = 0;
  let chance = Math.exp(-left);
  let none = chance; // that at most i are left
  for (let i = 1; i <= wanted; i++) {
    sum += 1 - none;
    chance *= left / i;
    none += chance;
  }
  return sum;
}

/** Steps of temperature or oxygen, with what the track gives on the way. */
export function raise(view: View, p: Prices, what: 'temperature' | 'oxygen', wanted: number): number {
  if (wanted < 0) {
    return 0;
  }
  const left = view.left[what];
  const now = p === view.prices();
  const steps = now ? Math.min(wanted, left) : stillOpen(wanted, view.leftLater(what, view.remaining - p.n));
  let value = steps * p.tr + view.goals.rating(Math.round(steps));
  if (now) {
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
  const count = p === view.prices() ? Math.min(wanted, view.left.oceans) : stillOpen(wanted, view.leftLater('oceans', view.remaining - p.n));
  const algae = hasPlayed(view.player, CardName.ARCTIC_ALGAE) ? 2 * p.stock.plants : 0;
  return count * (p.tr + view.w.oceanSpot + algae) + view.goals.rating(Math.round(count));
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
        // Energy doesn't pile up: no use before there is enough production, and that grows slowly
        share = Math.min(share, unit === 'energy' ? 1 - Math.max(0, need - made) / 0.35 / (s.p.n + 0.5) : (made + 0.05 * s.p.n + 0.1) / need);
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
    share = Math.min(1, 0.5 + 0.5 * production.steel + 0.5 * production.plants + 0.05 * s.p.n);
  }
  return Math.max(0, Math.min(1, share));
}

const drawsCards = (card: ICard): boolean => card.actionBehavior?.drawCard !== undefined;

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
  const mean = (once + 4 * middle * view.keep(p.n, p.n / 2) + last * view.keep(p.n, 0)) / 6;
  const points = typeof card.victoryPoints === 'object' && card.victoryPoints?.resourcesHere !== undefined && card.actionBehavior?.spend === undefined;
  return (once + p.n * mean) * (points ? view.w.animalUse : drawsCards(card) ? view.w.drawUse : view.w.actionUse) * fed(s);
}

/** Cards that take plants from others, with how many, as printed. */
const PLANT_ATTACKS: Partial<Record<CardName, number>> = {
  [CardName.ASTEROID]: 3, [CardName.BIG_ASTEROID]: 4, [CardName.COMET]: 3, [CardName.DEIMOS_DOWN]: 8, [CardName.GIANT_ICE_ASTEROID]: 6,
  [CardName.MINING_EXPEDITION]: 2, [CardName.VIRUS]: 5,
};
const HAND_PLAYED = 0.35; // of the cards in the hands of opponents, in a generation
const NEW_CARDS = 4; // that an opponent sees in a generation. About half of them are bought.

/** How likely it is that an opponent plays this card in a generation, as far as the player can know from the cards seen so far. */
function threat(view: View, name: CardName): number {
  const {player, game} = view;
  if (game.players.some((one) => hasPlayed(one, name)) || player.cardsInHand.some((card) => printedName(card) === name)) {
    return 0;
  }
  const hands = player.opponents.reduce((sum, other) => sum + other.cardsInHand.length, 0);
  return (HAND_PLAYED * hands + 0.5 * NEW_CARDS * player.opponents.length) / Math.max(20, hands + game.projectDeck.drawPile.length);
}

/** Plants that opponents will probably take from the player in a generation, if about `kept` lie around. */
function plantsLost(view: View, kept: number): number {
  let lost = 0;
  for (const [name, amount] of Object.entries(PLANT_ATTACKS)) {
    lost += threat(view, name as CardName) * Math.min(kept, amount);
  }
  // They take from the one who has most
  const rest = Math.max(0, ...view.player.opponents.map((other) => other.production.plants));
  return lost * (kept + 1) / (kept + rest + 2);
}

/** What protection from the attacks of others is worth. */
function protection({view, player, p}: Situation): number {
  let each = plantsLost(view, Math.min(7, 1.5 + player.production.plants)) * p.stock.plants;
  for (const [name, type] of [[CardName.PREDATORS, CardResource.ANIMAL], [CardName.ANTS, CardResource.MICROBE]] as const) {
    const own = Math.max(0, ...player.playedCards.filter((card) => card.resourceType === type).map((card) => resourceWorth(view, card, p)));
    const inPlay = othersHave(player, (other) => hasPlayed(other, name));
    each += own * (inPlay ? 0.6 : threat(view, name) * 0.3 * p.n);
  }
  return each * p.t;
}

type Special = (s: Situation) => number;
const drain = (unit: Unit, count: number, steal: boolean): Special => ({view, player, p}) => {
  const hit = othersHave(player, (other) => other.production[unit] >= (unit === 'megacredits' ? count - 5 : count));
  return hit ? count * p.production[unit] * (view.hurt + (steal ? 1 : 0)) : 0;
};
/** Cities that all players will build. */
const cities = ({view, player, p}: Situation): number => coming(view, Tag.CITY, p.n) * (1 + player.opponents.length);
const whenPlayed = (tag: Tag, each: (s: Situation) => number): Special => (s) => flow(s.view, tag, s.p.n) * each(s);
/** Plays of any of these tags that will come after this card. */
const plays = ({view, p}: Situation, ...tags: Array<Tag>): number => sum(tags.map((tag) => paying(view, tag, p.n)));
/** M€ that Media Group and Optimal Aerobraking pay. Their rebalanced copies pay less. */
const eventPay = (card: ICard): number => card.name === CardName.MEDIA_GROUP_REBALANCED || card.name === CardName.OPTIMAL_AEROBRAKING_REBALANCED ? 2 : 3;

/** Uses of actions written as code. */
const USES: Partial<Record<CardName, Special>> = {
  [CardName.SEARCH_FOR_LIFE]: ({card, p}) => card.resourceCount > 0 ? 0 : 0.085 * 3 * p.vp - p.stock.megacredits,
  [CardName.EXTREME_COLD_FUNGUS]: (s) => Math.max(s.p.stock.plants, 2 * bestHolder(s, CardResource.MICROBE)),
  [CardName.POWER_INFRASTRUCTURE]: ({player, p, view}) => (p === view.prices() ? player.energy : player.production.energy + 0.5) * Math.max(0, p.stock.megacredits - p.stock.energy),
  [CardName.POWER_INFRASTRUCTURE_REBALANCED]: ({player, p, view}) => {
    const energy = p === view.prices() ? player.energy : player.production.energy + 0.5;
    const each = p.stock.megacredits - p.stock.energy;
    // If the energy is worth more itself, only one of it is spent for the 2 M€
    return Math.max(0, (each > 0 ? energy : Math.min(1, energy)) * each + Math.min(1, energy) * 2 * p.stock.megacredits);
  },
  [CardName.UNITED_NATIONS_MARS_INITIATIVE]: ({p}) => p.tr - 3 * p.stock.megacredits,
  // The first use brings energy, and then there is some in every generation
  [CardName.FACTORUM]: ({view, player, p}) => Math.max(player.energy === 0 && p === view.prices() ? p.production.energy : 0, p.card - 3 * p.stock.megacredits),
  [CardName.UTOPIA_INVEST]: ({player, p}) => Math.max(0, ...UNITS
    .filter((unit) => player.production[unit] > PRODUCTION_MINIMUMS[unit])
    .map((unit) => 4 * p.stock[unit] - p.production[unit])),
};

/** Effects written as code. They come on top of what the card declares. */
const SPECIAL: Partial<Record<CardName, Special>> = {
  [CardName.ADAPTATION_TECHNOLOGY]: ({p}) => 0.5 * p.t,
  [CardName.SPECIAL_DESIGN]: () => 1,
  [CardName.ARCTIC_ALGAE]: ({view, p}) => 2 * p.stock.plants * (p.n > 0 ? view.leftLater('oceans', view.remaining - p.n) : 0),
  [CardName.DECOMPOSERS]: (s) => (1 + plays(s, Tag.PLANT, Tag.MICROBE, Tag.ANIMAL)) * resourceWorth(s.view, s.card, s.p),
  [CardName.ECOLOGICAL_ZONE]: (s) => (2 + plays(s, Tag.PLANT, Tag.ANIMAL)) * resourceWorth(s.view, s.card, s.p),
  [CardName.HERBIVORES]: (s) => coming(s.view, 'greenery', s.p.n) * resourceWorth(s.view, s.card, s.p),
  [CardName.PETS]: (s) => (1 + cities(s)) * resourceWorth(s.view, s.card, s.p),
  [CardName.FLOODING]: (s) => oceans(s.view, s.p, 1) + 4 * s.view.hurt * s.p.stock.megacredits,
  [CardName.IMMIGRANT_CITY]: (s) => s.view.tile('city', s.view.remaining - s.p.n) - s.p.production.energy * s.view.w.energyLoss - 2 * s.p.production.megacredits +
    (1 + 0.5 * cities(s)) * s.p.production.megacredits,
  [CardName.ROVER_CONSTRUCTION]: ({view, player, p}) => 2 * flow(view, Tag.CITY, p.n) * (1 + player.opponents.length),
  [CardName.IMPORTED_HYDROGEN]: (s) => Math.max(3 * s.p.stock.plants, 3 * bestHolder(s, CardResource.MICROBE), 2 * bestHolder(s, CardResource.ANIMAL)),
  [CardName.LARGE_CONVOY]: (s) => Math.max(5 * s.p.stock.plants, 4 * bestHolder(s, CardResource.ANIMAL)),
  [CardName.LOCAL_HEAT_TRAPPING]: (s) => Math.max(4 * s.p.stock.plants, 2 * bestHolder(s, CardResource.ANIMAL)) - 5 * s.p.stock.heat,
  [CardName.INSULATION]: ({player, p}) => player.production.heat * Math.max(0, p.production.megacredits - p.production.heat),
  [CardName.MINING_RIGHTS]: ({view, p}) => p.production.steel + 0.4 * (p.production.titanium - p.production.steel) + 2 + view.w.ownTile,
  [CardName.MINING_AREA]: ({view, p}) => p.production.steel + 0.3 * (p.production.titanium - p.production.steel) + 2 + view.w.ownTile,
  [CardName.MOSS]: ({p}) => -p.stock.plants,
  [CardName.NITROPHILIC_MOSS]: ({p}) => -2 * p.stock.plants,
  [CardName.NITROGEN_RICH_ASTEROID]: ({player, p, view}) => (player.tags.count(Tag.PLANT) + paying(view, Tag.PLANT, view.remaining, p.n) >= 3 ? 4 : 1) * p.production.plants,
  [CardName.NOCTIS_CITY]: ({view, p}) => view.tile('city', view.remaining - p.n) - p.production.energy * view.w.energyLoss,
  [CardName.URBANIZED_AREA]: ({view, p}) => view.tile('city', view.remaining - p.n) - p.production.energy * view.w.energyLoss,
  [CardName.OPTIMAL_AEROBRAKING]: ({view, p, card}) => flow(view, 'spaceEvent', p.n) * (eventPay(card) + 3 * p.stock.heat),
  [CardName.MEDIA_GROUP]: ({view, p, card}) => flow(view, Tag.EVENT, p.n) * eventPay(card),
  [CardName.VIRAL_ENHANCERS]: (s) => (1 + plays(s, Tag.PLANT, Tag.MICROBE, Tag.ANIMAL)) * s.p.stock.plants,
  [CardName.MARS_UNIVERSITY]: whenPlayed(Tag.SCIENCE, ({p}) => 0.45 * p.card),
  [CardName.OLYMPUS_CONFERENCE]: whenPlayed(Tag.SCIENCE, ({p}) => 0.5 * p.card),
  [CardName.STANDARD_TECHNOLOGY]: ({view, p}) => 3 * flow(view, 'project', p.n),
  [CardName.ASTEROID_MINING_CONSORTIUM]: drain('titanium', 1, true),
  [CardName.GREAT_ESCARPMENT_CONSORTIUM]: drain('steel', 1, true),
  [CardName.ENERGY_TAPPING]: drain('energy', 1, true),
  [CardName.POWER_SUPPLY_CONSORTIUM]: drain('energy', 1, true),
  [CardName.HACKERS]: drain('megacredits', 2, false),
  [CardName.HIRED_RAIDERS]: ({view, player, p}) => 3 * p.stock.megacredits * (view.w.cash + view.hurt) + (othersHave(player, (other) => other.steel > 1) ? 0.5 : 0),
  [CardName.SABOTAGE]: ({view, p}) => 7 * view.hurt * p.stock.megacredits,
  [CardName.VIRUS]: ({view, player, p}) => view.hurt * Math.max(0, ...player.opponents.map((other) => Math.min(5, other.plants))) * p.stock.plants,
  [CardName.INDENTURED_WORKERS]: ({view, player, p}) => p === view.prices() && !player.cardsInHand.some((card) => card.cost >= 8) ? 0 : 8 * p.stock.megacredits * view.w.cash,
  [CardName.INDUSTRIAL_CENTER]: ({view}) => Math.max(0, view.bestSpot('other')),
  [CardName.LAND_CLAIM]: ({p}) => 0.4 * p.vp,
  [CardName.PROTECTED_HABITATS]: (s) => s.view.w.guard * protection(s),
  [CardName.TERRAFORMING_GANYMEDE]: ({view, player, p}) => (player.tags.count(Tag.JOVIAN) + 1 + paying(view, Tag.JOVIAN, view.remaining, p.n)) * p.tr,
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
  [CardName.CREDICOR]: ({view, p}) => 4 * flow(view, 'dear', p.n),
  [CardName.ECOLINE]: ({p}) => 2 * p.t * p.stock.plants / 7,
  [CardName.HELION]: ({p}) => 0.6 * p.t,
  [CardName.INTERPLANETARY_CINEMATICS]: ({view, p}) => 2 * flow(view, Tag.EVENT, p.n),
  [CardName.INVENTRIX]: ({p}) => 0.4 * p.t,
  [CardName.MINING_GUILD]: ({p}) => 0.25 * p.n * p.production.steel * 0.5,
  [CardName.THARSIS_REPUBLIC]: (s) => 3 * coming(s.view, Tag.CITY, s.p.n) + 0.5 * cities(s) * s.p.production.megacredits,
  [CardName.SATURN_SYSTEMS]: ({view, p}) => (1 + coming(view, Tag.JOVIAN, p.n)) * p.production.megacredits,
  // Tournament corporations. Those above that have a tournament copy with the same effect stand for both.
  [CardName.INVENTRIX_TOURNAMENT]: ({p}) => 3 * p.card + 0.4 * p.t,
  [CardName.TERACTOR_TOURNAMENT]: () => 0,
  [CardName.ECOLINE_TOURNAMENT]: () => 0, // it declares its greeneries for 7 plants
  [CardName.PHOBOLOG_TOURNAMENT]: ({p}) => 10 * p.stock.megacredits, // its own titanium is worth more too
  [CardName.SAGITTA_FRONTIER_SERVICES_TOURNAMENT]: ({view, p}) => p.card + (0.08 * 4 + 0.5) * flow(view, 'card', p.n),
  [CardName.NIRGAL_ENTERPRISES_TOURNAMENT]: ({p}) => 2 * 8 * p.stock.megacredits,
  [CardName.RECYCLON_TOURNAMENT]: (s) => (1 + 0.5 * plays(s, Tag.BUILDING)) / 3 * s.p.production.plants,
  [CardName.MANUTECH_TOURNAMENT]: ({p}) => p.stock.steel + p.stock.plants + 2 * p.t,
  [CardName.PALLADIN_SHIPPING_TOURNAMENT]: ({view, p}) => paying(view, 'spaceEvent', p.n) * p.stock.titanium,
  [CardName.ECOTEC_TOURNAMENT]: (s) => (2 + plays(s, Tag.PLANT, Tag.MICROBE, Tag.ANIMAL)) * s.p.stock.plants,
  [CardName.UNITED_NATIONS_MARS_INITIATIVE_TOURNAMENT]: ({view, p}) => oceans(view, p, 1) + view.tile('city', 0) + view.tile('greenery', 0),
};

/** What cards in play pay when this card is played. */
function triggers(s: Situation): number {
  const {view, player, card, p} = s;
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
    case CardName.MEDIA_GROUP: value += event ? eventPay(own) : 0; break;
    case CardName.OPTIMAL_AEROBRAKING: value += event && count(Tag.SPACE) > 0 ? eventPay(own) + 3 * p.stock.heat : 0; break;
    case CardName.INTERPLANETARY_CINEMATICS: value += event ? 2 : 0; break;
    case CardName.CREDICOR: value += (card.cost ?? 0) >= 20 ? 4 : 0; break;
    case CardName.SATURN_SYSTEMS: value += count(Tag.JOVIAN) * p.production.megacredits; break;
    case CardName.SAGITTA_FRONTIER_SERVICES: value += tags === 0 ? 4 : tags === 1 ? 1 : 0; break;
    case CardName.RECYCLON: value += count(Tag.BUILDING) * p.production.plants / 3; break;
    case CardName.PALLADIN_SHIPPING: value += event && count(Tag.SPACE) > 0 ? p.stock.titanium : 0; break;
    case CardName.ECOTEC: value += life > 0 ? life * Math.max(p.stock.plants, bestHolder(s, CardResource.MICROBE)) : 0; break;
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
    case Tag.PLANT: value += w.tagPlant; break;
    case Tag.MICROBE: value += w.tagMicrobe; break;
    case Tag.POWER: value += w.tagPower; break;
    case Tag.BUILDING: break;
    default: value += w.tagOther;
    }
  }
  value *= Math.min(1, p.n / 6);
  for (const tag of new Set(card.tags)) {
    const count = card.tags.filter((other) => other === tag).length;
    value += missingWorth(view, tag, count);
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
    count += coming(view, Tag.CITY, view.remaining) * (1 + player.opponents.length);
  }
  if (vp.tag !== undefined) {
    count += Array.isArray(vp.tag) ? 0 : paying(view, vp.tag, view.remaining);
    count += 0.4 * player.cardsInHand.filter((other) => other !== card && other.tags.includes(vp.tag as Tag)).length;
  }
  return Math.max(0, count - (vp.per === undefined || vp.per === 1 ? 0 : (vp.per - 1) / 2)) * (vp.each ?? 1) / (vp.per ?? 1) * p.vp;
}

/** What the card brings if it is played `delay` generations from now, in M€ of that time, before its price. */
export function gain(view: View, card: ICard, delay = 0, tasted = true): number {
  const s: Situation = {view, player: view.player, card, p: view.prices(delay)};
  // Printed corporations have a learned number of their own, which holds their action
  let value = points(s) + (card.type === CardType.CORPORATION && !isTournament(card) ? 0 : actionWorth(s)) + triggers(s) + tagWorth(s);
  if (card.behavior !== undefined) {
    value += effects(s, card.behavior);
  }
  value += lineOf(SPECIAL, card)?.(s) ?? 0;
  if (card.type !== CardType.CORPORATION) {
    value += view.goals.card(card);
  }
  for (const discount of card.cardDiscount === undefined ? [] : asArray(card.cardDiscount)) {
    value += discount.amount * flow(view, discount.tag ?? 'card', s.p.n) * 0.95;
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
  // A dear card has to wait for the money, and then nothing else can be played
  const income = player.terraformRating + player.production.megacredits;
  delay = Math.max(delay, w.saving * (player.getCardCost(card) / Math.max(10, income) - 0.8));
  return {delay, chance: chance * Math.pow(w.waitTrust, delay)};
}

function waitFor(view: View, card: IProjectCard, need: CardRequirementDescriptor): {delay: number, chance: number} {
  const {player, game, w} = view;
  const met = CardRequirements.compile([need]).satisfies(player, card);
  const time = view.remaining + 0.7;
  if (need.max === true) {
    const steps = need.oxygen !== undefined ? need.oxygen - game.getOxygenLevel() :
      need.temperature !== undefined ? (need.temperature - game.getTemperature()) / 2 :
        need.oceans !== undefined ? need.oceans - MAX_OCEAN_TILES + view.left.oceans : 9;
    // Close to the limit others may end it before there is money for the card
    return met ? {delay: 0, chance: 1 - w.closing / (Math.max(0, steps) + 1)} : {delay: Infinity, chance: 0};
  }
  if (met) {
    return {delay: 0, chance: 1};
  }
  const count = need.count ?? 1;
  // Only for this corporation: the learned numbers of the printed cards that do the same already hold it
  const nearer = player.playedCards.has(CardName.INVENTRIX_TOURNAMENT) ? 2 : 0;
  // Counted in the recorded games: a tenth of the steps takes a third of the time that is left, a half two thirds, nearly all of them 0.9
  const after = (steps: number, left: number) => ({delay: 0.91 * time * Math.sqrt(Math.min(1, Math.max(0, steps - nearer) / Math.max(1, left))), chance: 1});
  if (need.oxygen !== undefined) {
    return after(need.oxygen - game.getOxygenLevel(), view.left.oxygen);
  }
  if (need.temperature !== undefined) {
    return after((need.temperature - game.getTemperature()) / 2, view.left.temperature);
  }
  if (need.oceans !== undefined) {
    return after(need.oceans - MAX_OCEAN_TILES + view.left.oceans, view.left.oceans);
  }
  if (need.tag !== undefined) {
    const missing = count - player.tags.count(need.tag);
    const inHand = player.cardsInHand.filter((other) => other !== card && other.type !== CardType.EVENT && other.tags.includes(need.tag as Tag)).length;
    const far = Math.max(0, missing - 0.7 * inHand);
    return {delay: far === 0 ? 0.5 : 0.5 + w.tagWait * Math.min(until(view, need.tag as Tag, far), 2 * far), chance: Math.pow(w.tagTrust, missing)};
  }
  if (need.greeneries !== undefined || need.cities !== undefined) {
    const what: Play = need.greeneries !== undefined ? 'greenery' : Tag.CITY;
    return {delay: 0.3 + 0.7 * until(view, what, need.all ? count / (1 + player.opponents.length) : count), chance: 0.95};
  }
  return {delay: 1.5, chance: 0.7};
}

/**
 * What having the card is worth in M€ now without the learned part, and how much of the learned part counts.
 * It is played as soon as it can be, or some generations later if that is better. `weight` is 0 if it can't be played any more.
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
    const weight = trust * chance * view.keep(view.remaining, Math.max(0, view.remaining - when));
    return {value: weight * (gain(view, card, when, false) - w.dearBuy * cost * (when === 0 ? view.money : 1)), weight, n: view.prices(when).n};
  };
  let best = at(delay, 1);
  if (delay >= 0.8) {
    // Nobody knows exactly when. If it is sooner, the card brings more, and if it is much later, it isn't played
    const sooner = at(0.7 * delay, 1);
    const later = 1.2 * delay > view.remaining + 0.3 ? {value: 0, weight: 0} : at(1.2 * delay, 1);
    best = {value: 0.5 * (Math.max(0, sooner.value) + Math.max(0, later.value)), weight: 0.5 * (sooner.weight + later.weight), n: sooner.n};
  }
  for (const [more, trust] of [[1, 0.95], [3, 0.85], [view.remaining - delay, 0.7]]) {
    if (delay + more <= view.remaining) {
      const found = at(delay + more, trust);
      if (found.value > best.value && found.value > 0) {
        best = found;
      }
    }
  }
  return best;
}

/** What having the card is worth, in M€ now. Never below 0: it doesn't have to be played. */
export function potential(view: View, card: IProjectCard): number {
  const {value, weight, n} = prospect(view, card);
  return weight === 0 ? 0 : Math.max(0, value + weight * tasteOf(view, card, n));
}
