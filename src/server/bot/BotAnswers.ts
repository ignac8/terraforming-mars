import prometheus from '@prometheus-io/client';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {BotRules} from './BotRules';

/** How an answer came about: `rust` as usual. The others only after something went wrong, in this order. */
export type Way = 'rust' | 'again' | 'without thinking' | 'plain';

const metrics = {
  answers: new prometheus.Counter({
    name: 'bot_answers',
    help: 'Answers of bots. All but rust came after a failure.',
    labelNames: ['way'] as const,
    registers: [prometheus.register],
  }),
  failures: new prometheus.Counter({
    name: 'bot_failures',
    help: 'Attempts to answer that failed. The way "thread": something went wrong in one thread, but another one had the answer.',
    labelNames: ['way', 'reason'] as const,
    registers: [prometheus.register],
  }),
  seconds: new prometheus.Histogram({
    name: 'bot_answer_seconds',
    help: 'From a question to the answer of the bot, with the wait for its thread, but without the pause before a move.',
    buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 4, 8, 16, 32],
    registers: [prometheus.register],
  }),
};

const CHANGED = 'a card or rule has changed';

/** What the messages of errors tell about the reason. */
const REASONS: ReadonlyArray<[string, RegExp]> = [
  ['stuck', /is stuck/],
  ['crash', /RuntimeError|thread of the bot has ended/],
  ['no bot file', /ENOENT|WebAssembly/],
  [CHANGED, /the game has|does not know|has no words/],
  ['middle of an effect', /without what came before/],
  ['not allowed', /isn't allowed/],
];

/** So many plain answers in a row mean that whatever is wrong stays wrong. */
const PLAIN_IN_A_ROW = 4;

/** Counts how answers of bots came about, and logs those that weren't the Rust bot's. */
export class BotAnswers {
  /** How many plain answers there were for each reason. */
  private readonly plain = new WeakMap<IGame, Map<string, number>>();
  private readonly plainInARow = new WeakMap<IPlayer, number>();
  private readonly lost = new WeakSet<IGame>();
  /** What has gone wrong in single threads since the server started. */
  private static readonly threadReasons = new Set<string>();

  private static reasonOf(error: unknown): string {
    const text = String(error);
    return REASONS.find(([, pattern]) => pattern.test(text))?.[0] ?? 'other';
  }

  /** Something went wrong in a thread, but the question has its answer from another one. Logged once for each reason. */
  public static threadFailed(this: void, error: Error): void {
    const reason = BotAnswers.reasonOf(error);
    metrics.failures.inc({way: 'thread', reason});
    if (!BotAnswers.threadReasons.has(reason)) {
      BotAnswers.threadReasons.add(reason);
      console.error('bot: something went wrong in one of its threads, the others go on. More of the same only counts in bot_failures', error);
    }
  }

  /** An attempt failed. Gives the reason in a few words. */
  public failed(way: Way, error: unknown): string {
    const reason = BotAnswers.reasonOf(error);
    metrics.failures.inc({way, reason});
    if (reason === CHANGED) {
      BotRules.INSTANCE.changed(String(error));
    }
    return reason;
  }

  /** The game has taken an answer after so many milliseconds. `reason` and `error`: the last failure before it. */
  public taken(way: Way, player: IPlayer, input: PlayerInput, ms: number, reason: string | undefined, error: unknown): void {
    metrics.answers.inc({way});
    metrics.seconds.observe(ms / 1000);
    if (way !== 'plain') {
      this.plainInARow.delete(player);
      return;
    }
    const {game} = player;
    const counts = this.plain.get(game) ?? new Map<string, number>();
    this.plain.set(game, counts.set(reason ?? 'other', (counts.get(reason ?? 'other') ?? 0) + 1));
    const all = Array.from(counts, ([why, count]) => `${why}: ${count}`).join(', ');
    console.error(`bot: plain answer to ${input.type} for ${player.id} of ${game.id}. In this game so far: ${all}`);
    const inARow = (this.plainInARow.get(player) ?? 0) + 1;
    this.plainInARow.set(player, inARow);
    if (inARow >= PLAIN_IN_A_ROW && !this.lost.has(game)) {
      this.lost.add(game);
      console.error(`bot: !!!!!!!!!! A BOT ONLY PASSES in ${game.id}: its last ${inARow} answers were plain ones. Reason: ${reason ?? 'other'}`, error);
    }
  }
}
