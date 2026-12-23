import {GameId, PlayerId} from '@/common/Types';
import {DELEGATES_PER_PLAYER} from '@/common/constants';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {Player} from '@/server/Player';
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

  /** Gives MarsBot its delegates in a new automa game when Turmoil is on. */
  public static setup(game: IGame, marsBotPlayer: IPlayer): void {
    game.turmoil?.delegateReserve.add(marsBotPlayer, DELEGATES_PER_PLAYER);
  }

  /**
   * The Milestones & Awards expansion's milestones that rulebook C (p.13-14) gives MarsBot a rule for.
   *
   * Its Terraformer is "NOT SUPPORTED AGAINST THE AUTOMA" (C p.14). They are listed by name, so a new
   * milestone is not dealt against MarsBot until it is added here.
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
   * The automa rules cover the milestones of the maps with a MarsBot board, of the Milestones & Awards
   * expansion and of Venus Next. A few of those still need an expansion that isn't in play:
   *
   * - Trader: MarsBot needs space 2 on its Venus track (rulebook C p.14 and, for Utopia Planitia, p.10),
   *   which never moves without Venus Next, while you can still meet it. The designers haven't ruled on
   *   this; Nick Shaw's advice for milestones and awards that don't fit is "just swap them out for
   *   different ones" (BGG thread 3781613, article 48285468).
   * - Planetologist: without Venus Next MarsBot can still claim it on its other tracks, while you
   *   practically can't without Venus tags. This is our reading. Fryxen's "can be used normally"
   *   (BGG thread 3242831, article 43755615) rules on games between players, not against MarsBot.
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
    return AutomaGameSetup.coveredByAutomaRules(name, milestoneManifest, AutomaGameSetup.MODULAR_MILESTONES) &&
      !unsupported.includes(name);
  }

  /** Whether MarsBot can play against an award in this game: one the automa rules cover, and Venuphile only with Venus Next. */
  public static supportsAward(name: AwardName, gameOptions: GameOptions): boolean {
    if (name === 'Venuphile' && !gameOptions.expansions.venus) {
      return false;
    }
    return AutomaGameSetup.coveredByAutomaRules(name, awardManifest, AutomaGameSetup.MODULAR_AWARDS);
  }

  /**
   * Whether MarsBot has a rule for a milestone or award.
   *
   * It does for one that belongs to a map with a MarsBot board, to the Milestones & Awards expansion or
   * to Venus Next.
   */
  private static coveredByAutomaRules<T extends string>(name: T, manifest: MAManifest<T, unknown>, modular: ReadonlyArray<T>): boolean {
    return MARSBOT_BOARD_NAMES.some((board) => manifest.boards[board].includes(name)) ||
      modular.includes(name) ||
      manifest.expansions.venus.includes(name);
  }
}
