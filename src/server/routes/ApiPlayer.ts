import * as responses from '../server/responses';
import {Server} from '../models/ServerModel';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {Request} from '../Request';
import {Response} from '../Response';
import {RouteError} from './RouteError';
import {IPlayer} from '@/server/IPlayer';
import {stringToBoolean} from '@/server/database/utils';
import {LOGIN_REQUIRED_MESSAGE} from '@/common/app/LoginRequiredResponse';
import {Phase} from '../../common/Phase';
import {incognitoMask, maskModel} from '../incognito/IncognitoMask';
import {Database} from '@/server/database/Database';

export class ApiPlayer extends Handler {
  public static readonly INSTANCE = new ApiPlayer();

  /**
   * `allowMultipleSeats` lets one user claim several seats in the same game, which is useful for testing.
   */
  public constructor(private readonly allowMultipleSeats = stringToBoolean(process.env.AUTH_ALLOW_MULTIPLE_SEATS, false)) {
    super();
  }

  public override async get(req: Request, res: Response, ctx: Context): Promise<void> {
    const playerId = ctx.urlParams.playerId('id');
    const game = await ctx.gameLoader.getGame(playerId);
    if (game === undefined) {
      throw RouteError.notFound();
    }
    // Only the lookup is guarded: a wider catch turns every RouteError raised
    // below -- forbidden, unauthorized -- into a 404.
    let player: IPlayer;
    try {
      player = game.getPlayerById(playerId);
    } catch (err) {
      console.warn(`unable to find player ${playerId}`, err);
      throw RouteError.notFound();
    }

    await this.maybeClaimSeat(player, ctx);
    if (!this.isPlayerUser(player, ctx)) {
      if (this.requiresLogin(game, ctx)) {
        if (ctx.user === undefined) {
          responses.unauthorized(req, res, LOGIN_REQUIRED_MESSAGE);
        } else {
          responses.loginRequired(req, res, game.spectatorId);
        }
        return;
      }
      throw RouteError.forbidden();
    }

    this.checkPlayerPassword(player, ctx);

    ctx.ipTracker.addParticipant(playerId, ctx.ip);
    const model = Server.getPlayerModel(player);
    // A finished game is readable without the password, so the model must not hand it out:
    // a link that carries only the player id would otherwise claim the seat.
    if (game.phase === Phase.END && player.password !== undefined && !this.carriesPassword(player.password, ctx)) {
      model.password = undefined;
    }
    responses.writeJson(res, maskModel(model, incognitoMask(game, playerId)));
  }

  /**
   * Gives an unclaimed seat in a game that requires login to the logged-in caller.
   *
   * The seat goes to the caller's account and takes its display name. Without an account, it goes to the caller's
   * login and takes the login's name, `AuthUser.name`. An account also records the seat among its seats.
   *
   * A caller who already holds another seat in the game doesn't get this one, unless `allowMultipleSeats` is set.
   */
  private async maybeClaimSeat(player: IPlayer, ctx: Context): Promise<void> {
    const login = ctx.user;
    if (player.isBot || !this.requiresLogin(player.game, ctx) || player.owner !== undefined || login === undefined) {
      return;
    }
    if (!this.allowMultipleSeats && player.game.players.some((p) => this.isOwner(p.owner, ctx))) {
      return;
    }
    const previousName = player.name;
    player.owner = ctx.account?.id ?? login.id;
    player.name = ctx.account?.displayName ?? login.name;
    try {
      await ctx.gameLoader.saveGame(player.game);
    } catch (e) {
      player.owner = undefined;
      player.name = previousName;
      throw e;
    }
    // TODO(kberg): Save the game and add the seat in one transaction. If adding the seat fails, the account holds a
    // seat it has no record of.
    if (ctx.account !== undefined) {
      await Database.getInstance().accounts?.addAccountSeat({
        accountId: ctx.account.id,
        gameId: player.game.id,
        playerId: player.id,
        claimedTimeMillis: ctx.clock.now(),
      });
    }
  }
}
