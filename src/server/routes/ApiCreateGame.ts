import * as responses from '../server/responses';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {Database} from '../database/Database';
import {Cloner} from '../database/Cloner';
import {Game} from '../Game';
import {GameOptions} from '../game/GameOptions';
import {Player} from '../Player';
import {Server} from '../models/ServerModel';
import {AutomaOptions, NewGameConfig} from '../../common/game/NewGameConfig';
import {safeCast, isGameId, isSpectatorId, isPlayerId} from '../../common/Types';
import {generateRandomId} from '../utils/server-ids';
import {IGame} from '../IGame';
import {Request} from '../Request';
import {Response} from '../Response';
import {QuotaConfig, QuotaHandler} from '../server/QuotaHandler';
import {durationToMilliseconds} from '../utils/durations';
import {readBody} from './readBody';
import {RouteError} from './RouteError';
import {CEO_CARDS_DEALT_PER_PLAYER, MAX_PLAYER_NAME_LENGTH} from '../../common/constants';
import {hasNegativeEscapeVelocityOption, sanitizeEscapeVelocityOptions} from '../../common/game/escapeVelocity';
import {CardName} from '@/common/cards/CardName';
import {modularMABlocksMarsBot} from '@/common/automa/MarsBotBoards';
import {Difficulty} from '@/common/automa/AutomaTypes';
import {moveIntoAutomaBucket} from '@/common/automa/legacyAutomaOptions';
import {AutomaGameSetup} from '../automa/AutomaGameSetup';
import {inplaceRemove, isObject} from '@/common/utils/utils';
import {StrongRandom} from '@/common/utils/Random';
import {BoardName} from '@/common/boards/BoardName';
import {validateCustomMA} from '@/common/ma/CustomMA';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {isCompatible} from '@/server/ma/MAManifest';
import {milestoneManifest} from '@/server/milestones/Milestones';
import {awardManifest} from '@/server/awards/Awards';
import {settingsMarsBotCannotPlay} from '@/common/game/validateNewGameConfig';

function parseQuotaConfig(struct: unknown): QuotaConfig {
  if (!isObject(struct)) {
    throw new Error('quota config is not an object');
  }
  if (!('limit' in struct)) {
    throw new Error('limit is absent');
  }
  if (!('per' in struct)) {
    throw new Error('per is absent');
  }
  const {limit, per} = struct;
  const parsedLimit = Number.parseInt(String(limit));
  if (isNaN(parsedLimit)) {
    throw new Error('limit is invalid');
  }
  if (typeof per !== 'string') {
    throw new Error('per is invalid');
  }
  const perMs = durationToMilliseconds(per);
  if (isNaN(perMs)) {
    throw new Error('per is invalid');
  }
  return {limit: parsedLimit, perMs};
}

// GAME_QUOTA accepts either a single {limit, per} object, or a JSON array of
// them for multiple independent tiers (e.g. a burst limit and a daily limit).
// A request must satisfy every configured tier to succeed.
function getQuotaConfigs(): Array<QuotaConfig> {
  const defaultQuota = {limit: 1, perMs: 1}; // Effectively, no limit.
  const val = process.env.GAME_QUOTA;
  if (val) {
    try {
      const parsed = JSON.parse(val);
      const structs = Array.isArray(parsed) ? parsed : [parsed];
      if (structs.length === 0) {
        throw new Error('GAME_QUOTA array is empty');
      }
      return structs.map(parseQuotaConfig);
    } catch (e) {
      console.warn('While initializing quota:', (e instanceof Error ? e.message : e));
    }
  }
  return [defaultQuota];
}

/**
 * Validates that each custom list can deal every player their starting cards.
 *
 * Throws a bad request `RouteError` naming the minimum size when a list is too small. Matches the checks in
 * CreateGameForm.
 */
function validateCustomLists(config: NewGameConfig): void {
  const playerCount = config.players.length;

  function validateList(list: Array<CardName> | undefined, perPlayerCount: number, type: string): void {
    if (list === undefined || list.length === 0) {
      return;
    }
    const required = playerCount * perPlayerCount;
    if (config.automa?.enabled === true) {
      inplaceRemove(list, CardName.MONS_INSURANCE);
    }
    if (list.length < required) {
      throw RouteError.badRequest(`Must select at least ${required} ${type}`);
    }
  }
  validateList(config.customCorporationsList, config.startingCorporations, 'corporations');
  validateList(config.customPreludes, config.startingPreludes, 'preludes');
  validateList(config.customCeos, Math.max(config.startingCeos ?? 0, CEO_CARDS_DEALT_PER_PLAYER), 'CEOs');
}

/** Parses a request. One from before the `automa` bucket may have the MarsBot options on their own. */
function parseConfig(body: string): NewGameConfig {
  const config = JSON.parse(body);
  try {
    moveIntoAutomaBucket(config);
  } catch (e) {
    throw RouteError.badRequest('MarsBot\'s difficulty is easy, normal, hard or brutal');
  }
  return config;
}

/** Validates `gameReq`, throwing a bad request `RouteError` describing the first problem found. */
function validate(config: NewGameConfig): void {
  validateCustomLists(config);
  if (config.escapeVelocity !== undefined && hasNegativeEscapeVelocityOption(config.escapeVelocity)) {
    throw RouteError.badRequest('Escape Velocity values cannot be negative.');
  }
  if (config.boards.length === 0) {
    throw RouteError.badRequest('Must select at least one board');
  }
  if (config.automa?.enabled === true && config.players.length > 1) {
    throw RouteError.badRequest('MarsBot plays against one player only');
  }
  if (![undefined, 7, 10].includes(config.automa?.turmoilTRReduction)) {
    throw RouteError.badRequest('Turmoil lowers MarsBot\'s TR by 7 or 10');
  }
  if (![undefined, 0, 1, 2].includes(config.automa?.turmoilSetupDelegates)) {
    throw RouteError.badRequest('MarsBot can start with at most 2 delegates in parties');
  }
  if (![undefined, ...Object.values(Difficulty)].includes(config.automa?.difficulty)) {
    throw RouteError.badRequest('MarsBot\'s difficulty is easy, normal, hard or brutal');
  }
  const notPlayable = settingsMarsBotCannotPlay(config);
  if (notPlayable.length > 0) {
    throw RouteError.badRequest('MarsBot cannot play with: ' + notPlayable.join(', '));
  }
  if (config.players.some((p) => typeof p.name === 'string' && p.name.length > MAX_PLAYER_NAME_LENGTH)) {
    throw RouteError.badRequest(`Player names can have at most ${MAX_PLAYER_NAME_LENGTH} characters`);
  }
}

/**
 * Creates the players described in `gameReq`, each with a new random id.
 *
 * In a game that requires login, players are named for their colors and have no handicap.
 */
function toPlayers(config: NewGameConfig): Array<Player> {
  const requireLogin = config.experiment?.auth === true;
  return config.players.map((p) => {
    return new Player(
      requireLogin ? p.color.charAt(0).toUpperCase() + p.color.slice(1) : p.name,
      p.color,
      p.beginner,
      requireLogin ? 0 : Number(p.handicap), // For some reason handicap is coming up a string.
      safeCast(generateRandomId('p'), isPlayerId),
    );
  });
}

/** Fills in the MarsBot options a request lacks. The house rules only apply against MarsBot. */
function toAutomaOptions(automa: Partial<AutomaOptions> | undefined): AutomaOptions {
  const enabled = automa?.enabled === true;
  return {
    enabled,
    difficulty: automa?.difficulty ?? Difficulty.NORMAL,
    corporation: automa?.corporation === true,
    turmoilTRReduction: automa?.turmoilTRReduction ?? 10,
    turmoilSetupDelegates: automa?.turmoilSetupDelegates ?? 0,
    finalGreeneryNoCorpEffects: enabled && automa?.finalGreeneryNoCorpEffects === true,
    colonyVP: enabled && automa?.colonyVP === true,
    noGenerationLimit: enabled && automa?.noGenerationLimit === true,
  };
}

/** Converts `gameReq` into the `GameOptions` for a game played on `boardName`. */
function toGameOptions(config: NewGameConfig, boardName: BoardName): GameOptions {
  return {
    altVenusBoard: config.altVenusBoard,
    aresHazards: true, // Not a runtime option.
    aresExtremeVariant: config.aresExtremeVariant,
    automa: toAutomaOptions(config.automa),
    bannedCards: config.bannedCards,
    boardName: boardName,
    clonedGamedId: config.clonedGamedId,
    expansions: config.expansions,
    experiment: config.experiment?.auth === true ? {auth: true} : undefined,
    ceosDraftVariant: config.ceosDraftVariant,
    customCeos: config.customCeos,
    customColoniesList: config.customColoniesList,
    customCorporationsList: config.customCorporationsList,
    customMA: config.customMA,
    customPreludes: config.customPreludes,
    draftVariant: config.draftVariant,
    escapeVelocity: config.escapeVelocity === undefined ? undefined : sanitizeEscapeVelocityOptions(config.escapeVelocity),
    fastModeOption: config.fastModeOption,
    includedCards: config.includedCards,
    includeFanMA: config.includeFanMA,
    initialDraftVariant: config.initialDraft,
    modularMA: config.modularMA,
    moonStandardProjectVariant: config.moonStandardProjectVariant,
    moonStandardProjectVariant1: config.moonStandardProjectVariant1,
    politicalAgendasExtension: config.politicalAgendasExtension,
    preludeDraftVariant: config.preludeDraftVariant,
    randomMA: config.randomMA,
    removeNegativeGlobalEventsOption: config.removeNegativeGlobalEventsOption,
    requiresMoonTrackCompletion: config.requiresMoonTrackCompletion,
    requiresVenusTrackCompletion: config.requiresVenusTrackCompletion,
    showVP: config.showVP,
    showTimers: config.showTimers,
    shuffleMapOption: config.shuffleMapOption,
    solarPhaseOption: config.solarPhaseOption,
    soloTR: config.soloTR,
    startingCeos: config.startingCeos,
    startingCorporations: config.startingCorporations,
    startingPreludes: config.startingPreludes,
    twoCorpsVariant: config.twoCorpsVariant,
    keepReplacedCards: config.keepReplacedCards ?? false,
    undoOption: config.undoOption,
  };
}

/** Picks one of the config's boards at random. A MarsBot game draws from those MarsBot can play, or gets Tharsis. */
function pickBoard(config: NewGameConfig): BoardName {
  const boards = config.automa?.enabled === true ?
    config.boards.filter((name) => !modularMABlocksMarsBot(name, config)) :
    config.boards;
  return boards[Math.floor(Math.random() * boards.length)] ?? BoardName.THARSIS;
}

/** Refuses hand-picked goals MarsBot can't play in this game, which game setup would silently swap for random ones. */
function validateMarsBotGoals(gameOptions: GameOptions): void {
  const {customMA, randomMA} = gameOptions;
  try {
    validateCustomMA(customMA, randomMA);
  } catch (e) {
    throw RouteError.badRequest(e instanceof Error ? e.message : String(e));
  }
  const unsupported = [
    ...(customMA?.milestones ?? []).filter((name) =>
      !AutomaGameSetup.supportsMilestone(name, gameOptions) || !isCompatible(name, milestoneManifest, gameOptions)),
    ...(customMA?.awards ?? []).filter((name) =>
      !AutomaGameSetup.supportsAward(name, gameOptions) || !isCompatible(name, awardManifest, gameOptions)),
  ];
  if (unsupported.length > 0) {
    throw RouteError.badRequest('MarsBot can\'t play these milestones and awards: ' + unsupported.join(', '));
  }
}

async function createGame(config: NewGameConfig): Promise<IGame> {
  const gameId = safeCast(generateRandomId('g'), isGameId);
  const spectatorId = safeCast(generateRandomId('s'), isSpectatorId);
  const players = toPlayers(config);
  const firstPlayerIdx = Math.max(0, config.players.findIndex((p) => p.first));
  const firstPlayerId = players[firstPlayerIdx].id;
  const boardName = pickBoard(config);
  const gameOptions = toGameOptions(config, boardName);
  if (gameOptions.automa.enabled && gameOptions.randomMA === RandomMAOptionType.MANUAL) {
    validateMarsBotGoals(gameOptions);
  }

  if (gameOptions.clonedGamedId !== undefined && !gameOptions.clonedGamedId.startsWith('#')) {
    const serialized = await Database.getInstance().getGameVersion(gameOptions.clonedGamedId, 0);
    // Requiring login is a choice about the new game, not a part of the setup being cloned.
    serialized.gameOptions.experiment = gameOptions.experiment;
    return Cloner.clone(gameId, spectatorId, players, firstPlayerId, serialized);
  } else {
    return Game.newInstance(gameId, players, firstPlayerId, spectatorId, gameOptions, StrongRandom.newInstance());
  }
}
export class ApiCreateGame extends Handler {
  public static readonly INSTANCE = new ApiCreateGame();
  private quotaHandlers: Array<QuotaHandler>;

  public constructor(quotaConfigs: Array<QuotaConfig> = getQuotaConfigs()) {
    super();
    this.quotaHandlers = quotaConfigs.map((config) => new QuotaHandler(config));
  }

  public override async post(req: Request, res: Response, ctx: Context): Promise<void> {
    const withinQuota = this.quotaHandlers.every((handler) => handler.isWithinQuota(ctx));
    if (!withinQuota) {
      responses.quotaExceeded(req, res);
      return;
    }

    const body = await readBody(req);
    try {
      const config = parseConfig(body);
      validate(config);
      if (config.experiment?.auth === true) {
        if (!ctx.requireLoginEnabled) {
          config.experiment = {...config.experiment, auth: undefined};
        } else if (ctx.user === undefined) {
          throw RouteError.forbidden('Log in to create a game that requires login.');
        }
      }
      const game = await createGame(config);
      ctx.gameLoader.add(game);
      // Only games that are actually created count against the quota.
      this.quotaHandlers.forEach((handler) => handler.record(ctx));
      responses.writeJson(res, Server.getSimpleGameModel(game));
    } catch (error) {
      if (error instanceof RouteError) {
        throw error;
      }
      responses.internalServerError(req, res, error);
    }
  }
}

