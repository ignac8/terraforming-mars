import * as constants from '@/common/constants';

import {CardName} from '../cards/CardName';
import {ColonyName} from '../colonies/ColonyName';
import {hasNegativeEscapeVelocityOption} from './escapeVelocity';
import {NewGameConfig, NewPlayerModel} from './NewGameConfig';
import {Expansion, EXPANSIONS, MODULE_NAMES} from '../cards/GameModule';
import {Message} from '../logs/Message';
import {LogMessageDataType} from '../logs/LogMessageDataType';
import {BoardName, boardNameToString} from '../boards/BoardName';
import {validateCustomMA} from '../ma/CustomMA';
import {MilestoneName} from '../ma/MilestoneName';
import {AwardName} from '../ma/AwardName';
import {RandomMAOptionType} from '../ma/RandomMAOptionType';
import {MARSBOT_BOARD_CHOICES, MARSBOT_EXPANSIONS} from '../automa/MarsBotLimits';

const REVISED_COUNT_ALGORITHM = false;

export type ValidationErrors = {
  negativeEscapeVelocity: boolean;
  notEnoughColonies: number;
  notEnoughCeos: number;
  notEnoughPreludes: number;

  maybeNotEnoughPreludes: Array<CardName>;
  coloniesMissingExpansions: Array<ColonyName>;
  corporationsMissingExpansions: Array<CardName>;
  preludesMissingExpansions: Array<CardName>;
  ceosMissingExpansions: Array<CardName>;
  soloWithoutCorporateEra: boolean;
  infiniteEnergyBug: boolean;
  altVenusBoardOnAmazonis: boolean;
  prelude2WithoutPrelude: boolean;
  notEnoughCorporations: number;
  /** Why customMA is invalid, or empty when it's valid. */
  invalidCustomMA: string;
  milestonesMissingExpansions: boolean;
  awardsMissingExpansions: boolean;
  /** Why the bots can't play this game, or empty when they can. */
  botsCannotPlay: string | Message;
  /** The names of the settings MarsBot can't play with. */
  notPlayableByMarsBot: Array<string>;
};

function mustSelectAtLeast(message: string, required: number): Message {
  return {
    message,
    data: [{type: LogMessageDataType.RAW_STRING, value: String(required)}],
  };
}

export const validationDetails: Record<keyof ValidationErrors, {blocking: boolean, message: string | ((errors: ValidationErrors) => Message)}> = {
  negativeEscapeVelocity: {
    blocking: true,
    message: 'Escape Velocity values cannot be negative.',
  },
  notEnoughColonies: {
    blocking: true,
    message: (errors) => mustSelectAtLeast('Must select at least ${0} colonies', errors.notEnoughColonies),
  },
  notEnoughCeos: {
    blocking: true,
    message: (errors) => mustSelectAtLeast('Must select at least ${0} CEOs', errors.notEnoughCeos),
  },
  notEnoughPreludes: {
    blocking: true,
    message: (errors) => mustSelectAtLeast('Must select at least ${0} Preludes', errors.notEnoughPreludes),
  },
  maybeNotEnoughPreludes: {
    blocking: false,
    message: 'These cards draw extra preludes, so your custom Preludes list may run out.',
  },
  coloniesMissingExpansions: {
    blocking: false,
    message: 'Some of the colonies you selected need expansions you have not enabled. Using them might break your game.',
  },
  corporationsMissingExpansions: {
    blocking: false,
    message: 'Some of the corps you selected need expansions you have not enabled. Using them might break your game.',
  },
  preludesMissingExpansions: {
    blocking: false,
    message: 'Some of the Preludes you selected need expansions you have not enabled. Using them might break your game.',
  },
  ceosMissingExpansions: {
    blocking: false,
    message: 'Some of the CEOs you selected need expansions you have not enabled. Using them might break your game.',
  },
  soloWithoutCorporateEra: {
    blocking: false,
    message: 'We do not recommend playing a solo game without the Corporate Era.',
  },
  infiniteEnergyBug: {
    blocking: false,
    message: 'It is possible with ThorGate, Standard Technology, Suitable Infrastructure, and High Temp. Superconductors for a player to have infinite energy production.',
  },
  altVenusBoardOnAmazonis: {
    blocking: false,
    message: 'The Alt. Venus Board does not extend to the end of the Venus track on Amazonis Planitia.',
  },
  prelude2WithoutPrelude: {
    blocking: false,
    message: 'Prelude 2 without Prelude will only include its project cards, not its preludes.',
  },
  notEnoughCorporations: {
    blocking: true,
    message: (errors) => mustSelectAtLeast('Must select at least ${0} corporations', errors.notEnoughCorporations),
  },
  invalidCustomMA: {
    blocking: true,
    message: (errors) => ({
      message: 'Manual milestones and awards are invalid: ${0}',
      data: [{type: LogMessageDataType.RAW_STRING, value: errors.invalidCustomMA}],
    }),
  },
  // Blocking, unlike the card lists, because the server rejects these.
  milestonesMissingExpansions: {
    blocking: true,
    message: 'Some of the milestones you selected need expansions you have not enabled.',
  },
  awardsMissingExpansions: {
    blocking: true,
    message: 'Some of the awards you selected need expansions you have not enabled.',
  },
  // Blocking, because the server rejects these.
  botsCannotPlay: {
    blocking: true,
    message: ({botsCannotPlay}) => typeof botsCannotPlay === 'string' ? {message: botsCannotPlay, data: []} : {...botsCannotPlay},
  },
  notPlayableByMarsBot: {
    blocking: true,
    message: 'MarsBot cannot play with some of the settings you selected.',
  },
};

/** The parts of a game's setup that decide whether bots can play it. */
export type BotSetup =
  Pick<NewGameConfig, 'expansions' | 'boards' | 'shuffleMapOption' | 'solarPhaseOption' | 'twoCorpsVariant' | 'startingCorporations' | 'randomMA' |
    'includedCards' | 'bannedCards' | 'initialDraft' | 'fastModeOption'> &
  {customCorporationsList: ReadonlyArray<CardName>, players: ReadonlyArray<Pick<NewPlayerModel, 'bot' | 'beginner'>>};

const MOST_PLAYERS_WITH_BOTS = 5;
const BOT_BOARDS: ReadonlyArray<BoardName> = [
  BoardName.THARSIS, BoardName.HELLAS, BoardName.ELYSIUM, BoardName.UTOPIA_PLANITIA, BoardName.VASTITAS_BOREALIS, BoardName.TERRA_CIMMERIA,
];
const BOT_EXPANSIONS: ReadonlyArray<Expansion> = ['corpera', 'tournament'];
/** Those that are dealt in the games of bots without tournament rules. */
const BOT_CORPORATIONS: ReadonlyArray<CardName> = [
  CardName.CREDICOR, CardName.ECOLINE, CardName.HELION, CardName.INTERPLANETARY_CINEMATICS, CardName.INVENTRIX, CardName.MINING_GUILD,
  CardName.PHOBOLOG, CardName.THARSIS_REPUBLIC, CardName.THORGATE, CardName.UNITED_NATIONS_MARS_INITIATIVE, CardName.SATURN_SYSTEMS, CardName.TERACTOR,
];

/** Returns why bots can't sit at a table with these players, or an empty string when they can or there are none. */
export function whyBotsCannotSit(players: BotSetup['players']): string {
  if (!players.some((player) => player.bot)) {
    return '';
  }
  if (players.every((player) => player.bot)) {
    return 'At least one player must be a person.';
  }
  return players.length > MOST_PLAYERS_WITH_BOTS ? 'Computer players can only join games of 2 to 5 players.' : '';
}

/**
 * Returns why the bots in `setup` can't play it, or an empty string when they can or there are none.
 *
 * Tournament rules replace most settings, so those aren't checked with them.
 */
export function whyBotsCannotPlay(setup: BotSetup): string | Message {
  const seats = whyBotsCannotSit(setup.players);
  if (seats !== '' || !setup.players.some((player) => player.bot)) {
    return seats;
  }
  if (setup.boards.some((board) => !BOT_BOARDS.includes(board))) {
    return 'Computer players can only play on Tharsis, Hellas, Elysium, Utopia Planitia, Vastitas Borealis and Terra Cimmeria.';
  }
  if (setup.expansions?.tournament) {
    return '';
  }
  if (!setup.expansions?.corpera || EXPANSIONS.some((expansion) => setup.expansions[expansion] && !BOT_EXPANSIONS.includes(expansion))) {
    return 'Computer players can only play the base game with Corporate Era, without other expansions.';
  }
  if (setup.shuffleMapOption) {
    return 'Computer players cannot play with randomized board tiles.';
  }
  if (setup.solarPhaseOption) {
    return 'Computer players cannot play with World Government Terraforming.';
  }
  if (setup.twoCorpsVariant) {
    return 'Computer players cannot play with two corporations.';
  }
  // Nobody gets the beginner corporation in a game with an initial draft, and a bot never does.
  if (!setup.initialDraft && setup.players.some((player) => player.beginner && !player.bot)) {
    return 'Computer players cannot play when somebody has the beginner corporation.';
  }
  if (setup.fastModeOption) {
    return 'Computer players cannot play in fast mode.';
  }
  if (setup.randomMA !== RandomMAOptionType.NONE) {
    return 'Computer players can only play with the milestones and awards of the board.';
  }
  if (setup.customCorporationsList?.length > 0 || setup.includedCards?.length > 0) {
    return 'Computer players cannot play with a custom list of corporations or with added cards.';
  }
  // With too few for everybody the game deals another number than the one in the form
  const corporations = BOT_CORPORATIONS.filter((name) => !setup.bannedCards?.includes(name));
  const most = Math.floor(corporations.length / setup.players.length);
  if (most === 0) {
    return 'Computer players cannot play when so many corporations are banned that not everybody gets one.';
  }
  const each = Number(setup.startingCorporations);
  if (!Number.isInteger(each) || each < 1 || each > most) {
    return {
      message: 'With computer players, the number of starting corporations in this game can only be from 1 to ${0}.',
      data: [{type: LogMessageDataType.RAW_STRING, value: String(most)}],
    };
  }
  return '';
}

export type Helpers = {
  getCardCompatibility: (name: CardName) => ReadonlyArray<Expansion>,
  getColonyExpansion: (name: ColonyName) => Expansion | undefined,
  getMilestoneExpansion: (name: MilestoneName) => Expansion | undefined,
  getAwardExpansion: (name: AwardName) => Expansion | undefined,
};

export function validateNewGameConfig(config: NewGameConfig, helpers: Helpers): ValidationErrors {
  const playerCount = config.players.length;
  const errors: ValidationErrors = {
    coloniesMissingExpansions: [],
    corporationsMissingExpansions: [],
    preludesMissingExpansions: [],
    ceosMissingExpansions: [],
    negativeEscapeVelocity: false,
    notEnoughColonies: 0,
    notEnoughCeos: 0,
    notEnoughPreludes: 0,
    maybeNotEnoughPreludes: [],
    soloWithoutCorporateEra: false,
    infiniteEnergyBug: false,
    altVenusBoardOnAmazonis: false,
    prelude2WithoutPrelude: false,
    notEnoughCorporations: 0,
    invalidCustomMA: '',
    milestonesMissingExpansions: false,
    awardsMissingExpansions: false,
    // A cloned game has the options of its source, which only the server knows.
    botsCannotPlay: config.clonedGamedId === undefined ? whyBotsCannotPlay(config) : whyBotsCannotSit(config.players),
    notPlayableByMarsBot: settingsMarsBotCannotPlay(config),
  };

  if (config.escapeVelocity && hasNegativeEscapeVelocityOption(config.escapeVelocity)) {
    errors.negativeEscapeVelocity = true;
  }

  // Check custom colony count
  if (config.customColoniesList.length > 0) {
    let required = playerCount + 2;
    if (playerCount === 1) {
      required = 4;
    } else if (playerCount === 2) {
      required = 5;
    }

    if (config.customColoniesList.length < required) {
      errors.notEnoughColonies = required;
    }
    errors.coloniesMissingExpansions = config.customColoniesList.filter((colonyName) => {
      const expansion = helpers.getColonyExpansion(colonyName);
      return expansion !== undefined && !config.expansions[expansion];
    });
  }

  if (playerCount === 1 && config.expansions.corpera === false && config.automa?.enabled !== true) {
    errors.soloWithoutCorporateEra = true;
  }

  if (isInfiniteEnergyBug(config)) {
    errors.infiniteEnergyBug = true;
  }

  if (config.expansions.venus && config.altVenusBoard &&
    config.boards.includes(BoardName.AMAZONIS_PLANITIA)) {
    errors.altVenusBoardOnAmazonis = true;
  }

  if (config.expansions.prelude2 && !config.expansions.prelude) {
    errors.prelude2WithoutPrelude = true;
  }

  function isMissingExpansion(name: CardName): boolean {
    for (const module of helpers.getCardCompatibility(name)) {
      if (!config.expansions[module]) {
        return true;
      }
    }
    return false;
  }

  // Check custom corp count
  if (config.customCorporationsList.length > 0) {
    let required = playerCount * config.startingCorporations;
    if (REVISED_COUNT_ALGORITHM) {
      if (config.twoCorpsVariant) {
        // Add an additional 4 for the Merger prelude
        // Everyone-Merger needs an additional 4 corps per player
        //  NB: This will not cover the case when no custom corp list is set!
        //  It _can_ come about if  the number of corps included in all expansions is still not enough.
        required = (playerCount * config.startingCorporations) + (playerCount * 4);
      } else {
        required = playerCount * config.startingCorporations;
        // Merger Prelude alone needs 4 additional preludes
        if (config.expansions.prelude && config.expansions.promo) {
          required += 4;
        }
      }
    }
    if (config.customCorporationsList.length < required) {
      errors.notEnoughCorporations = required;
    }
    errors.corporationsMissingExpansions = config.customCorporationsList.filter(isMissingExpansion);
  }

  if (config.customPreludes.length > 0) {
    const required = playerCount * config.startingPreludes;
    if (config.customPreludes.length < required) {
      errors.notEnoughPreludes = required;
    }
    errors.preludesMissingExpansions = config.customPreludes.filter(isMissingExpansion);
    errors.maybeNotEnoughPreludes = preludeDrawingCards(config);
  }

  // Check custom CEO count. The server deals at least CEO_CARDS_DEALT_PER_PLAYER CEOs to each player.
  if (config.customCeos.length > 0) {
    const required = playerCount * Math.max(config.startingCeos, constants.CEO_CARDS_DEALT_PER_PLAYER);
    if (config.customCeos.length < required) {
      errors.notEnoughCeos = required;
    }
    errors.ceosMissingExpansions = config.customCeos.filter(isMissingExpansion);
  }

  if (playerCount > 1) {
    try {
      validateCustomMA(config.customMA, config.randomMA);
    } catch (e) {
      errors.invalidCustomMA = e instanceof Error ? e.message : String(e);
    }
    // customMA comes from untrusted JSON, so it may not have the arrays validateCustomMA requires.
    if (Array.isArray(config.customMA?.milestones) && Array.isArray(config.customMA?.awards)) {
      const missing = (expansion: Expansion | undefined) => expansion !== undefined && !config.expansions[expansion];
      errors.milestonesMissingExpansions = config.customMA.milestones.some((name) => missing(helpers.getMilestoneExpansion(name)));
      errors.awardsMissingExpansions = config.customMA.awards.some((name) => missing(helpers.getAwardExpansion(name)));
    }
  }
  return errors;
}

/**
 * Cards that draw from the prelude deck and might be in this game.
 */
function preludeDrawingCards(config: NewGameConfig): Array<CardName> {
  const cards: Array<CardName> = [];
  if (config.customCorporationsList.length === 0 || config.customCorporationsList.includes(CardName.VALLEY_TRUST)) {
    cards.push(CardName.VALLEY_TRUST);
  }
  if (config.customPreludes.includes(CardName.NEW_PARTNER)) {
    cards.push(CardName.NEW_PARTNER);
  }
  if (config.customPreludes.includes(CardName.BOARD_OF_DIRECTORS)) {
    cards.push(CardName.BOARD_OF_DIRECTORS);
  }
  if (config.expansions.turmoil) {
    if (config.expansions.prelude2 || config.includedCards.includes(CardName.WG_PROJECT)) {
      if (!config.bannedCards.includes(CardName.WG_PROJECT)) {
        cards.push(CardName.WG_PROJECT);
      }
    }
  }
  if (config.expansions.ceo) {
    if (config.customCeos.length === 0 || config.customCeos.includes(CardName.KAREN)) {
      cards.push(CardName.KAREN);
    }
  }
  return cards;
}

function isInfiniteEnergyBug(config: NewGameConfig) {
  // Check Prelude 2 + Pathfinders infinite energy production
  if (config.customCorporationsList.length > 0 && !config.customCorporationsList.includes(CardName.THORGATE)) {
    return false;
  }
  if (config.bannedCards.includes(CardName.STANDARD_TECHNOLOGY)) {
    return false;
  }

  if (config.bannedCards.includes(CardName.SUITABLE_INFRASTRUCTURE)) {
    return false;
  }

  if (config.expansions.prelude2 === false && !config.includedCards.includes(CardName.SUITABLE_INFRASTRUCTURE)) {
    return false;
  }

  if (config.bannedCards.includes(CardName.HIGH_TEMP_SUPERCONDUCTORS)) {
    return false;
  }
  if (config.expansions.pathfinders === false && !config.includedCards.includes(CardName.HIGH_TEMP_SUPERCONDUCTORS)) {
    return false;
  }

  return true;
}

/** Returns the names of the settings in `config` that MarsBot can't play with, none in a game without MarsBot. */
export function settingsMarsBotCannotPlay(config: NewGameConfig): Array<string> {
  if (config.automa?.enabled !== true) {
    return [];
  }
  const boards = config.boards.filter((board) => !MARSBOT_BOARD_CHOICES.includes(board));
  const expansions = EXPANSIONS.filter((expansion) => config.expansions[expansion] && !MARSBOT_EXPANSIONS.includes(expansion));
  const settings = [...boards.map(boardNameToString), ...expansions.map((expansion) => MODULE_NAMES[expansion])];
  if (config.solarPhaseOption) { // The Government Intervention card replaces it.
    settings.push('World Government Terraforming');
  }
  // The alternate Venus board's bonuses and the agendas would ask MarsBot to choose.
  if (config.altVenusBoard) {
    settings.push('Alt. Venus Board');
  }
  if (config.politicalAgendasExtension !== 'Standard') {
    settings.push('Agendas');
  }
  if (config.draftVariant) {
    settings.push('Draft variant');
  }
  if (config.initialDraft) {
    settings.push('Initial Draft variant');
  }
  if (config.randomMA !== RandomMAOptionType.NONE || config.modularMA || config.customMA !== undefined) {
    settings.push('Milestones and Awards');
  }
  if (config.twoCorpsVariant) {
    settings.push('Merger');
  }
  if (config.soloTR) {
    settings.push('63 TR solo mode');
  }
  return settings;
}
