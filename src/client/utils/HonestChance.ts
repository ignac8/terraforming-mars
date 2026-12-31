import {BoardName} from '@/common/boards/BoardName';
import {BotLevel} from '@/common/bot/BotLevel';

type Curves = Partial<Record<BotLevel, Partial<Record<number, readonly [step: number, slope: number]>>>>;

/**
 * How far the chance that a bot tells is off: the step and the slope of a curve, by the number of the bot (`BotThought.bot`), its level and the number of players.
 *
 * Bots deal their opponents worse cards than these really hold, so they tell more than they win. Each curve comes from whole games of the same bot
 * at the same level in all seats and was checked on games that had no part in it. Another bot, or a level that thinks more or less, needs new ones.
 */
const OF_BOT_5: Curves = {
  5: {2: [0.65, 1.36], 3: [0.96, 1.80], 4: [1.00, 1.80], 5: [1.04, 2.04]},
  6: {2: [0.84, 1.61], 3: [1.06, 1.91], 4: [1.07, 1.84], 5: [1.12, 1.97]},
  7: {2: [0.86, 1.61], 3: [1.07, 1.91], 4: [1.08, 1.84]},
};
const CURVES: Partial<Record<number, Curves>> = {
  2: {
    5: {2: [0.53, 1.34]},
    7: {2: [0.79, 1.45]},
  },
  5: OF_BOT_5,
  // Bot 6 has other learned numbers but deals and thinks in the same way, so it has the curves of bot 5 until its own are measured. In 48 games it won some more than they say when far ahead
  6: OF_BOT_5,
};

/** The maps of the test games. */
const BOARDS: ReadonlyArray<BoardName> = [BoardName.THARSIS, BoardName.HELLAS, BoardName.ELYSIUM];

/** The part of games that a bot really wins where it tells a chance. */
export class HonestChance {
  private constructor(private readonly step: number, private readonly slope: number) {}

  /** Whether test games were played on this map. On the others nobody knows what the chance means that a bot tells. */
  public static knows(board: BoardName): boolean {
    return BOARDS.includes(board);
  }

  /** `undefined` if nobody has measured it for these games. `levels` are those of all bots at the table: with different ones nothing is known. */
  public static for(bot: number | undefined, players: number, levels: ReadonlyArray<BotLevel>): HonestChance | undefined {
    const [level, ...others] = new Set(levels);
    const curve = level === undefined || others.length > 0 ? undefined : CURVES[bot ?? 1]?.[level]?.[players];
    return curve && new HonestChance(...curve);
  }

  /** Both chances are in percent. */
  public of(told: number): number {
    const odds = this.slope * Math.log(told / (100 - told)) - this.step;
    return 100 / (1 + Math.exp(-odds));
  }

  /** How much a difference between two chances grows or shrinks. */
  public stretch(one: number, other: number): number {
    if (one !== other) {
      return (this.of(one) - this.of(other)) / (one - other);
    }
    const honest = this.of(one);
    return one <= 0 || one >= 100 ? 1 : this.slope * honest * (100 - honest) / (one * (100 - one));
  }
}
