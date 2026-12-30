import {isDeepStrictEqual} from 'node:util';
import {BotMove} from '@/common/bot/BotThought';
import {Color} from '@/common/Color';
import {InputResponse} from '@/common/inputs/InputResponse';
import {LogMessageType} from '@/common/logs/LogMessageType';
import {Timer} from '@/common/Timer';
import {BotThoughts} from '@/server/bot/BotThoughts';
import {BotTurn} from '@/server/bot/BotTurn';
import {BotWords} from '@/server/bot/BotWords';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {Database} from '@/server/database/Database';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {finishedMoves} from '@/server/replay/ReplayService';
import {loadSandboxGame} from '@/server/replay/sandbox';
import {RecordedInput} from '@/server/rewind/RecordedInput';
import {stateHash} from '@/server/rewind/stateHash';
import {SerializedGame} from '@/server/SerializedGame';

/** What a seat remembers of the cards, as `BotTurn` keeps it. */
type Memory = {words?: string, opened: ReadonlyArray<IProjectCard>};

/** Thrown when bots of running games leave no time. */
export class Busy extends Error {}

/** A question that a person has answered, in a copy of the game that waits for the answer. */
export type AnsweredQuestion = {
  player: IPlayer;
  input: PlayerInput;
  response: InputResponse;
  /** The question for the Rust bot, and the answer in its words. */
  text: string;
  played: string;
};

/**
 * One seat of a finished game, followed from save to save.
 *
 * It asks the bot everything that the person was asked, with what could be seen from the seat then. That makes the memory that a
 * bot would have, as nobody has kept one for people.
 */
export class SeatWalk {
  /** The memory before the answers from the state of each save. */
  private readonly memories = new Map<number, Memory>();
  /** What the person answered first from the state of each save that was looked at. */
  private readonly turns = new Map<number, BotMove | undefined>();

  /** `quick` gives the answer of the bot without thinking ahead. */
  constructor(
    public readonly game: IGame,
    private readonly color: Color,
    private readonly words: BotWords,
    private readonly quick: (text: string) => Promise<string>) {}

  /**
   * Calls `each` with every answer that the person gave from the state of save `saveId`. False when there is none.
   *
   * Rejects when that state can't be built again just as it was. Answers after the first one are left out then.
   */
  public async visit(saveId: number, each: (question: AnsweredQuestion) => Promise<void>): Promise<boolean> {
    const own = Array.from((await SeatWalk.generations(this.game, this.color)).keys());
    const last = own.indexOf(saveId);
    if (last === -1) {
      return false;
    }
    let memory: Memory = {opened: []};
    for (const id of own.slice(0, last)) {
      const known = this.memories.get(id) ?? memory;
      this.memories.set(id, known);
      const next = own[own.indexOf(id) + 1];
      memory = this.memories.get(next) ?? await this.step(id, known);
      this.memories.set(next, memory);
    }
    this.memories.set(own[last + 1], await this.step(saveId, memory, each));
    return true;
  }

  /** The turns that the person took after the one of save `saveId`, until that generation ended. */
  public async turnsAfter(saveId: number): Promise<ReadonlyArray<BotMove>> {
    const generations = await SeatWalk.generations(this.game, this.color);
    const later = Array.from(generations).filter(([id, generation]) => id > saveId && generation === generations.get(saveId));
    for (const [id] of later) {
      if (!this.turns.has(id)) {
        this.turns.set(id, await this.turn(id));
      }
    }
    return later.flatMap(([id]) => this.turns.get(id) ?? []);
  }

  /** The saves from which the player of this color made a move, in order, each with its generation. */
  public static async generations(game: IGame, color: Color): Promise<ReadonlyMap<number, number>> {
    const generations = new Map<number, number>();
    let generation = 1;
    for (const {saveId, movers, messages} of await finishedMoves(game) ?? []) {
      if (movers?.includes(color)) {
        generations.set(saveId, generation);
      }
      const started = messages.filter(({type}) => type === LogMessageType.NEW_GENERATION).map(({data}) => Number(data[0]?.value));
      generation = Math.max(generation, ...started);
    }
    return generations;
  }

  /** Lets the server do other things. Reading and loading a save take several milliseconds each. */
  private static breathe(): Promise<void> {
    return new Promise((resolve) => setImmediate(resolve));
  }

  /** A copy of the game as save `saveId` has it, the seat in it, and the answers that were given from there. */
  private async load(saveId: number) {
    const database = Database.getInstance();
    const next = Math.min(...(await database.getSaveIds(this.game.id)).filter((id) => id > saveId));
    const save = await database.getGameVersion(this.game.id, saveId);
    await SeatWalk.breathe();
    const inputs = (await database.getGameVersion(this.game.id, next)).inputs ?? [];
    await SeatWalk.breathe();
    const sandbox = Timer.keepingLastStop(() => loadSandboxGame(save));
    const player = sandbox.players.find(({color}) => color === this.color);
    if (player === undefined) {
      throw new Error('there is no such player');
    }
    return {save, inputs, sandbox, player};
  }

  /** The first thing that the person did from the state of a save, if it can be told. */
  private async turn(saveId: number): Promise<BotMove | undefined> {
    const {inputs, player} = await this.load(saveId);
    const input = player.getWaitingFor();
    const first = inputs.find(({playerId}) => playerId === player.id);
    try {
      return input === undefined || first === undefined ? undefined : BotThoughts.move(player, input, first.response);
    } catch {
      return undefined;
    }
  }

  /** Gives the answers from the state of a save again, and returns what the seat remembers then. */
  private async step(saveId: number, memory: Memory, each?: (question: AnsweredQuestion) => Promise<void>): Promise<Memory> {
    const {save, inputs, sandbox, player} = await this.load(saveId);
    player.botMemory = memory.words;
    const isRecorded = SeatWalk.stateCheck(save, sandbox);
    // A new game logs these after its first save, unless it was loaded again before the first answer
    if (saveId === 0 && inputs[0] !== undefined && !isRecorded(inputs[0])) {
      sandbox.logBotLevels();
    }
    const turn = new BotTurn(this.words, player, memory.opened);
    await SeatWalk.breathe();
    for (const recorded of inputs) {
      const actor = sandbox.players.find(({id}) => id === recorded.playerId);
      const input = actor?.getWaitingFor();
      if (actor === undefined || input === undefined || !isRecorded(recorded)) {
        if (each !== undefined && recorded === inputs[0]) {
          throw new Error(`the state after save ${saveId} isn't the recorded one`);
        }
        // The seat just remembers less
        break;
      }
      const played = actor === player ? await this.ask(turn, player, input, recorded, each) : undefined;
      Timer.keepingLastStop(() => actor.process(structuredClone(recorded.response)));
      if (actor === player) {
        turn.answered(played);
      }
    }
    return {words: player.botMemory, opened: turn.unremembered};
  }

  /**
   * Returns a check whether `sandbox`, just loaded from `save`, is now in the state in which an answer was recorded.
   *
   * Loading an older game adds what has come to games and players since. A game that was loaded while it ran was recorded with that,
   * and any other one without it.
   */
  private static stateCheck(save: SerializedGame, sandbox: IGame): (recorded: RecordedInput) => boolean {
    const added = <T extends object>(before: T, after: T) => (Object.keys(after) as Array<keyof T>).filter((key) => after[key] !== undefined && (before[key] ?? undefined) === undefined);
    // Only what is still as it was added: a change since then is one of the game
    const without = <T extends object>(now: T, before: T, keys: ReadonlyArray<keyof T>): T =>
      ({...now, ...Object.fromEntries(keys.filter((key) => isDeepStrictEqual(now[key], before[key])).map((key) => [key, undefined]))});
    const loaded = structuredClone(sandbox.serialize());
    const ofGame = added(save, loaded);
    const ofPlayers = loaded.players.map((player, i) => added(save.players[i], player));
    return ({stateHash: hash}) => {
      const now = sandbox.serialize();
      const asSaved = {...without(now, loaded, ofGame), gameOptions: save.gameOptions, players: now.players.map((player, i) => without(player, loaded.players[i], ofPlayers[i]))};
      return stateHash(asSaved) === hash || stateHash(now) === hash;
    };
  }

  private async ask(turn: BotTurn, player: IPlayer, input: PlayerInput, {response}: RecordedInput, each?: (question: AnsweredQuestion) => Promise<void>): Promise<string | undefined> {
    try {
      const text = turn.ask(input);
      const played = this.words.answer(player, input, response);
      await each?.({player, input, response, text, played});
      turn.remember((await this.quick(text)).split('\n')[1]);
      return played;
    } catch (e) {
      if (each !== undefined || e instanceof Busy) {
        throw e;
      }
      // Such as a card that the bot doesn't know
      return undefined;
    }
  }
}
