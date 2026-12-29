import {Difficulty} from '../automa/AutomaTypes';
import {BoardName} from '../boards/BoardName';
import {CardName} from '../cards/CardName';
import {ColonyName} from '../colonies/ColonyName';
import {Color} from '../Color';
import {RandomMAOptionType} from '../ma/RandomMAOptionType';
import {AgendaStyle} from '../turmoil/Types';
import {GameId} from '../Types';
import {Expansions} from '../cards/GameModule';
import {CustomMA} from '../ma/CustomMA';
import {ShowVP} from './ShowVP';

export interface NewPlayerModel {
  name: string;
  color: Color;
  beginner: boolean;
  handicap: number;
  first: boolean;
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
  /** True when MarsBot plays a corporation (rulebook B). Older saves lack it. */
  corporation?: boolean;
  /** How much Turmoil takes off MarsBot's starting TR: 10, or 7 for a harder game (rulebook C, p.6-7). Older saves lack it. */
  turmoilTRReduction?: 7 | 10;
  /** How many MarsBot delegates start in random parties, for a harder game (rulebook C, p.7). Older saves lack it. */
  turmoilSetupDelegates?: 0 | 1 | 2;
  /** True when MarsBot's final greeneries skip its corporation's track cubes, a house rule. Older saves lack it. */
  finalGreeneryNoCorpEffects?: boolean;
  /** True when MarsBot's leftover Colonies resources and floaters score VP, a house rule. Older saves lack it. */
  colonyVP?: boolean;
  /** True when MarsBot doesn't win at the generation limit, a house rule. Older saves lack it. */
  noGenerationLimit?: boolean;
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
  customCorporationsList: ReadonlyArray<CardName>;
  bannedCards: ReadonlyArray<CardName>;
  includedCards: ReadonlyArray<CardName>;
  customColoniesList: ReadonlyArray<ColonyName>;
  customPreludes: ReadonlyArray<CardName>;
  requiresMoonTrackCompletion: boolean; // Moon must be completed to end the game
  requiresVenusTrackCompletion: boolean; // Venus must be completed to end the game
  moonStandardProjectVariant: boolean;
  moonStandardProjectVariant1: boolean;
  altVenusBoard: boolean;
  escapeVelocity: EscapeVelocityOptions | undefined;
  twoCorpsVariant: boolean;
  keepReplacedCards?: boolean;
  customCeos: ReadonlyArray<CardName>;
  startingCeos: number;
  startingPreludes: number;
  customMA?: CustomMA;
  automa?: AutomaOptions;
  experiment?: ExperimentOptions;
}
