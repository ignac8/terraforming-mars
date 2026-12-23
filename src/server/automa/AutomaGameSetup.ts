import {GameId, PlayerId} from '@/common/Types';
import {DELEGATES_PER_PLAYER} from '@/common/constants';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {Player} from '@/server/Player';
import {GameOptions} from '../game/GameOptions';
import {Random} from '../../common/utils/Random';
import {MarsBot} from './MarsBot';
import {MARSBOT_BOARDS} from './boards/MarsBotBoards';
import {VENUS_MARSBOT_TRACK} from './boards/VenusMarsBot';
import {TrackDefinition, MARSBOT_STARTING_TR} from '../../common/automa/AutomaTypes';
import {MARSBOT_BOARD_NAMES, modularMABlocksMarsBot} from '../../common/automa/MarsBotBoards';
import {marsBotMapRules} from '../../common/automa/MarsBotMapRules';
import {marsBotMapSet} from '../../common/automa/marsBotMapSet';
import {BoardName} from '../../common/boards/BoardName';
import {RandomMAOptionType} from '../../common/ma/RandomMAOptionType';
import {AutomaGameHooks} from './AutomaGameHooks';
import {MarsBotTags} from './MarsBotTags';
import {MarsBotStock, MarsBotProduction} from './MarsBotStock';
import {CardName} from '../../common/cards/CardName';
import {Tag} from '../../common/cards/Tag';
import {ICard} from '../cards/ICard';
import {MilestoneName} from '../../common/ma/MilestoneName';
import {AwardName} from '../../common/ma/AwardName';
import {milestoneManifest} from '../milestones/Milestones';
import {awardManifest} from '../awards/Awards';
import {MAManifest} from '../ma/MAManifest';
import {MarsBotCorpTrackCubes} from './MarsBotCorpTrackCubes';

/**
 * Sets up the automa side of a game and hands `Game` the hooks into its lifecycle.
 *
 * It is the only automa class that `Game` needs to know about.
 */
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
   * Sets MarsBot up and returns the AutomaGameHooks instance for Game.ts to use.
   *
   * `restoring` is true when a saved game is loaded: then the saved state replaces what a new
   * game would set up, like the delegates and the action deck.
   */
  public static setup(game: IGame, marsBotPlayer: IPlayer, humanPlayer: IPlayer, gameOptions: GameOptions, rng: Random, restoring: boolean): AutomaGameHooks {
    const boardData = AutomaGameSetup.getBoardData(AutomaGameSetup.marsBotBoardName(gameOptions), gameOptions.expansions.venus);
    // Turmoil reduces MarsBot's starting TR by 10 (rulebook C, p.6) or by 7, the harder variant (rulebook C, p.7),
    // and by one more on Amazonis Planitia.
    const turmoilTRReduction = (gameOptions.automaTurmoilTRReduction ?? 10) + marsBotMapRules(gameOptions.boardName).turmoilTRExtra;
    const startingTR = gameOptions.expansions.turmoil ? MARSBOT_STARTING_TR - turmoilTRReduction : MARSBOT_STARTING_TR;
    marsBotPlayer.setTerraformRating(startingTR);

    // The overrides intercept resource removal and production decreases.
    const marsBotStock = new MarsBotStock(marsBotPlayer);
    const marsBotProduction = new MarsBotProduction(marsBotPlayer);
    marsBotPlayer.setStock(marsBotStock);
    marsBotPlayer.setProduction(marsBotProduction);

    const marsBot = new MarsBot(game, boardData, gameOptions.automaDifficulty, rng, restoring);

    marsBotStock.setMarsBot(marsBot);
    marsBotProduction.setMarsBot(marsBot);

    // MarsBot counts tags from its track positions, not from played cards.
    marsBotPlayer.tags = new MarsBotTags(marsBotPlayer, marsBot.marsBotBoard);

    // Cards that target opponents can then see MarsBot.
    humanPlayer.addOpponent(marsBotPlayer);

    if (!restoring) {
      // MarsBot's 7 delegates go in the reserve (rulebook C, p.6).
      if (gameOptions.expansions.turmoil && game.turmoil !== undefined) {
        game.turmoil.delegateReserve.add(marsBotPlayer, DELEGATES_PER_PLAYER);
        game.log('MarsBot: 7 delegates placed in reserve (Turmoil)');
        // Extra delegates seeded at setup raise the difficulty (rulebook C, p.7).
        const setupDelegates = gameOptions.automaTurmoilSetupDelegates ?? 0;
        for (let i = 0; i < setupDelegates; i++) {
          AutomaGameSetup.placeExtraSetupDelegate(game, marsBotPlayer, rng);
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

    return new AutomaGameHooks(game, marsBot);
  }

  /** Turns off the expansions an automa game doesn't support, changing `gameOptions` in place. */
  public static sanitizeGameOptions(gameOptions: GameOptions): void {
    gameOptions.expansions = {
      ...gameOptions.expansions,
      ares: false,
      moon: false,
      pathfinders: false,
      ceo: false,
      starwars: false,
      underworld: false,
      community: false,
      deltaProject: false,
    };
    gameOptions.solarPhaseOption = false; // The Government Intervention card replaces Venus Solar Phase Step 2.
    // The alternate Venus board's bonuses and the Chairman's agenda choice would ask MarsBot to choose.
    gameOptions.altVenusBoard = false;
    gameOptions.politicalAgendasExtension = 'Standard';
    // The create-game form sends modularMA even with random milestones and awards off. Hand-picked
    // milestones and awards keep it.
    if (gameOptions.randomMA === RandomMAOptionType.NONE) {
      gameOptions.modularMA = false;
    }
    if (!MARSBOT_BOARD_NAMES.includes(gameOptions.boardName) || modularMABlocksMarsBot(gameOptions.boardName, gameOptions)) {
      gameOptions.boardName = BoardName.THARSIS;
    }
  }

  /**
   * Whether MarsBot can play against a milestone in this game.
   *
   * The automa rules cover the milestones of the maps with a MarsBot board, of the Milestones &
   * Awards expansion and of Venus Next. Merchant3 has a rule only for Amazonis Planitia, so it counts
   * only in a game on that map. A few of the covered milestones still need an expansion that isn't in play:
   *
   * - Trader: MarsBot needs space 2 on its Venus track (rulebook C p.14 and, for
   *   Utopia Planitia, p.10), which never moves without Venus Next, while you can still meet them.
   *   The designers haven't ruled on this; Nick Shaw's advice for milestones and awards that don't
   *   fit is "just swap them out for different ones" (BGG thread 3781613, article 48285468).
   * - Planetologist: without Venus Next MarsBot can still claim it on its other tracks, while you
   *   practically can't without Venus tags. Our call (2026-11-04). Fryxen's "can be used normally"
   *   (BGG thread 3242831, article 43755615) rules on games between players, not against MarsBot.
   * - Lobbyist needs Turmoil.
   *
   * The Milestones & Awards expansion's Terraformer is "NOT SUPPORTED AGAINST THE AUTOMA" (rulebook
   * C p.14), so MODULAR_MILESTONES leaves it out. Tharsis's own Terraformer is supported.
   *
   * A map's set gets a random replacement for each milestone this leaves out
   * (`replaceUnsupportedAgainstMarsBot`).
   */
  public static supportsMilestone(name: MilestoneName, gameOptions: GameOptions): boolean {
    const unsupported: Array<MilestoneName> = [];
    if (!gameOptions.expansions.venus) {
      unsupported.push('Planetologist', 'Trader');
    }
    if (!gameOptions.expansions.turmoil) {
      unsupported.push('Lobbyist');
    }
    return coveredByAutomaRules(name, milestoneManifest, MODULAR_MILESTONES, gameOptions) && !unsupported.includes(name);
  }

  /**
   * Whether MarsBot can play against an award in this game: the awards the automa rules cover, and
   * Venuphile only with Venus Next. Each has a Corporate Competition helper except Politician,
   * which Corporate Competition skips.
   *
   * A map's set gets a random replacement for each award this leaves out
   * (`replaceUnsupportedAgainstMarsBot`).
   */
  public static supportsAward(name: AwardName, gameOptions: GameOptions): boolean {
    if (name === 'Venuphile' && !gameOptions.expansions.venus) {
      return false;
    }
    return coveredByAutomaRules(name, awardManifest, MODULAR_AWARDS, gameOptions);
  }

  /** Filters out the prelude cards not supported against MarsBot (Recession). */
  public static filterPreludeCards<T extends ICard>(cards: Array<T>, gameOptions: GameOptions): Array<T> {
    if (gameOptions.expansions.prelude2) {
      return cards.filter((c) => c.name !== CardName.RECESSION);
    }
    return cards;
  }

  /** Rulebook A, p.11: "Mons Insurance - You may not use this corporation against MarsBot." */
  public static filterCorporationCards<T extends ICard>(cards: Array<T>): Array<T> {
    return cards.filter((c) => c.name !== CardName.MONS_INSURANCE);
  }

  /** The map whose MarsBot board this game uses. The Milestones & Awards expansion always uses Tharsis's (rulebook C, p.13). */
  public static marsBotBoardName(gameOptions: GameOptions): BoardName {
    return gameOptions.modularMA ? BoardName.THARSIS : gameOptions.boardName;
  }

  /** Gets the MarsBot board data for `boardName`, with the Venus track last when Venus is in play. */
  public static getBoardData(boardName: BoardName, venusEnabled: boolean): ReadonlyArray<TrackDefinition> {
    const board = MARSBOT_BOARDS[boardName];
    if (board === undefined) {
      throw new Error(`No MarsBot board for ${boardName}`);
    }
    return venusEnabled ? [...board, VENUS_MARSBOT_TRACK] : board;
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
  private static placeExtraSetupDelegate(game: IGame, marsBotPlayer: IPlayer, rng: Random): void {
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
    const parties = turmoil.parties;
    const randomIndex = rng.nextInt(parties.length);
    const party = parties[randomIndex];
    turmoil.sendDelegateToParty(marsBotPlayer, party.name, game);
    game.log('MarsBot: extra setup delegate placed in ${0}', (b) => b.partyName(party.name));
  }
}

/**
 * The Milestones & Awards expansion's milestones that rulebook C (p.13-14) gives MarsBot a rule
 * for. Its Terraformer (Terraformer29) is "NOT SUPPORTED AGAINST THE AUTOMA" (C p.14). Listed by
 * name, so a milestone upstream adds to the random pool is not dealt against MarsBot.
 */
const MODULAR_MILESTONES: ReadonlyArray<MilestoneName> = [
  'Briber', 'Builder7', 'Coastguard', 'Diversifier', 'Ecologist', 'Energizer', 'Engineer', 'Farmer',
  'Fundraiser', 'Gardener', 'Generalist', 'Geologist', 'Hydrologist', 'Landshaper', 'Legend4', 'Lobbyist',
  'Mayor', 'Merchant', 'Metallurgist', 'Philantropist', 'Pioneer', 'Planetologist', 'Planner', 'Producer',
  'Researcher', 'Rim Settler', 'Spacefarer', 'Sponsor', 'Tactician4', 'Terran', 'Thawer', 'Trader',
  'Tycoon10',
];

/** The Milestones & Awards expansion's awards that rulebook C (p.14-16) gives MarsBot a rule for. */
const MODULAR_AWARDS: ReadonlyArray<AwardName> = [
  'Administrator', 'Banker', 'Benefactor', 'Biologist', 'Botanist', 'Celebrity', 'Collector', 'Constructor',
  'Contractor', 'Cultivator', 'Electrician', 'Estate Dealer', 'Excentric', 'Forecaster', 'Founder',
  'Highlander', 'Incorporator', 'Industrialist', 'Investor', 'Landlord', 'Landscaper', 'Magnate',
  'Manufacturer', 'Metropolist', 'Miner', 'Mogul', 'Politician', 'Promoter', 'Scientist', 'Space Baron',
  'Suburbian', 'Thermalist', 'Traveller', 'Visionary',
];

/**
 * Whether MarsBot has a rule for a milestone or award: it belongs to a map with a MarsBot board, to
 * the Milestones & Awards expansion or to Venus Next.
 *
 * Merchant3, Innovator and Physicist have a rule written only for Amazonis Planitia, so they count
 * only in a game on it without the Milestones & Awards expansion. The map's other milestones and awards
 * are in the modular lists and count in every game.
 */
function coveredByAutomaRules<T extends string>(
  name: T, manifest: MAManifest<T, unknown>, modular: ReadonlyArray<T>, gameOptions: GameOptions): boolean {
  const mapSet = marsBotMapSet(gameOptions);
  return MARSBOT_BOARD_NAMES.some((board) => manifest.boards[board].includes(name) &&
      (board !== BoardName.AMAZONIS_PLANITIA || mapSet === board)) ||
    modular.includes(name) ||
    manifest.expansions.venus.includes(name);
}
