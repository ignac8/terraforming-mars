import {MoveAnalysis} from '@/common/bot/MoveAnalysis';

/** So many standard errors, and so many points of percent, until one move counts as better than another. */
const CLEAR_ERRORS = 3;
const CLEAR_POINTS = 1;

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
  /** Whether a lead of one move over another is more than luck and large enough to matter. */
  public static isClear(ahead: number, error: number): boolean {
    return ahead >= CLEAR_POINTS && ahead >= CLEAR_ERRORS * error;
  }

  /**
   * What the played move has more than the move of the computer player, in points of lead as much as in a close game. 0 for the same move.
   *
   * In a game that is decided the same move counts less, as it changes less who wins.
   */
  public static value({verdict, played, thought}: MoveAnalysis): number {
    const ahead = verdict === 'same' ? undefined : thought.moves[1]?.odds?.[4];
    return ahead === undefined ? 0 : (played === 0 ? ahead : -ahead) / PERCENT_PER_POINT;
  }

  public static grade(analysis: MoveAnalysis): MoveGrade {
    const {verdict, played, thought} = analysis;
    if (verdict === 'same') {
      return 'best';
    }
    if (verdict === 'equal') {
      const [, , , , ahead = 0, error = 0] = thought.moves[1]?.odds ?? [];
      return played === 0 && MoveGrader.isClear(ahead, error) ? 'beats' : 'good';
    }
    const lost = -MoveGrader.value(analysis);
    return lost >= BLUNDER_FROM ? 'blunder' : lost >= MISTAKE_FROM ? 'mistake' : 'inaccuracy';
  }

  /** The mark of a whole move from the marks of its answers: a plus doesn't make up for a minus. Undefined without any. */
  public static overall(grades: ReadonlyArray<MoveGrade>): MoveGrade | undefined {
    return WORST_FIRST.find((grade) => grades.includes(grade));
  }
}
