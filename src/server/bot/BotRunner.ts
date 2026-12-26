import {randomInt} from 'node:crypto';
import {GameLoader} from '@/server/database/GameLoader';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {isTableLocked} from '@/server/rewind/tableLock';
import {Phase} from '@/common/Phase';
import {GameId} from '@/common/Types';
import {BotAnswers, Way} from './BotAnswers';
import {BotTurn} from './BotTurn';
import {BotWords} from './BotWords';
import {RustBot} from './RustBot';
import {Thinking} from './Thinking';
import cards from './cards.json';
import {fallbackAnswer, passAnswer} from './fallbackAnswer';

const WITHOUT_THINKING = new Thinking('work=0');

/** So that people can follow what a bot does in its turn. */
const TURN_PAUSE_MS = 1000;
/** Before any other answer, such as a card to draft. */
const OTHER_PAUSE_MS = 300;
/** Before looking again at a table where a rewind runs or people vote about one. */
const HELD_PAUSE_MS = 1000;
/** After a failure. It doubles with each one up to the longest pause. */
const RETRY_PAUSE_MS = 5000;
const LONGEST_RETRY_PAUSE_MS = 5 * 60_000;
/** After so many failures in a row it waits for the next visit to the game, so that an abandoned one can leave the memory. */
const MOST_FAILURES = 8;
const FALLBACK_ANSWERS = 10;

/**
 * The bot that has to answer next.
 *
 * The first player's turn comes first, so that it isn't always the same seat that picks its corporation before the
 * other bots. The question whether to draft another card after all is optional, so it never needs an answer.
 */
function waitingBot(game: IGame): IPlayer | undefined {
  return game.playersInGenerationOrder.find((player) => {
    const input = player.getWaitingFor();
    return player.isBot && input !== undefined && input.optional !== true;
  });
}

/** Whether a bot may not move for now. A move would end an open vote about a rewind before people have voted. */
function isHeld(game: IGame): boolean {
  return isTableLocked(game.id) || game.rewindVote !== undefined;
}

/**
 * Plays the seats of the bots in all games on this server.
 *
 * It answers one question at a time, each in its own turn of the event loop and after a pause, through the same
 * `process` call as a person's answer. Nothing about it is saved: a game that is loaded again is woken again.
 */
export class BotRunner {
  /** Games in which a bot is about to move or thinks. */
  private readonly awake = new Set<GameId>();
  private readonly failures = new WeakMap<IGame, number>();
  private readonly turns = new WeakMap<IPlayer, BotTurn>();
  private readonly words = new BotWords(cards);
  private readonly answers = new BotAnswers();

  constructor(public rustBot: Pick<RustBot, 'answer'> = new RustBot(), public thinking = new Thinking(process.env.BOT_THINKING ?? '')) {}

  /** Runs `f` once after `ms`. Specs replace it. */
  public schedule = (f: () => Promise<void>, ms: number): void => void setTimeout(f, ms).unref();

  /**
   * Has the bots of `game` answer, if they are asked anything.
   *
   * It may be called at any time and as often as wanted: a game that is awake stays as it is.
   */
  public wake(game: IGame): void {
    const bot = waitingBot(game);
    if (bot === undefined || this.awake.has(game.id) || game.phase === Phase.END || game.frozen || game.retired || game.isSandbox) {
      return;
    }
    const failures = this.failures.get(game) ?? 0;
    const pause = failures > 0 ? Math.min(LONGEST_RETRY_PAUSE_MS, RETRY_PAUSE_MS * Math.pow(2, failures - 1)) :
      isHeld(game) ? HELD_PAUSE_MS :
        game.phase === Phase.ACTION && game.activePlayer === bot ? TURN_PAUSE_MS : OTHER_PAUSE_MS;
    this.awake.add(game.id);
    this.schedule(() => this.move(game.id), pause);
  }

  /** Forgets which games are awake, as a server restart does. */
  public resetForTesting(): void {
    this.awake.clear();
  }

  private async move(gameId: GameId): Promise<void> {
    const game = await this.load(gameId);
    const bot = game === undefined ? undefined : waitingBot(game);
    let rests = game === undefined;
    if (game !== undefined && bot !== undefined && !game.frozen && !isHeld(game)) {
      if (await this.answer(bot)) {
        this.failures.delete(game);
      } else {
        const failures = (this.failures.get(game) ?? 0) + 1;
        this.failures.set(game, failures);
        rests = failures >= MOST_FAILURES;
      }
    }
    this.awake.delete(gameId);
    if (!rests) {
      // A rewind may have replaced the game while the bot thought
      const now = await this.load(gameId);
      if (now !== undefined) {
        this.wake(now);
      }
    }
  }

  /** Always the game that is served now: a rewind may have replaced it, and an idle one gets its log back. */
  private async load(gameId: GameId): Promise<IGame | undefined> {
    try {
      return await GameLoader.getInstance().getGame(gameId);
    } catch (e) {
      console.error(`bot: unable to load ${gameId}`, e);
      return undefined;
    }
  }

  /** Answers what `player` is asked, if it still is when the answer is there. False when the game took none of the answers. */
  private async answer(player: IPlayer): Promise<boolean> {
    const {game} = player;
    const input = player.getWaitingFor();
    if (input === undefined) {
      return true;
    }
    const start = performance.now();
    let reported = this.failures.has(game);
    let reason: string | undefined;
    const report = (way: Way, e: unknown) => {
      reason = this.answers.failed(way, e);
      if (!reported) {
        reported = true;
        console.error(`bot: no good answer (${way}) to ${input.type} for ${player.id} of ${game.id}`, input.title, e);
      }
    };
    const turn = this.turns.get(player) ?? new BotTurn(this.words, player);
    this.turns.set(player, turn);
    for (const way of ['rust', 'again', 'without thinking'] as const) {
      try {
        const {plan, ms} = way === 'without thinking' ? WITHOUT_THINKING : this.thinking;
        const reply = await this.rustBot.answer({text: plan + '\n' + turn.ask(input), ms, seed: randomInt(2 ** 32)});
        const [answer, memory] = reply.split('\n');
        if (!await this.isStillAsked(player, input)) {
          return true;
        }
        turn.remember(memory);
        player.process(this.words.response(player, input, answer));
        turn.answered(answer);
        this.answers.taken(way, player, input, performance.now() - start, reason);
        return true;
      } catch (e) {
        report(way, e);
      }
    }
    if (!await this.isStillAsked(player, input)) {
      return true;
    }
    for (const plain of [() => passAnswer(input), ...Array(FALLBACK_ANSWERS).fill(() => fallbackAnswer(input, player))]) {
      try {
        const response = plain();
        if (response !== undefined) {
          player.process(response);
          turn.answered(undefined);
          this.answers.taken('plain', player, input, performance.now() - start, reason);
          return true;
        }
      } catch (e) {
        report('plain', e);
      }
    }
    return false;
  }

  /** Whether an answer that took time still counts: meanwhile there can have been a rewind, a freeze or a vote. */
  private async isStillAsked(player: IPlayer, input: PlayerInput): Promise<boolean> {
    const {game} = player;
    const isServed = await GameLoader.getInstance().isServed(game);
    return isServed && player.getWaitingFor() === input && !game.frozen && !game.retired && !isHeld(game);
  }
}

export const botRunner = new BotRunner();

// The loader takes this as a hook instead of importing the bots, which would put them on an import cycle through Game.
GameLoader.setBotHook((game) => botRunner.wake(game));
