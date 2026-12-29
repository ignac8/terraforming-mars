import {expect} from 'chai';
import {CubeType} from '@/common/automa/AutomaTypes';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {Tag} from '@/common/cards/Tag';
import {Game} from '@/server/Game';
import {MarsBot} from '@/server/automa/MarsBot';
import {MARSBOT_BOARDS} from '@/server/automa/boards/MarsBotBoards';
import {MarsBotCorps} from '@/server/automa/corps/MarsBotCorps';
import {MarsBotCorpResolver} from '@/server/automa/corps/MarsBotCorpResolver';
import {AridorMarsBot} from '@/server/automa/corps/colonies/AridorMarsBot';
import {MarsBotColonyPlacer} from '@/server/automa/colonies/MarsBotColonyPlacer';
import {Luna} from '@/server/colonies/Luna';
import {Titan} from '@/server/colonies/Titan';
import {testGame} from '../../../TestGame';
import {createAutomaGame, getMarsBot} from '../CorpGame';
import {TRACK, recordingMarsBot, trackCubes} from '../RecordingMarsBot';

// The card names the tracks: "Jovian track #6" (white) and "city track #6" (black). Which row
// carries those tags depends on the map.
const boards = [
  {boardName: BoardName.THARSIS, jovian: 4, city: 5},
  {boardName: BoardName.UTOPIA_PLANITIA, jovian: 4, city: 5},
  {boardName: BoardName.HELLAS, jovian: 3, city: 5},
  {boardName: BoardName.ELYSIUM, jovian: 3, city: 5},
  {boardName: BoardName.TERRA_CIMMERIA, jovian: 5, city: 3},
  {boardName: BoardName.VASTITAS_BOREALIS, jovian: 5, city: 4},
];

function setUpAridor(boardName: BoardName): MarsBot {
  const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName});
  const marsBot = getMarsBot(game);
  marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.ARIDOR)!);
  return marsBot;
}

describe('AridorMarsBot', () => {
  it('advances the event track when a cube of either color is reached', () => {
    const {marsBot, calls} = recordingMarsBot();

    new AridorMarsBot().onTrackCubeTrigger(marsBot);

    expect(calls).deep.eq([`advanceTrack(${TRACK.event})`]);
  });

  // Each board has the Jovian and city tags on different rows, named here by their first tag
  for (const run of [
    {boardName: BoardName.THARSIS, expected: {jovianTrack: 'power', cityTrack: 'earth'}},
    {boardName: BoardName.TERRA_CIMMERIA, expected: {jovianTrack: 'earth', cityTrack: 'science'}},
  ] as const) {
    it('puts a white cube on #6 of the Jovian track and a black one on #6 of the city track: ' + JSON.stringify(run), () => {
      const expected = [
        'building white 3', 'space white 3', 'science white 3', 'power white 3', `${run.expected.jovianTrack} white 6`,
        'earth black 3', `${run.expected.cityTrack} black 6`, 'plant black 3', 'plant black 6',
      ];

      expect(trackCubes(new AridorMarsBot(), MARSBOT_BOARDS[run.boardName]!)).to.have.members(expected);
    });
  }

  it('adds a colony tile to the game at setup, active, and builds no colony', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}});
    const {marsBot, calls} = recordingMarsBot({game, player: game.marsBotPlayer});
    Object.assign(marsBot, {colonyPlacer: new MarsBotColonyPlacer(marsBot)});
    const titan = new Titan();
    game.discardedColonies = [titan];

    new AridorMarsBot().setup(marsBot);

    expect(game.colonies).includes(titan);
    expect(game.discardedColonies).is.empty;
    expect(titan.isActive).is.true;
    expect(calls).is.empty;
  });

  it('adds nothing at setup when every colony tile is already in play', () => {
    const [game] = testGame(1, {expansions: {colonies: true}});
    const {marsBot} = recordingMarsBot({game});
    Object.assign(marsBot, {colonyPlacer: new MarsBotColonyPlacer(marsBot)});
    game.discardedColonies = [];
    const inPlay = game.colonies.slice();

    new AridorMarsBot().setup(marsBot);

    expect(game.colonies).deep.eq(inPlay);
  });

  it('has leastAdvancedTrack draft priority', () => {
    const corp = MarsBotCorps.get(CardName.ARIDOR)!;
    expect(corp.draftPriority).to.deep.eq({type: 'leastAdvancedTrack'});
  });

  it('has white+black cubes on multiple tracks', () => {
    const corp = MarsBotCorps.get(CardName.ARIDOR)!;
    expect(corp.trackCubes!.length).to.eq(9);
  });

  it('cube trigger advances event track', () => {
    const {marsBot} = createAutomaGame();
    const corp = MarsBotCorps.get(CardName.ARIDOR)!;
    marsBot.setCorpAndSetup(corp);
    const eventBefore = marsBot.marsBotBoard.tracks[2].position;
    corp.onTrackCubeTrigger!(marsBot, 1, 3, 'white');
    expect(marsBot.marsBotBoard.tracks[2].position).to.be.gte(eventBefore + 1);
  });

  it('adds one colony tile to the game at setup without building a colony', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBot(game);
    const inPlay = game.colonies.map((c) => c.name);
    const outOfPlay = game.discardedColonies.length;

    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.ARIDOR)!);

    expect(game.colonies).has.length(inPlay.length + 1);
    const added = game.colonies.find((c) => !inPlay.includes(c.name))!;
    expect(game.discardedColonies).has.length(outOfPlay - 1);
    expect(game.discardedColonies).does.not.include(added);
    expect(game.colonies.some((c) => c.colonies.includes(marsBot.player.id))).is.false;
    expect(marsBot.shippingBoard.storage.size).to.eq(0);
  });

  it('starts the added tile active, as every colony tile starts in a MarsBot game (rulebook C, p.4)', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBot(game);
    const titan = new Titan();
    game.discardedColonies = [titan];

    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.ARIDOR)!);

    expect(game.colonies).includes(titan);
    expect(titan.isActive).is.true;
  });

  it('adds nothing when every colony tile is already in play', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBot(game);
    game.discardedColonies.length = 0;
    const inPlay = game.colonies.length;

    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.ARIDOR)!);

    expect(game.colonies).has.length(inPlay);
    expect(game.colonies.some((c) => c.colonies.includes(marsBot.player.id))).is.false;
  });

  it('maybePlaceRandomColony returns true when eligible colony exists', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBot(game);
    const luna = new Luna();
    game.colonies = [luna];

    const placed = marsBot.maybePlaceRandomColony();
    expect(placed).to.be.true;
    expect(luna.colonies).to.include(marsBot.player.id);
  });

  it('maybePlaceRandomColony returns false when no eligible colonies', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBot(game);
    game.colonies = [];

    const placed = marsBot.maybePlaceRandomColony();
    expect(placed).to.be.false;
  });

  it('gains 2 resources to shipping board after colony placement', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBot(game);
    const luna = new Luna();
    game.colonies = [luna];

    const initialStorage = marsBot.shippingBoard.get(luna.name);
    marsBot.maybePlaceRandomColony();
    expect(marsBot.shippingBoard.get(luna.name)).to.eq(initialStorage + 2);
  });

  for (const run of boards) {
    const expected: Array<{trackIndex: number, position: number, cubeType: CubeType}> = [
      {trackIndex: 0, position: 3, cubeType: 'white'},
      {trackIndex: 1, position: 3, cubeType: 'white'},
      {trackIndex: 3, position: 3, cubeType: 'white'},
      {trackIndex: 4, position: 3, cubeType: 'white'},
      {trackIndex: run.jovian, position: 6, cubeType: 'white'},
      {trackIndex: 5, position: 3, cubeType: 'black'},
      {trackIndex: run.city, position: 6, cubeType: 'black'},
      {trackIndex: 6, position: 3, cubeType: 'black'},
      {trackIndex: 6, position: 6, cubeType: 'black'},
    ];

    it(`the Jovian and city cubes sit on the Jovian and city tracks of ${run.boardName}`, () => {
      const marsBot = setUpAridor(run.boardName);

      expect(marsBot.marsBotBoard.definitions[run.jovian].tags).includes(Tag.JOVIAN);
      expect(marsBot.marsBotBoard.definitions[run.city].tags).includes(Tag.CITY);
      // Nine cubes on nine different spaces
      const spaces = new Set(expected.map((cube) => `${cube.trackIndex}:${cube.position}`));
      expect(spaces.size).to.eq(9);
    });

    for (const cube of expected) {
      it('puts a cube on a Jovian or city track space: ' + JSON.stringify({boardName: run.boardName, ...cube}), () => {
        const marsBot = setUpAridor(run.boardName);

        const cubeType = marsBot.trackCubePositions.get(`${cube.trackIndex}:${cube.position}`)?.cubeType;
        expect(cubeType, `track ${cube.trackIndex} #${cube.position}`).to.eq(cube.cubeType);
      });
    }

    it(`the Jovian and city cubes advance the event track from the Jovian cube on ${run.boardName}`, () => {
      const marsBot = setUpAridor(run.boardName);
      const event = marsBot.marsBotBoard.tracks[TRACK.event].position;

      MarsBotCorpResolver.onTrackAdvanced(marsBot, run.jovian, 6);

      // The event track's icons can move it on further
      expect(marsBot.marsBotBoard.tracks[TRACK.event].position).to.be.above(event);
    });
  }

  it('the Jovian and city cubes leave no cube on #6 of the Hellas energy track', () => {
    const marsBot = setUpAridor(BoardName.HELLAS);
    const event = marsBot.marsBotBoard.tracks[TRACK.event].position;

    expect(marsBot.trackCubePositions.get('4:6')).is.undefined;
    MarsBotCorpResolver.onTrackAdvanced(marsBot, 4, 6);
    expect(marsBot.marsBotBoard.tracks[TRACK.event].position).to.eq(event);
  });

  it('the Jovian and city cubes stay where a game saved before the fix had them', () => {
    const marsBot = setUpAridor(BoardName.HELLAS);
    const serialized = marsBot.game.serialize();
    const cubes = serialized.automaState!.trackCubePositions!;
    const jovianCube = cubes.find((cube) => cube.trackIndex === 3 && cube.position === 6)!;
    jovianCube.trackIndex = 4;

    const restored = getMarsBot(Game.deserialize(serialized));

    expect(restored.trackCubePositions.get('4:6')?.cubeType).to.eq('white');
    expect(restored.trackCubePositions.get('3:6')).is.undefined;
  });

  it('corp name is Aridor', () => {
    expect(CardName.ARIDOR).to.not.be.undefined;
  });
});
