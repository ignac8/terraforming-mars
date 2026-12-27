import {MARSBOT_BOARD_CHOICES, MARSBOT_EXPANSIONS} from '@/common/automa/MarsBotLimits';
import {GameId, PlayerId} from '@/common/Types';
import {MARSBOT_STARTING_TR, TrackDefinition} from '@/common/automa/AutomaTypes';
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
import {SerializedMarsBot} from '@/server/automa/SerializedMarsBot';
import {ICorporationCard} from '@/server/cards/corporation/ICorporationCard';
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

  /** Builds MarsBot for a new game and returns the hooks that let it into `game`. */
  public static setup(game: IGame, marsBotPlayer: IPlayer): AutomaGameHooks {
    const marsBot = new MarsBot(game, AutomaGameSetup.getBoardData(game.gameOptions));
    if (game.turmoil !== undefined) {
      marsBotPlayer.setTerraformRating(MARSBOT_STARTING_TR - game.gameOptions.automaTurmoilTRReduction);
      game.turmoil.delegateReserve.add(marsBotPlayer, DELEGATES_PER_PLAYER);
      game.log('${0}: 7 delegates placed in reserve (Turmoil)', (b) => b.player(marsBotPlayer));
      for (let i = 0; i < game.gameOptions.automaTurmoilSetupDelegates; i++) {
        const party = marsBot.breakTie(game.turmoil.parties);
        game.turmoil.sendDelegateToParty(marsBotPlayer, party.name, game);
        game.log('${0} added a delegate in ${1}', (b) => b.player(marsBotPlayer).partyName(party.name));
      }
    }
    marsBot.actionDeck.buildInitialDeck();
    game.log('${0} is ready with ${1} difficulty', (b) => b.player(marsBotPlayer).string(game.gameOptions.automaDifficulty));
    return AutomaGameSetup.createHooks(marsBot);
  }

  /** Loads MarsBot from a save and returns the hooks that let it into `game`. */
  public static deserialize(d: SerializedMarsBot, game: IGame): AutomaGameHooks {
    return AutomaGameSetup.createHooks(MarsBot.deserialize(d, game, AutomaGameSetup.getBoardData(game.gameOptions)));
  }

  private static createHooks(marsBot: MarsBot): AutomaGameHooks {
    marsBot.player.tags = new MarsBotTags(marsBot.player, marsBot.marsBotBoard);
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
    gameOptions.politicalAgendasExtension = 'Standard';
    gameOptions.draftVariant = false;
    gameOptions.initialDraftVariant = false;
    gameOptions.preludeDraftVariant = false;
    gameOptions.randomMA = RandomMAOptionType.NONE;
    gameOptions.modularMA = false;
    gameOptions.customMA = undefined;
    gameOptions.twoCorpsVariant = false;
    gameOptions.soloTR = false;
  }

  /** Removes the corporation MarsBot can't be played against (rulebook A, p.11). */
  public static filterCorporationCards(cards: ReadonlyArray<ICorporationCard>): Array<ICorporationCard> {
    return cards.filter((card) => card.name !== CardName.MONS_INSURANCE);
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
}
