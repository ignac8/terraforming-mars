import {BotMove, BotMoveKind, BotThought} from '@/common/bot/BotThought';
import {MoveAnalysis} from '@/common/bot/MoveAnalysis';

/** So many standard errors, and so many points of percent, until one move counts as better than another. */
const CLEAR_ERRORS = 3;
const CLEAR_POINTS = 1;
/** A lead from fewer imagined games for each move can be luck, however small its standard error looks. */
const FEWEST_GAMES = 30;
/** Turns that can also be taken later in the same generation. */
const CAN_WAIT: ReadonlyArray<BotMoveKind> = ['play', 'action', 'claim', 'award', 'project', 'greenery', 'heat', 'sell'];

/**
 * The points of percent of the computer player's chance to win that are one point of lead over the best opponent, in a close game.
 *
 * It judges an imagined game by 1 / (1 + exp(-lead / 8)), see `worth` in `rust/src/ahead/think.rs`, whose slope at no lead is 1/32.
 */
const PERCENT_PER_POINT = 100 / (4 * 8);
/** From so many points of lead below the move of the computer player a move is a mistake or a blunder. */
const MISTAKE_FROM = 1.5;
const BLUNDER_FROM = 3;

/** The mark of one answer of a person. `beats`: better than what the computer player would have done. */
export const MOVE_GRADES = ['beats', 'best', 'good', 'inaccuracy', 'mistake', 'blunder'] as const;
export type MoveGrade = typeof MOVE_GRADES[number];

/** A move with several answers has the first of these that one of its answers has. */
const WORST_FIRST: ReadonlyArray<MoveGrade> = ['blunder', 'mistake', 'inaccuracy', 'beats', 'good', 'best'];

/**
 * Gives the answers of people their marks.
 *
 * Only what is kept of an analysis counts, so that results from before there were marks get theirs too.
 */
export class MoveGrader {
  /** Whether a lead of one move over another is more than luck and large enough to matter, given enough games. */
  public static isClear(ahead: number, error: number): boolean {
    return ahead >= CLEAR_POINTS && ahead >= CLEAR_ERRORS * error;
  }

  /** Whether the two moves of a thought were compared on too few games to tell them apart. */
  public static hasFewGames({moves}: BotThought): boolean {
    const games = moves[1]?.odds?.[3];
    return games !== undefined && games < FEWEST_GAMES;
  }

  /** Whether such a turn can also be taken later in the same generation. */
  public static canWait({kind}: BotMove): boolean {
    return CAN_WAIT.includes(kind);
  }

  /** Whether one turn is the other one, however it was paid and wherever its tile went. Only for turns that can wait. */
  public static isSameTurn(one: BotMove, other: BotMove): boolean {
    const what = ({kind, cards, name}: BotMove) => JSON.stringify([kind, cards, name]);
    return MoveGrader.canWait(one) && what(one) === what(other);
  }

  /** An analysis as it counts, whenever it was made: nothing is clearly better after too few games. */
  public static asRead(analysis: MoveAnalysis): MoveAnalysis {
    return analysis.verdict === 'better' && MoveGrader.hasFewGames(analysis.thought) ? {...analysis, verdict: 'equal'} : analysis;
  }

  /**
   * What the played move has more than the move of the computer player, in points of lead as much as in a close game. 0 for the same move.
   *
   * In a game that is decided the same move counts less, as it changes less who wins.
   */
  public static value({verdict, played, thought, later}: MoveAnalysis): number {
    const ahead = verdict === 'same' || MoveGrader.hasFewGames(thought) ? undefined : thought.moves[1]?.odds?.[4];
    const value = ahead === undefined ? 0 : (played === 0 ? ahead : -ahead) / PERCENT_PER_POINT;
    return later === true ? Math.max(value, -MISTAKE_FROM) : value;
  }

  public static grade(analysis: MoveAnalysis): MoveGrade {
    const {verdict, played, thought} = analysis;
    if (verdict === 'same') {
      return 'best';
    }
    if (verdict === 'equal') {
      const [, , , , ahead = 0, error = 0] = thought.moves[1]?.odds ?? [];
      return played === 0 && !MoveGrader.hasFewGames(thought) && MoveGrader.isClear(ahead, error) ? 'beats' : 'good';
    }
    if (analysis.later === true) {
      return 'inaccuracy';
    }
    const lost = -MoveGrader.value(analysis);
    return lost >= BLUNDER_FROM ? 'blunder' : lost >= MISTAKE_FROM ? 'mistake' : 'inaccuracy';
  }

  /** The mark of a whole move from the marks of its answers: a plus doesn't make up for a minus. Undefined without any. */
  public static overall(grades: ReadonlyArray<MoveGrade>): MoveGrade | undefined {
    return WORST_FIRST.find((grade) => grades.includes(grade));
  }
}
