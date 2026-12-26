import {IPlayer} from '@/server/IPlayer';
import {IGame} from '@/server/IGame';
import {Board} from '@/server/boards/Board';
import {Space} from '@/server/boards/Space';
import {SpaceBonus} from '@/common/boards/SpaceBonus';
import {SpaceType} from '@/common/boards/SpaceType';
import {HELLAS_BONUS_OCEAN_COST, MAX_OCEAN_TILES, MAX_OXYGEN_LEVEL, MAX_TEMPERATURE} from '@/common/constants';
import {MilestoneName} from '@/common/ma/MilestoneName';
import {AwardName} from '@/common/ma/AwardName';
import {Mind, Weights} from './Mind';

export type TileKind = 'greenery' | 'city' | 'ocean' | 'cityNeighbour' | 'oceanNeighbour' | 'other';
export type Unit = 'megacredits' | 'steel' | 'titanium' | 'plants' | 'energy' | 'heat';
type Units = Record<Unit, number>;

/** What things are worth `delay` generations from now, in M€ of that time. */
export type Prices = {
  /** Generations of production to come. */
  n: number;
  /** The same with later ones counting less. */
  t: number;
  vp: number;
  tr: number;
  temperature: number;
  oxygen: number;
  ocean: number;
  card: number;
  stock: Units;
  production: Units;
};

/**
 * How the generations that are left follow from the steps of the global parameters that are left, by the number of players.
 *
 * `length` is for a state at the start of a generation: constant, steps, steps², generation, steps × generation. The
 * generation still being played is not counted. `end` is for the chance that this generation is the last one: the steps
 * left at which it is even, and how fast it falls with more of them. Counted in games of bots against each other.
 */
const PACE: Record<number, {length: readonly [number, number, number, number, number], end: readonly [number, number]}> = {
  2: {length: [1.17, 0.437, -0.00325, -0.0338, -0.0209], end: [3.9, 1.95]},
  3: {length: [0.03, 0.371, -0.00217, -0.017, -0.0204], end: [4.5, 2]},
  4: {length: [1.03, 0.309, -0.00226, -0.0422, -0.0204], end: [5.2, 2.35]},
};

/**
 * The table as `player` sees it, and the prices that follow from it.
 *
 * It is made for one decision and tries nothing out: it reads only what the seat may see.
 */
export class View {
  public readonly game: IGame;
  public readonly w: Weights;
  public readonly left: {temperature: number, oxygen: number, oceans: number};
  /** Generations of production after this one, estimated. 0 if this is the last one for sure. */
  public readonly remaining: number;
  /** Chance that this generation is the last one. */
  public readonly last: number;
  /** An M€ in hand now. */
  public readonly money: number;
  /** What it is worth when one opponent loses something, as a part of its price. One of many opponents matters less. */
  public readonly hurt: number;
  /** Cities that all players together place in a generation. */
  public readonly citiesPerGeneration: number;
  /** Kept for `missingWorth`. */
  public readonly missing = new Map<string, {worth: number, count: number}>();
  private readonly cache = new Map<number, Prices>();
  private readonly spots = new Map<TileKind, number>();

  constructor(public readonly player: IPlayer, public readonly mind: Mind) {
    const game = this.game = player.game;
    const w = this.w = mind.weights;
    this.left = {
      temperature: Math.max(0, (MAX_TEMPERATURE - game.getTemperature()) / 2),
      oxygen: Math.max(0, MAX_OXYGEN_LEVEL - game.getOxygenLevel()),
      oceans: Math.max(0, MAX_OCEAN_TILES - game.board.getOceanSpaces().length),
    };
    const steps = this.left.temperature + this.left.oxygen + this.left.oceans;
    const {length, end} = PACE[game.players.length] ?? PACE[3];
    const usual = length[0] + length[1] * steps + length[2] * steps * steps + length[3] * game.generation + length[4] * steps * game.generation;
    this.remaining = steps === 0 ? 0 : Math.max(0.15, usual + w.length);
    this.last = steps === 0 ? 1 : 1 / (1 + Math.exp((steps - end[0]) / end[1]));
    this.money = 1 - this.last * (1 - w.moneyLast);
    this.hurt = w.hurt * 2 / player.opponents.length;
    this.citiesPerGeneration = 0.85 * game.players.length / 3;
  }

  /** The sum of the values of one M€ in each of the next `n` generations. */
  private sum(n: number): number {
    const d = this.w.discount;
    return n <= 0 ? 0 : this.w.prodMc * d * (1 - Math.pow(d, n)) / (1 - d);
  }

  public prices(delay = 0): Prices {
    const key = Math.round(delay * 2) / 2;
    let found = this.cache.get(key);
    if (found === undefined) {
      found = this.makePrices(key);
      this.cache.set(key, found);
    }
    return found;
  }

  /** The part of a parameter's steps that is still open after `delay` generations, at most 1. */
  private open(steps: number, delay: number): number {
    if (steps <= 0) {
      return 0;
    }
    return delay === 0 ? 1 : Math.max(0, Math.min(1, steps * (1 - delay / (this.remaining + 0.7))));
  }

  private makePrices(delay: number): Prices {
    const {w, player} = this;
    const n = Math.max(0, this.remaining - delay);
    const t = this.sum(n);
    const money = delay === 0 ? this.money : 1;
    const vp = w.vpEnd * Math.pow(w.discount, n);
    const tr = t + vp;
    const temperature = tr * this.open(this.left.temperature, delay);
    const oxygen = tr * this.open(this.left.oxygen, delay);
    const ocean = (tr + w.oceanSpot) * this.open(this.left.oceans, delay);
    const card = w.card * n / (n + w.cardHalf);
    const greenery = vp * (1 + w.greeneryAdj) + 2 + oxygen;
    const later = Math.min(1, n); // things that need another generation are lost in the last one
    const plants = w.plant * greenery / player.plantsNeededForGreenery;
    const helion = player.canUseHeatAsMegaCredits ? 0.95 * money : 0.03;
    const heat = Math.max(helion, w.heat * temperature / 8);
    // Heat made later may find the temperature full
    const heatLater = Math.max(player.canUseHeatAsMegaCredits ? 0.95 : 0.03, w.heat * tr / 8 * this.open(this.left.temperature, delay + n * 0.4));
    const metal = money * (0.35 + 0.65 * later);
    const steel = player.getSteelValue() * w.steel;
    const titanium = player.getTitaniumValue() * w.titanium;
    const heatTimes = this.sum(Math.max(0, n - 0.7));
    const heatProduction = heatLater * heatTimes;
    return {
      n, t, vp, tr, temperature, oxygen, ocean, card,
      stock: {megacredits: money, steel: steel * metal, titanium: titanium * metal, plants, energy: Math.min(heat, heat * n), heat},
      production: {
        megacredits: t, steel: steel * t * 0.95, titanium: titanium * t * 0.95,
        // The points of a greenery don't lose value with time, its TR does
        plants: plants * (0.5 * n + 0.5 * t / w.prodMc),
        energy: heatProduction + w.energyExtra * t, heat: heatProduction,
      },
    };
  }

  /** What a place is worth for a tile, beyond the tile itself, in M€ now. */
  public spot(space: Space, kind: TileKind): number {
    const {w, player} = this;
    const p = this.prices();
    const board = this.game.board;
    let value = 0;
    for (const bonus of space.bonus) {
      switch (bonus) {
      case SpaceBonus.TITANIUM: value += p.stock.titanium; break;
      case SpaceBonus.STEEL: value += p.stock.steel; break;
      case SpaceBonus.PLANT: value += p.stock.plants; break;
      case SpaceBonus.DRAW_CARD: value += p.card; break;
      case SpaceBonus.HEAT: value += p.stock.heat; break;
      case SpaceBonus.OCEAN: value += p.ocean - HELLAS_BONUS_OCEAN_COST * p.stock.megacredits; break; // Hellas asks for M€ there
      default: value += 1;
      }
    }
    let ownCities = 0;
    let otherCities = 0;
    let greeneries = 0;
    let oceans = 0;
    let free = 0;
    let freeOcean = 0;
    let own = 0;
    let openForCity = 0;
    const around = board.getAdjacentSpaces(space);
    for (const next of around) {
      if (next.tile === undefined) {
        if (next.spaceType === SpaceType.LAND) {
          free++;
          if (kind === 'greenery' && !board.getAdjacentSpaces(next).some((other) => Board.isCitySpace(other))) {
            openForCity++;
          }
        } else if (next.spaceType === SpaceType.OCEAN) {
          freeOcean++;
        }
        continue;
      }
      if (next.player === player) {
        own++;
      }
      if (Board.isOceanSpace(next)) {
        oceans++;
      } else if (Board.isCitySpace(next)) {
        if (next.player === player) {
          ownCities++;
        } else {
          otherCities++;
        }
      } else if (Board.isGreenerySpace(next)) {
        greeneries++;
      }
    }
    value += oceans * player.oceanBonus * this.money;
    if (kind !== 'ocean') {
      value += this.placeGoals(space, oceans > 0);
    }
    const time = Math.min(1, p.n / 4);
    switch (kind) {
    case 'greenery':
      value += p.vp * (ownCities - this.hurt * 1.5 * otherCities);
      // Without a city beside it, it may still get one, own or not
      value += ownCities === 0 ? p.vp * Math.min(1, openForCity) * 0.25 * time : 0;
      value += own * 0.2;
      break;
    case 'city':
      value += p.vp * (greeneries + free * w.adjacency * (0.15 + 0.85 * time)) + freeOcean * 0.5 * time;
      break;
    case 'ocean':
      value += own * 0.4 * time - otherCities * 0.2;
      break;
    case 'cityNeighbour':
      value += p.vp * (ownCities + otherCities + 0.3 * time * Math.min(2, free / 2));
      break;
    case 'oceanNeighbour':
      value += p.vp * (oceans + freeOcean * 0.9 * time + greeneries + free * w.adjacency * time);
      break;
    case 'other':
      value += p.vp * (this.hurt * otherCities - 0.8 * ownCities);
      break;
    }
    return value;
  }

  public bestSpot(kind: TileKind): number {
    let best = this.spots.get(kind);
    if (best === undefined) {
      const {board} = this.game;
      const spaces = kind === 'greenery' ? board.getAvailableSpacesForGreenery(this.player) :
        kind === 'city' || kind === 'oceanNeighbour' ? board.getAvailableSpacesForCity(this.player) :
          kind === 'ocean' ? board.getAvailableSpacesForOcean(this.player) : board.getAvailableSpacesOnLand(this.player);
      best = spaces.length === 0 ? -20 : Math.max(...spaces.map((space) => this.spot(space, kind)));
      this.spots.set(kind, best);
    }
    return best;
  }

  /** What a tile of the player's own in this place adds to milestones and awards that ask for a place. */
  private placeGoals(space: Space, nextToOcean: boolean): number {
    const {board} = this.game;
    return (space.y >= board.bottomRow - 1 ? this.step('Polar Explorer') : 0) +
      (space.y > board.equatorRow ? this.push('Desert Settler') : 0) +
      (nextToOcean ? this.push('Estate Dealer') : 0);
  }

  /** A city on Mars in the best place, or a greenery there with its point and its step of oxygen. */
  public tile(kind: 'city' | 'greenery', delay: number): number {
    const p = this.prices(delay);
    const best = this.bestSpot(kind) + this.push('Landlord');
    return kind === 'city' ? best + this.step('Mayor') : best + p.vp + p.oxygen + this.step('Gardener') + this.push('Cultivator');
  }

  /** Points that one more of what a funded award counts brings, in M€. 0 for an award that isn't funded. */
  public push(name: AwardName): number {
    let value = this.pushes.get(name);
    if (value === undefined) {
      value = 0;
      const award = this.game.fundedAwards.find((one) => one.award.name === name)?.award;
      if (award !== undefined) {
        const own = award.getScore(this.player);
        const best = Math.max(...this.player.opponents.map((other) => award.getScore(other)));
        const spread = this.awardSpread(Math.max(own, best));
        const chance = 1 / (1 + Math.exp(-2.5 * (own - best) / spread));
        value = this.w.awardPush * 5 * this.prices().vp * chance * (1 - chance) * 2.5 / spread;
      }
      this.pushes.set(name, value);
    }
    return value;
  }
  private readonly pushes = new Map<AwardName, number>();

  /** How far a lead in an award can still turn. */
  public awardSpread(score: number): number {
    return this.w.awardMargin + this.w.awardEdge * this.remaining * Math.max(2, Math.sqrt(score) * 1.5);
  }

  /** What one more step to a milestone is worth in M€. 0 if this board doesn't have it, it is taken or the player meets it. */
  public step(name: MilestoneName): number {
    let value = this.steps.get(name);
    if (value === undefined) {
      value = 0;
      const {game, player, w} = this;
      const milestone = game.allMilestonesClaimed() ? undefined : game.milestones.find((one) => one.name === name && !game.milestoneClaimed(one));
      const missing = milestone?.stepsToMeet?.(player) ?? 0;
      if (milestone !== undefined && missing > 0) {
        const have = milestone.getScore(player);
        const need = have + missing;
        // The rating doesn't start at 0
        const curve = w.milestoneCurve * (name === 'Terraformer' ? 6 : 1);
        const at = (count: number) => Math.pow(Math.max(0, count) / need, curve);
        value = w.milestone * (5 * this.prices().vp - player.milestoneCost()) * (at(have + 1) - at(have));
      }
      this.steps.set(name, value);
    }
    return value;
  }
  private readonly steps = new Map<MilestoneName, number>();
}
