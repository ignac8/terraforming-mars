import {IDatabase} from '@/server/database/IDatabase';
import {RecordedInput} from '@/server/rewind/RecordedInput';
import {SerializedGame} from '@/server/SerializedGame';
import {MoveMarkKey} from './MoveMark';

/**
 * Where a bot stood when it made a move that somebody has marked as bad.
 *
 * It has the hidden cards of all players, so only the operator of the server may get it.
 */
export type MarkedPosition = {
  /** The save that the bot moved from. */
  save: SerializedGame;
  /** All answers that were given before the next save. The bot had seen those that come before its own. */
  answers: ReadonlyArray<RecordedInput>;
};

/** Copies the positions of marked moves, as the saves in the middle of a game are deleted some days after its end. */
export class MarkedPositions {
  /** The position of a marked move, from the saves of the game. Rejects when they are gone. */
  public static async read(database: IDatabase, {gameId, saveId, index}: MoveMarkKey): Promise<MarkedPosition> {
    const save = await database.getGameVersion(gameId, saveId);
    const later = (await database.getSaveIds(gameId)).filter((id) => id > saveId);
    const answers = (await database.getGameVersion(gameId, Math.min(...later))).inputs ?? [];
    // Once the saves in between are deleted, the next one is that of another move.
    if (answers.filter(({thought}) => thought !== undefined).length <= index) {
      throw new Error(`The answers after save ${saveId} of ${gameId} are gone`);
    }
    return {save, answers};
  }

  /** Copies the position of one mark. A failure is only logged: `keepAll` tries again. */
  public static async keep(database: IDatabase, key: MoveMarkKey): Promise<void> {
    try {
      await database.saveMarkedPosition(key, await MarkedPositions.read(database, key));
    } catch (err) {
      console.warn(`unable to keep the position of a marked move: ${key.gameId}, save ${key.saveId}`, err);
    }
  }

  /** Copies the positions that are still missing. It never fails, so that whatever follows can delete old saves. */
  public static async keepAll(database: IDatabase): Promise<void> {
    try {
      for (const mark of await database.getMarksWithoutPosition()) {
        await MarkedPositions.keep(database, mark);
      }
    } catch (err) {
      console.warn('unable to look for marked moves without a position', err);
    }
  }
}
