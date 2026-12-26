import * as responses from '../server/responses';
import {Handler} from './Handler';
import {Context} from './IHandler';
import {Phase} from '../../common/Phase';
import {IPlayer} from '../IPlayer';
import {WaitingForModel} from '../../common/models/WaitingForModel';
import {IGame} from '../IGame';
import {isJudgeId, isSpectatorId} from '../../common/Types';
import {Request} from '../Request';
import {Response} from '../Response';
import {RouteError} from './RouteError';
import {Server} from '../models/ServerModel';
import {incognitoMask, maskModel} from '../incognito/IncognitoMask';
import {botRunner} from '@/server/bot/BotRunner';

export class ApiWaitingFor extends Handler {
  public static readonly INSTANCE = new ApiWaitingFor();
  private constructor() {
    super();
  }

  private playerHasRequiredInput(player: IPlayer): boolean {
    const input = player.getWaitingFor();
    if (input !== undefined) {
      return !input.optional;
    }
    return player.game.phase === Phase.END;
  }

  /** Whose prompts are waiting to be answered, whether or not the game lets them be. */
  private playersWithPendingInputs(game: IGame) {
    return game.playersInGenerationOrder
      .filter((player) => {
        const waitingFor = player.getWaitingFor();
        return waitingFor !== undefined && !waitingFor.optional;
      })
      .map((player) => player.color);
  }

  /** Whom the players and spectators are waiting for. Nobody, while a judge has the game frozen. */
  private playersWithRequiredInputs(game: IGame) {
    return game.frozen ? [] : this.playersWithPendingInputs(game);
  }

  private getPlayerWaitingForModel(player: IPlayer, game: IGame, gameAge: number, undoCount: number): WaitingForModel {
    const inputs = this.playersWithRequiredInputs(game);
    // A changed undo count can leave the player at the same prompt, e.g. a rewind to it, so it goes first.
    if (game.undoCount !== undoCount) {
      return {result: 'REFRESH', waitingFor: inputs};
    } else if (this.playerHasRequiredInput(player) && !game.frozen) {
      return {result: 'GO', waitingFor: inputs};
    } else if (game.gameAge > gameAge) {
      return {result: 'REFRESH', waitingFor: inputs};
    }
    return {result: 'WAIT', waitingFor: inputs};
  }

  private getSpectatorWaitingForModel(game: IGame, gameAge: number, undoCount: number): WaitingForModel {
    const inputs = this.playersWithRequiredInputs(game);

    // A page can hold a higher count than the server, e.g. a patch that a restart lost.
    if (game.gameAge > gameAge || game.undoCount !== undoCount) {
      return {result: 'REFRESH', waitingFor: inputs};
    }
    return {result: 'WAIT', waitingFor: inputs};
  }

  private getJudgeWaitingForModel(game: IGame, signature: string): WaitingForModel {
    // The judge sees who would act once the game is unfrozen.
    const inputs = this.playersWithPendingInputs(game);

    if (signature !== Server.getJudgeSignature(game)) {
      return {result: 'REFRESH', waitingFor: inputs};
    }
    return {result: 'WAIT', waitingFor: inputs};
  }

  public override async get(_req: Request, res: Response, ctx: Context): Promise<void> {
    if (isJudgeId(ctx.urlParams.get('id'))) {
      const game = await this.loadJudgeGame(ctx);
      const signature = ctx.urlParams.get('signature');
      const judgeId = ctx.urlParams.judgeId('id');
      responses.writeJson(res, maskModel(this.getJudgeWaitingForModel(game, signature), incognitoMask(game, judgeId)));
      return;
    }

    const id = ctx.urlParams.participantId('id');
    const gameAge = ctx.urlParams.number('gameAge');
    const undoCount = ctx.urlParams.number('undoCount');

    const game = await ctx.gameLoader.getGame(id);
    if (game === undefined) {
      throw RouteError.notFound('cannot find game for that player');
    }

    // Every table polls this, so bots go on after a freeze or a failure too.
    botRunner.wake(game);

    if (isSpectatorId(id)) {
      responses.writeJson(res, maskModel(this.getSpectatorWaitingForModel(game, gameAge, undoCount), incognitoMask(game, id)));
      return;
    }

    let player: IPlayer;
    try {
      player = game.getPlayerById(id);
    } catch (err) {
      // This is basically impossible since getPlayerById ensures that the player is on that game.
      console.warn(`unable to find player ${id}`, err);
      throw RouteError.notFound('player not found');
    }

    if (!this.isPlayerUser(player, ctx)) {
      throw RouteError.forbidden();
    }
    this.checkPlayerPassword(player, ctx);
    ctx.ipTracker.addParticipant(id, ctx.ip);
    responses.writeJson(res, maskModel(this.getPlayerWaitingForModel(player, game, gameAge, undoCount), incognitoMask(game, id)));
  }
}
