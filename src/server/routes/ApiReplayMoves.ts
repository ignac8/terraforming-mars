import * as responses from '../server/responses';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {Request} from '../Request';
import {Response} from '../Response';
import {RouteError} from './RouteError';
import {getReplayMoves, isFinished} from '../replay/ReplayService';
import {checkMayShowUndone} from '../rewind/access';
import {isJudgeId, isPlayerId} from '../../common/Types';
import {incognitoMask, maskModel} from '../incognito/IncognitoMask';

export class ApiReplayMoves extends Handler {
  public static readonly INSTANCE = new ApiReplayMoves();
  private constructor() {
    super();
  }

  public override async get(_req: Request, res: Response, ctx: Context): Promise<void> {
    // Only the judge of a Judge undo game and the player of a solo game see the moves that a rewind undid, and only
    // when asked.
    const undone = ctx.urlParams.stringOrUndefined('undone') === '1';
    // A judge never plays, so a judge id has no seat of its own. The judge sees every private log
    // line, marked with its owner's color (see getReplayMoves).
    if (isJudgeId(ctx.urlParams.get('id'))) {
      const judgeId = ctx.urlParams.judgeId('id');
      const judgeGame = await ctx.gameLoader.getGame(judgeId);
      if (judgeGame === undefined || judgeGame.judgeId !== judgeId) {
        throw RouteError.notFound();
      }
      // The password checks can claim an unclaimed seat. A replay read never writes to a game and
      // never hands a password back, so only a claimed judge seat is checked. An unclaimed seat lets
      // the judge link through. A running judge-undo game's history carries every private line, so
      // the link alone is not enough once the seat is claimed.
      if (judgeGame.judgePassword !== undefined) {
        this.checkJudgePassword(judgeGame, ctx);
      }
      const moves = await getReplayMoves(judgeGame, judgeId, {undone, operator: this.hasServerId(ctx)});
      responses.writeJson(res, maskModel(moves, incognitoMask(judgeGame, judgeId)));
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
    // The moves carry the viewer's private log lines, so a player needs the seat password. A running
    // game's claimed seat is checked without any exemption, and never claimed.
    // The operator may read every seat, also that of a bot, and claims none.
    const operator = this.hasServerId(ctx);
    if (isPlayerId(id) && !operator) {
      // isFinished reads the newest save and getReplayMoves goes by the phase, so they differ while a
      // game that has just ended has not saved its END row. That only makes the check here the stricter.
      if (await isFinished(game)) {
        this.checkPlayerPassword(game.getPlayerById(id), ctx);
      } else {
        this.checkClaimedSeat(game.getPlayerById(id), ctx);
      }
    }
    const moves = await getReplayMoves(game, id, {undone, operator});
    responses.writeJson(res, maskModel(moves, incognitoMask(game, id)));
  }
}
