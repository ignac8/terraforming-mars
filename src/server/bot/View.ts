import {IPlayer} from '@/server/IPlayer';
import {IGame} from '@/server/IGame';
import {Board} from '@/server/boards/Board';
import {Space} from '@/server/boards/Space';
import {SpaceBonus} from '@/common/boards/SpaceBonus';
import {SpaceType} from '@/common/boards/SpaceType';
import {HELLAS_BONUS_OCEAN_COST, MAX_OCEAN_TILES, MAX_OXYGEN_LEVEL, MAX_TEMPERATURE} from '@/common/constants';
import {TileType} from '@/common/TileType';
import {Goals} from './Goals';
import {Mind, Weights} from './Mind';
import {Play} from './pace';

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
  2: {length: [-0.452, 0.464, -0.00316, 0.0439, -0.0229], end: [3.9, 1.95]},
  3: {length: [0.197, 0.393, -0.00298, -0.0222, -0.0222], end: [4.5, 2]},
  4: {length: [-0.766, 0.368, -0.00256, 0.0756, -0.0233], end: [5.2, 2.35]},
};

/** What stands for each kind when a milestone or award is asked about it. A nuclear zone is neither a city nor a greenery. */
const TILE_TYPES: Record<Exclude<TileKind, 'ocean'>, TileType> = {
  greenery: TileType.GREENERY,
  city: TileType.CITY,
  oceanNeighbour: TileType.CITY, // the Capital
  cityNeighbour: TileType.NUCLEAR_ZONE,
  other: TileType.NUCLEAR_ZONE,
};

/**
 * The table as `player` sees it, and the prices that follow from it.
 *
 * It is made for one decision, reads only what the seat may see, and changes nothing in the game.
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
  /** Kept for `missingWorth`. */
  public readonly missing = new Map<string, {worth: number, count: number}>();
  /** Both kept for `pace.ts`. */
  public readonly leaning = new Map<Play, number>();
  public readonly handful = new Map<Play, number>();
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
  }

  /** What an M€ with `to` generations left is worth to one with `from` left. */
  public keep(from: number, to: number): number {
    return Math.pow(this.w.discount, from - to);
  }

  /** The sum of the values of one M€ in each of the next `n` generations, when that many are left. */
  private sum(n: number): number {
    let sum = 0;
    let left = n;
    for (; left >= 1; left--) {
      sum += this.keep(n, left - 1);
    }
    return this.w.prodMc * (sum + Math.max(0, left) * this.keep(n, 0));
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

  /** Steps of a parameter that will probably be left after `delay` generations. */
  public leftLater(what: 'temperature' | 'oxygen' | 'oceans', delay: number): number {
    return Math.max(0, this.left[what] * (1 - delay / (this.remaining + 0.7)));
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
    const vp = w.vpEnd * Math.pow(w.vpFade, n);
    const tr = t + vp;
    const temperature = tr * this.open(this.left.temperature, delay);
    const oxygen = tr * this.open(this.left.oxygen, delay);
    const ocean = (tr + w.oceanSpot) * this.open(this.left.oceans, delay);
    // Who holds many cards already can't pay for more of them
    const card = w.card * n / (n + w.cardHalf) / (1 + w.handFull * player.cardsInHand.length / 10);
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
      case SpaceBonus.OCEAN: value += Math.max(0, p.ocean - HELLAS_BONUS_OCEAN_COST * p.stock.megacredits); break; // Hellas asks for M€ if there is one left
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

  /** What plays bring towards milestones and awards. */
  public get goals(): Goals {
    return this._goals ??= new Goals(this);
  }
  private _goals: Goals | undefined;

  /** The best of these places for a tile of this kind and what it is worth, undefined if there are none. */
  public choose(spaces: ReadonlyArray<Space>, kind: TileKind): {space: Space, value: number} | undefined {
    const found = spaces.map((space) => ({space, value: this.spot(space, kind)})).sort((a, b) => b.value - a.value);
    if (kind !== 'ocean') {
      // Milestones and awards are only asked about the best few
      const best = found.slice(0, 5);
      best.forEach((one) => one.value += this.goals.tile(one.space, TILE_TYPES[kind]));
      best.sort((a, b) => b.value - a.value);
      return best[0];
    }
    return found[0];
  }

  public bestSpot(kind: TileKind): number {
    let best = this.spots.get(kind);
    if (best === undefined) {
      const {board} = this.game;
      const spaces = kind === 'greenery' ? board.getAvailableSpacesForGreenery(this.player) :
        kind === 'city' || kind === 'oceanNeighbour' ? board.getAvailableSpacesForCity(this.player) :
          kind === 'ocean' ? board.getAvailableSpacesForOcean(this.player) : board.getAvailableSpacesOnLand(this.player);
      best = this.choose(spaces, kind)?.value ?? -20;
      this.spots.set(kind, best);
    }
    return best;
  }

  /** A city on Mars in the best place, or a greenery there with its point and its step of oxygen. */
  public tile(kind: 'city' | 'greenery', delay: number): number {
    const p = this.prices(delay);
    const best = this.bestSpot(kind);
    return kind === 'city' ? best : best + p.vp + p.oxygen;
  }

  /** How far a lead in an award can still turn. */
  public awardSpread(score: number): number {
    return this.w.awardMargin + this.w.awardEdge * this.remaining * Math.max(2, Math.sqrt(Math.max(0, score)) * 1.5);
  }
}
