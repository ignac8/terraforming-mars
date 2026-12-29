import {BoardName} from '../boards/BoardName';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';

/**
 * Maps with a MarsBot board.
 *
 * Terra Cimmeria and Vastitas Borealis are the official Nova maps. No rulebook has a board for Amazonis Planitia: that one is our own design.
 */
export const MARSBOT_BOARD_NAMES: ReadonlyArray<BoardName> = [
  BoardName.THARSIS,
  BoardName.HELLAS,
  BoardName.ELYSIUM,
  BoardName.UTOPIA_PLANITIA,
  BoardName.VASTITAS_BOREALIS,
  BoardName.TERRA_CIMMERIA,
  BoardName.AMAZONIS_PLANITIA,
];

/**
 * Returns true when the Milestones & Awards expansion keeps MarsBot off `board`.
 *
 * With it MarsBot uses the Tharsis board whatever the map (rulebook C, p.13), which doesn't fit Amazonis
 * Planitia's bigger one. The expansion is off without random milestones and awards, whatever `modularMA` says.
 */
export function modularMABlocksMarsBot(board: BoardName, options: {readonly modularMA: boolean, readonly randomMA: RandomMAOptionType}): boolean {
  return board === BoardName.AMAZONIS_PLANITIA && options.modularMA && options.randomMA !== RandomMAOptionType.NONE;
}
