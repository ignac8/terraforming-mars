import {createHash, randomInt} from 'node:crypto';
import {GameLoader} from '@/server/database/GameLoader';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {isTableLocked} from '@/server/rewind/tableLock';
import {BotThought} from '@/common/bot/BotThought';
import {InputResponse} from '@/common/inputs/InputResponse';
import {Phase} from '@/common/Phase';
import {GameId} from '@/common/Types';
import {BotAnswers, Way} from './BotAnswers';
import {BotRules} from './BotRules';
import {BotThoughts} from './BotThoughts';
import {BotTurn} from './BotTurn';
import {BotWords} from './BotWords';
import {Question, RustBot} from './RustBot';
import {Thinking} from './Thinking';
import cards from './cards.json';
import {endTurnAnswer, fallbackAnswer, passAnswer} from './fallbackAnswer';

const WITHOUT_THINKING = new Thinking('work=0');

/** So that people can follow what a bot does in its turn, it takes at least so long. Thinking counts. */
const TURN_MS = 1000;
/** Any other answer, such as a card to draft. */
const OTHER_MS = 300;
/** When all people have passed, they can only wait until the bots have too. So bots take a smaller part of the time for each move. */
const SHARES_AFTER_PEOPLE = 3;
/** Before looking again at a table where a rewind runs or people vote about one. */
const HELD_PAUSE_MS = 1000;
/** After a failure. It doubles with each one up to the longest pause. */
const RETRY_PAUSE_MS = 5000;
const LONGEST_RETRY_PAUSE_MS = 5 * 60_000;
/** After so many failures in a row it waits for the next visit to the game, so that an abandoned one can leave the memory. */
const MOST_FAILURES = 8;
const FALLBACK_ANSWERS = 10;
/** After so many attempts in a row that got stuck, bots don't think for a while, since each one holds up the bots of all games. */
const MOST_STUCK = 3;
const REST_MS = 10 * 60_000;
/** The same for answers without thinking. Without them bots only pass, so this rest is short. */
const QUICK_REST_MS = 30_000;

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

/**
 * The most milliseconds to think about what a bot of `game` is asked now, when `ms` are the most for any question.
 *
 * So far it is the same for every kind of question and in every generation. Questions that people wait for together share the time.
 */
function timeToThink(game: IGame, ms: number): number {
  if (game.phase !== Phase.ACTION) {
    // All bots are asked at the same moment, such as for a card to draft
    return ms / game.players.filter((player) => player.isBot).length;
  }
  const havePeoplePassed = game.players.every((player) => player.isBot || game.hasPassedThisActionPhase(player));
  return havePeoplePassed ? ms / SHARES_AFTER_PEOPLE : ms;
}

/** A number that belongs to this seat in this game, also after a restart of the server. */
function personOf(player: IPlayer): number {
  return createHash('sha256').update(player.id).digest().readUIntBE(0, 3);
}

/** Whether a bot may not move for now. A move would end an open vote about a rewind before people have voted. */
function isHeld(game: IGame): boolean {
  return isTableLocked(game.id) || game.rewindVote !== undefined;
}

/**
 * Plays the seats of the bots in all games on this server.
 *
 * It answers one question at a time, each in its own turn of the event loop and not too fast to follow, through the same
 * `process` call as a person's answer. Nothing about it is saved: a game that is loaded again is woken again.
 */
export class BotRunner {
  /** Games in which a bot is about to move or thinks. */
  private readonly awake = new Set<GameId>();
  private readonly failures = new WeakMap<IGame, number>();
  private readonly turns = new WeakMap<IPlayer, BotTurn>();
  private readonly words = new BotWords(cards);
  private readonly thoughts = new BotThoughts(this.words);
  private readonly answers = new BotAnswers();
  /** Attempts in a row that got stuck, and until when there are no more, with thinking and without. */
  private readonly stuck = {thinking: {count: 0, until: 0}, quick: {count: 0, until: 0}};

  constructor(public thinking = new Thinking(process.env.BOT_THINKING ?? ''), public rustBot: Pick<RustBot, 'answer'> = new RustBot(thinking.threads)) {}

  /** How many questions the Rust bot has now. */
  private questions = 0;
  /** Called whenever a bot begins to think, so that whatever is less important makes way. */
  public onThinking: () => void = () => {};

  /** Whether a bot of a running game thinks right now. */
  public get isThinking(): boolean {
    return this.questions > 0;
  }

  /** Runs `f` once after `ms`. Specs replace it. */
  public schedule = (f: () => Promise<void>, ms: number): void => void setTimeout(f, ms).unref();
  /** Waits. Specs replace it. */
  public pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms).unref());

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
      isHeld(game) ? HELD_PAUSE_MS : 0;
    this.awake.add(game.id);
    this.schedule(() => this.move(game.id), pause);
  }

  /** Forgets which games are awake and what got stuck, as a server restart does. */
  public resetForTesting(): void {
    this.awake.clear();
    Object.values(this.stuck).forEach((stuck) => Object.assign(stuck, {count: 0, until: 0}));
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
    const {game, botLevel} = player;
    const input = player.getWaitingFor();
    if (input === undefined) {
      return true;
    }
    const start = performance.now();
    const least = start + (game.phase === Phase.ACTION && game.activePlayer === player ? TURN_MS : OTHER_MS);
    const {plan, ms: most} = this.thinking.at(game.players.length, botLevel, personOf(player));
    const end = start + timeToThink(game, most);
    let reported = this.failures.has(game);
    let reason: string | undefined;
    let error: unknown;
    const report = (way: Way, e: unknown) => {
      reason = this.answers.failed(way, e);
      error = e;
      if (!reported) {
        reported = true;
        console.error(`bot: no good answer (${way}) to ${input.type} for ${player.id} of ${game.id}`, input.title, e);
      }
    };
    const turn = this.turns.get(player) ?? new BotTurn(this.words, player);
    this.turns.set(player, turn);
    // Such as the last card of a pack. Nothing went wrong then, but there is nothing to think about either
    const isUnknown = this.words.isAboutUnknownCards(input);
    for (const way of isUnknown ? [] : ['rust', 'again', 'without thinking'] as const) {
      const stuck = way === 'without thinking' ? this.stuck.quick : this.stuck.thinking;
      if (performance.now() < stuck.until) {
        reason ??= 'stuck';
        continue;
      }
      try {
        const how = way === 'without thinking' ? WITHOUT_THINKING.at(game.players.length, botLevel, personOf(player)).plan : plan;
        const ms = way === 'without thinking' ? 0 : Math.max(0, end - performance.now());
        // Only the first attempt has to say why, so that nothing that goes wrong with it can cost the answer
        const why = way === 'rust' ? ' why=1' : '';
        const reply = await this.ask({program: BotWords.program(game), text: how + why + '\n' + turn.ask(input), ms, seed: randomInt(2 ** 32)});
        stuck.count = 0;
        const lines = reply.split('\n');
        const thought = lines.findIndex((line) => line.startsWith('thought '));
        const [answer, memory, ...differences] = thought === -1 ? lines : lines.slice(0, thought);
        BotRules.INSTANCE.changed(...differences.map((one) => this.words.difference(one)));
        const took = performance.now() - start;
        if (!await this.isStillAsked(player, input, least)) {
          return true;
        }
        turn.remember(memory);
        const response = this.words.response(player, input, answer);
        const told = thought === -1 ? [`thought ${way === 'without thinking' ? 'quick' : 'untold'} 0 1`] : lines.slice(thought);
        this.process(player, response, this.thoughts.of(player, input, response, told));
        turn.answered(answer);
        this.answers.taken(way, player, input, took, reason, error);
        // For the diagnostics of the Android app: how it stopped to think, the games it imagined and the moves it tried
        if (process.env.LOG_BOT_TIMES === '1') {
          console.log(`bot: ${told[0]} in ${Math.round(took)} ms`);
        }
        return true;
      } catch (e) {
        report(way, e);
        if (reason === 'stuck' && ++stuck.count >= MOST_STUCK) {
          stuck.count = 0;
          const rest = way === 'without thinking' ? QUICK_REST_MS : REST_MS;
          stuck.until = performance.now() + rest;
          console.error(`bot: stuck ${MOST_STUCK} times in a row. No more answers ${way === 'without thinking' ? 'from the Rust bot' : 'with thinking'} for ${rest / 1000} seconds`);
        }
      }
    }
    if (!await this.isStillAsked(player, input, least)) {
      return true;
    }
    for (const plain of [() => endTurnAnswer(input), () => passAnswer(input), ...Array(FALLBACK_ANSWERS).fill(() => fallbackAnswer(input, player))]) {
      try {
        const response = plain();
        if (response !== undefined) {
          this.process(player, response, this.thoughts.of(player, input, response, []));
          turn.answered(undefined);
          if (!isUnknown) {
            this.answers.taken('plain', player, input, performance.now() - start, reason, error);
          }
          return true;
        }
      } catch (e) {
        report('plain', e);
      }
    }
    return false;
  }

  private async ask(question: Question): Promise<string> {
    this.questions++;
    this.onThinking();
    try {
      return await this.rustBot.answer(question);
    } finally {
      this.questions--;
    }
  }

  /** Gives the answer to the game, which keeps the thought in its next save. */
  private process(player: IPlayer, response: InputResponse, thought: BotThought | undefined): void {
    player.botThought = thought;
    try {
      player.process(response);
    } finally {
      player.botThought = undefined;
    }
  }

  /** Waits until `from` and tells whether an answer still counts: meanwhile there can have been a rewind, a freeze or a vote. */
  private async isStillAsked(player: IPlayer, input: PlayerInput, from: number): Promise<boolean> {
    await this.pause(Math.max(0, from - performance.now()));
    const {game} = player;
    const isServed = await GameLoader.getInstance().isServed(game);
    return isServed && player.getWaitingFor() === input && !game.frozen && !game.retired && !isHeld(game);
  }
}

export const botRunner = new BotRunner();

// The loader takes this as a hook instead of importing the bots, which would put them on an import cycle through Game.
GameLoader.setBotHook((game) => botRunner.wake(game));
