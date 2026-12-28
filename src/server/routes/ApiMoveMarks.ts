import * as responses from '@/server/server/responses';
import {Database} from '@/server/database/Database';
import {Request} from '@/server/Request';
import {Response} from '@/server/Response';
import {Handler} from './Handler';
import {Context} from './IHandler';

/**
 * Lists every move of a bot that somebody has marked as bad, for the operator of the server only.
 *
 * With a game in the `id` parameter it lists the marks of that game, each with its position.
 */
export class ApiMoveMarks extends Handler {
  public static readonly INSTANCE = new ApiMoveMarks();
  private constructor() {
    super({validateServerId: true});
  }

  public override async get(_req: Request, res: Response, ctx: Context): Promise<void> {
    const database = Database.getInstance();
    if (ctx.urlParams.stringOrUndefined('id') === undefined) {
      responses.writeJson(res, await database.getMoveMarks(), 2);
      return;
    }
    const marks = [];
    for (const mark of await database.getMoveMarks(ctx.urlParams.gameId('id'))) {
      marks.push({...mark, position: await database.getMarkedPosition(mark)});
    }
    responses.writeJson(res, marks);
  }
}
