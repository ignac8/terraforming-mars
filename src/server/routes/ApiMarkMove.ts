import {createHash} from 'node:crypto';
import * as responses from '@/server/server/responses';
import {Phase} from '@/common/Phase';
import {MOST_MARK_LETTERS, MoveMarkAnswer, MoveMarkRequest, VIEWER_KEY} from '@/common/replay/MoveMark';
import {isJudgeId} from '@/common/Types';
import {isObject} from '@/common/utils/utils';
import {Database} from '@/server/database/Database';
import {IGame} from '@/server/IGame';
import {MarkedPositions} from '@/server/replay/MarkedPosition';
import {MoveMarkKey} from '@/server/replay/MoveMark';
import {finishedMove} from '@/server/replay/ReplayService';
import {Request} from '@/server/Request';
import {Response} from '@/server/Response';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {readBody} from './readBody';
import {RouteError} from './RouteError';

/** The most marks of one game, from all viewers together. */
const MOST_MARKS = 100;
const MOST_BODY_BYTES = 2000;

/**
 * Marks a move of a bot in a finished game as bad, or takes the mark back.
 *
 * Whoever may open the replay may mark. Nothing here tells what others have marked.
 */
export class ApiMarkMove extends Handler {
  public static readonly INSTANCE = new ApiMarkMove();
  private constructor() {
    super();
  }

  public override async post(req: Request, res: Response, ctx: Context): Promise<void> {
    const game = await this.finishedGame(ctx);
    const request = ApiMarkMove.parse(await readBody(req, MOST_BODY_BYTES));
    const key: MoveMarkKey = {
      gameId: game.id,
      saveId: request.saveId,
      index: request.thought,
      viewer: createHash('sha256').update(game.id + request.viewer).digest('hex').slice(0, 16),
    };
    const database = Database.getInstance();
    if (request.action === 'unmark') {
      await database.deleteMoveMark(key);
    } else {
      const {color, thought} = (await finishedMove(game, request.saveId))?.thoughts?.[request.thought] ?? {};
      const {text} = request.answer;
      const better = request.answer.better === undefined ? undefined : thought?.moves[request.answer.better];
      if (color === undefined || thought === undefined || (request.answer.better !== undefined && better === undefined)) {
        throw RouteError.notFound();
      }
      const others = (await database.getMoveMarks(game.id))
        .filter((mark) => mark.viewer !== key.viewer || mark.saveId !== key.saveId || mark.index !== key.index);
      if (others.length >= MOST_MARKS) {
        throw RouteError.badRequest('This game already has as many marks as it can hold.');
      }
      await database.saveMoveMark({...key, color, better, text, at: ctx.clock.now(), thought});
      await MarkedPositions.keep(database, key);
    }
    responses.writeJson(res, {});
  }

  private async finishedGame(ctx: Context): Promise<IGame> {
    const id = isJudgeId(ctx.urlParams.get('id')) ? ctx.urlParams.judgeId('id') : ctx.urlParams.participantId('id');
    const game = await ctx.gameLoader.getGame(id);
    if (game === undefined || (isJudgeId(id) && game.judgeId !== id)) {
      throw RouteError.notFound();
    }
    // As for the replay: a judge seat is checked once it is claimed, and the seats of a finished game are open.
    if (isJudgeId(id) && game.judgePassword !== undefined) {
      this.checkJudgePassword(game, ctx);
    }
    if (game.phase !== Phase.END) {
      throw RouteError.badRequest('The game has not ended.');
    }
    return game;
  }

  private static parse(body: string): MoveMarkRequest {
    let entity: unknown;
    try {
      entity = JSON.parse(body);
    } catch {
      throw RouteError.badRequest('invalid mark');
    }
    if (isObject(entity)) {
      const {action, viewer, saveId, thought, answer} = entity as Record<string, unknown>;
      if (typeof viewer === 'string' && VIEWER_KEY.test(viewer) && ApiMarkMove.isPlace(saveId) && ApiMarkMove.isPlace(thought)) {
        if (action === 'unmark') {
          return {action, viewer, saveId, thought};
        }
        if (action === 'mark' && isObject(answer)) {
          return {action, viewer, saveId, thought, answer: ApiMarkMove.parseAnswer(answer as Record<string, unknown>)};
        }
      }
    }
    throw RouteError.badRequest('invalid mark');
  }

  private static parseAnswer({better, text}: Record<string, unknown>): MoveMarkAnswer {
    // The first move is the one that the bot made.
    if ((better !== undefined && (!ApiMarkMove.isPlace(better) || better === 0)) || (text !== undefined && typeof text !== 'string')) {
      throw RouteError.badRequest('invalid mark');
    }
    const line = text?.replace(/\s+/g, ' ').trim();
    if (line !== undefined && line.length > MOST_MARK_LETTERS) {
      throw RouteError.badRequest('invalid mark');
    }
    return {better, text: line || undefined};
  }

  private static isPlace(value: unknown): value is number {
    return Number.isSafeInteger(value) && Number(value) >= 0;
  }
}
