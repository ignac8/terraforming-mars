import {marsBotMapRules} from '@/common/automa/MarsBotMapRules';
import {MARSBOT_EXPANSIONS} from '@/common/automa/MarsBotLimits';
import {GameId, PlayerId} from '@/common/Types';
import {Tag} from '@/common/cards/Tag';
import {marsBotMapSet} from '@/common/automa/marsBotMapSet';
import {MARSBOT_STARTING_TR, TrackDefinition} from '@/common/automa/AutomaTypes';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {EXPANSIONS} from '@/common/cards/GameModule';
import {DELEGATES_PER_PLAYER} from '@/common/constants';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {definedOrThrow} from '@/common/utils/utils';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {Player} from '@/server/Player';
import {AutomaGameHooks} from '@/server/automa/AutomaGameHooks';
import {MarsBot} from '@/server/automa/MarsBot';
import {MarsBotCorpTrackCubes} from '@/server/automa/MarsBotCorpTrackCubes';
import {MarsBotTags} from '@/server/automa/MarsBotTags';
import {SerializedMarsBot} from '@/server/automa/SerializedMarsBot';
import {ICorporationCard} from '@/server/cards/corporation/ICorporationCard';
import {MARSBOT_BOARDS} from '@/server/automa/boards/MarsBotBoards';
import {VENUS_MARSBOT_TRACK} from '@/server/automa/boards/VenusMarsBot';
import {GameOptions} from '@/server/game/GameOptions';
import {MARSBOT_BOARD_NAMES} from '@/common/automa/MarsBotBoards';
import {MilestoneName} from '@/common/ma/MilestoneName';
import {AwardName} from '@/common/ma/AwardName';
import {milestoneManifest} from '@/server/milestones/Milestones';
import {awardManifest} from '@/server/awards/Awards';
import {MAManifest} from '@/server/ma/MAManifest';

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
      const {turmoilTRExtra} = marsBotMapRules(game.gameOptions.boardName);
      marsBotPlayer.setTerraformRating(MARSBOT_STARTING_TR - game.gameOptions.automaTurmoilTRReduction - turmoilTRExtra);
      game.turmoil.delegateReserve.add(marsBotPlayer, DELEGATES_PER_PLAYER);
      game.log('${0}: 7 delegates placed in reserve (Turmoil)', (b) => b.player(marsBotPlayer));
      for (let i = 0; i < game.gameOptions.automaTurmoilSetupDelegates; i++) {
        const party = marsBot.breakTie(game.turmoil.parties);
        game.turmoil.sendDelegateToParty(marsBotPlayer, party.name, game);
        game.log('${0} added a delegate in ${1}', (b) => b.player(marsBotPlayer).partyName(party.name));
      }
    }
    marsBot.actionDeck.buildInitialDeck();
    AutomaGameSetup.activateColonyTiles(game);
    AutomaGameSetup.placeColonyCubes(game, marsBot);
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
    gameOptions.draftVariant = false;
    gameOptions.initialDraftVariant = false;
    gameOptions.preludeDraftVariant = false;
    gameOptions.twoCorpsVariant = false;
    gameOptions.soloTR = false;
    // MarsBot would follow the Milestones & Awards expansion's rules with the map's own milestones and awards.
    if (gameOptions.randomMA === RandomMAOptionType.NONE) {
      gameOptions.modularMA = false;
    }
  }

  /** Removes the corporation MarsBot can't be played against (rulebook A, p.11). */
  public static filterCorporationCards(cards: ReadonlyArray<ICorporationCard>): Array<ICorporationCard> {
    return cards.filter((card) => card.name !== CardName.MONS_INSURANCE);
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
   * Utopia Planitia's own Pioneer has no cubes, and without Colonies none are placed (rulebook A, p.8).
   */
  private static placeColonyCubes(game: IGame, marsBot: MarsBot): void {
    const hasModularPioneer = game.milestones.some((m) => m.name === 'Pioneer') &&
      marsBotMapSet(game.gameOptions) !== BoardName.UTOPIA_PLANITIA;
    const hasConstructor = game.awards.some((a) => a.name === 'Constructor');
    if (!game.gameOptions.expansions.colonies || (!hasModularPioneer && !hasConstructor)) {
      return;
    }

    const spaceTrack = definedOrThrow(marsBot.marsBotBoard.tagToTrack[Tag.SPACE]);
    const energyTrack = definedOrThrow(marsBot.marsBotBoard.tagToTrack[Tag.POWER]);
    marsBot.colonyCubePositions = new Set([
      MarsBotCorpTrackCubes.key(spaceTrack, 7),
      MarsBotCorpTrackCubes.key(spaceTrack, 10),
      MarsBotCorpTrackCubes.key(energyTrack, 8),
    ]);
    game.log('${0}: colony cubes placed on tracks', (b) => b.player(marsBot.player));
  }

  /**
   * The Milestones & Awards expansion's milestones that rulebook C (p.13-14) gives MarsBot a rule for.
   *
   * Listed by name, so a new milestone is not dealt against MarsBot until it is added here.
   */
  private static readonly MODULAR_MILESTONES: ReadonlyArray<MilestoneName> = [
    'Briber', 'Builder7', 'Coastguard', 'Diversifier', 'Ecologist', 'Energizer', 'Engineer', 'Farmer',
    'Fundraiser', 'Gardener', 'Generalist', 'Geologist', 'Hydrologist', 'Landshaper', 'Legend4', 'Lobbyist',
    'Mayor', 'Merchant', 'Metallurgist', 'Philantropist', 'Pioneer', 'Planetologist', 'Planner', 'Producer',
    'Researcher', 'Rim Settler', 'Spacefarer', 'Sponsor', 'Tactician4', 'Terran', 'Thawer', 'Trader',
    'Tycoon10',
  ];

  /** The Milestones & Awards expansion's awards that rulebook C (p.14-16) gives MarsBot a rule for. */
  private static readonly MODULAR_AWARDS: ReadonlyArray<AwardName> = [
    'Administrator', 'Banker', 'Benefactor', 'Biologist', 'Botanist', 'Celebrity', 'Collector', 'Constructor',
    'Contractor', 'Cultivator', 'Electrician', 'Estate Dealer', 'Excentric', 'Forecaster', 'Founder',
    'Highlander', 'Incorporator', 'Industrialist', 'Investor', 'Landlord', 'Landscaper', 'Magnate',
    'Manufacturer', 'Metropolist', 'Miner', 'Mogul', 'Politician', 'Promoter', 'Scientist', 'Space Baron',
    'Suburbian', 'Thermalist', 'Traveller', 'Visionary',
  ];

  /**
   * Whether MarsBot can play against a milestone in this game.
   *
   * On top of what the automa rules cover:
   *
   * - Trader needs Venus Next, because MarsBot needs space 2 on its Venus track (rulebook C, p.14).
   * - Planetologist needs Venus Next, because without Venus tags only MarsBot can practically claim it
   *   (our reading).
   * - Lobbyist needs Turmoil.
   */
  public static supportsMilestone(name: MilestoneName, gameOptions: GameOptions): boolean {
    const unsupported: Array<MilestoneName> = [];
    if (!gameOptions.expansions.venus) {
      unsupported.push('Planetologist', 'Trader');
    }
    if (!gameOptions.expansions.turmoil) {
      unsupported.push('Lobbyist');
    }
    return AutomaGameSetup.coveredByAutomaRules(name, milestoneManifest, AutomaGameSetup.MODULAR_MILESTONES, gameOptions) &&
      !unsupported.includes(name);
  }

  /** Whether MarsBot can play against an award in this game: one the automa rules cover, and Venuphile only with Venus Next. */
  public static supportsAward(name: AwardName, gameOptions: GameOptions): boolean {
    if (name === 'Venuphile' && !gameOptions.expansions.venus) {
      return false;
    }
    return AutomaGameSetup.coveredByAutomaRules(name, awardManifest, AutomaGameSetup.MODULAR_AWARDS, gameOptions);
  }

  /**
   * Whether MarsBot has a rule for a milestone or award.
   *
   * It does for one that belongs to a map with a MarsBot board, to the Milestones & Awards expansion or
   * to Venus Next. Merchant3, Innovator and Physicist have a rule written only for Amazonis Planitia, so they
   * count only in a game on it without the Milestones & Awards expansion.
   */
  private static coveredByAutomaRules<T extends string>(
    name: T, manifest: MAManifest<T, unknown>, modular: ReadonlyArray<T>, gameOptions: GameOptions): boolean {
    const mapSet = marsBotMapSet(gameOptions);
    return MARSBOT_BOARD_NAMES.some((board) => manifest.boards[board].includes(name) &&
        (board !== BoardName.AMAZONIS_PLANITIA || mapSet === board)) ||
      modular.includes(name) ||
      manifest.expansions.venus.includes(name);
  }
}
