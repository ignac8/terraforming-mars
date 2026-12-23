import {expect} from 'chai';
import {MarsBotGoals} from '@/common/automa/MarsBotGoals';
import {awardNames} from '@/common/ma/AwardName';
import {milestoneNames} from '@/common/ma/MilestoneName';
import {AutomaGameSetup} from '@/server/automa/AutomaGameSetup';
import {MarsBotGoalNeeds} from '@/server/automa/MarsBotGoalNeeds';
import {testGame} from '../TestGame';

describe('MarsBotGoalNeeds', () => {
  // The create game form decides from the needs, the server from AutomaGameSetup. They have to agree in every game.
  for (const run of [
    {venus: false, turmoil: false},
    {venus: true, turmoil: false},
    {venus: false, turmoil: true},
    {venus: true, turmoil: true},
  ] as const) {
    it('agrees with what the server accepts ' + JSON.stringify(run), () => {
      const [game] = testGame(1, {expansions: run});

      expect({
        milestones: milestoneNames.filter((name) => MarsBotGoals.canPlay(MarsBotGoalNeeds.forMilestone(name), run)),
        awards: awardNames.filter((name) => MarsBotGoals.canPlay(MarsBotGoalNeeds.forAward(name), run)),
      }).deep.eq({
        milestones: milestoneNames.filter((name) => AutomaGameSetup.supportsMilestone(name, game.gameOptions)),
        awards: awardNames.filter((name) => AutomaGameSetup.supportsAward(name, game.gameOptions)),
      });
    });
  }
});
