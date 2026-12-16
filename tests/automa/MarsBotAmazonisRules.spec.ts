import {expect} from 'chai';
import {MARSBOT_STARTING_TR} from '@/common/automa/AutomaTypes';
import {BonusCardName} from '@/common/automa/BonusCardName';
import {BoardName} from '@/common/boards/BoardName';
import {SpaceType} from '@/common/boards/SpaceType';
import {CardName} from '@/common/cards/CardName';
import {Tag} from '@/common/cards/Tag';
import {AwardName} from '@/common/ma/AwardName';
import {TileType} from '@/common/TileType';
import {MarsBot} from '@/server/automa/MarsBot';
import {MarsBotBonusCards} from '@/server/automa/bonusCards/MarsBotBonusCards';
import {CorporateCompetition} from '@/server/automa/bonusCards/CorporateCompetition';
import {getMarsBotCorp} from '@/server/automa/corps/MarsBotCorpRegistry';
import {NirgalEnterprisesMarsBot} from '@/server/automa/corps/prelude2/NirgalEnterprisesMarsBot';
import {TerralabsResearchMarsBot} from '@/server/automa/corps/turmoil/TerralabsResearchMarsBot';
import {Mine} from '@/server/cards/base/Mine';
import {testGame} from '../TestGame';
import {createAutomaGame, resetCorpRegistry} from './corps/CorpGame';
import {recordingMarsBot} from './corps/RecordingMarsBot';

function recorder(boardName: BoardName, generation: number) {
  const [game] = testGame(1, {boardName});
  game.generation = generation;
  return recordingMarsBot({game});
}

function amazonisGame() {
  return createAutomaGame({boardName: BoardName.AMAZONIS_PLANITIA});
}

function track(marsBot: MarsBot, tag: Tag): number {
  return marsBot.marsBotBoard.tagToTrack[tag]!;
}

describe('MarsBotAmazonisRules', () => {
  beforeEach(resetCorpRegistry);

  describe('Terralabs', () => {
    for (const run of [
      {boardName: BoardName.AMAZONIS_PLANITIA, generation: 9, expected: 1},
      {boardName: BoardName.AMAZONIS_PLANITIA, generation: 10, expected: 2},
      {boardName: BoardName.THARSIS, generation: 9, expected: 2},
    ]) {
      it(`draws ${run.expected} card(s) in generation ${run.generation} on ${run.boardName}`, () => {
        const {marsBot, calls} = recorder(run.boardName, run.generation);

        new TerralabsResearchMarsBot().beforeActionPhase(marsBot);

        expect(calls).deep.eq([`drawProjectCardsToActionDeck(${run.expected})`]);
      });
    }
  });

  describe('Overachievement', () => {
    function resolveOverachievement(generation: number) {
      const {game, marsBot} = amazonisGame();
      game.generation = generation;
      for (const milestone of game.milestones) {
        milestone.marsBotCanClaim = () => false;
      }
      marsBot.awardValue = () => 10;
      for (const award of game.awards) {
        award.getScore = () => 0;
      }
      const b04 = MarsBotBonusCards.create(BonusCardName.OVERACHIEVEMENT);

      marsBot.actionDeck.playBonusCard(b04);

      return {game, marsBot};
    }

    it('funds an award from generation 7', () => {
      const {game} = resolveOverachievement(7);

      expect(game.fundedAwards).has.length(1);
    });

    it('funds no award in generation 6 and takes 5 M€ instead', () => {
      const {game, marsBot} = resolveOverachievement(6);

      expect(game.fundedAwards).is.empty;
      expect(marsBot.megacredits).eq(5);
    });
  });

  describe('Nirgal Enterprises', () => {
    const milestone = 'maybeClaimMilestone()';
    const award = 'maybeFundAward()';
    for (const run of [
      {generation: 1, expected: []},
      {generation: 2, expected: [milestone]},
      {generation: 6, expected: [milestone]},
      {generation: 7, expected: [award]},
      {generation: 10, expected: [award]},
      {generation: 11, expected: [milestone]},
    ]) {
      it(`claims a milestone in generations 2 to 6 and from 11, and funds an award in 7 to 10, generation ${run.generation}`, () => {
        const {marsBot, calls} = recorder(BoardName.AMAZONIS_PLANITIA, run.generation);

        new NirgalEnterprisesMarsBot().beforeActionPhase(marsBot);

        expect(calls).deep.eq(run.expected);
      });
    }

    it('funds an award rather than claim a milestone in generation 10', () => {
      const {game, marsBot} = amazonisGame();
      marsBot.corp = getMarsBotCorp(CardName.NIRGAL_ENTERPRISES)!;
      for (const milestone of game.milestones) {
        milestone.marsBotCanClaim = () => true;
      }
      marsBot.awardValue = () => 10;
      for (const award of game.awards) {
        award.getScore = () => 0;
      }
      game.generation = 10;

      marsBot.corp.beforeActionPhase!(marsBot);

      expect(game.fundedAwards).has.length(1);
      expect(game.claimedMilestones).is.empty;
    });

    it('claims a milestone in generation 6 and funds no award', () => {
      const {game, marsBot} = amazonisGame();
      marsBot.corp = getMarsBotCorp(CardName.NIRGAL_ENTERPRISES)!;
      for (const milestone of game.milestones) {
        milestone.marsBotCanClaim = () => true;
      }
      marsBot.awardValue = () => 10;
      game.generation = 6;

      marsBot.corp.beforeActionPhase!(marsBot);

      expect(game.claimedMilestones).has.length(1);
      expect(game.fundedAwards).is.empty;
    });
  });

  describe('starting TR with Turmoil', () => {
    for (const run of [
      {boardName: BoardName.AMAZONIS_PLANITIA, reduction: 10, expected: 9},
      {boardName: BoardName.AMAZONIS_PLANITIA, reduction: 7, expected: 12},
      {boardName: BoardName.THARSIS, reduction: 10, expected: 10},
      {boardName: BoardName.THARSIS, reduction: 7, expected: 13},
    ] as const) {
      it(`starts MarsBot at ${run.expected} TR with reduction ${run.reduction} on ${run.boardName}`, () => {
        const [game] = testGame(1, {
          automa: true,
          expansions: {turmoil: true},
          boardName: run.boardName,
          automaTurmoilTRReduction: run.reduction,
        });

        expect(game.automaHooks!.marsBot.player.terraformRating).eq(run.expected);
      });
    }

    it('starts MarsBot at 20 TR on Amazonis Planitia without Turmoil', () => {
      const [game] = testGame(1, {automa: true, boardName: BoardName.AMAZONIS_PLANITIA});

      expect(game.automaHooks!.marsBot.player.terraformRating).eq(MARSBOT_STARTING_TR);
    });
  });

  describe('Corporate Competition', () => {
    function helper(marsBot: MarsBot, awardName: AwardName): boolean {
      return new CorporateCompetition().tryHelperAction(marsBot, awardName);
    }

    /** Funds the award for the player, which leads it by 1, and gives MarsBot 10 M€. */
    function competeFor(awardName: string) {
      const {game, human, marsBot} = amazonisGame();
      marsBot.megacredits = 10;
      const award = game.awards.find((a) => a.name === awardName)!;
      game.fundAward(human, award);
      award.getScore = () => 11;
      marsBot.awardValue = () => 10;
      const b08 = MarsBotBonusCards.create(BonusCardName.CORPORATE_COMPETITION);
      return {game, marsBot, b08};
    }

    it('Physicist advances the less advanced of the Science and Space tracks', () => {
      const {marsBot} = amazonisGame();
      const science = track(marsBot, Tag.SCIENCE);
      const space = track(marsBot, Tag.SPACE);
      marsBot.marsBotBoard.tracks[science].position = 3;
      marsBot.marsBotBoard.tracks[space].position = 5;

      expect(helper(marsBot, 'Physicist')).is.true;
      expect(marsBot.marsBotBoard.tracks[science].position).eq(4);
      expect(marsBot.marsBotBoard.tracks[space].position).eq(5);

      marsBot.marsBotBoard.tracks[science].position = 6;
      expect(helper(marsBot, 'Physicist')).is.true;
      expect(marsBot.marsBotBoard.tracks[science].position).eq(6);
      expect(marsBot.marsBotBoard.tracks[space].position).eq(6);
    });

    it('Innovator reveals a project card and plays it', () => {
      const {game, marsBot} = amazonisGame();
      const mine = new Mine();
      game.projectDeck.drawPile.push(mine);

      expect(helper(marsBot, 'Innovator')).is.true;

      expect(marsBot.playedProjectCards).to.include(mine);
    });

    it('Desert Settler places its greenery below the equator of the 11-row map', () => {
      const {game, human, marsBot} = amazonisGame();
      for (const space of game.board.getSpaces(SpaceType.LAND).filter((sp) => sp.y !== 5 && sp.y !== 9)) {
        game.simpleAddTile(human, space, {tileType: TileType.CITY});
      }

      expect(helper(marsBot, 'Desert Settler')).is.true;

      const greeneryRows = game.board.getGreeneries(marsBot.player).map((space) => space.y);
      expect(greeneryRows).deep.eq([9]);
    });

    it('a funded Physicist makes Corporate Competition push the Space track, the upper of two tied tracks', () => {
      const {marsBot, b08} = competeFor('Physicist');

      marsBot.actionDeck.playBonusCard(b08);

      expect(marsBot.marsBotBoard.tracks[track(marsBot, Tag.SPACE)].position).greaterThan(0);
      expect(marsBot.marsBotBoard.tracks[track(marsBot, Tag.SCIENCE)].position).eq(0);
    });

    it('a funded Innovator makes Corporate Competition reveal a card', () => {
      const {game, marsBot, b08} = competeFor('Innovator');
      const mine = new Mine();
      game.projectDeck.drawPile.push(mine);

      marsBot.actionDeck.playBonusCard(b08);

      expect(marsBot.playedProjectCards).to.include(mine);
    });
  });
});
