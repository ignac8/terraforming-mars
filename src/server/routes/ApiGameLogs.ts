import * as responses from '../server/responses';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {GameLogs} from './GameLogs';
import {Request} from '../Request';
import {Response} from '../Response';
import {RouteError} from './RouteError';
import {checkMayShowUndone} from '../rewind/access';
import {isJudgeId, isPlayerId} from '../../common/Types';
import {incognitoMask, maskModel} from '../incognito/IncognitoMask';

export class ApiGameLogs extends Handler {
  public static readonly INSTANCE = new ApiGameLogs();
  private constructor(private gameLogs = new GameLogs()) {
    super();
  }

  public override async get(_req: Request, res: Response, ctx: Context): Promise<void> {
    const generation = ctx.urlParams.numberOrUndefined('generation');
    const from = ctx.urlParams.numberOrUndefined('from');
    const last = ctx.urlParams.numberOrUndefined('last');
    const cursor = from === undefined || last === undefined ? undefined : {lines: from, timestamp: last, view: ctx.urlParams.stringOrUndefined('view') ?? ''};
    // Only the judge of a Judge undo game sees the lines that a rewind hid, and only when asked.
    const undone = ctx.urlParams.stringOrUndefined('undone') === '1';
    if (isJudgeId(ctx.urlParams.get('id'))) {
      const judgeGame = await this.loadJudgeGame(ctx);
      if (undone) {
        checkMayShowUndone(judgeGame, ctx.urlParams.judgeId('id'));
      }
      const logs = from !== undefined ?
        this.gameLogs.getLogUpdateForJudge(judgeGame, cursor, undone) :
        this.gameLogs.getLogsForJudge(judgeGame, generation, undone);
      responses.writeJson(res, maskModel(logs, incognitoMask(judgeGame, ctx.urlParams.judgeId('id'))));
      return;
    }
    const id = ctx.urlParams.participantId('id');
    const game = await ctx.gameLoader.getGame(id);
    if (game === undefined) {
      throw RouteError.notFound('game not found');
    }
    if (undone) {
      checkMayShowUndone(game, id);
    }
    // A player's log carries private lines (cards bought and drawn), so it needs
    // the same seat password as the player page. The spectator log has none.
    if (isPlayerId(id)) {
      const player = game.getPlayerById(id);
      if (!this.isPlayerUser(player, ctx)) {
        throw RouteError.forbidden();
      }
      this.checkPlayerPassword(player, ctx);
    }
    const logs = from !== undefined ?
      this.gameLogs.getLogUpdate(id, game, cursor) :
      this.gameLogs.getLogsForGameView(id, game, generation);
    responses.writeJson(res, maskModel(logs, incognitoMask(game, id)));
  }
}

