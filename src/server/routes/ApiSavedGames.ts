import * as responses from '../server/responses';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {Database} from '../database/Database';
import {Request} from '../Request';
import {Response} from '../Response';
import {RouteError} from './RouteError';
import {GameId} from '@/common/Types';
import {SavedGameModel} from '@/common/models/SavedGameModel';
import {deNull} from '@/common/utils/utils';

/**
 * The saved games, newest first, to choose one to deal again.
 *
 * Only a server that nothing but its own device can reach lists them, such as the offline Android app's.
 */
export class ApiSavedGames extends Handler {
  public static readonly INSTANCE = new ApiSavedGames();
  private constructor() {
    super();
  }

  public override async get(_req: Request, res: Response, _ctx: Context): Promise<void> {
    if (process.env.ONLY_THIS_DEVICE !== '1') {
      throw RouteError.notFound();
    }
    const ids = await Database.getInstance().getGameIds();
    const games = deNull(await Promise.all(ids.map((id) => this.savedGame(id))));
    responses.writeJson(res, games.sort((a, b) => b.createdTimeMs - a.createdTimeMs));
  }

  /** Describes a game, or returns undefined when it can't be dealt again. */
  private async savedGame(id: GameId): Promise<SavedGameModel | undefined> {
    try {
      // A clone is dealt from the first save.
      const start = await Database.getInstance().getGameVersion(id, 0);
      const latest = await Database.getInstance().getGame(id);
      return {
        id,
        board: start.gameOptions.boardName,
        generation: latest.generation,
        players: start.players.length,
        seat: start.players.findIndex((player) => player.isBot !== true),
        createdTimeMs: start.createdTimeMs,
      };
    } catch (err) {
      console.warn(`Could not list saved game ${id}`, err);
      return undefined;
    }
  }
}
