import {MoveAnalysis} from '@/common/bot/MoveAnalysis';

/** So many standard errors, and so many points of percent, until one move counts as better than another. */
const CLEAR_ERRORS = 3;
const CLEAR_POINTS = 1;

/** From so much less than the move of the computer player a move is a mistake or a blunder: points of percent of the chance to win with 2 players, points with more. */
const MISTAKE_FROM = {chance: 5, points: 3};
const BLUNDER_FROM = {chance: 10, points: 6};

/** The mark of one answer of a person. `beats`: better than what the computer player would have done. */
export const MOVE_GRADES = ['beats', 'best', 'good', 'inaccuracy', 'mistake', 'blunder'] as const;
export type MoveGrade = typeof MOVE_GRADES[number];

/** A move with several answers has the first of these that one of its answers has. */
const WORST_FIRST: ReadonlyArray<MoveGrade> = ['blunder', 'mistake', 'inaccuracy', 'beats', 'good', 'best'];

/** What the played move has more than the move of the computer player: in points of percent of the chance to win, and in points. */
export type MoveValue = {chance: number, points: number};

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

  /** The value of an answer, 0 for the move that the computer player would have made itself. */
  public static value({verdict, played, thought}: MoveAnalysis): MoveValue {
    const [first, second] = thought.moves;
    if (verdict === 'same' || first.odds === undefined || second?.odds === undefined) {
      return {chance: 0, points: 0};
    }
    const sign = played === 0 ? 1 : -1;
    return {chance: sign * second.odds[4], points: sign * Math.round((first.odds[1] - second.odds[1]) * 10) / 10};
  }

  public static grade(analysis: MoveAnalysis, players: number): MoveGrade {
    const {verdict, played, thought} = analysis;
    if (verdict === 'same') {
      return 'best';
    }
    if (verdict === 'equal') {
      const [, , , , ahead = 0, error = 0] = thought.moves[1]?.odds ?? [];
      return played === 0 && MoveGrader.isClear(ahead, error) ? 'beats' : 'good';
    }
    const scale = players === 2 ? 'chance' : 'points';
    const lost = -MoveGrader.value(analysis)[scale];
    return lost >= BLUNDER_FROM[scale] ? 'blunder' : lost >= MISTAKE_FROM[scale] ? 'mistake' : 'inaccuracy';
  }

  /** The mark of a whole move from the marks of its answers: a plus doesn't make up for a minus. Undefined without any. */
  public static overall(grades: ReadonlyArray<MoveGrade>): MoveGrade | undefined {
    return WORST_FIRST.find((grade) => grades.includes(grade));
  }
}
