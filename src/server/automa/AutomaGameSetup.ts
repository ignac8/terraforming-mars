import {MARSBOT_BOARD_CHOICES, MARSBOT_EXPANSIONS} from '@/common/automa/MarsBotLimits';
import {GameId, PlayerId} from '@/common/Types';
import {TrackDefinition} from '@/common/automa/AutomaTypes';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {EXPANSIONS} from '@/common/cards/GameModule';
import {DELEGATES_PER_PLAYER} from '@/common/constants';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {Player} from '@/server/Player';
import {AutomaGameHooks} from '@/server/automa/AutomaGameHooks';
import {MarsBot} from '@/server/automa/MarsBot';
import {MarsBotTags} from '@/server/automa/MarsBotTags';
import {ICorporationCard} from '@/server/cards/corporation/ICorporationCard';
import {MARSBOT_BOARDS} from '@/server/automa/boards/MarsBotBoards';
import {IPreludeCard} from '@/server/cards/prelude/IPreludeCard';
import {VENUS_MARSBOT_TRACK} from '@/server/automa/boards/VenusMarsBot';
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
      if (game.turmoil !== undefined) {
        game.turmoil.delegateReserve.add(marsBotPlayer, DELEGATES_PER_PLAYER);
        game.log('MarsBot: 7 delegates placed in reserve (Turmoil)');
      }
      // The initial draft builds the first action deck when it ends.
      if (!game.gameOptions.initialDraftVariant) {
        marsBot.actionDeck.buildInitial();
      }
    }
    return new AutomaGameHooks(marsBot);
  }

  /** Changes every option in `gameOptions` that MarsBot can't play to one it can. */
  public static sanitizeGameOptions(gameOptions: GameOptions): void {
    if (!MARSBOT_BOARD_CHOICES.includes(gameOptions.boardName)) {
      gameOptions.boardName = BoardName.THARSIS;
    }
    for (const expansion of EXPANSIONS) {
      if (!MARSBOT_EXPANSIONS.includes(expansion)) {
        gameOptions.expansions[expansion] = false;
      }
    }
    gameOptions.solarPhaseOption = false; // The Government Intervention card replaces it.
    // The alternate Venus board's bonuses and the Chairman's agenda choice would ask MarsBot to choose.
    gameOptions.altVenusBoard = false;
    gameOptions.requiresVenusTrackCompletion = false;
    gameOptions.politicalAgendasExtension = 'Standard';
    gameOptions.randomMA = RandomMAOptionType.NONE;
    gameOptions.modularMA = false;
    gameOptions.customMA = undefined;
    gameOptions.soloTR = false;
  }

  /** Removes the corporation MarsBot can't be played against (rulebook A, p.11). */
  public static filterCorporationCards(cards: ReadonlyArray<ICorporationCard>): Array<ICorporationCard> {
    return cards.filter((card) => card.name !== CardName.MONS_INSURANCE);
  }

  /** Removes the preludes that can't be played against MarsBot: Recession, from Prelude 2 (rulebook C, p.1). */
  public static filterPreludeCards(cards: ReadonlyArray<IPreludeCard>): Array<IPreludeCard> {
    return cards.filter((card) => card.name !== CardName.RECESSION);
  }

  /**
   * Gets the MarsBot board of the game's map, or Tharsis's with the Milestones & Awards expansion (rulebook C, p.13).
   *
   * With Venus Next the Venus track comes last (rulebook C, p.2).
   */
  private static getBoardData(gameOptions: GameOptions): ReadonlyArray<TrackDefinition> {
    const boardName = gameOptions.modularMA ? BoardName.THARSIS : gameOptions.boardName;
    const board = MARSBOT_BOARDS[boardName];
    if (board === undefined) {
      throw new Error(`No MarsBot board for ${boardName}`);
    }
    return gameOptions.expansions.venus ? [...board, VENUS_MARSBOT_TRACK] : board;
  }
}
