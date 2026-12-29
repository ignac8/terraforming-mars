import {Difference, MoveAnalysis, WholeGameSummary} from '@/common/bot/MoveAnalysis';
import {MOVE_GRADES, MoveGrade, MoveGrader} from '@/common/bot/MoveGrader';
import {Color} from '@/common/Color';
import {ParticipantId} from '@/common/Types';
import {IGame} from '@/server/IGame';
import {sum} from '@/common/utils/utils';

const MOST_DIFFERENCES = 10;
/** So many standard errors. */
const BAD_LUCK = 2;

/** All moves of one player in a finished game, and what is known about them so far. */
export class WholeGame {
  private readonly found = new Map<number, ReadonlyArray<MoveAnalysis>>();

  /** `generations`: the generation of each save from which the player made a move. `asker`: who wants to know the rest. */
  constructor(
    public readonly game: IGame,
    public readonly color: Color,
    private readonly generations: ReadonlyMap<number, number>,
    public readonly asker?: ParticipantId) {}

  /** The save of the first move that nothing is known about. */
  public get next(): number | undefined {
    return Array.from(this.generations.keys()).find((id) => !this.found.has(id));
  }

  /** `analyses` are empty for a move that can't be judged. */
  public add(saveId: number, analyses: ReadonlyArray<MoveAnalysis>): void {
    if (this.generations.has(saveId)) {
      this.found.set(saveId, analyses);
    }
  }

  public summary(): WholeGameSummary {
    const grades = Object.fromEntries(MOVE_GRADES.map((grade) => [grade, 0])) as Record<MoveGrade, number>;
    const all = Array.from(this.found, ([saveId, analyses]) => ({saveId, analyses}));
    const judged = all.filter(({analyses}) => analyses.length > 0);
    const marked = judged.map(({saveId, analyses}) => {
      const own = analyses.map((analysis) => MoveGrader.grade(analysis, this.game.players.length));
      own.forEach((grade) => grades[grade]++);
      return {saveId, grade: MoveGrader.overall(own) ?? 'best'};
    });
    const values = judged.flatMap(({analyses}) => analyses.map((analysis) => MoveGrader.value(analysis)));
    const mean = (total: number) => judged.length === 0 ? 0 : total / judged.length;
    return {
      moves: this.generations.size,
      seen: all.length,
      grades,
      marked,
      average: {chance: mean(sum(values.map(({chance}) => chance))), points: mean(sum(values.map(({points}) => points)))},
      unread: all.length - judged.length,
      differences: this.differences().slice(0, MOST_DIFFERENCES),
    };
  }

  /** The same advice for several moves of one generation counts once, where its lead is the largest. */
  private differences(): ReadonlyArray<Difference> {
    const found = Array.from(this.found).flatMap(([saveId, analyses]) => {
      const leads = analyses.map(WholeGame.lead);
      const lead = Math.max(0, ...leads);
      return lead > 0 ? [{saveId, analyses, lead, clearest: leads.indexOf(lead)}] : [];
    });
    found.sort((a, b) => b.lead - a.lead);
    const differences = new Map<string, Difference>();
    for (const {saveId, analyses, clearest} of found) {
      const advice = `${this.generations.get(saveId)} ${WholeGame.advice(analyses[clearest])}`;
      const first = differences.get(advice);
      differences.set(advice, first === undefined ? {saveId, analyses, clearest, more: 0} : {...first, more: first.more + 1});
    }
    return Array.from(differences.values());
  }

  /** What the computer player would have done, without how it pays or where it places a tile. */
  private static advice({thought: {moves: [{kind, name, cards, space, color, amount}], about}}: MoveAnalysis): string {
    // An answer to a question is only the same with all its details
    return JSON.stringify([kind, name, cards, ...(about === undefined ? [] : [about, space, color, amount])]);
  }

  /**
   * The lead that a clearly better move has over the played one, or 0.
   *
   * It counts what is left of it with bad luck. Otherwise the least certain leads would come first.
   */
  private static lead({verdict, thought}: MoveAnalysis): number {
    const [, , , , ahead, error] = thought.moves[1]?.odds ?? [];
    return verdict === 'better' && ahead !== undefined && error !== undefined ? Math.max(0, ahead - BAD_LUCK * error) : 0;
  }
}
