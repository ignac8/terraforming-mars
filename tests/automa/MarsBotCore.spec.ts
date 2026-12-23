import {expect} from 'chai';
import {Resource} from '../../src/common/Resource';
import {CardName} from '../../src/common/cards/CardName';
import {MarsBotCorpTrackCubes} from '../../src/server/automa/MarsBotCorpTrackCubes';
import {MarsBotTrackCube} from '../../src/server/automa/MarsBotCorpTypes';
import {MarsBot} from '../../src/server/automa/MarsBot';
import {THARSIS_MARSBOT_BOARD} from '../../src/server/automa/boards/TharsisMarsBot';
import {SeededRandom} from '../../src/common/utils/Random';
import {testGame} from '../TestGame';

function createMarsBot(): MarsBot {
  const [game] = testGame(1, {automa: true});
  return new MarsBot(game, THARSIS_MARSBOT_BOARD, new SeededRandom(42));
}

describe('MarsBot track regression', () => {
  it('regressTrack maps Steel to Building track (index 0)', () => {
    const mb = createMarsBot();
    mb.marsBotBoard.tracks[0].advance();
    mb.marsBotBoard.tracks[0].advance();

    mb.player.production.add(Resource.STEEL, -1);
    expect(mb.marsBotBoard.tracks[0].position).to.eq(1);
  });

  it('regressTrack maps Energy to Energy track (index 4)', () => {
    const mb = createMarsBot();
    for (let i = 0; i < 3; i++) {
      mb.marsBotBoard.tracks[4].advance();
    }

    mb.player.production.add(Resource.ENERGY, -1);
    expect(mb.marsBotBoard.tracks[4].position).to.eq(2);
  });

  it('regressTrack ignores resources not mapped to any track', () => {
    const mb = createMarsBot();
    mb.marsBotBoard.tracks[1].advance();

    mb.player.production.add(Resource.TITANIUM, -1);
    expect(mb.marsBotBoard.tracks[1].position).to.eq(0);
  });
});

describe('MarsBot serialization roundtrip', () => {
  it('preserves track positions', () => {
    const mb = createMarsBot();
    mb.marsBotBoard.tracks[0].advance();
    mb.marsBotBoard.tracks[0].advance();
    mb.marsBotBoard.tracks[3].advance();

    const state = mb.serialize();
    const mb2 = createMarsBot();
    mb2.restoreState(state);

    expect(mb2.marsBotBoard.tracks[0].position).to.eq(2);
    expect(mb2.marsBotBoard.tracks[3].position).to.eq(1);
    expect(mb2.marsBotBoard.tracks[1].position).to.eq(0);
  });

  it('preserves cube positions', () => {
    const mb = createMarsBot();
    const cube: MarsBotTrackCube = {trackIndex: 1, position: 5, cubeType: 'black'};
    mb.trackCubePositions.set(MarsBotCorpTrackCubes.key(1, 5), cube);
    mb.corp = {name: 'TestCorp' as CardName, description: '', tags: []};

    const state = mb.serialize();
    const mb2 = createMarsBot();
    mb2.corp = mb.corp;
    mb2.restoreState(state);

    const restored = mb2.trackCubePositions.get('1:5');
    expect(restored).to.not.be.undefined;
    expect(restored!.cubeType).to.eq('black');
  });

  it('preserves megacredits', () => {
    const mb = createMarsBot();
    mb.megacredits = 42;

    const state = mb.serialize();
    const mb2 = createMarsBot();
    mb2.restoreState(state);

    expect(mb2.megacredits).to.eq(42);
  });
});
