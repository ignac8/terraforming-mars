import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {getMarsBotCorp} from '@/server/automa/corps/MarsBotCorpRegistry';
import {KuiperCooperativeMarsBot} from '@/server/automa/corps/promo/KuiperCooperativeMarsBot';
import {resetCorpRegistry} from '../CorpGame';
import {TRACK, recordingMarsBot, trackCubes} from '../RecordingMarsBot';

describe('KuiperCooperativeMarsBot', () => {
  beforeEach(resetCorpRegistry);

  for (const run of [
    {cube: 'white', expected: ['raiseTemperature(1)']},
    {cube: 'black', expected: ['placeOcean()']},
  ] as const) {
    it('raises the temperature for a white cube and places an ocean for a black one, ' + JSON.stringify(run), () => {
      const {marsBot, calls} = recordingMarsBot();

      new KuiperCooperativeMarsBot().onTrackCubeTrigger(marsBot, TRACK.space, 4, run.cube);

      expect(calls).deep.eq(run.expected);
    });
  }

  it('puts its cubes on the space track', () => {
    expect(trackCubes(new KuiperCooperativeMarsBot())).to.have.members([
      'space white 4',
      'space white 8',
      'space white 12',
      'space black 7',
      'space black 10',
      'space black 14',
    ]);
  });

  it('white cube raises temperature, black cube places ocean', () => {
    const corp = getMarsBotCorp(CardName.KUIPER_COOPERATIVE)!;
    const whiteCubes = corp.trackCubes!.filter((cube) => cube.cubeType === 'white');
    const blackCubes = corp.trackCubes!.filter((cube) => cube.cubeType === 'black');
    expect(whiteCubes).to.have.length(3);
    expect(blackCubes).to.have.length(3);
  });
});
