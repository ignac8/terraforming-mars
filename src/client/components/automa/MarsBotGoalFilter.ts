import {getAward, getMilestone} from '@/client/MilestoneAwardManifest';
import {MarsBotGoalGame, MarsBotGoals} from '@/common/automa/MarsBotGoals';
import {AwardName} from '@/common/ma/AwardName';
import {MilestoneName, milestoneNames} from '@/common/ma/MilestoneName';

export class MarsBotGoalFilter {
  private constructor() {}

  /** Whether MarsBot can play a hand-picked milestone or award in `game`. No name is both a milestone and an award. */
  public static canPlay(name: MilestoneName | AwardName, game: MarsBotGoalGame): boolean {
    const goal = MarsBotGoalFilter.isMilestoneName(name) ? getMilestone(name) : getAward(name);
    return MarsBotGoals.canPlay(goal.automaNeeds, game);
  }

  private static isMilestoneName(name: MilestoneName | AwardName): name is MilestoneName {
    return (milestoneNames as ReadonlyArray<string>).includes(name);
  }
}
