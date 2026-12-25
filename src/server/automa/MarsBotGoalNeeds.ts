import {MARSBOT_GOAL_NEEDS, MarsBotGoalNeed} from '@/common/automa/MarsBotGoals';
import {AwardName} from '@/common/ma/AwardName';
import {BoardName} from '@/common/boards/BoardName';
import {MilestoneName} from '@/common/ma/MilestoneName';
import {DEFAULT_GAME_OPTIONS, GameOptions} from '@/server/game/GameOptions';
import {AutomaGameSetup} from '@/server/automa/AutomaGameSetup';

export class MarsBotGoalNeeds {
  private constructor() {}

  /**
   * What a game must have before MarsBot can play a hand-picked milestone, or undefined when it can't in any game.
   *
   * The client gets this with each milestone, so the create game form can tell what `AutomaGameSetup.supportsMilestone`
   * will accept.
   */
  public static forMilestone(name: MilestoneName): ReadonlyArray<MarsBotGoalNeed> | undefined {
    return MarsBotGoalNeeds.needs((options) => AutomaGameSetup.supportsMilestone(name, options));
  }

  /** As `forMilestone`, for an award. */
  public static forAward(name: AwardName): ReadonlyArray<MarsBotGoalNeed> | undefined {
    return MarsBotGoalNeeds.needs((options) => AutomaGameSetup.supportsAward(name, options));
  }

  /** Asks `supported` about a game that has everything, then about games that each lack one thing. */
  private static needs(supported: (options: GameOptions) => boolean): ReadonlyArray<MarsBotGoalNeed> | undefined {
    if (!supported(MarsBotGoalNeeds.gameWith(MARSBOT_GOAL_NEEDS))) {
      return undefined;
    }
    return MARSBOT_GOAL_NEEDS.filter((need) => !supported(MarsBotGoalNeeds.gameWith(MARSBOT_GOAL_NEEDS.filter((other) => other !== need))));
  }

  /** A game that has only what `present` lists. */
  private static gameWith(present: ReadonlyArray<MarsBotGoalNeed>): GameOptions {
    return {
      ...DEFAULT_GAME_OPTIONS,
      expansions: {
        ...DEFAULT_GAME_OPTIONS.expansions,
        venus: present.includes('venus'),
        turmoil: present.includes('turmoil'),
      },
      boardName: present.includes('amazonisPlanitia') ? BoardName.AMAZONIS_PLANITIA : BoardName.THARSIS,
      modularMA: false,
    };
  }
}
