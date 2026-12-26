import {GameLoader} from '@/server/database/GameLoader';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {isTableLocked} from '@/server/rewind/tableLock';
import {InputResponse} from '@/common/inputs/InputResponse';
import {Phase} from '@/common/Phase';
import {GameId} from '@/common/Types';
import {chooseAnswer} from './chooseAnswer';
import {fallbackAnswer, passAnswer} from './fallbackAnswer';
import {MIND} from './Mind';
import {View} from './View';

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
  /** Games in which a bot is about to move. */
  private readonly awake = new Set<GameId>();
  private readonly failures = new WeakMap<IGame, number>();

  /** Runs `f` once after `ms`. Specs replace it. */
  public schedule = (f: () => void, ms: number): void => void setTimeout(f, ms).unref();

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
    this.schedule(() => void this.move(game.id), pause);
  }

  /** Forgets which games are awake, as a server restart does. */
  public resetForTesting(): void {
    this.awake.clear();
  }

  private async move(gameId: GameId): Promise<void> {
    let game: IGame | undefined;
    try {
      // Always the game that is served now: a rewind may have replaced it, and an idle one gets its log back.
      game = await GameLoader.getInstance().getGame(gameId);
    } catch (e) {
      console.error(`bot: unable to load ${gameId}`, e);
    }
    this.awake.delete(gameId);
    if (game === undefined) {
      return;
    }
    const bot = waitingBot(game);
    if (bot !== undefined && !game.frozen && !isHeld(game)) {
      if (this.answer(bot)) {
        this.failures.delete(game);
      } else {
        const failures = (this.failures.get(game) ?? 0) + 1;
        this.failures.set(game, failures);
        if (failures >= MOST_FAILURES) {
          return;
        }
      }
    }
    this.wake(game);
  }

  /** Answers what `player` is asked. False when the game took none of the answers. */
  private answer(player: IPlayer): boolean {
    const input = player.getWaitingFor();
    if (input === undefined) {
      return true;
    }
    let reported = this.failures.has(player.game);
    for (const answer of this.answers(input, player)) {
      try {
        const response = answer();
        if (response === undefined) {
          continue;
        }
        player.process(response);
        return true;
      } catch (e) {
        if (!reported) {
          reported = true;
          console.error(`bot: no good answer to ${input.type} for ${player.id} of ${player.game.id}`, input.title, e);
        }
      }
    }
    return false;
  }

  private answers(input: PlayerInput, player: IPlayer): Array<() => InputResponse | undefined> {
    return [
      () => chooseAnswer(input, player, MIND),
      ...Array(FALLBACK_ANSWERS).fill(() => fallbackAnswer(input, new View(player, MIND))),
      () => passAnswer(input),
    ];
  }
}

export const botRunner = new BotRunner();

// The loader takes this as a hook instead of importing the bots, which would put them on an import cycle through Game.
GameLoader.setBotHook((game) => botRunner.wake(game));
