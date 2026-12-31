import * as responses from '../server/responses';
import prometheus from '@prometheus-io/client';
import {IHandler, Context} from './IHandler';
import {Request} from '../Request';
import {Response} from '../Response';
import {AuthUserId, authUserId} from '@/server/server/auth/AuthUser';
import {SeatOwner} from '@/server/server/auth/Account';
import {IPlayer} from '@/server/IPlayer';
import {IGame} from '@/server/IGame';
import {RouteError} from './RouteError';
import {assertNever} from '../../common/utils/utils';
import {Phase} from '../../common/Phase';
import {randomBytes, timingSafeEqual} from 'crypto';

/** 48 bits, matching the fork this was ported from, but from a CSPRNG. */
const PASSWORD_BYTES = 6;
/** The shape of a password the server generates: PASSWORD_BYTES bytes as lowercase hex. */
const WELL_FORMED_PASSWORD = new RegExp(`^[0-9a-f]{${PASSWORD_BYTES * 2}}$`);

/** Compares two passwords without leaking their common prefix through timing. */
function safeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

export type Options = {
  validateServerId: boolean;
  validateStatsId: boolean;
  auth: boolean;
}

const DISCORD_ADMIN_USER_IDS: Array<AuthUserId> = [];

export const handlerMetrics = {
  seatChecks: new prometheus.Counter({
    name: 'seat_check_count',
    help: 'Number of requests for a seat in a game that requires login, by whether the caller holds the seat',
    labelNames: ['result'] as const,
    registers: [prometheus.register],
  }),
};

{
  const idsString = process.env.DISCORD_ADMIN_USER_IDS ?? '';
  for (const entry of idsString.split(';')) {
    const idString = entry.trim();
    if (idString === '') {
      continue;
    }
    // Discord snowflakes are 64-bit, so they exceed Number.MAX_SAFE_INTEGER. They're
    // validated as positive digit strings.
    if (!/^[1-9][0-9]*$/.test(idString)) {
      console.error('invalid discord admin id ' + idString);
      continue;
    }
    DISCORD_ADMIN_USER_IDS.push(authUserId('discord', idString));
  }
}

/**
 * Processes an inbound HTTP request, and behaves as middleware.
 *
 * Inbound calls are passed to processRequest, which are then handed off to get post and put.
 * Subclasses should implemented get, post, and put, as expected.
 */
export abstract class Handler implements IHandler {
  private options: Options;
  constructor(options?: Partial<Options>) {
    this.options = {
      validateServerId: options?.validateServerId === true,
      validateStatsId: options?.validateStatsId === true,
      auth: options?.auth === true,
    };
  }

  /**
   * True when the caller may act for `userId`: either nobody owns it, the caller is that user, or the caller is an admin.
   *
   * A false result doesn't say whether the caller isn't logged in (401) or is someone else (403).
   */
  protected isUser(userId: SeatOwner | undefined, ctx: Context): boolean {
    // Nobody's data to protect
    if (userId === undefined) {
      return true;
    }
    if (ctx.user?.id === undefined) {
      return false;
    }
    if (ctx.user.id === userId) {
      return true;
    }
    if (DISCORD_ADMIN_USER_IDS.includes(ctx.user.id)) {
      return true;
    }
    return false;
  }

  /**
   * Gates a player seat when the game runs with `playerPasswords`.
   *
   * The first request to reach an unclaimed seat claims it and is let through. If it
   * carries a well-formed password (the format the server generates), that password
   * becomes the seat's, so a player tab that outlives the stored claim keeps working.
   * Otherwise a fresh password is generated, and the client puts it in the URL. Every
   * later request must carry that password.
   *
   * Callers must apply this to *every* player-scoped route. Guarding only the
   * route that serves the page leaves the seat wide open, since knowing a player
   * id is otherwise enough to submit that player's moves.
   *
   * It refuses the seat of a bot to everyone until the game ends, also without `playerPasswords`.
   */
  protected checkPlayerPassword(player: IPlayer, ctx: Context): void {
    const game = player.game;
    if (player.isBot && game.phase !== Phase.END) {
      throw RouteError.forbidden();
    }
    if (game.gameOptions.playerPasswords === false) {
      return;
    }
    // A solo game has no other seat to protect, and a finished game has no moves
    // left to make -- both stay readable without a password.
    if (game.gameMode === 'solo' || game.phase === Phase.END) {
      return;
    }
    // The operator's serverId link is a master key, as it is elsewhere.
    if (this.isServerIdValid(ctx)) {
      return;
    }
    if (player.password === undefined) {
      player.password = this.claimPassword(ctx);
      return;
    }
    this.requirePassword(player.password, ctx);
  }

  /**
   * Checks a claimed seat's password, in running and finished games alike, and never claims an unclaimed seat.
   * Unlike `checkPlayerPassword` it has no solo and no finished-game exemption. It is for history reads, which
   * must not write to a running game, and for every vote route.
   *
   * An unclaimed seat is let through, except in a running incognito game, where it is refused as a wrong password
   * is: its reads would show the link's holder the real name and color of whoever sits there.
   *
   * The seat of a bot is refused, also after the game, when its id is no secret any more.
   */
  protected checkClaimedSeat(player: IPlayer, ctx: Context): void {
    const game = player.game;
    if (player.isBot) {
      throw RouteError.forbidden();
    }
    if (game.gameOptions.playerPasswords === false || this.isServerIdValid(ctx)) {
      return;
    }
    if (player.password === undefined) {
      if (game.gameOptions.incognito && game.phase !== Phase.END) {
        throw RouteError.unauthorized();
      }
      return;
    }
    this.requirePassword(player.password, ctx);
  }

  /**
   * Gates the judge seat. The first request claims it and is let through. If it carries a
   * well-formed password (the format the server generates), that password becomes the seat's,
   * so a judge tab that outlives the stored claim keeps working. Otherwise a fresh password is
   * generated, and the client puts it in the URL. Every later request must carry the password.
   *
   * Unlike a player seat there is no exemption for solo games, finished games or games
   * without `playerPasswords`: the judge sees every player's hidden cards in all of them.
   */
  protected checkJudgePassword(game: IGame, ctx: Context): void {
    // The operator's serverId link is a master key, as it is elsewhere.
    if (this.isServerIdValid(ctx)) {
      return;
    }
    if (game.judgePassword === undefined) {
      game.judgePassword = this.claimPassword(ctx);
      return;
    }
    this.requirePassword(game.judgePassword, ctx);
  }

  /**
   * Picks the password for a seat being claimed: the incoming one if it is well-formed (the
   * format the server generates), otherwise a fresh one.
   */
  private claimPassword(ctx: Context): string {
    const incoming = ctx.urlParams.stringOrUndefined('password');
    if (incoming !== undefined && WELL_FORMED_PASSWORD.test(incoming)) {
      return incoming;
    }
    return randomBytes(PASSWORD_BYTES).toString('hex');
  }

  /** Whether the request carries the claimed seat's password. */
  protected carriesPassword(stored: string, ctx: Context): boolean {
    const incoming = ctx.urlParams.stringOrUndefined('password');
    return incoming !== undefined && safeEquals(incoming, stored);
  }

  /** Throws unless the request carries the claimed seat's password. */
  private requirePassword(stored: string, ctx: Context): void {
    // The server of the offline Android app listens only on the phone itself, and its list of saved games
    // links to seats without their passwords.
    if (process.env.ONLY_THIS_DEVICE === '1') {
      return;
    }
    if (!this.carriesPassword(stored, ctx)) {
      throw RouteError.unauthorized();
    }
  }

  /**
   * Loads the game for the judge id in the `id` parameter and checks the judge password.
   * Responds 404 unless the id belongs to that game.
   */
  protected async loadJudgeGame(ctx: Context): Promise<IGame> {
    const id = ctx.urlParams.judgeId('id');
    const game = await ctx.gameLoader.getGame(id);
    if (game === undefined || game.judgeId !== id) {
      throw RouteError.notFound();
    }
    this.checkJudgePassword(game, ctx);
    return game;
  }

  /** True when `game` requires login and this server has Require Login turned on. */
  protected requiresLogin(game: IGame, ctx: Context): boolean {
    return ctx.requireLoginEnabled && game.gameOptions.experiment?.auth === true;
  }

  /**
   * True when the caller may see and act as `player`.
   *
   * When the server has Require Login turned off, anyone may. In a game that requires login, nobody may use a seat
   * until it's claimed.
   */
  protected isPlayerUser(player: IPlayer, ctx: Context): boolean {
    if (!ctx.requireLoginEnabled) {
      return true;
    }
    if (!this.requiresLogin(player.game, ctx)) {
      return this.isUser(player.user, ctx);
    }
    const authorized = player.user !== undefined && this.isUser(player.user, ctx);
    handlerMetrics.seatChecks.inc({result: authorized ? 'authorized' : 'unauthorized'});
    return authorized;
  }

  private isServerIdValid(ctx: Context): boolean {
    if (ctx.user !== undefined && DISCORD_ADMIN_USER_IDS.includes(ctx.user.id)) {
      return true;
    }
    return this.hasServerId(ctx);
  }

  /** Whether the request carries the operator's serverId. An admin who is only logged in doesn't count, who may be playing the game. */
  protected hasServerId(ctx: Context): boolean {
    return ctx.urlParams.stringOrUndefined('serverId') === ctx.ids.serverId;
  }

  private isStatsIdValid(ctx: Context): boolean {
    const serverId = ctx.urlParams.stringOrUndefined('serverId');
    return serverId !== null && serverId === ctx.ids.statsId;
  }

  /* Routes are async, so a thrown RouteError surfaces as a rejection, not a synchronous throw. */
  private handleError(e: unknown, req: Request, res: Response): void {
    if (e instanceof RouteError) {
      switch (e.kind) {
      case 'badRequest':
        responses.badRequest(req, res, e.detail);
        break;
      case 'contentTooLarge':
        responses.contentTooLarge(req, res);
        break;
      case 'forbidden':
        responses.forbidden(req, res, e.detail);
        break;
      case 'internalServerError':
        responses.internalServerError(req, res, e.detail);
        break;
      case 'notFound':
        responses.notFound(req, res, e.detail);
        break;
      case 'unauthorized':
        responses.unauthorized(req, res, e.detail);
        break;
      default:
        assertNever(e.kind);
      }
      return;
    }
    responses.internalServerError(req, res, e);
  }

  public async processRequest(req: Request, res: Response, ctx: Context): Promise<void> {
    try {
      if (this.options.validateServerId && !this.isServerIdValid(ctx)) {
        throw RouteError.forbidden();
      }

      if (this.options.validateStatsId) {
        if (this.isServerIdValid(ctx)) {
          responses.downgradeRedirect(req, res, ctx);
          return Promise.resolve();
        }

        if (!this.isStatsIdValid(ctx)) {
          throw RouteError.forbidden();
        }
      }

      switch (req.method) {
      case 'GET':
        return await this.get(req, res, ctx);
      case 'POST':
        return await this.post(req, res, ctx);
      case 'PUT':
        return await this.put(req, res, ctx);
      default:
        throw RouteError.badRequest('Bad method');
      }
    } catch (e) {
      this.handleError(e, req, res);
      return Promise.resolve();
    }
  }

  public get(_req: Request, _res: Response, _ctx: Context): Promise<void> {
    throw RouteError.notFound();
  }
  public put(_req: Request, _res: Response, _ctx: Context): Promise<void> {
    throw RouteError.notFound();
  }
  public post(_req: Request, _res: Response, _ctx: Context): Promise<void> {
    throw RouteError.notFound();
  }
}
