import {expect} from 'chai';
import {BoardName} from '@/common/boards/BoardName';
import {MarsBotGoals} from '@/common/automa/MarsBotGoals';
import {awardNames} from '@/common/ma/AwardName';
import {milestoneNames} from '@/common/ma/MilestoneName';
import {AutomaGameSetup} from '@/server/automa/AutomaGameSetup';
import {MarsBotGoalNeeds} from '@/server/automa/MarsBotGoalNeeds';
import {testGame} from '../TestGame';

describe('MarsBotGoalNeeds', () => {
  // The create game form decides from the needs, the server from AutomaGameSetup. They have to agree in every game.
  for (const run of [
    {venus: false, turmoil: false, amazonisPlanitia: false},
    {venus: true, turmoil: false, amazonisPlanitia: false},
    {venus: false, turmoil: true, amazonisPlanitia: false},
    {venus: true, turmoil: true, amazonisPlanitia: false},
    {venus: false, turmoil: false, amazonisPlanitia: true},
  ] as const) {
    it('agrees with what the server accepts ' + JSON.stringify(run), () => {
      const [game] = testGame(1, {
        expansions: {venus: run.venus, turmoil: run.turmoil},
        boardName: run.amazonisPlanitia ? BoardName.AMAZONIS_PLANITIA : BoardName.THARSIS,
      });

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
