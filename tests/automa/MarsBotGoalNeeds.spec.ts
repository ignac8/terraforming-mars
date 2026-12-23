import {expect} from 'chai';
import {MARSBOT_BOARD_NAMES} from '../../src/common/automa/MarsBotBoards';
import {MarsBotGoals} from '../../src/common/automa/MarsBotGoals';
import {BoardName} from '../../src/common/boards/BoardName';
import {awardNames} from '../../src/common/ma/AwardName';
import {milestoneNames} from '../../src/common/ma/MilestoneName';
import {AutomaGameSetup} from '../../src/server/automa/AutomaGameSetup';
import {MarsBotGoalNeeds} from '../../src/server/automa/MarsBotGoalNeeds';
import {DEFAULT_GAME_OPTIONS, GameOptions} from '../../src/server/game/GameOptions';

describe('MarsBotGoalNeeds', () => {
  for (const run of [
    {name: 'Mayor', expected: []},
    {name: 'Trader', expected: ['venus']},
    {name: 'Lobbyist', expected: ['turmoil']},
    {name: 'Merchant3', expected: ['amazonisPlanitia']},
    {name: 'Networker', expected: undefined},
  ] as const) {
    it('milestone: ' + JSON.stringify(run), () => {
      expect(MarsBotGoalNeeds.forMilestone(run.name)).deep.eq(run.expected);
    });
  }

  for (const run of [
    {name: 'Banker', expected: []},
    {name: 'Venuphile', expected: ['venus']},
    {name: 'Innovator', expected: ['amazonisPlanitia']},
    {name: 'Entrepreneur', expected: undefined},
  ] as const) {
    it('award: ' + JSON.stringify(run), () => {
      expect(MarsBotGoalNeeds.forAward(run.name)).deep.eq(run.expected);
    });
  }

  // The create game form decides from the needs, the server from AutomaGameSetup. They have to agree in every game.
  for (const venus of [false, true]) {
    for (const turmoil of [false, true]) {
      for (const board of MARSBOT_BOARD_NAMES) {
        const run = {venus, turmoil, board};
        const options: GameOptions = {
          ...DEFAULT_GAME_OPTIONS,
          expansions: {...DEFAULT_GAME_OPTIONS.expansions, venus, turmoil},
          boardName: board,
          modularMA: false,
        };
        const game = {venus, turmoil, boards: [board]};

        it('matches the milestones the server accepts: ' + JSON.stringify(run), () => {
          const fromNeeds = milestoneNames.filter((name) => MarsBotGoals.canPlay(MarsBotGoalNeeds.forMilestone(name), game));
          const fromServer = milestoneNames.filter((name) => AutomaGameSetup.supportsMilestone(name, options));
          expect(fromNeeds).deep.eq(fromServer);
        });

        it('matches the awards the server accepts: ' + JSON.stringify(run), () => {
          const fromNeeds = awardNames.filter((name) => MarsBotGoals.canPlay(MarsBotGoalNeeds.forAward(name), game));
          const fromServer = awardNames.filter((name) => AutomaGameSetup.supportsAward(name, options));
          expect(fromNeeds).deep.eq(fromServer);
        });
      }
    }
  }

  it('counts a map it needs as there when the map is drawn from several', () => {
    const game = {venus: false, turmoil: false, boards: [BoardName.THARSIS, BoardName.AMAZONIS_PLANITIA]};
    expect(MarsBotGoals.canPlay(['amazonisPlanitia'], game)).is.true;
    const withoutAmazonis = {...game, boards: [BoardName.THARSIS, BoardName.HELLAS]};
    expect(MarsBotGoals.canPlay(['amazonisPlanitia'], withoutAmazonis)).is.false;
  });
});
