import {expect} from 'chai';
import {BonusCardName} from '@/common/automa/BonusCardName';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {IGame} from '@/server/IGame';
import {MarsBot} from '@/server/automa/MarsBot';
import {THARSIS_MARSBOT_BOARD} from '@/server/automa/boards/TharsisMarsBot';
import {VENUS_MARSBOT_TRACK} from '@/server/automa/boards/VenusMarsBot';
import {MarsBotCorps} from '@/server/automa/corps/MarsBotCorps';
import {MorningStarIncMarsBot} from '@/server/automa/corps/venusNext/MorningStarIncMarsBot';
import {testGame} from '../../../TestGame';
import {recordingMarsBot, trackCubes} from '../RecordingMarsBot';
import {Difficulty} from '@/common/automa/AutomaTypes';

function createVenusAutomaGame(): {game: IGame, marsBot: MarsBot} {
  const [game] = testGame(1, {
    automa: {enabled: true, difficulty: Difficulty.NORMAL},
    expansions: {venus: true},
    boardName: BoardName.THARSIS,
  });
  return {game, marsBot: game.marsBot!};
}

describe('MorningStarIncMarsBot', () => {
  // With Venus Next the bonus deck's Lobbyists is B15. Its silver resource cubes sit on the Venus track (rulebook B p.3)
  it('swaps Lobbyists for Venusian Lobby, and its silver resource cubes pay 5 M€', () => {
    const {marsBot, calls} = recordingMarsBot();

    new MorningStarIncMarsBot().setup(marsBot);
    new MorningStarIncMarsBot().onTrackCubeTrigger(marsBot, 7, 5, 'credit');

    const expectedCalls = [
      'removeBonusCard(Lobbyists)',
      'removeBonusCard(Lobbyists (Venus))',
      'addBonusCardToBonusDeck(Venusian Lobby)',
      'gainMc(5)',
    ];
    expect(calls).deep.eq(expectedCalls);
    const expectedCubes = [5, 6, 7, 8, 9, 11, 12].map((position) => `venus credit ${position}`);
    expect(trackCubes(new MorningStarIncMarsBot(), [...THARSIS_MARSBOT_BOARD, VENUS_MARSBOT_TRACK])).deep.eq(expectedCubes);
  });

  for (const position of [5, 6, 7, 8, 9, 11, 12]) {
    it('places credit cubes on the Venus track: ' + JSON.stringify({position}), () => {
      const {marsBot} = createVenusAutomaGame();
      marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.MORNING_STAR_INC)!);
      expect(marsBot.trackCubePositions.get(`7:${position}`)?.cubeType, `Venus ${position}`).to.eq('credit');
    });
  }

  it('places no credit cube on Venus #10', () => {
    const {marsBot} = createVenusAutomaGame();
    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.MORNING_STAR_INC)!);
    expect(marsBot.trackCubePositions.get('7:10')).to.be.undefined;
  });

  it('pays 5 M€, a silver resource cube, when the Venus track reaches a credit cube', () => {
    const {marsBot} = createVenusAutomaGame();
    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.MORNING_STAR_INC)!);
    marsBot.marsBotBoard.tracks[7].position = 4;
    const mc = marsBot.megacredits;

    marsBot.advanceTrack(7);

    expect(marsBot.megacredits).to.eq(mc + 5);
  });

  it('removes the Venus Next Lobbyists from the bonus deck', () => {
    const {marsBot} = createVenusAutomaGame();
    const deck = marsBot['bonusDeck'];
    const cards = () => [...deck.drawPile, ...deck.discardPile, ...marsBot.actionDeck.cards];
    const names = () => cards().map((card) => card.name);
    expect(names()).to.include(BonusCardName.LOBBYISTS_VENUS);
    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.MORNING_STAR_INC)!);
    expect(names()).to.not.include(BonusCardName.LOBBYISTS_VENUS);
    expect(names()).to.include(BonusCardName.VENUSIAN_LOBBY);
  });
});
