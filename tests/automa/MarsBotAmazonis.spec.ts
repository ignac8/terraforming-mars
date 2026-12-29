import {expect} from 'chai';
import {getAutomaMaxGeneration} from '@/common/automa/AutomaTypes';
import {BonusCardName} from '@/common/automa/BonusCardName';
import {BoardName} from '@/common/boards/BoardName';
import {Tag} from '@/common/cards/Tag';
import {AwardName} from '@/common/ma/AwardName';
import {MilestoneName} from '@/common/ma/MilestoneName';
import {AutomaGameSetup} from '@/server/automa/AutomaGameSetup';
import {Europa} from '@/server/colonies/Europa';
import {Luna} from '@/server/colonies/Luna';
import {MarsBotScoring} from '@/server/automa/MarsBotScoring';
import {MarsBotBonusCards} from '@/server/automa/bonusCards/MarsBotBonusCards';
import {NirgalEnterprisesMarsBot} from '@/server/automa/corps/prelude2/NirgalEnterprisesMarsBot';
import {TerralabsResearchMarsBot} from '@/server/automa/corps/turmoil/TerralabsResearchMarsBot';
import {Innovator} from '@/server/awards/Innovator';
import {Physicist} from '@/server/awards/Physicist';
import {Manufacturer} from '@/server/awards/modular/Manufacturer';
import {Minimalist} from '@/server/milestones/amazonisPlanitia/Minimalist';
import {testGame, TestGameOptions} from '../TestGame';
import {fakeCard, runAllActions, setOxygenLevel, setTemperature, setVenusScaleLevel} from '../TestingUtils';
import {cast} from '@/common/utils/utils';
import {SelectColony} from '@/server/inputs/SelectColony';
import {fakeMarsBot, setTrack} from './FakeMarsBot';
import {recordingMarsBot} from './corps/RecordingMarsBot';

describe('MarsBot on Amazonis Planitia', () => {
  function amazonisGame(options: Partial<TestGameOptions> = {}) {
    const [game, human] = testGame(1, {automa: {enabled: true}, boardName: BoardName.AMAZONIS_PLANITIA, ...options});
    return {game, human, marsBot: game.marsBot!};
  }

  for (const run of [
    {prelude: false, boardName: BoardName.AMAZONIS_PLANITIA, expected: 22},
    {prelude: true, boardName: BoardName.AMAZONIS_PLANITIA, expected: 20},
    {prelude: false, boardName: BoardName.THARSIS, expected: 20},
  ] as const) {
    it('has a generation limit two later than elsewhere ' + JSON.stringify(run), () => {
      expect(getAutomaMaxGeneration(run.prelude, run.boardName)).eq(run.expected);
    });
  }

  it('wins at generation 22, and counts its M€ per VP back from it', () => {
    const {game, marsBot} = amazonisGame();
    game.generation = 21;

    expect(marsBot.isInstantWin()).is.false;
    expect(game.lastSoloGeneration()).eq(22);
    expect(MarsBotScoring.currentMcPerVP(game)).eq(1);
  });

  it('gains 2 M€ instead of the plant production at -12 °C', () => {
    const {game, marsBot} = amazonisGame();
    setTemperature(game, -14);

    game.increaseTemperature(marsBot.player, 1);

    expect(marsBot.megacredits).eq(2);
    expect(marsBot.player.production.plants).eq(0);
  });

  for (const run of [
    {blocked: false, expected: 2},
    {blocked: true, expected: 0},
  ] as const) {
    it('gains 2 M€ instead of the card at 7% oxygen ' + JSON.stringify(run), () => {
      const {game, marsBot} = amazonisGame();
      setOxygenLevel(game, 6);
      marsBot.bonusMcBlocked = run.blocked;

      game.increaseOxygenLevel(marsBot.player, 1);

      expect(marsBot.megacredits).eq(run.expected);
    });
  }

  for (const run of [
    {generation: 6, expected: 0},
    {generation: 7, expected: 1},
  ] as const) {
    it('funds an award with Overachievement from generation 7 ' + JSON.stringify(run), () => {
      const {game, marsBot} = amazonisGame();
      game.generation = run.generation;
      for (const milestone of game.milestones) {
        milestone.marsBotCanClaim = () => false;
      }
      marsBot.awardValue = () => 10;

      marsBot.actionDeck.playCard(MarsBotBonusCards.create(BonusCardName.OVERACHIEVEMENT));

      expect(game.fundedAwards).has.length(run.expected);
    });
  }

  for (const run of [
    {generation: 6, expected: ['maybeClaimMilestone()']},
    {generation: 7, expected: ['maybeFundAward()']},
    {generation: 10, expected: ['maybeFundAward()']},
    {generation: 11, expected: ['maybeClaimMilestone()']},
  ] as const) {
    it('moves Nirgal Enterprises\' windows one generation later ' + JSON.stringify(run), () => {
      const {game} = amazonisGame();
      game.generation = run.generation;
      const {marsBot, calls} = recordingMarsBot({game});

      new NirgalEnterprisesMarsBot().beforeActionPhase(marsBot);

      expect(calls).deep.eq(run.expected);
    });
  }

  for (const run of [
    {generation: 9, expected: ['drawProjectCardsToActionDeck(1)']},
    {generation: 10, expected: ['drawProjectCardsToActionDeck(2)']},
  ] as const) {
    it('has Terralabs draw 2 cards one generation later ' + JSON.stringify(run), () => {
      const {game} = amazonisGame();
      game.generation = run.generation;
      const {marsBot, calls} = recordingMarsBot({game});

      new TerralabsResearchMarsBot().beforeActionPhase(marsBot);

      expect(calls).deep.eq(run.expected);
    });
  }

  it('scores Innovator as its played cards minus the generation', () => {
    const {game} = amazonisGame();
    game.generation = 10;
    const marsBot = fakeMarsBot({game, playedProjectCards: Array.from({length: 30}, () => fakeCard())});

    expect(new Innovator().marsBotScore(marsBot)).eq(20);
  });

  it('scores Physicist as its Science and Space tracks minus 5', () => {
    const marsBot = fakeMarsBot();
    setTrack(marsBot, Tag.SCIENCE, 9);
    setTrack(marsBot, Tag.SPACE, 7);

    expect(new Physicist().marsBotScore(marsBot)).eq(11);
  });

  for (const run of [
    {modularMA: false, expected: 18},
    {modularMA: true, expected: 21},
  ] as const) {
    it('takes 3 off Manufacturer, unless the Milestones & Awards expansion is in ' + JSON.stringify(run), () => {
      const {game} = amazonisGame({modularMA: run.modularMA});
      const marsBot = fakeMarsBot({game});
      setTrack(marsBot, Tag.BUILDING, 12);
      setTrack(marsBot, Tag.POWER, 9);

      expect(new Manufacturer().marsBotScore(marsBot)).eq(run.expected);
    });
  }

  it('counts the cards the player has over Minimalist', () => {
    const {human} = amazonisGame();
    human.cardsInHand.push(fakeCard(), fakeCard(), fakeCard(), fakeCard(), fakeCard());

    expect(new Minimalist().stepsToMeet(human)).eq(3);
  });

  for (const run of [
    {boardName: BoardName.AMAZONIS_PLANITIA, modularMA: false, expected: true},
    {boardName: BoardName.THARSIS, modularMA: false, expected: false},
    {boardName: BoardName.AMAZONIS_PLANITIA, modularMA: true, expected: false},
  ] as const) {
    it('plays Merchant3, Innovator and Physicist only on the map\'s own rules ' + JSON.stringify(run), () => {
      const {game} = amazonisGame(run);
      const options = game.gameOptions;
      const milestones: ReadonlyArray<MilestoneName> = ['Merchant3'];
      const awards: ReadonlyArray<AwardName> = ['Innovator', 'Physicist'];

      expect(milestones.map((name) => AutomaGameSetup.supportsMilestone(name, options))).deep.eq([run.expected]);
      expect(awards.map((name) => AutomaGameSetup.supportsAward(name, options))).deep.eq([run.expected, run.expected]);
    });
  }

  for (const run of [
    {boardName: BoardName.AMAZONIS_PLANITIA, reduction: 10, expected: 9},
    {boardName: BoardName.AMAZONIS_PLANITIA, reduction: 7, expected: 12},
    {boardName: BoardName.THARSIS, reduction: 10, expected: 10},
  ] as const) {
    it('starts one TR lower with Turmoil ' + JSON.stringify(run), () => {
      const {marsBot} = amazonisGame({boardName: run.boardName, expansions: {turmoil: true}, automa: {enabled: true, turmoilTRReduction: run.reduction}});

      expect(marsBot.player.terraformRating).eq(run.expected);
    });
  }

  for (const run of [
    {boardName: BoardName.AMAZONIS_PLANITIA, expected: 10},
    {boardName: BoardName.THARSIS, expected: 9},
  ] as const) {
    it('unlocks the 2nd Trade Fleet on its Energy track space ' + JSON.stringify(run), () => {
      const {marsBot} = amazonisGame({boardName: run.boardName, expansions: {colonies: true}});
      const energyTrack = marsBot.marsBotBoard.tagToTrack[Tag.POWER]!;
      const track = marsBot.marsBotBoard.tracks[energyTrack];
      expect(marsBot.toModel().trackCubes).deep.include({trackIndex: energyTrack, position: run.expected, cubeType: 'white'});

      while (track.position < run.expected - 1) {
        marsBot.turnResolver.advanceTrack(energyTrack);
      }
      expect(marsBot.player.colonies.getFleetSize()).eq(1);
      marsBot.turnResolver.advanceTrack(energyTrack);

      expect(marsBot.player.colonies.getFleetSize()).eq(2);
    });
  }

  it('builds a colony at 16% Venus and is not asked for one', () => {
    const {game, marsBot} = amazonisGame({expansions: {venus: true, colonies: true}});
    game.colonies = [new Luna(), new Europa()];
    setVenusScaleLevel(game, 14);

    game.increaseVenusScaleLevel(marsBot.player, 1);
    game.increaseVenusScaleLevel(marsBot.player, 1);

    expect(game.colonies.flatMap((colony) => colony.colonies)).deep.eq([marsBot.player.id]);
    expect(game.deferredActions.length).eq(0);
  });

  it('asks the human for their own colony at 16% Venus', () => {
    const {game, human} = amazonisGame({expansions: {venus: true, colonies: true}});
    setVenusScaleLevel(game, 14);

    game.increaseVenusScaleLevel(human, 1);
    runAllActions(game);

    cast(human.popWaitingFor(), SelectColony);
  });

  it('takes back the M€ and TR of the ocean that colony places under Government Intervention', () => {
    const {game, marsBot} = amazonisGame({expansions: {venus: true, colonies: true}});
    game.colonies = [new Europa()];
    game.generation = 3;
    setVenusScaleLevel(game, 14);
    const tr = marsBot.player.terraformRating;

    marsBot.resolveBonusCard(BonusCardName.GOVERNMENT_INTERVENTION);

    expect(game.board.getOceanSpaces()).has.length(1);
    expect(marsBot.megacredits).eq(0);
    expect(marsBot.player.terraformRating).eq(tr);
    // The raise and the colony's ocean, given back together.
    const returns = game.gameLog.filter((entry) => entry.message === 'MarsBot (${0}): returns ${1}:i:tr:');
    expect(returns.map((entry) => entry.data[1].value)).deep.eq(['2']);
  });
});
