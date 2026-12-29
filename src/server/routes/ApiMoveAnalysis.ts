import * as responses from '@/server/server/responses';
import {MoveAnalysisRequest, WholeGameRequest} from '@/common/bot/MoveAnalysis';
import {PLAYER_COLORS} from '@/common/Color';
import {isJudgeId, ParticipantId} from '@/common/Types';
import {isObject} from '@/common/utils/utils';
import {MoveAnalyzer} from '@/server/analysis/MoveAnalyzer';
import {IGame} from '@/server/IGame';
import {Request} from '@/server/Request';
import {Response} from '@/server/Response';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {readBody} from './readBody';
import {RouteError} from './RouteError';

const MOST_BODY_BYTES = 200;

/**
 * Tells whether the moves of a finished game can be analysed and what is known about them (`get`), and what the computer player would have done instead of one or all of a player (`post`).
 *
 * Whoever may open the replay may ask. Nobody may while the game runs, not even its judge or the operator of the server.
 */
export class ApiMoveAnalysis extends Handler {
  public static readonly INSTANCE = new ApiMoveAnalysis();
  private constructor() {
    super();
  }

  public override async get(_req: Request, res: Response, ctx: Context): Promise<void> {
    responses.writeJson(res, await MoveAnalyzer.INSTANCE.open(await this.game(ctx)));
  }

  public override async post(req: Request, res: Response, ctx: Context): Promise<void> {
    const game = await this.game(ctx);
    const request = ApiMoveAnalysis.parse(await readBody(req, MOST_BODY_BYTES));
    const asker = ApiMoveAnalysis.asker(ctx);
    responses.writeJson(res, 'whole' in request ?
      await MoveAnalyzer.INSTANCE.askWholeGame(game, request.color, asker) :
      await MoveAnalyzer.INSTANCE.ask(game, request, asker));
  }

  private async game(ctx: Context): Promise<IGame> {
    const id = ApiMoveAnalysis.asker(ctx);
    const game = await ctx.gameLoader.getGame(id);
    if (game === undefined || (isJudgeId(id) && game.judgeId !== id)) {
      throw RouteError.notFound();
    }
    // As for the replay: a judge seat is checked once it is claimed, and the seats of a finished game are open.
    if (isJudgeId(id) && game.judgePassword !== undefined) {
      this.checkJudgePassword(game, ctx);
    }
    return game;
  }

  private static asker({urlParams}: Context): ParticipantId {
    return isJudgeId(urlParams.get('id')) ? urlParams.judgeId('id') : urlParams.participantId('id');
  }

  private static parse(body: string): MoveAnalysisRequest | WholeGameRequest {
    try {
      const entity: unknown = JSON.parse(body);
      if (isObject(entity)) {
        const {saveId, color, whole} = entity as Record<string, unknown>;
        const known = PLAYER_COLORS.find((one) => one === color);
        if (known !== undefined && whole === true) {
          return {whole, color: known};
        }
        if (Number.isSafeInteger(saveId) && Number(saveId) >= 0 && known !== undefined) {
          return {saveId: Number(saveId), color: known};
        }
      }
    } catch {
      // Refused below
    }
    throw RouteError.badRequest('invalid move');
  }
}
