import * as responses from '@/server/server/responses';
import {Database} from '@/server/database/Database';
import {Request} from '@/server/Request';
import {Response} from '@/server/Response';
import {Handler} from './Handler';
import {Context} from './IHandler';

/** Lists every move of a bot that somebody has marked as bad, for the operator of the server only. */
export class ApiMoveMarks extends Handler {
  public static readonly INSTANCE = new ApiMoveMarks();
  private constructor() {
    super({validateServerId: true});
  }

  public override async get(_req: Request, res: Response, _ctx: Context): Promise<void> {
    responses.writeJson(res, await Database.getInstance().getMoveMarks(), 2);
  }
}
