import * as responses from '../server/responses';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {Database} from '../database/Database';
import {Cloner} from '../database/Cloner';
import {Game} from '../Game';
import {GameOptions, applyTournamentPreset} from '../game/GameOptions';
import {Player} from '../Player';
import {Server} from '../models/ServerModel';
import {NewGameConfig} from '../../common/game/NewGameConfig';
import {safeCast, isGameId, isSpectatorId, isPlayerId} from '../../common/Types';
import {generateRandomId} from '../utils/server-ids';
import {IGame} from '../IGame';
import {Request} from '../Request';
import {Response} from '../Response';
import {QuotaConfig, QuotaHandler} from '../server/QuotaHandler';
import {durationToMilliseconds} from '../utils/durations';
import {readBody} from './readBody';
import {RouteError} from './RouteError';
import {CEO_CARDS_DEALT_PER_PLAYER, COMPUTER_PLAYER_MARK, MAX_PLAYER_NAME_LENGTH} from '../../common/constants';
import {hasNegativeEscapeVelocityOption, sanitizeEscapeVelocityOptions} from '../../common/game/escapeVelocity';
import {UnseededRandom} from '../../common/utils/Random';
import {shuffleSeats} from '../incognito/shuffleSeats';
import {Phase} from '../../common/Phase';
import {inplaceRemove, isObject} from '@/common/utils/utils';
import {StrongRandom} from '@/common/utils/Random';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {BOT_LEVELS, HARDEST_BOT_LEVEL, isBotLevel} from '@/common/bot/BotLevel';
import {isCardRebalance} from '@/common/cards/CardRebalance';
import {BotSetup, whyBotsCannotPlay} from '@/common/game/validateNewGameConfig';
import {Log} from '@/common/logs/Log';
import {Difficulty} from '@/common/automa/AutomaTypes';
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

function validateBots(setup: BotSetup): void {
  const problem = whyBotsCannotPlay(setup);
  if (problem !== '') {
    throw RouteError.badRequest(typeof problem === 'string' ? problem : Log.applyData(problem, (datum) => String(datum.value)));
  }
}

/** Validates `gameReq`, throwing a bad request `RouteError` describing the first problem found. */
function validate(config: NewGameConfig): void {
  // Tournament games discard every custom list, so there is nothing to validate.
  if (!config.expansions?.tournament) {
    validateCustomLists(config);
  }
  if (config.escapeVelocity !== undefined && hasNegativeEscapeVelocityOption(config.escapeVelocity)) {
    throw RouteError.badRequest('Escape Velocity values cannot be negative.');
  }
  if (config.cardRebalance !== undefined && !isCardRebalance(config.cardRebalance)) {
    throw RouteError.badRequest('Card rebalance must be 0, 1, 2 or 3');
  }
  if ([config, ...config.players].some(({botLevel}) => botLevel !== undefined && !isBotLevel(botLevel))) {
    throw RouteError.badRequest(`The level of computer players must be from 1 to ${BOT_LEVELS.length}`);
  }
  if (config.boards.length === 0) {
    throw RouteError.badRequest('Must select at least one board');
  }
  if (config.automa?.enabled === true && config.players.length > 1) {
    throw RouteError.badRequest('MarsBot plays against one player only');
  }
  const notPlayable = settingsMarsBotCannotPlay(config);
  if (notPlayable.length > 0) {
    throw RouteError.badRequest('MarsBot cannot play with: ' + notPlayable.join(', '));
  }
  if (config.players.some((p) => typeof p.name === 'string' && p.name.length > MAX_PLAYER_NAME_LENGTH)) {
    throw RouteError.badRequest(`Player names can have at most ${MAX_PLAYER_NAME_LENGTH} characters`);
  }
  // Whether bots can play a clone depends on its source, see `createGame`.
  if (config.clonedGamedId === undefined) {
    validateBots(config);
  }
}

/**
 * Creates the players described in `gameReq`, each with a new random id.
 *
 * In a game that requires login, players are named for their colors and have no handicap. A bot's name says that it is one.
 */
function toPlayers(config: NewGameConfig): Array<Player> {
  const tournament = Boolean(config.expansions?.tournament);
  // TR boost is per player, so applyTournamentPreset cannot reach it.
  const requireLogin = config.experiment?.auth === true;
  return config.players.map((p) => {
    const name = requireLogin ? p.color.charAt(0).toUpperCase() + p.color.slice(1) : p.name;
    const isBot = p.bot === true;
    const player = new Player(
      isBot ? name + COMPUTER_PLAYER_MARK : name,
      p.color,
      p.beginner && !isBot,
      tournament || requireLogin ? 0 : Number(p.handicap), // For some reason handicap is coming up a string.
      safeCast(generateRandomId('p'), isPlayerId),
    );
    player.isBot = isBot;
    player.botLevel = isBot ? p.botLevel ?? config.botLevel ?? HARDEST_BOT_LEVEL : undefined;
    return player;
  });
}

/** Converts `gameReq` into the `GameOptions` for a game played on `boardName`. */
function toGameOptions(config: NewGameConfig, boardName: BoardName, incognito: boolean, judgeLink: boolean): GameOptions {
  return {
    altVenusBoard: config.altVenusBoard,
    aresHazards: true, // Not a runtime option.
    aresExtremeVariant: config.aresExtremeVariant,
    automa: {
      enabled: config.automa?.enabled === true,
      difficulty: Difficulty.NORMAL,
    },
    bannedCards: config.bannedCards,
    boardName: boardName,
    cardRebalance: config.cardRebalance ?? 0,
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
    // A finished game can be rewound, so a table with Player undo needs seats that only their players can use.
    // An incognito table needs them too: an open seat link would show its player's real name.
    playerPasswords: (config.playerPasswords ?? false) || incognito || (config.undoOption === true && config.players.length > 1),
    incognito,
    showTimers: config.showTimers,
    shuffleMapOption: config.shuffleMapOption,
    solarPhaseOption: config.solarPhaseOption,
    soloTR: config.soloTR,
    startingCeos: config.startingCeos,
    startingCorporations: config.startingCorporations,
    startingPreludes: config.startingPreludes,
    twoCorpsVariant: config.twoCorpsVariant,
    judgeLink,
    // A judge can always rewind and freeze.
    judgeUndo: judgeLink,
    undoOption: config.undoOption,
  };
}

async function createGame(config: NewGameConfig, ctx: Context): Promise<IGame> {
  const gameId = safeCast(generateRandomId('g'), isGameId);
  const spectatorId = safeCast(generateRandomId('s'), isSpectatorId);
  const clonedGameId = config.clonedGamedId !== undefined && !config.clonedGamedId.startsWith('#') ? config.clonedGamedId : undefined;
  const source = clonedGameId === undefined ? undefined : await Database.getInstance().getGameVersion(clonedGameId, 0);
  if (clonedGameId !== undefined && source?.gameOptions.incognito === true) {
    // The first save logs each seat's real color, which a clone would show its own seats. Once the game is over,
    // its players know who was who.
    const live = await ctx.gameLoader.getGame(clonedGameId);
    const phase = live === undefined ? source.phase : live.phase;
    if (phase !== Phase.END) {
      throw RouteError.badRequest('An incognito game can be cloned only after it ends');
    }
  }
  if (source !== undefined) {
    // Seats keep the corporations that they were dealt, whoever sits there now.
    const beginner = source.players.some((player) => player.beginner);
    validateBots({
      ...source.gameOptions,
      boards: [source.gameOptions.boardName],
      initialDraft: source.gameOptions.initialDraftVariant,
      players: config.players.map(({bot}) => ({bot, beginner: beginner && bot !== true})),
    });
  }
  // A clone keeps the source's options, so the source decides whether the clone is incognito.
  const incognito = (source === undefined ? config.incognito : source.gameOptions.incognito) === true && config.players.length > 1;
  // A name shared by two players would also hide a viewer's own name, since hidden names are matched as text.
  if (incognito) {
    const names = config.players.map((p) => {
      const name = p.name.trim().toLowerCase();
      return name.endsWith(COMPUTER_PLAYER_MARK) ? name.slice(0, -COMPUTER_PLAYER_MARK.length) : name;
    });
    if (new Set(names).size !== names.length) {
      throw RouteError.badRequest('Player names must be different in an incognito game');
    }
  }
  const seated = toPlayers(config);
  const players = incognito ? shuffleSeats(seated, UnseededRandom.INSTANCE) : seated;
  // An incognito game ignores the form's first player, since a "1st" marker on a chosen seat would tell
  // the creator who sits there.
  const firstPlayerIdx = incognito ? 0 : Math.max(0, config.players.findIndex((p) => p.first));
  const firstPlayerId = players[firstPlayerIdx].id;

  // A judge is for a table of several players.
  const judgeLink = Boolean(config.expansions?.tournament) && config.judgeLink === true && players.length > 1;

  const boardName = config.boards[Math.floor(Math.random() * config.boards.length)];
  const gameOptions = toGameOptions(config, boardName, incognito, judgeLink);

  if (gameOptions.expansions.tournament) {
    applyTournamentPreset(gameOptions);
  }

  // Bots don't play against the clock, so nobody at their table does.
  if (players.some((player) => player.isBot)) {
    gameOptions.escapeVelocity = undefined;
    if (source !== undefined) {
      source.gameOptions.escapeVelocity = undefined;
    }
  }

  // Nothing but its own device can reach the offline app's server, so no seat there gets a password.
  if (process.env.ONLY_THIS_DEVICE === '1') {
    gameOptions.playerPasswords = false;
    if (source !== undefined) {
      source.gameOptions.playerPasswords = false;
    }
  }

  if (source !== undefined) {
    // Requiring login is a choice about the new game, not a part of the setup being cloned.
    source.gameOptions.experiment = gameOptions.experiment;
  }
  const game = source !== undefined ?
    Cloner.clone(gameId, spectatorId, players, firstPlayerId, source) :
    Game.newInstance(gameId, players, firstPlayerId, spectatorId, gameOptions, StrongRandom.newInstance());
  game.logBotLevels();
  return game;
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
      const config = JSON.parse(body) as NewGameConfig;
      validate(config);
      if (config.experiment?.auth === true) {
        if (!ctx.requireLoginEnabled) {
          config.experiment = {...config.experiment, auth: undefined};
        } else if (ctx.user === undefined) {
          throw RouteError.forbidden('Log in to create a game that requires login.');
        }
      }
      const game = await createGame(config, ctx);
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

