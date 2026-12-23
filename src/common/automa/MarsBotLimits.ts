import {MARSBOT_BOARD_NAMES} from '@/common/automa/MarsBotBoards';
import {BoardName} from '@/common/boards/BoardName';
import {Expansion} from '@/common/cards/GameModule';

/** The boards a MarsBot game can be created on: every map with a MarsBot board. */
export const MARSBOT_BOARD_CHOICES: ReadonlyArray<BoardName> = MARSBOT_BOARD_NAMES;

/** The expansions a MarsBot game can be played with. */
export const MARSBOT_EXPANSIONS: ReadonlyArray<Expansion> = ['corpera', 'promo', 'venus', 'colonies', 'prelude', 'prelude2', 'turmoil', 'extras'];
