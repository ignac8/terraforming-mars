import {expect} from 'chai';
import {testGame} from '../../TestGame';
import {MarsBot} from '../../../src/server/automa/MarsBot';
import {MarsBotCorpTrackCubes} from '../../../src/server/automa/MarsBotCorpTrackCubes';
import {Tag} from '../../../src/common/cards/Tag';
import {BoardName} from '../../../src/common/boards/BoardName';
import {CardName} from '../../../src/common/cards/CardName';
import {MarsBotCorps} from '../../../src/server/automa/corps/MarsBotCorps';

function getMarsBotFromGame(game: ReturnType<typeof testGame>[0]): MarsBot {
  return game.marsBot!;
}

describe('MarsBot Colonies — 2nd Trade Fleet Cube', () => {
  it('places white cube at Energy track position 9 when coloniesExtension enabled (rulebook C, p.4)', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);

    const energyTrackIdx = marsBot.marsBotBoard.tagToTrack[Tag.POWER];
    expect(energyTrackIdx).to.not.be.undefined;
    const key = MarsBotCorpTrackCubes.key(energyTrackIdx!, 9);
    const cube = marsBot.trackCubePositions.get(key);
    expect(cube).to.not.be.undefined;
    expect(cube!.cubeType).to.eq('white');
    expect(cube!.position).to.eq(9);
  });

  it('does NOT place trade fleet cube when coloniesExtension is disabled', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: false}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    const energyTrackIdx = marsBot.marsBotBoard.tagToTrack[Tag.POWER];
    expect(energyTrackIdx).to.not.be.undefined;
    const key = MarsBotCorpTrackCubes.key(energyTrackIdx!, 9);
    expect(marsBot.trackCubePositions.has(key)).to.be.false;
  });

  it('tradeFleetCubeKey is set when coloniesExtension enabled', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    expect(marsBot.tradeFleetCubeKey).to.eq('4:9');
  });

  it('follows the Energy track on Vastitas Borealis, where it also carries the City tag', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.VASTITAS_BOREALIS});
    const marsBot = getMarsBotFromGame(game);
    const energyTrackIdx = marsBot.marsBotBoard.tagToTrack[Tag.POWER]!;
    expect(marsBot.marsBotBoard.tagToTrack[Tag.CITY]).to.eq(energyTrackIdx);
    expect(marsBot.tradeFleetCubeKey).to.eq(MarsBotCorpTrackCubes.key(energyTrackIdx, 9));
  });

  it('starts with 1 trade fleet', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    expect(marsBot.player.colonies.getFleetSize()).to.eq(1);
  });

  it('unlocks 2nd trade fleet when Energy track reaches position 9 (rulebook C, p.6)', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    const energyTrackIdx = marsBot.marsBotBoard.tagToTrack[Tag.POWER]!;
    while (marsBot.marsBotBoard.tracks[energyTrackIdx].position < 9) {
      marsBot.turnResolver.advanceTrack(energyTrackIdx);
    }
    expect(marsBot.player.colonies.getFleetSize()).to.eq(2);
  });

  it('does not unlock 2nd trade fleet on Event track position 9', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    const eventTrackIdx = marsBot.marsBotBoard.tagToTrack[Tag.EVENT]!;
    while (marsBot.marsBotBoard.tracks[eventTrackIdx].position < 9) {
      marsBot.turnResolver.advanceTrack(eventTrackIdx);
    }
    expect(marsBot.player.colonies.getFleetSize()).to.eq(1);
  });

  it('still resolves the printed space: Energy 9 raises the temperature', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    marsBot.marsBotBoard.tracks[4].position = 8;
    const temperature = game.getTemperature();

    marsBot.advanceTrack(4);

    expect(marsBot.player.colonies.getFleetSize()).to.eq(2);
    expect(game.getTemperature()).to.eq(temperature + 2);
  });

  it("shares Energy 9 with Helion's white cube: the card replaces the temperature and the fleet unlocks", () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.HELION)!);
    marsBot.marsBotBoard.tracks[4].position = 8;
    const temperature = game.getTemperature();
    const deckSize = game.projectDeck.drawPile.length;

    marsBot.advanceTrack(4);

    expect(marsBot.player.colonies.getFleetSize()).to.eq(2);
    expect(game.getTemperature()).to.eq(temperature);
    expect(game.projectDeck.drawPile.length).to.be.lessThan(deckSize);
  });

  it('keeps the Event track cube in games saved before the cube moved', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    const state = marsBot.serialize();
    state.trackCubePositions = [{trackIndex: 2, position: 9, cubeType: 'white'}];
    delete state.tradeFleetCubeKey;

    marsBot.restoreState(state);

    expect(marsBot.tradeFleetCubeKey).to.eq('2:9');
    marsBot.marsBotBoard.tracks[2].position = 8;
    marsBot.advanceTrack(2);
    expect(marsBot.player.colonies.getFleetSize()).to.eq(2);
  });

  it("keeps the Event track cube of an old Helion save, where Energy 9 holds Helion's own cube", () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.HELION)!);
    const state = marsBot.serialize();
    // An old save: the fleet cube on Event 9, Helion's cube on Energy 9, and no recorded fleet key
    state.trackCubePositions = [
      ...state.trackCubePositions!,
      {trackIndex: 2, position: 9, cubeType: 'white'},
    ];
    delete state.tradeFleetCubeKey;

    marsBot.restoreState(state);

    expect(marsBot.tradeFleetCubeKey).to.eq('2:9');
    marsBot.marsBotBoard.tracks[2].position = 8;
    marsBot.advanceTrack(2);
    expect(marsBot.player.colonies.getFleetSize()).to.eq(2);
  });

  it('keeps the Energy track cube of a save from after the move when a corporation has white cubes on Event 9', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    const state = marsBot.serialize();
    state.trackCubePositions = [
      ...state.trackCubePositions!,
      {trackIndex: 2, position: 9, cubeType: 'white'},
    ];
    delete state.tradeFleetCubeKey;

    marsBot.restoreState(state);

    expect(marsBot.tradeFleetCubeKey).to.eq('4:9');
  });

  it('keeps a new Helion game working: one shared cube on Energy 9, saved and restored', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.HELION)!);
    const state = marsBot.serialize();
    expect(state.tradeFleetCubeKey).to.eq('4:9');

    marsBot.restoreState(state);

    expect(marsBot.tradeFleetCubeKey).to.eq('4:9');
    marsBot.marsBotBoard.tracks[4].position = 8;
    marsBot.advanceTrack(4);
    expect(marsBot.player.colonies.getFleetSize()).to.eq(2);
  });

  it('serializes and restores the fleet cube key', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    marsBot.tradeFleetCubeKey = '2:9';

    const state = marsBot.serialize();
    expect(state.tradeFleetCubeKey).to.eq('2:9');

    marsBot.tradeFleetCubeKey = '4:9';
    marsBot.restoreState(state);
    expect(marsBot.tradeFleetCubeKey).to.eq('2:9');
  });

  it('does NOT unlock 2nd trade fleet without coloniesExtension', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: false}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    const energyTrackIdx = marsBot.marsBotBoard.tagToTrack[Tag.POWER]!;
    while (marsBot.marsBotBoard.tracks[energyTrackIdx].position < 9) {
      marsBot.turnResolver.advanceTrack(energyTrackIdx);
    }
    expect(marsBot.player.colonies.getFleetSize()).to.eq(1);
  });

  it('serializes and restores the 2nd trade fleet', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    marsBot.player.colonies.increaseFleetSize();

    const state = marsBot.serialize();
    expect(state.hasSecondTradeFleet).to.be.true;

    marsBot.player.colonies.setFleetSize(1); // Reset
    marsBot.restoreState(state);
    expect(marsBot.player.colonies.getFleetSize()).to.eq(2);
  });

  it('does not serialize hasSecondTradeFleet with 1 trade fleet', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    const state = marsBot.serialize();
    expect(state.hasSecondTradeFleet).to.be.undefined;
  });

  it('serializes trade fleet cube in trackCubePositions even without a corp', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBotFromGame(game);
    const state = marsBot.serialize();
    expect(state.trackCubePositions).to.not.be.undefined;
    const hasWhiteCubeAt9 = state.trackCubePositions!.some((cube) => cube.position === 9 && cube.cubeType === 'white');
    expect(hasWhiteCubeAt9).to.be.true;
  });
});
