import {expect} from 'chai';
import {getAutomaMaxGeneration} from '@/common/automa/AutomaTypes';
import {marsBotMapRules} from '@/common/automa/MarsBotMapRules';
import {BoardName} from '@/common/boards/BoardName';
import {Tag} from '@/common/cards/Tag';
import {MarsBotScoring} from '@/server/automa/MarsBotScoring';
import {testGame} from '../TestGame';
import {vpLine} from './vpLine';

describe('MarsBotMapRules', () => {
  it('gives only Amazonis Planitia extra rules', () => {
    const amazonisRules = {extraGenerations: 2, generationShift: 1, turmoilTRExtra: 1, tradeFleetCubeShift: 1};
    const noExtraRules = {extraGenerations: 0, generationShift: 0, turmoilTRExtra: 0, tradeFleetCubeShift: 0};
    expect(marsBotMapRules(BoardName.AMAZONIS_PLANITIA)).deep.eq(amazonisRules);
    for (const boardName of [
      BoardName.THARSIS,
      BoardName.HELLAS,
      BoardName.ELYSIUM,
      BoardName.UTOPIA_PLANITIA,
      BoardName.VASTITAS_BOREALIS,
      BoardName.TERRA_CIMMERIA,
    ]) {
      expect(marsBotMapRules(boardName), boardName).deep.eq(noExtraRules);
    }
  });

  describe('generation limit', () => {
    it('adds the extra generations on Amazonis Planitia', () => {
      expect(getAutomaMaxGeneration(false, BoardName.AMAZONIS_PLANITIA)).eq(22);
      expect(getAutomaMaxGeneration(true, BoardName.AMAZONIS_PLANITIA)).eq(20);
    });

    it('keeps 20 and 18 on the other maps', () => {
      expect(getAutomaMaxGeneration(false, BoardName.THARSIS)).eq(20);
      expect(getAutomaMaxGeneration(true, BoardName.HELLAS)).eq(18);
    });
  });

  describe('M€ per VP', () => {
    it('counts back from the longer limit on Amazonis Planitia', () => {
      expect(MarsBotScoring.getMcPerVP(14, false, BoardName.AMAZONIS_PLANITIA)).eq(8);
      expect(MarsBotScoring.getMcPerVP(15, false, BoardName.AMAZONIS_PLANITIA)).eq(7);
      expect(MarsBotScoring.getMcPerVP(21, false, BoardName.AMAZONIS_PLANITIA)).eq(1);
      expect(MarsBotScoring.getMcPerVP(22, false, BoardName.AMAZONIS_PLANITIA)).is.undefined;
    });

    it('counts back from the longer Prelude limit on Amazonis Planitia', () => {
      expect(MarsBotScoring.getMcPerVP(12, true, BoardName.AMAZONIS_PLANITIA)).eq(8);
      expect(MarsBotScoring.getMcPerVP(13, true, BoardName.AMAZONIS_PLANITIA)).eq(7);
      expect(MarsBotScoring.getMcPerVP(19, true, BoardName.AMAZONIS_PLANITIA)).eq(1);
      expect(MarsBotScoring.getMcPerVP(20, true, BoardName.AMAZONIS_PLANITIA)).is.undefined;
    });

    it('is unchanged on Tharsis', () => {
      expect(MarsBotScoring.getMcPerVP(12, false, BoardName.THARSIS)).eq(8);
      expect(MarsBotScoring.getMcPerVP(13, false, BoardName.THARSIS)).eq(7);
      expect(MarsBotScoring.getMcPerVP(10, true, BoardName.THARSIS)).eq(8);
      expect(MarsBotScoring.getMcPerVP(11, true, BoardName.THARSIS)).eq(7);
    });
  });

  describe('game', () => {
    function setup(boardName: BoardName, prelude: boolean) {
      const [game] = testGame(1, {automa: true, boardName, expansions: {prelude}});
      return {game, marsBot: game.automaHooks!.marsBot};
    }

    it('lets MarsBot win at generation 22 on Amazonis Planitia', () => {
      const {game, marsBot} = setup(BoardName.AMAZONIS_PLANITIA, false);
      expect(game.automaHooks!.lastSoloGeneration()).eq(22);

      game.generation = 21;
      expect(marsBot.isInstantWin()).is.false;
      expect(game.automaHooks!.isGameOver()).is.false;

      game.generation = 22;
      expect(marsBot.isInstantWin()).is.true;
      expect(game.automaHooks!.isGameOver()).is.true;
    });

    it('lets MarsBot win at generation 20 on Amazonis Planitia with Prelude', () => {
      const {game, marsBot} = setup(BoardName.AMAZONIS_PLANITIA, true);
      expect(game.automaHooks!.lastSoloGeneration()).eq(20);

      game.generation = 19;
      expect(marsBot.isInstantWin()).is.false;
      expect(game.automaHooks!.isGameOver()).is.false;

      game.generation = 20;
      expect(marsBot.isInstantWin()).is.true;
      expect(game.automaHooks!.isGameOver()).is.true;
    });

    it('still lets MarsBot win at generation 20 on Tharsis', () => {
      const {game, marsBot} = setup(BoardName.THARSIS, false);
      game.generation = 19;
      expect(marsBot.isInstantWin()).is.false;

      game.generation = 20;
      expect(marsBot.isInstantWin()).is.true;
    });

    it('converts M€ at 1 VP per 8 until generation 14 on Amazonis Planitia', () => {
      const {game, marsBot} = setup(BoardName.AMAZONIS_PLANITIA, false);
      marsBot.megacredits = 14;

      game.generation = 14;
      expect(vpLine(marsBot.getVictoryPoints(), 'M€ to VP')).eq(1);
      expect(marsBot.toModel().mcPerVP).eq(8);

      game.generation = 15;
      expect(vpLine(marsBot.getVictoryPoints(), 'M€ to VP')).eq(2);
      expect(marsBot.toModel().mcPerVP).eq(7);
    });

    it('converts M€ at 1 VP per 8 until generation 12 on Amazonis Planitia with Prelude', () => {
      const {game, marsBot} = setup(BoardName.AMAZONIS_PLANITIA, true);
      marsBot.megacredits = 14;

      game.generation = 12;
      expect(vpLine(marsBot.getVictoryPoints(), 'M€ to VP')).eq(1);
      expect(marsBot.toModel().mcPerVP).eq(8);

      game.generation = 13;
      expect(vpLine(marsBot.getVictoryPoints(), 'M€ to VP')).eq(2);
      expect(marsBot.toModel().mcPerVP).eq(7);
    });

    for (const run of [
      {preludeExtension: false, secondToLast: 20, last: 21},
      {preludeExtension: true, secondToLast: 18, last: 19},
    ]) {
      it('still converts M€ in the last two generations before the limit on Amazonis Planitia: ' + JSON.stringify(run), () => {
        const {game, marsBot} = setup(BoardName.AMAZONIS_PLANITIA, run.preludeExtension);
        marsBot.megacredits = 7;

        game.generation = run.secondToLast;
        expect(vpLine(marsBot.getVictoryPoints(), 'M€ to VP')).eq(3);

        game.generation = run.last;
        expect(vpLine(marsBot.getVictoryPoints(), 'M€ to VP')).eq(7);
      });
    }

    for (const run of [
      {boardName: BoardName.AMAZONIS_PLANITIA, expected: 10},
      {boardName: BoardName.THARSIS, expected: 9},
    ] as const) {
      it('unlocks the 2nd Trade Fleet on its Energy track space: ' + JSON.stringify(run), () => {
        const [game] = testGame(1, {automa: true, expansions: {colonies: true}, boardName: run.boardName});
        const marsBot = game.automaHooks!.marsBot;
        const energyTrack = marsBot.marsBotBoard.tagToTrack[Tag.POWER]!;
        const track = marsBot.marsBotBoard.tracks[energyTrack];

        while (track.position < run.expected - 1) {
          marsBot.turnResolver.advanceTrack(energyTrack);
        }
        expect(track.position).eq(run.expected - 1);
        expect(marsBot.hasSecondTradeFleet).is.false;

        marsBot.turnResolver.advanceTrack(energyTrack);
        expect(track.position).eq(run.expected);
        expect(marsBot.hasSecondTradeFleet).is.true;
      });
    }
  });
});
