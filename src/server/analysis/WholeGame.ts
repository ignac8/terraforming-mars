import {MoveAnalysis, WholeGameSummary} from '@/common/bot/MoveAnalysis';
import {Color} from '@/common/Color';
import {ParticipantId} from '@/common/Types';
import {IGame} from '@/server/IGame';

const MOST_DIFFERENCES = 10;
/** So many standard errors. */
const BAD_LUCK = 2;

/** All moves of one player in a finished game, and what is known about them so far. */
export class WholeGame {
  private readonly found = new Map<number, ReadonlyArray<MoveAnalysis>>();

  /** `saveIds`: the saves from which the player made a move. `asker`: who wants to know the rest. */
  constructor(
    public readonly game: IGame,
    public readonly color: Color,
    private readonly saveIds: ReadonlyArray<number>,
    public readonly asker?: ParticipantId) {}

  /** The save of the first move that nothing is known about. */
  public get next(): number | undefined {
    return this.saveIds.find((id) => !this.found.has(id));
  }

  /** `analyses` are empty for a move that can't be judged. */
  public add(saveId: number, analyses: ReadonlyArray<MoveAnalysis>): void {
    if (this.saveIds.includes(saveId)) {
      this.found.set(saveId, analyses);
    }
  }

  public summary(): WholeGameSummary {
    const verdicts = {same: 0, equal: 0, better: 0};
    const all = Array.from(this.found, ([saveId, analyses]) => ({saveId, analyses}));
    all.forEach(({analyses}) => analyses.forEach(({verdict}) => verdicts[verdict]++));
    const differences = all.filter(({analyses}) => WholeGame.lead(analyses) > 0);
    differences.sort((a, b) => WholeGame.lead(b.analyses) - WholeGame.lead(a.analyses));
    return {
      moves: this.saveIds.length,
      seen: all.length,
      verdicts,
      unread: all.filter(({analyses}) => analyses.length === 0).length,
      differences: differences.slice(0, MOST_DIFFERENCES),
    };
  }

  /**
   * The largest lead that a clearly better move has over the played one, or 0.
   *
   * It counts what is left of it with bad luck. Otherwise the least certain leads would come first.
   */
  private static lead(analyses: ReadonlyArray<MoveAnalysis>): number {
    const leads = analyses.flatMap(({verdict, thought}) => {
      const [, , , , ahead, error] = thought.moves[1]?.odds ?? [];
      return verdict === 'better' && ahead !== undefined && error !== undefined ? [ahead - BAD_LUCK * error] : [];
    });
    return Math.max(0, ...leads);
  }
}
