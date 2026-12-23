import {MARSBOT_EXPANSIONS} from '@/common/automa/MarsBotLimits';
import {GameId, PlayerId} from '@/common/Types';
import {MARSBOT_STARTING_TR, TrackDefinition} from '@/common/automa/AutomaTypes';
import {MARSBOT_BOARD_NAMES, modularMABlocksMarsBot} from '@/common/automa/MarsBotBoards';
import {marsBotMapRules} from '@/common/automa/MarsBotMapRules';
import {marsBotMapSet} from '@/common/automa/marsBotMapSet';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {EXPANSIONS} from '@/common/cards/GameModule';
import {Tag} from '@/common/cards/Tag';
import {DELEGATES_PER_PLAYER} from '@/common/constants';
import {AwardName} from '@/common/ma/AwardName';
import {MilestoneName} from '@/common/ma/MilestoneName';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {Player} from '@/server/Player';
import {AutomaGameHooks} from '@/server/automa/AutomaGameHooks';
import {MarsBot} from '@/server/automa/MarsBot';
import {MarsBotCorpTrackCubes} from '@/server/automa/MarsBotCorpTrackCubes';
import {MarsBotTags} from '@/server/automa/MarsBotTags';
import {MARSBOT_BOARDS} from '@/server/automa/boards/MarsBotBoards';
import {VENUS_MARSBOT_TRACK} from '@/server/automa/boards/VenusMarsBot';
import {awardManifest} from '@/server/awards/Awards';
import {ICorporationCard} from '@/server/cards/corporation/ICorporationCard';
import {IPreludeCard} from '@/server/cards/prelude/IPreludeCard';
import {GameOptions} from '@/server/game/GameOptions';
import {MAManifest} from '@/server/ma/MAManifest';
import {milestoneManifest} from '@/server/milestones/Milestones';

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
    const {gameOptions} = game;
    const marsBot = new MarsBot(game, AutomaGameSetup.getBoardData(gameOptions), game.rng, restoring);
    marsBotPlayer.tags = new MarsBotTags(marsBotPlayer, marsBot.marsBotBoard);
    marsBotPlayer.setTerraformRating(AutomaGameSetup.startingTR(gameOptions));

    if (!restoring) {
      if (game.turmoil !== undefined) {
        game.turmoil.delegateReserve.add(marsBotPlayer, DELEGATES_PER_PLAYER);
        game.log('MarsBot: 7 delegates placed in reserve (Turmoil)');
        for (let i = 0; i < (gameOptions.automaTurmoilSetupDelegates ?? 0); i++) {
          AutomaGameSetup.placeExtraSetupDelegate(game, marsBotPlayer);
        }
      }
      // The initial draft builds the first action deck when it ends.
      if (!gameOptions.initialDraftVariant) {
        marsBot.actionDeck.buildInitial();
      }
      AutomaGameSetup.activateColonyTiles(game);
      AutomaGameSetup.placeColonyCubes(game, marsBot);
      AutomaGameSetup.place2ndTradeFleetCube(game, marsBot);
      game.log('MarsBot is ready with ${0} difficulty', (b) => b.string(gameOptions.automaDifficulty));
    }
    return new AutomaGameHooks(marsBot);
  }

  /** Changes every option in `gameOptions` that MarsBot can't play to one it can. */
  public static sanitizeGameOptions(gameOptions: GameOptions): void {
    if (!MARSBOT_BOARD_NAMES.includes(gameOptions.boardName) || modularMABlocksMarsBot(gameOptions.boardName, gameOptions)) {
      gameOptions.boardName = BoardName.THARSIS;
    }
    gameOptions.expansions = {...gameOptions.expansions};
    for (const expansion of EXPANSIONS) {
      if (!MARSBOT_EXPANSIONS.includes(expansion)) {
        gameOptions.expansions[expansion] = false;
      }
    }
    gameOptions.solarPhaseOption = false; // The Government Intervention card replaces it.
    // The alternate Venus board's bonuses and the Chairman's agenda choice would ask MarsBot to choose.
    gameOptions.altVenusBoard = false;
    gameOptions.politicalAgendasExtension = 'Standard';
    // MarsBot would follow the Milestones & Awards expansion's rules with the map's own milestones and awards.
    if (gameOptions.randomMA === RandomMAOptionType.NONE) {
      gameOptions.modularMA = false;
    }
  }

  /** Removes the corporation MarsBot can't be played against (rulebook A, p.11). */
  public static filterCorporationCards(cards: ReadonlyArray<ICorporationCard>): Array<ICorporationCard> {
    return cards.filter((card) => card.name !== CardName.MONS_INSURANCE);
  }

  /** Removes the preludes that can't be played against MarsBot: Recession, from Prelude 2 (rulebook C, p.1). */
  public static filterPreludeCards(cards: ReadonlyArray<IPreludeCard>, gameOptions: GameOptions): Array<IPreludeCard> {
    return cards.filter((card) => card.name !== CardName.RECESSION || !gameOptions.expansions.prelude2);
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
   * Gets the TR MarsBot starts with.
   *
   * Turmoil lowers it by 10 (rulebook C, p.6) or by 7, the harder variant (rulebook C, p.7), and by one more on
   * Amazonis Planitia.
   */
  private static startingTR(gameOptions: GameOptions): number {
    if (!gameOptions.expansions.turmoil) {
      return MARSBOT_STARTING_TR;
    }
    return MARSBOT_STARTING_TR - (gameOptions.automaTurmoilTRReduction ?? 10) - marsBotMapRules(gameOptions.boardName).turmoilTRExtra;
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
   * When MarsBot reaches one, it loses 5 M€ and builds a colony. Utopia Planitia's own Pioneer has no cubes, and without
   * Colonies none are placed (rulebook A, p.8).
   */
  private static placeColonyCubes(game: IGame, marsBot: MarsBot): void {
    const hasModularPioneer = game.milestones.some((m) => m.name === 'Pioneer') &&
      marsBotMapSet(game.gameOptions) !== BoardName.UTOPIA_PLANITIA;
    const hasConstructor = game.awards.some((a) => a.name === 'Constructor');
    if (!game.gameOptions.expansions.colonies || (!hasModularPioneer && !hasConstructor)) {
      return;
    }

    const spaceTrack = marsBot.marsBotBoard.tagToTrack[Tag.SPACE];
    const energyTrack = marsBot.marsBotBoard.tagToTrack[Tag.POWER];
    if (spaceTrack === undefined || energyTrack === undefined) {
      return;
    }

    const cubePositions: Array<{trackIndex: number, position: number}> = [
      {trackIndex: spaceTrack, position: 7},
      {trackIndex: spaceTrack, position: 10},
      {trackIndex: energyTrack, position: 8},
    ];

    for (const {trackIndex, position} of cubePositions) {
      const key = MarsBotCorpTrackCubes.key(trackIndex, position);
      if (!marsBot.trackCubePositions.has(key)) {
        marsBot.trackCubePositions.set(key, {trackIndex, position, cubeType: 'black'});
      }
    }

    marsBot.hasColonyCubes = true;
    marsBot.colonyCubePositions = new Set(cubePositions.map((c) => MarsBotCorpTrackCubes.key(c.trackIndex, c.position)));
    game.log('MarsBot: colony cubes placed on tracks');
  }

  /**
   * Places the 2nd Trade Fleet cube on the Energy track: space 9, or 10 on Amazonis Planitia (rulebook C, p.4).
   *
   * When triggered (rulebook C, p.6), MarsBot unlocks the 2nd trade fleet and Extended Shipping Lines.
   */
  private static place2ndTradeFleetCube(game: IGame, marsBot: MarsBot): void {
    if (!game.gameOptions.expansions.colonies || marsBot.tradeFleetCubeKey === undefined) {
      return;
    }
    const key = marsBot.tradeFleetCubeKey;
    if (marsBot.trackCubePositions.has(key)) {
      return;
    }
    const [trackStr, posStr] = key.split(':');
    const trackIndex = parseInt(trackStr);
    const position = parseInt(posStr);
    marsBot.trackCubePositions.set(key, {trackIndex, position, cubeType: 'white'});
    game.log('MarsBot: 2nd Trade Fleet cube placed on Energy track position ${0}', (b) => b.number(position));
  }

  /**
   * Reveals a project card, discarding it, and places 1 MarsBot delegate in a random party (rulebook C, p.7).
   *
   * Setup calls it once per delegate in `automaTurmoilSetupDelegates` (0 to 2).
   */
  private static placeExtraSetupDelegate(game: IGame, marsBotPlayer: IPlayer): void {
    const turmoil = game.turmoil;
    if (turmoil === undefined) {
      return;
    }
    // The rulebook says to "flip a card from the project deck" for the randomness.
    const card = game.projectDeck.draw(game);
    if (card !== undefined) {
      game.projectDeck.discard(card);
      game.log('MarsBot reveals ${0} to place a delegate', (b) => b.card(card, {cost: true}));
    }
    // Without a delegate left in the reserve there is nothing to place.
    if (!turmoil.delegateReserve.has(marsBotPlayer)) {
      return;
    }
    const party = turmoil.parties[game.rng.nextInt(turmoil.parties.length)];
    turmoil.sendDelegateToParty(marsBotPlayer, party.name, game);
    game.log('MarsBot: extra setup delegate placed in ${0}', (b) => b.partyName(party.name));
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
   * to Venus Next.
   *
   * Merchant3, Innovator and Physicist have a rule written only for Amazonis Planitia, so they count
   * only in a game on it without the Milestones & Awards expansion. The map's other milestones and awards
   * are in the modular lists and count in every game.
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
