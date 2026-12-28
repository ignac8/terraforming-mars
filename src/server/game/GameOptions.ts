import * as constants from '../../common/constants';
import {BoardName} from '../../common/boards/BoardName';
import {CardName} from '../../common/cards/CardName';
import {ColonyName} from '../../common/colonies/ColonyName';
import {GameId} from '../../common/Types';
import {RandomMAOptionType} from '../../common/ma/RandomMAOptionType';
import {AgendaStyle} from '../../common/turmoil/Types';
import {DEFAULT_EXPANSIONS, Expansions} from '../../common/cards/GameModule';
import {EscapeVelocityOptions, ExperimentOptions} from '../../common/game/NewGameConfig';
import {CardRebalance} from '../../common/cards/CardRebalance';
import {CustomMA} from '../../common/ma/CustomMA';
import {ShowVP} from '../../common/game/ShowVP';
import {BotLevel} from '@/common/bot/BotLevel';

export type GameOptions = {
  boardName: BoardName;
  clonedGamedId: GameId | undefined;

  // Configuration
  undoOption: boolean;
  showTimers: boolean;
  fastModeOption: boolean;
  showVP: ShowVP;
  /**
   * When set, each player page is claimed by the first visitor to open it, and
   * only requests carrying that seat's password may read or act on it.
   *
   * A claim is held in memory until the game is next saved, which in practice
   * is the claimant's first action. A server restart in between drops it and
   * the seat can be claimed again.
   */
  playerPasswords: boolean;
  /**
   * When set, players do not learn who sits where until the game ends.
   *
   * Only games of two or more players are incognito, and they always use `playerPasswords`.
   */
  incognito: boolean;

  // Expansion options
  aresHazards: boolean;
  aresExtremeVariant: boolean;
  politicalAgendasExtension: AgendaStyle;
  solarPhaseOption: boolean;
  removeNegativeGlobalEventsOption: boolean;
  /** Tournament games only: gives the game a judge id and so a read-only judge view. */
  judgeLink: boolean;
  /** Tournament games with a judge link only: the judge may freeze the game and rewind the table. */
  judgeUndo: boolean;

  expansions: Expansions,

  // Variants
  draftVariant: boolean;
  initialDraftVariant: boolean;
  preludeDraftVariant: boolean;
  ceosDraftVariant: boolean;
  // corporationsDraft: boolean;
  startingCorporations: number;
  shuffleMapOption: boolean;
  randomMA: RandomMAOptionType;
  includeFanMA: boolean;
  modularMA: boolean;
  /** Solo victory by getting TR 63 by game end */
  soloTR: boolean;
  /** A 1 player game played against MarsBot */
  automa: boolean;
  customCorporationsList: ReadonlyArray<CardName>;
  bannedCards: ReadonlyArray<CardName>;
  /** Which project cards have their proposed new cost or text instead of the printed one. */
  cardRebalance: CardRebalance;
  /** How well the bots play. Absent in games without bots and in those from before there were levels, which have the hardest. */
  botLevel?: BotLevel;
  includedCards: ReadonlyArray<CardName>;
  customColoniesList: ReadonlyArray<ColonyName>;
  customPreludes: ReadonlyArray<CardName>;
  customCeos: ReadonlyArray<CardName>;
  /** Preselected milestones and awards, used instead of the board's. Only valid when randomMA is MANUAL. */
  customMA?: CustomMA;
  startingCeos: number;
  startingPreludes: number;
  /** Moon must be completed to end the game */
  requiresMoonTrackCompletion: boolean;
  /** Venus must be completed to end the game */
  requiresVenusTrackCompletion: boolean;
  /** Standard projects cost more MC and do not require steel or titanium */
  moonStandardProjectVariant: boolean;
  /** Standard projects can be paid for with steel or titanium at a 1MC loss per alloy */
  moonStandardProjectVariant1: boolean;
  altVenusBoard: boolean;
  escapeVelocity?: EscapeVelocityOptions;
  twoCorpsVariant: boolean;
  experiment?: ExperimentOptions;
}

/**
 * Forces the game options the tournament regulations prescribe. The create
 * game form locks the same options, but the client is not trusted.
 *
 * Base + Corporate Era only, draft everywhere, an official board, none of
 * the rule-changing variants, fast mode off, other players' VP
 * hidden, player passwords on, and no custom card, corporation, prelude, CEO
 * or colony lists. Board choice, timers, escape velocity and the card rebalance
 * stay with the game creator. Per-player TR boost is zeroed in ApiCreateGame, since it is
 * not a game option.
 */
export function applyTournamentPreset(options: GameOptions): void {
  options.aresExtremeVariant = false;
  options.expansions = {
    ...options.expansions,
    corpera: true,
    prelude: false,
    prelude2: false,
    venus: false,
    colonies: false,
    turmoil: false,
    promo: false,
    community: false,
    ares: false,
    moon: false,
    pathfinders: false,
    ceo: false,
    starwars: false,
    underworld: false,
    deltaProject: false,
    extras: false,
    tournament: true,
  };
  options.draftVariant = true;
  options.initialDraftVariant = true;
  options.preludeDraftVariant = false;
  options.ceosDraftVariant = false;
  options.solarPhaseOption = false;
  options.politicalAgendasExtension = 'Standard';
  options.randomMA = RandomMAOptionType.NONE;
  options.customMA = undefined;
  options.includeFanMA = false;
  options.modularMA = false;
  options.automa = false;
  options.shuffleMapOption = false;
  // Escape velocity is left alone: tournament games may use the clock.
  options.altVenusBoard = false;
  options.requiresMoonTrackCompletion = false;
  options.requiresVenusTrackCompletion = false;
  options.moonStandardProjectVariant = false;
  options.moonStandardProjectVariant1 = false;
  options.twoCorpsVariant = false;
  options.fastModeOption = false;
  options.showVP = 'yours';
  options.playerPasswords = true;
  options.customCorporationsList = [];
  options.bannedCards = [];
  options.includedCards = [];
  options.customColoniesList = [];
  options.customPreludes = [];
  options.customCeos = [];
  const officialBoards = [BoardName.THARSIS, BoardName.HELLAS, BoardName.ELYSIUM];
  if (!officialBoards.includes(options.boardName)) {
    options.boardName = BoardName.THARSIS;
  }
}

export const DEFAULT_GAME_OPTIONS: GameOptions = {
  altVenusBoard: false,
  aresHazards: true,
  aresExtremeVariant: false,
  boardName: BoardName.THARSIS,
  bannedCards: [],
  cardRebalance: 0,
  includedCards: [],
  clonedGamedId: undefined,
  customCeos: [],
  customColoniesList: [],
  customCorporationsList: [],
  customMA: undefined,
  customPreludes: [],
  draftVariant: false,
  escapeVelocity: undefined,
  expansions: {...DEFAULT_EXPANSIONS},
  fastModeOption: false,
  includeFanMA: false,
  initialDraftVariant: false,
  modularMA: false,
  moonStandardProjectVariant: false,
  moonStandardProjectVariant1: false,
  politicalAgendasExtension: 'Standard',
  preludeDraftVariant: false,
  ceosDraftVariant: false,
  randomMA: RandomMAOptionType.NONE,
  requiresMoonTrackCompletion: false,
  removeNegativeGlobalEventsOption: false,
  requiresVenusTrackCompletion: false,
  showVP: 'yours',
  playerPasswords: false,
  incognito: false,
  showTimers: true,
  shuffleMapOption: false,
  solarPhaseOption: false,
  soloTR: false,
  startingCeos: constants.CEO_CARDS_DEALT_PER_PLAYER,
  startingCorporations: constants.CORPORATION_CARDS_DEALT_PER_PLAYER,
  startingPreludes: constants.PRELUDE_CARDS_DEALT_PER_PLAYER,
  judgeLink: false,
  judgeUndo: false,
  automa: false,
  undoOption: false,
  twoCorpsVariant: false,
};
