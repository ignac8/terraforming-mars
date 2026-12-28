import {BotThought} from '@/common/bot/BotThought';
import {Color} from '@/common/Color';
import {Message} from '@/common/logs/Message';

/**
 * What the computer player would have done in the seat of a person, for one answer in a finished game.
 *
 * `same`: just that. `equal`: something else, but it can't be told which one is better. `better`: something else that is clearly better.
 */
export type MoveAnalysis = {
  verdict: 'same' | 'equal' | 'better',
  /** The place in `thought.moves` of what the person did. */
  played: number,
  /** For `equal` and `better` it has only the two moves, measured on imagined games of their own. */
  thought: BotThought,
};

/** Asks for the answers that the player of this color gave from the state of this save. */
export type MoveAnalysisRequest = {saveId: number, color: Color};

export type MoveAnalysisReply =
  | {status: 'done', analyses: ReadonlyArray<MoveAnalysis>}
  /** The computer player hasn't finished. Asking again tells whether it has. */
  | {status: 'thinking'}
  /** Not now, but asking again later can help. */
  | {status: 'busy', reason: string}
  | {status: 'cannot', reason: string | Message};

/** Whether the moves of a game can be analysed at all, and whose: those of `movers`. `off`: this server doesn't do it. */
export type MoveAnalysisOffer = {status: 'ready', movers: ReadonlyArray<Color>} | {status: 'cannot', reason: string | Message} | {status: 'off'};
