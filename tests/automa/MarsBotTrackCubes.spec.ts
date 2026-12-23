import {expect} from 'chai';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {MarsBotCorps} from '@/server/automa/corps/MarsBotCorps';
import {Luna} from '@/server/colonies/Luna';
import {testGame} from '../TestGame';

// The Energy track, which holds the 2nd Trade Fleet cube on space 9
const ENERGY = 4;

describe('MarsBotTrackCubes model', () => {
  for (const run of [
    {title: 'sends the colony and Trade Fleet cubes without a corp', corp: undefined, colony: 8, advances: 0, expected: ['8 black', '9 white']},
    {title: 'drops a colony cube once it has fired', corp: undefined, colony: 8, advances: 1, expected: ['9 white']},
    {title: 'drops the Trade Fleet cube once it has fired, and keeps the corp cubes', corp: CardName.MANUTECH, colony: 8, advances: 2, expected: ['5 black', '12 black']},
    {title: 'sends a colony cube that shares a square with a corp cube', corp: CardName.HELION, colony: 5, advances: 0, expected: ['5 white', '5 black', '9 white', '9 white']},
  ] as const) {
    it(run.title, () => {
      const [game] = testGame(1, {automa: true, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = game.automaHooks!.marsBot;
      game.colonies = [new Luna()];
      const key = `${ENERGY}:${run.colony}`;
      marsBot.colonyCubePositions.add(key);
      // The corp's cubes go down first, as in a game, where a colony cube can then share a square with one
      if (run.corp !== undefined) {
        marsBot.setCorpAndSetup(MarsBotCorps.get(run.corp)!);
      }
      if (!marsBot.trackCubePositions.has(key)) {
        marsBot.trackCubePositions.set(key, {trackIndex: ENERGY, position: run.colony, cubeType: 'black'});
      }
      marsBot.marsBotBoard.tracks[ENERGY].position = 7;

      for (let i = 0; i < run.advances; i++) {
        marsBot.advanceTrack(ENERGY);
      }

      const cubes = (marsBot.toModel().trackCubes ?? []).filter((cube) => cube.trackIndex === ENERGY);
      expect(cubes.map((cube) => `${cube.position} ${cube.cubeType}`)).to.have.members([...run.expected]);
    });
  }
});
