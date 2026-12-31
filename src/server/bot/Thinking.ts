import {availableParallelism} from 'node:os';
import {BOT_LEVELS, BotLevel, HARDEST_BOT_LEVEL} from '@/common/bot/BotLevel';

/** One processor is always left for the server. */
const THREADS = Math.min(6, Math.max(1, availableParallelism() - 1));

/** What each setting is unless `BOT_THINKING` says something else, and the most that it can be. */
const SETTINGS = {
  work: [1_000_000, 1e8],
  ideas: [12, 20],
  deals: [12, 1e6],
  drop: [3.5, 100],
  little: [0.003, 1],
  trust: [1, 100],
  ms: [8000, 60_000],
  threads: [THREADS, 16],
} as const;

/**
 * What each bot has besides its learned numbers, by its number and the players of the game.
 *
 * These are settings for Rust, see `Plan` there. `bot.wasm` can play as all of these bots.
 * `pairs`: tries the two actions of a turn together. `order`: turns them round if that is better. `wish`: sells cards for what it would like best.
 * `finish`, `growFed` and `growWhole`: see `Weights` in Rust. `maps`: a map with learned numbers of its own gets them, see `rust/src/bot/by_map.rs`.
 */
const BOTS: Readonly<Record<number, (players: number) => Readonly<Record<string, number>>>> = {
  4: () => ({}),
  5: (players) => ({pairs: 1, order: 1, wish: 1, ...players === 2 ? {finish: 1} : {finish: 2, growFed: 0.7, growWhole: 1}}),
  6: (players) => ({...BOTS[5](players), maps: 1}),
};

/** Which of `BOTS` plays, by the players of the game. To go back to an earlier bot, put its number here. */
const PLAYS: Readonly<Record<number, number>> = {
  2: 6,
  3: 6,
  4: 6,
  5: 6,
};

/**
 * How bots think, changed by `BOT_THINKING`, for example `work=100000 ms=3000`.
 *
 * `ms` are the most milliseconds for a question, `threads` how many threads all questions share. All others are for the Rust bot, see `Plan` there.
 * `work=0`: they don't think ahead.
 */
export class Thinking {
  public readonly ms: number;
  public readonly threads: number;
  private readonly settings: Readonly<Record<string, number>>;

  constructor(changes: string) {
    const settings = new Map<string, number>(Object.entries(SETTINGS).map(([name, [usual]]) => [name, usual]));
    for (const change of changes.split(/[ ,;]+/).filter((text) => text !== '')) {
      const [name, value] = change.split('=');
      const most = Object.entries(SETTINGS).find(([known]) => known === name)?.[1][1] ?? -1;
      if (value === undefined || value === '' || !(Number(value) >= 0 && Number(value) <= most)) {
        const known = Object.entries(SETTINGS).map(([name, [, most]]) => `${name} up to ${most}`).join(', ');
        console.error(`bot: BOT_THINKING has ${change}, but only numbers for ${known} mean something`);
        continue;
      }
      settings.set(name, Number(value));
    }
    this.ms = settings.get('work') === 0 ? 0 : settings.get('ms') ?? 0;
    this.threads = Math.max(1, Math.floor(settings.get('threads') ?? 1));
    settings.delete('ms');
    settings.delete('threads');
    this.settings = Object.fromEntries(settings);
  }

  /** The number of the bot that plays games with so many players, see `BotThoughts.BOT`. */
  public static bot(players: number): number {
    return PLAYS[players];
  }

  /**
   * How a bot of this level thinks in a game with so many players: the first line of a question to the Rust bot, and the most milliseconds
   * for it.
   *
   * No level thinks more than the hardest.
   * `person`: a number that makes it misjudge other cards than another bot does, always the same ones in one game.
   */
  public at(players: number, level: BotLevel = HARDEST_BOT_LEVEL, person = 0): {plan: string, ms: number} {
    const {work = Infinity, misjudge = 0, ...others} = BOT_LEVELS[level - 1]?.play ?? {};
    const settings = {
      ...this.settings,
      ...others,
      work: Math.min(this.settings.work, work),
      ...BOTS[Thinking.bot(players)](players),
      ...misjudge === 0 ? {} : {misjudge, person},
    };
    return {plan: 'plan ' + Object.entries(settings).map(([name, value]) => `${name}=${value}`).join(' '), ms: work === 0 ? 0 : this.ms};
  }
}
