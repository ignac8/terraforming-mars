import {BoardName} from '@/common/boards/BoardName';
import {Expansion} from '@/common/cards/GameModule';

/** The boards a MarsBot game can be played on. */
export const MARSBOT_BOARD_CHOICES: ReadonlyArray<BoardName> = [BoardName.THARSIS];

/** The expansions a MarsBot game is played with. */
export const MARSBOT_EXPANSIONS: ReadonlyArray<Expansion> = ['corpera', 'prelude', 'prelude2'];
