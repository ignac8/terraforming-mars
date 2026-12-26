import {IPlayer} from '@/server/IPlayer';
import {ICard} from '@/server/cards/ICard';
import {PlayedCards} from '@/server/cards/PlayedCards';
import {Space} from '@/server/boards/Space';
import {MAX_AWARDS} from '@/common/constants';
import {TileType} from '@/common/TileType';
import {Unit, View} from './View';

/** A milestone or award: the player's score, and what it is worth in M€ to move it. */
type Goal = {score: () => number, worth: (from: number, to: number) => number};

type Changeable<T> = {-readonly [K in keyof T]: T[K]};

/** An object with the fields of `original` except for `changes`. What the fields hold is shared. */
function copyWith<T extends object>(original: T, changes: object): T {
  return Object.assign(Object.create(Object.getPrototypeOf(original)), original, changes);
}

/**
 * A copy of `player` that owns the same cards, production and tiles, on a copy of the map.
 *
 * Changes to these and to the terraform rating of the copy don't reach the game. Everything else is shared with it.
 */
function copyOf(player: IPlayer): Changeable<IPlayer> {
  const {game} = player;
  const copy: Changeable<IPlayer> = copyWith(player, {playedCards: new PlayedCards()});
  copy.playedCards.push(...player.playedCards.asArray());
  copy.production = copyWith(player.production, {player: copy});
  copy.tags = copyWith(player.tags, {player: copy});
  const spaces = game.board.spaces.map((space) => ({...space, player: space.player === player ? copy : space.player}));
  copy.game = copyWith(game, {board: copyWith(game.board, {spaces})});
  return copy;
}

/**
 * What a play brings towards the milestones and awards of a game.
 *
 * It knows none of them by name: the play is put on the table of a copy of the player, and `getScore` says what that
 * changes. So it works on every map, and the game itself is only read.
 */
export class Goals {
  private readonly player: Changeable<IPlayer>;
  private readonly spaces: ReadonlyMap<string, Space>;
  private readonly goals: ReadonlyArray<Goal>;
  private readonly before: ReadonlyArray<number>;
  private readonly known = new Map<string, number>();

  constructor(view: View) {
    this.player = copyOf(view.player);
    this.spaces = new Map(this.player.game.board.spaces.map((space) => [space.id, space]));
    this.goals = [...this.milestones(view), ...this.awards(view)];
    this.before = this.goals.map((goal) => goal.score());
  }

  private milestones(view: View): Array<Goal> {
    const {game, player, w} = view;
    const goals: Array<Goal> = [];
    if (game.allMilestonesClaimed()) {
      return goals;
    }
    const worth = w.milestone * (5 * view.prices().vp - player.milestoneCost());
    for (const milestone of game.milestones) {
      const missing = milestone.stepsToMeet?.(player) ?? 0;
      if (missing <= 0 || game.milestoneClaimed(milestone)) {
        continue;
      }
      const need = milestone.getScore(player) + missing;
      const start = need > 20 ? 20 : 0; // the terraform rating doesn't start at 0
      const near = (score: number) => Math.pow(Math.max(0, Math.min(1, (score - start) / (need - start))), w.milestoneCurve);
      goals.push({score: () => milestone.getScore(this.player), worth: (from, to) => worth * (near(to) - near(from))});
    }
    return goals;
  }

  private awards(view: View): Array<Goal> {
    const {game, player, w} = view;
    const goals: Array<Goal> = [];
    const funded = game.fundedAwards.length;
    const worth = w.awardPush * 5 * view.prices().vp;
    for (const award of game.awards) {
      const chance = game.fundedAwards.some((one) => one.award.name === award.name) ? 1 : w.awardHope * (MAX_AWARDS - funded) / Math.max(1, game.awards.length - funded);
      if (chance <= 0) {
        continue;
      }
      const best = Math.max(...player.opponents.map((other) => award.getScore(other)));
      const lead = (score: number) => 1 / (1 + Math.exp(-2.5 * (score - best) / view.awardSpread(Math.max(score, best))));
      goals.push({score: () => award.getScore(this.player), worth: (from, to) => chance * worth * (lead(to) - lead(from))});
    }
    return goals;
  }

  /** What changes if `change` is done, which `undo` takes back. Both are for the copy of the player. */
  private worthOf(key: string, change: () => void, undo: () => void): number {
    let value = this.known.get(key);
    if (value === undefined) {
      change();
      const after = this.goals.map((goal) => goal.score());
      undo();
      value = this.goals.reduce((sum, goal, i) => sum + (after[i] === this.before[i] ? 0 : goal.worth(this.before[i], after[i])), 0);
      this.known.set(key, value);
    }
    return value;
  }

  /** The card on the table: its tags, kind, requirements and cost. What its effects do is counted with them. */
  public card(card: ICard): number {
    const {playedCards} = this.player;
    return playedCards.has(card.name) ? 0 : this.worthOf('card ' + card.name, () => playedCards.push(card), () => playedCards.remove(card));
  }

  /** `steps` of production, up or down. */
  public production(unit: Unit, steps: number): number {
    const {production} = this.player;
    return this.worthOf(`${unit} ${steps}`, () => production[unit] += steps, () => production[unit] -= steps);
  }

  public rating(steps: number): number {
    return this.worthOf(`rating ${steps}`, () => this.player.terraformRating += steps, () => this.player.terraformRating -= steps);
  }

  /** A tile of the player on a free place. */
  public tile(space: Space, tileType: TileType): number {
    const place = this.spaces.get(space.id);
    if (place === undefined) {
      return 0;
    }
    const {tile, player} = place;
    return this.worthOf(`tile ${space.id} ${tileType}`, () => {
      place.tile = {tileType};
      place.player = this.player;
    }, () => {
      place.tile = tile;
      place.player = player;
    });
  }
}
