import {BoardName} from '@/common/boards/BoardName';
import {DEFAULT_EXPANSIONS} from '@/common/cards/GameModule';
import {BotSetup, whyBotsCannotPlay} from '@/common/game/validateNewGameConfig';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';

/** A game that bots play. */
const USUAL: BotSetup = {
  players: [{bot: false, beginner: false}, {bot: true, beginner: false}],
  expansions: {...DEFAULT_EXPANSIONS, corpera: true},
  boards: [BoardName.THARSIS],
  shuffleMapOption: false,
  solarPhaseOption: false,
  twoCorpsVariant: false,
  startingCorporations: 2,
  randomMA: RandomMAOptionType.NONE,
  customCorporationsList: [],
  includedCards: [],
  bannedCards: [],
  initialDraft: false,
  fastModeOption: false,
};

/** Whether the site lets bots play a game that is like a usual one but for `changes`. What bots don't play yet can differ without harm. */
export function botsPlay(changes: Partial<Pick<BotSetup, 'boards' | 'expansions' | 'solarPhaseOption' | 'randomMA'>>): boolean {
  const setup = {...USUAL, ...changes};
  // Tournament rules replace the expansions, and nobody would look at them
  return whyBotsCannotPlay({...setup, expansions: {...setup.expansions, tournament: false}}) === '';
}
