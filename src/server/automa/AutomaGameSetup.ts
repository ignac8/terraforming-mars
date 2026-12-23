import {GameId, PlayerId} from '@/common/Types';
import {TrackDefinition} from '@/common/automa/AutomaTypes';
import {Tag} from '@/common/cards/Tag';
import {marsBotMapSet} from '@/common/automa/marsBotMapSet';
import {BoardName} from '@/common/boards/BoardName';
import {DELEGATES_PER_PLAYER} from '@/common/constants';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {Player} from '@/server/Player';
import {AutomaGameHooks} from '@/server/automa/AutomaGameHooks';
import {MarsBot} from '@/server/automa/MarsBot';
import {MarsBotCorpTrackCubes} from '@/server/automa/MarsBotCorpTrackCubes';
import {MarsBotTags} from '@/server/automa/MarsBotTags';
import {MARSBOT_BOARDS} from '@/server/automa/boards/MarsBotBoards';
import {GameOptions} from '@/server/game/GameOptions';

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

  /**
   * Builds MarsBot and returns the hooks that let it into `game`.
   *
   * `restoring` is true when a save is loaded: then the saved state replaces what a new game deals
   * MarsBot, its delegates and its first action deck.
   */
  public static setup(game: IGame, marsBotPlayer: IPlayer, restoring: boolean): AutomaGameHooks {
    const marsBot = new MarsBot(game, AutomaGameSetup.getBoardData(game.gameOptions), game.rng, restoring);
    marsBotPlayer.tags = new MarsBotTags(marsBotPlayer, marsBot.marsBotBoard);

    if (!restoring) {
      game.turmoil?.delegateReserve.add(marsBotPlayer, DELEGATES_PER_PLAYER);
      marsBot.actionDeck.buildInitial();
      AutomaGameSetup.activateColonyTiles(game);
      AutomaGameSetup.placeColonyCubes(game, marsBot);
    }
    return new AutomaGameHooks(game, marsBot);
  }

  /** Gets the MarsBot board of the game's map, or Tharsis's with the Milestones & Awards expansion (rulebook C, p.13). */
  private static getBoardData(gameOptions: GameOptions): ReadonlyArray<TrackDefinition> {
    const boardName = gameOptions.modularMA ? BoardName.THARSIS : gameOptions.boardName;
    const board = MARSBOT_BOARDS[boardName];
    if (board === undefined) {
      throw new Error(`No MarsBot board for ${boardName}`);
    }
    return board;
  }

  /**
   * Starts every colony tile in play active, Titan, Enceladus and Miranda included (rulebook C, p.4).
   *
   * Their trackers already sit on the second step.
   */
  private static activateColonyTiles(game: IGame): void {
    for (const colony of game.colonies) {
      colony.isActive = true;
    }
  }

  /**
   * Places the colony cubes of the modular Pioneer milestone and Constructor award on MarsBot's tracks.
   *
   * Utopia Planitia's own Pioneer has no cubes.
   */
  private static placeColonyCubes(game: IGame, marsBot: MarsBot): void {
    const hasModularPioneer = game.milestones.some((m) => m.name === 'Pioneer') &&
      marsBotMapSet(game.gameOptions) !== BoardName.UTOPIA_PLANITIA;
    const hasConstructor = game.awards.some((a) => a.name === 'Constructor');
    if (!hasModularPioneer && !hasConstructor) {
      return;
    }

    const spaceTrack = marsBot.marsBotBoard.tagToTrack[Tag.SPACE];
    const energyTrack = marsBot.marsBotBoard.tagToTrack[Tag.POWER];
    if (spaceTrack === undefined || energyTrack === undefined) {
      return;
    }

    marsBot.colonyCubePositions = new Set([
      MarsBotCorpTrackCubes.key(spaceTrack, 7),
      MarsBotCorpTrackCubes.key(spaceTrack, 10),
      MarsBotCorpTrackCubes.key(energyTrack, 8),
    ]);
    game.log('MarsBot: colony cubes placed on tracks');
  }
}
