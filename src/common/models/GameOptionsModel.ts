import {BoardName} from '../boards/BoardName';
import {RandomMAOptionType} from '../ma/RandomMAOptionType';
import {AgendaStyle} from '../turmoil/Types';
import {CardName} from '../cards/CardName';
import {CardRebalance} from '../cards/CardRebalance';
import {AutomaOptions, EscapeVelocityOptions, ExperimentOptions} from '../game/NewGameConfig';
import {ColonyName} from '../colonies/ColonyName';
import {GameId} from '../Types';
import {ShowVP} from '../game/ShowVP';
import {Expansions} from '@/common/cards/GameModule';
import {BotLevel} from '@/common/bot/BotLevel';

export type GameOptionsModel = {
  aresExtremeVariant: boolean,
  altVenusBoard: boolean,
  boardName: BoardName,
  /** How many players are bots. Absent when there are none. */
  bots?: number,
  /** How well each of them plays, by name. Absent when there are none. */
  botLevels?: ReadonlyArray<{name: string, level: BotLevel}>,
  bannedCards: ReadonlyArray<CardName>;
  cardRebalance: CardRebalance,
  expansions: Expansions,
  draftVariant: boolean,
  escapeVelocity?: EscapeVelocityOptions,
  experiment?: ExperimentOptions,
  fastModeOption: boolean,
  includedCards: ReadonlyArray<CardName>;
  includeFanMA: boolean,
  initialDraftVariant: boolean,
  preludeDraftVariant: boolean,
  ceosDraftVariant: boolean,
  politicalAgendasExtension: AgendaStyle,
  removeNegativeGlobalEvents: boolean,
  showVP: ShowVP,
  playerPasswords: boolean,
  incognito: boolean,
  showTimers: boolean,
  shuffleMapOption: boolean,
  solarPhaseOption: boolean,
  soloTR: boolean,
  randomMA: RandomMAOptionType,
  requiresMoonTrackCompletion: boolean,
  requiresVenusTrackCompletion: boolean,
  twoCorpsVariant: boolean,
  undoOption: boolean,
  judgeUndo: boolean,
  automa: AutomaOptions,

  // These are only supplied for the JSON, and
  // some of them can be a bit large.
  aresHazards: boolean,
  clonedGamedId?: GameId,
  customCeos: ReadonlyArray<CardName>;
  customColoniesList: ReadonlyArray<ColonyName>;
  customCorporationsList: ReadonlyArray<CardName>;
  customPreludes: ReadonlyArray<CardName>;
  modularMA: boolean,
  moonStandardProjectVariant: boolean,
  moonStandardProjectVariant1: boolean,
  startingCeos: number,
  startingCorporations: number,
  startingPreludes: number,
}
