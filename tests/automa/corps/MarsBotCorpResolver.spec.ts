import {expect} from 'chai';
import {testGame} from '../../TestGame';
import {TestPlayer} from '../../TestPlayer';
import {IGame} from '../../../src/server/IGame';
import {MarsBot} from '../../../src/server/automa/MarsBot';
import {MarsBotCorpResolver} from '../../../src/server/automa/corps/MarsBotCorpResolver';
import {MarsBotCorp} from '../../../src/server/automa/MarsBotCorp';
import {MarsBotTrackCube} from '../../../src/server/automa/MarsBotCorpTypes';
import {Tag} from '../../../src/common/cards/Tag';
import {CardName} from '../../../src/common/cards/CardName';
import {BoardName} from '../../../src/common/boards/BoardName';
import {Difficulty} from '@/common/automa/AutomaTypes';

function createTestCorp(overrides: Partial<MarsBotCorp> & {name: CardName}): MarsBotCorp {
  return {
    description: '',
    tags: [],
    ...overrides,
  };
}

function createAutomaGame(difficulty: Difficulty = Difficulty.NORMAL): {game: IGame, human: TestPlayer, marsBot: MarsBot} {
  const [game, human] = testGame(1, {
    automa: {enabled: true, difficulty: difficulty},
    boardName: BoardName.THARSIS,
  });
  expect(game.marsBot).to.not.be.undefined;
  return {game, human, marsBot: game.marsBot!};
}

describe('MarsBotCorpResolver', () => {
  describe('setupCorp', () => {
    it('resolves starting tags by advancing tracks', () => {
      const {marsBot} = createAutomaGame();

      const corp = createTestCorp({
        name: CardName.ECOLINE,
        tags: [Tag.BUILDING, Tag.BUILDING], // Track 1 should advance twice
      });

      const track1Before = marsBot.marsBotBoard.tracks[0].position;
      MarsBotCorpResolver.setupCorp(corp, marsBot);
      const track1After = marsBot.marsBotBoard.tracks[0].position;

      // Track 1 handles Building tag, so should advance at least 2 (may chain)
      expect(track1After).to.be.gte(track1Before + 2);
    });

    it('places cubes on correct track positions', () => {
      const {marsBot} = createAutomaGame();

      const cubes: Array<MarsBotTrackCube> = [
        {trackIndex: 0, position: 5, cubeType: 'white'},
        {trackIndex: 2, position: 10, cubeType: 'black'},
      ];

      const corp = createTestCorp({
        name: CardName.ECOLINE,
        trackCubes: cubes,
      });

      MarsBotCorpResolver.setupCorp(corp, marsBot);

      expect(marsBot.trackCubePositions.size).to.eq(2);
      expect(marsBot.trackCubePositions.get('0:5')).to.not.be.undefined;
      expect(marsBot.trackCubePositions.get('0:5')!.cubeType).to.eq('white');
      expect(marsBot.trackCubePositions.get('2:10')).to.not.be.undefined;
      expect(marsBot.trackCubePositions.get('2:10')!.cubeType).to.eq('black');
    });

    it('calls corp setup resolve', () => {
      const {marsBot} = createAutomaGame();
      let setupCalled = false;

      const corp = createTestCorp({
        name: CardName.ECOLINE,
        setup: () => {
          setupCalled = true;
        },
      });

      MarsBotCorpResolver.setupCorp(corp, marsBot);
      expect(setupCalled).to.be.true;
    });
  });

  describe('onTrackAdvanced', () => {
    it('triggers cube effect when advancing to cube position', () => {
      const {marsBot} = createAutomaGame();
      let triggered = false;
      let triggeredTrackNum = 0;
      let triggeredPosition = 0;

      const corp = createTestCorp({
        name: CardName.ECOLINE,
        trackCubes: [{trackIndex: 1, position: 3, cubeType: 'white'}],
        onTrackCubeTrigger: (_ctx, trackIndex, position, _cubeType) => {
          triggered = true;
          triggeredTrackNum = trackIndex;
          triggeredPosition = position;
        },
      });

      // Setup corp (places cubes)
      marsBot.corp = corp;
      marsBot.trackCubePositions.set('1:3', {trackIndex: 1, position: 3, cubeType: 'white'});

      MarsBotCorpResolver.onTrackAdvanced(marsBot, 1, 3);

      expect(triggered).to.be.true;
      expect(triggeredTrackNum).to.eq(1);
      expect(triggeredPosition).to.eq(3);
    });

    it('reports whether the cube replaced the printed icon', () => {
      const {marsBot} = createAutomaGame();
      const corp = createTestCorp({
        name: CardName.ECOLINE,
        trackCubes: [
          {trackIndex: 1, position: 3, cubeType: 'white'},
          {trackIndex: 1, position: 4, cubeType: 'black'},
        ],
        onTrackCubeTrigger: (_ctx, _trackIndex, _position, cubeType) => cubeType === 'white',
      });
      marsBot.corp = corp;
      marsBot.trackCubePositions.set('1:3', {trackIndex: 1, position: 3, cubeType: 'white'});
      marsBot.trackCubePositions.set('1:4', {trackIndex: 1, position: 4, cubeType: 'black'});

      expect(MarsBotCorpResolver.onTrackAdvanced(marsBot, 1, 3)).to.be.true;
      expect(MarsBotCorpResolver.onTrackAdvanced(marsBot, 1, 4)).to.be.false;
      expect(MarsBotCorpResolver.onTrackAdvanced(marsBot, 1, 5)).to.be.false;
    });

    it('does not re-trigger already triggered cubes', () => {
      const {marsBot} = createAutomaGame();
      let triggerCount = 0;

      const corp = createTestCorp({
        name: CardName.ECOLINE,
        trackCubes: [{trackIndex: 1, position: 3, cubeType: 'white'}],
        onTrackCubeTrigger: () => {
          triggerCount++;
        },
      });

      marsBot.corp = corp;
      marsBot.trackCubePositions.set('1:3', {trackIndex: 1, position: 3, cubeType: 'white'});

      MarsBotCorpResolver.onTrackAdvanced(marsBot, 1, 3);
      expect(triggerCount).to.eq(1);

      // Trigger again, as after a regression and a re-advance.
      MarsBotCorpResolver.onTrackAdvanced(marsBot, 1, 3);
      expect(triggerCount).to.eq(1);
    });

    it('hands the corp only its own cubes, not the rule cubes on the tracks', () => {
      const {marsBot} = createAutomaGame();
      let triggerCount = 0;
      marsBot.corp = createTestCorp({
        name: CardName.ECOLINE,
        trackCubes: [{trackIndex: 1, position: 3, cubeType: 'white'}],
        onTrackCubeTrigger: () => {
          triggerCount++;
        },
      });
      marsBot.trackCubePositions.set('1:3', {trackIndex: 1, position: 3, cubeType: 'white'});
      marsBot.trackCubePositions.set('2:9', {trackIndex: 2, position: 9, cubeType: 'white'});

      MarsBotCorpResolver.onTrackAdvanced(marsBot, 2, 9);
      expect(triggerCount).to.eq(0);

      MarsBotCorpResolver.onTrackAdvanced(marsBot, 1, 3);
      expect(triggerCount).to.eq(1);
    });

    it('does not trigger when no cube at position', () => {
      const {marsBot} = createAutomaGame();
      let triggered = false;

      const corp = createTestCorp({
        name: CardName.ECOLINE,
        onTrackCubeTrigger: () => {
          triggered = true;
        },
      });

      marsBot.corp = corp;
      MarsBotCorpResolver.onTrackAdvanced(marsBot, 1, 5);
      expect(triggered).to.be.false;
    });
  });


  describe('serialization round-trip', () => {
    it('preserves corp state through serialize/restore', () => {
      const {marsBot} = createAutomaGame();

      const corp = createTestCorp({
        name: CardName.ECOLINE,
        trackCubes: [{trackIndex: 1, position: 7, cubeType: 'credit'}],
      });

      marsBot.corp = corp;
      marsBot.trackCubePositions.set('1:7', {trackIndex: 1, position: 7, cubeType: 'credit'});
      marsBot.triggeredCubePositions.add('1:7');

      const serialized = marsBot.serialize();

      expect(serialized.corpId).to.eq(CardName.ECOLINE);
      expect(serialized.trackCubePositions).to.have.length(1);
      expect(serialized.triggeredCubePositions).to.deep.eq(['1:7']);

      const {marsBot: marsBot2} = createAutomaGame();
      marsBot2.restoreState(serialized);

      expect(marsBot2.corp).to.not.be.undefined;
      expect(marsBot2.corp!.name).to.eq(CardName.ECOLINE);
      expect(marsBot2.trackCubePositions.size).to.eq(1);
      expect(marsBot2.trackCubePositions.get('1:7')).to.not.be.undefined;
      expect(marsBot2.triggeredCubePositions.has('1:7')).to.be.true;
    });

    it('round-trips floaters', () => {
      const {marsBot} = createAutomaGame();
      marsBot.floaters = 7;
      const state = marsBot.serialize();
      const {marsBot: marsBot2} = createAutomaGame();
      marsBot2.restoreState(state);
      expect(marsBot2.floaters).to.eq(7);
    });

    it('round-trips corpSpecificState', () => {
      const {marsBot} = createAutomaGame();
      marsBot.corpSpecificState.set('test', 42);
      const state = marsBot.serialize();
      const {marsBot: marsBot2} = createAutomaGame();
      marsBot2.restoreState(state);
      expect(marsBot2.corpSpecificState.get('test')).to.eq(42);
    });
  });
});
