import {CardName} from '@/common/cards/CardName';
import {Color} from '@/common/Color';
import {Payment} from '@/common/inputs/Payment';
import {Message} from '@/common/logs/Message';
import {SpaceId} from '@/common/Types';

/** What a move is: an entry of the menu of a turn, or the answer to another question. */
export type BotMoveKind =
  | 'start' | 'draft' | 'buy'
  | 'claim' | 'greenery' | 'heat' | 'policy' | 'action' | 'play' | 'trade' | 'delegate' | 'end' | 'award' | 'project' | 'pass' | 'sell'
  | 'cards' | 'space' | 'player' | 'amount' | 'pay' | 'colony' | 'option' | 'other';

/** What imagined games say about a move. All but the first move of a thought are measured on the games that they have in common with it. */
export type BotOdds = readonly [
  /** The chance to win as the bot counts it, in percent. */
  win: number,
  points: number,
  place: number,
  games: number,
  /** How far the first move is ahead, in points of percent, and the standard error of that. 0 for the first move itself. */
  ahead: number,
  error: number,
];

/** A move that a bot has made or thought about. */
export type BotMove = {
  kind: BotMoveKind,
  cards?: ReadonlyArray<CardName>,
  /** The milestone, the award, the colony tile, the option or the party. */
  name?: string | Message,
  space?: SpaceId,
  /** The player that it is about. */
  color?: Color,
  amount?: number,
  paid?: Partial<Payment>,
  odds?: BotOdds,
};

/** What imagined games can differ in: points by their kind, and the rest. */
export const BOT_FACTS = ['rating', 'milestones', 'awards', 'greeneries', 'cities', 'cards', 'opponent', 'generations', 'income'] as const;
export type BotFact = typeof BOT_FACTS[number];

/** What the worth of a card is made of. */
export const BOT_PARTS = ['points', 'production', 'terraforming', 'tiles', 'resources', 'action', 'effects', 'tags', 'goals', 'learned', 'misjudged', 'draft', 'other'] as const;
export type BotPart = typeof BOT_PARTS[number];

/**
 * What a bot thought about one answer.
 *
 * It tells the bot's hand and plans, so before the game has ended only its judge and the operator of the server may get it.
 */
export type BotThought = {
  /**
   * Why it stopped to think: `alone`: there was one move to try. `sure`: the others fell behind or made no difference. `work`: enough games.
   * `time`: no more time. `quick`: it answered without imagined games. `plain`: it had no answer, and a simple rule took its place. `untold`:
   * something went wrong at the first attempt, and the second one doesn't say what it thought.
   */
  ended: 'alone' | 'sure' | 'work' | 'time' | 'quick' | 'plain' | 'untold',
  /** The question, if it isn't clear from the move. */
  about?: string | Message,
  /** Games that it has imagined, for all moves together. */
  games: number,
  /** How many moves it has tried. `moves` has only the closest ones. */
  tried: number,
  /** The first is the one that it made. */
  moves: ReadonlyArray<BotMove>,
  /** What the first move has more than the second one in the imagined games, as far as that can't be luck. */
  apart?: Partial<Record<BotFact, number>>,
  /** What the card of the first move is worth to the bot at first sight, in M€, with the largest parts of it. */
  card?: {worth: number, price: number, parts: Partial<Record<BotPart, number>>},
  /** Which bot thought it, see `BotThoughts.BOT`. Undefined: one from before these numbers. */
  bot?: number,
  /** The commit that the server ran, which tells the version of the bot. */
  version?: string,
};
