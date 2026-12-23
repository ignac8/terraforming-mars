import {GameId, PlayerId} from '@/common/Types';
import {MARSBOT_STARTING_TR} from '@/common/automa/AutomaTypes';
import {DELEGATES_PER_PLAYER} from '@/common/constants';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {Player} from '@/server/Player';

export class AutomaGameSetup {
  /**
   * Creates MarsBot's player.
   *
   * Its id comes from the game id, so loading a saved game recreates the same player.
   */
  public static createMarsBotPlayer(gameId: GameId): IPlayer {
    const playerId: PlayerId = `p-${gameId}-marsbot`;
    return new Player('MarsBot', 'bronze', false, 0, playerId);
  }

  /** Sets MarsBot's starting TR and delegates in a new automa game when Turmoil is on. */
  public static setup(game: IGame, marsBotPlayer: IPlayer): void {
    if (game.turmoil !== undefined) {
      // Turmoil takes 10 off MarsBot's starting TR (rulebook C, p.6).
      marsBotPlayer.setTerraformRating(MARSBOT_STARTING_TR - 10);
      game.turmoil.delegateReserve.add(marsBotPlayer, DELEGATES_PER_PLAYER);
    }
  }
}
