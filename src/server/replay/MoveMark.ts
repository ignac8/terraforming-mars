import {BotMove, BotThought} from '@/common/bot/BotThought';
import {Color} from '@/common/Color';
import {GameId} from '@/common/Types';

/** What tells one mark from another: a viewer has one for each thought of a bot. */
export type MoveMarkKey = {
  gameId: GameId;
  /** The save that the bot moved from. */
  saveId: number;
  /** The place of the bot's thought among those of the move. */
  index: number;
  /** Tells the viewers of one game apart, but neither who they are nor whether they marked something in another game. */
  viewer: string;
};

/**
 * A move of a bot that a viewer of the replay finds bad.
 *
 * It holds the bot's thought, as the saves in the middle of a game are deleted some days after its end.
 */
export type MoveMark = MoveMarkKey & {
  color: Color;
  thought: BotThought;
  /** What the bot should have done. Undefined when it hasn't considered that. */
  better?: BotMove;
  text?: string;
  /** Epoch milliseconds */
  at: number;
};
