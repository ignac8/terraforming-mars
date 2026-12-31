import {Difficulty} from '../automa/AutomaTypes';
import {BoardName} from '../boards/BoardName';
import {CardName} from '../cards/CardName';
import {ColonyName} from '../colonies/ColonyName';
import {Color} from '../Color';
import {RandomMAOptionType} from '../ma/RandomMAOptionType';
import {AgendaStyle} from '../turmoil/Types';
import {GameId} from '../Types';
import {Expansions} from '../cards/GameModule';
import {CardRebalance} from '../cards/CardRebalance';
import {CustomMA} from '../ma/CustomMA';
import {ShowVP} from './ShowVP';
import {BotLevel} from '@/common/bot/BotLevel';

export interface NewPlayerModel {
  name: string;
  color: Color;
  beginner: boolean;
  handicap: number;
  first: boolean;
  /** True when the server plays this seat. */
  bot?: boolean;
  /** How well the bot plays. The `botLevel` of the game when it is absent. Without a bot it means nothing. */
  botLevel?: BotLevel;
}

export type EscapeVelocityOptions = {
  /** Time in minutes a player has to complete a game. */
  thresholdMinutes: number;
  /** Number of seconds a player gets back with every action. */
  bonusSectionsPerAction: number;
  /** Period in minutes after `escapeVelocityThreshold` after which player loses `escapeVelocityPenalty` VP. */
  penaltyPeriodMinutes: number;
  /** VP a player loses for every `escapeVelocityPeriod` minutes after `escapeVelocityThreshold`. */
  penaltyVPPerPeriod: number;
};

/**
 * Experimental game settings, still under development.
 *
 * Every option is optional, and an absent option is disabled, so experiments can come and go.
 */
export type ExperimentOptions = {
  /** True when each player must log in, and their seat belongs to the first logged-in user who opens it. */
  auth?: boolean;
};

/** The settings of a 1 player game played against MarsBot. */
export type AutomaOptions = {
  /** True when the game is played against MarsBot. */
  enabled: boolean;
  difficulty: Difficulty;
};

/**
 * Like GameOptions, but the data structure sent from the new game page.
 */
export type NewGameConfig = {
  players: Array<NewPlayerModel>;
  expansions: Expansions,
  boards: Array<BoardName>;
  seed: number;
  randomFirstPlayer: boolean;

  // boardName: BoardName;
  clonedGamedId: GameId | undefined;

  // Configuration
  undoOption: boolean;
  showTimers: boolean;
  fastModeOption: boolean;
  showVP: ShowVP;
  playerPasswords: boolean;
  incognito?: boolean;
  /** Tournament games only: ask for a judge link. */
  judgeLink?: boolean;

  // Extensions
  // aresHazards: boolean;
  aresExtremeVariant: boolean;
  politicalAgendasExtension: AgendaStyle;
  solarPhaseOption: boolean;
  removeNegativeGlobalEventsOption: boolean;
  modularMA: boolean;

  // Variants
  draftVariant: boolean;
  initialDraft: boolean; // initialDraftVariant: boolean;
  preludeDraftVariant: boolean;
  ceosDraftVariant: boolean;
  startingCorporations: number;
  shuffleMapOption: boolean;
  randomMA: RandomMAOptionType;
  includeFanMA: boolean,
  soloTR: boolean; // Solo victory by getting TR 63 by game end
  customCorporationsList: Array<CardName>;
  bannedCards: ReadonlyArray<CardName>;
  /** Absent when no card is changed. */
  cardRebalance?: CardRebalance;
  /** The level of the computer players that have none of their own, from before each had one. The hardest when it is absent. */
  botLevel?: BotLevel;
  includedCards: ReadonlyArray<CardName>;
  customColoniesList: ReadonlyArray<ColonyName>;
  customPreludes: Array<CardName>;
  requiresMoonTrackCompletion: boolean; // Moon must be completed to end the game
  requiresVenusTrackCompletion: boolean; // Venus must be completed to end the game
  moonStandardProjectVariant: boolean;
  moonStandardProjectVariant1: boolean;
  altVenusBoard: boolean;
  escapeVelocity: EscapeVelocityOptions | undefined;
  twoCorpsVariant: boolean;
  customCeos: Array<CardName>;
  startingCeos: number;
  startingPreludes: number;
  customMA?: CustomMA;
  automa?: AutomaOptions;
  experiment?: ExperimentOptions;
}
