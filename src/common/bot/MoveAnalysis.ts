import {BotThought} from '@/common/bot/BotThought';
import {MoveGrade} from '@/common/bot/MoveGrader';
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
  /** True when the move of the computer player was made later in the same generation, so that only the order differs. Set when it is read. */
  later?: true,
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

/** Asks for all moves of the player of this color. */
export type WholeGameRequest = {whole: true, color: Color};

export type WholeGameSummary = {
  /** How many moves the player made, and how many of them were looked at. */
  moves: number,
  seen: number,
  /** How many answers have this mark. A move can have several. */
  grades: Record<MoveGrade, number>,
  /** The marks of the moves that were judged, see `MoveGrader.overall`. */
  marked: ReadonlyArray<{saveId: number, grade: MoveGrade}>,
  /** The mean value of those moves in points of lead, see `MoveGrader.value`, each with all its answers. 0 without any. */
  average: number,
  /** Moves that the computer player can't judge. */
  unread: number,
  /** The moves with the clearest leads of another one, the largest first. */
  differences: ReadonlyArray<Difference>,
};

export type Difference = {
  saveId: number,
  analyses: ReadonlyArray<MoveAnalysis>,
  /** The place of the clearest one in `analyses`. */
  clearest: number,
  /** At how many other moves of the same generation the computer player would have done the same, also clearly better. They aren't listed. */
  more: number,
};

export type WholeGameReply =
  /** `thinking`: with what is known so far. `partial`: the same, but nobody goes on with the other moves. */
  | {status: 'done' | 'thinking' | 'partial', summary: WholeGameSummary}
  /** The summary has what is known already. */
  | {status: 'busy', reason: string, summary: WholeGameSummary}
  | Extract<MoveAnalysisReply, {status: 'cannot'}>;

/** Whether the moves of a game can be analysed at all, and whose: those of `movers`. `off`: this server doesn't do it. */
export type MoveAnalysisOffer = {status: 'ready', movers: ReadonlyArray<Color>} | {status: 'cannot', reason: string | Message} | {status: 'off'};

/** What is known about all moves of the player of this color. */
export type KnownMoves = {color: Color, reply: WholeGameReply};

/** The offer, with what is known already about the moves of `movers`. Players without any known move are left out. */
export type OpenedAnalysis = MoveAnalysisOffer & {known?: ReadonlyArray<KnownMoves>};
