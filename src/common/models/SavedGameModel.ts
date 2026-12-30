import {BoardName} from '@/common/boards/BoardName';
import {GameId} from '@/common/Types';

/** A saved game that a new one can be dealt like. */
export type SavedGameModel = {
  id: GameId;
  board: BoardName;
  generation: number;
  /** The number of seats. */
  players: number;
  /** The seat of the person among them, from 0. */
  seat: number;
  createdTimeMs: number;
};
