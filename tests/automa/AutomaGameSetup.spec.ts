import {expect} from 'chai';
import {testGame} from '../TestGame';
import {addCity} from '../TestingUtils';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {toName} from '@/common/utils/utils';
import {Game} from '@/server/Game';
import {HELLAS_MARSBOT_BOARD} from '@/server/automa/boards/HellasMarsBot';
import {THARSIS_MARSBOT_BOARD} from '@/server/automa/boards/TharsisMarsBot';
import {VENUS_MARSBOT_TRACK} from '@/server/automa/boards/VenusMarsBot';
import {Turmoil} from '@/server/turmoil/Turmoil';
import {PartyName} from '@/common/turmoil/PartyName';
import {DELEGATES_PER_PLAYER} from '@/common/constants';

describe('AutomaGameSetup', () => {
  it('plays a one player automa game against MarsBot instead of the solo rules', () => {
    const [game, human] = testGame(1, {automa: true});

    const botPlayer = game.marsBotPlayer!;
    expect(game.players).deep.eq([human]);
    expect(game.playersPlusMarsBot).deep.eq([human, botPlayer]);
    expect(botPlayer.game).eq(game);
    expect(game.isSoloMode()).is.false;
    const tiledSpaces = game.board.spaces.filter((space) => space.tile !== undefined);
    expect(tiledSpaces).is.empty;
  });

  for (const run of [
    {modularMA: false, expected: HELLAS_MARSBOT_BOARD},
    {modularMA: true, expected: THARSIS_MARSBOT_BOARD},
  ] as const) {
    it('gives MarsBot the board of the map, or Tharsis with the Milestones & Awards expansion, modularMA: ' + run.modularMA, () => {
      const [game] = testGame(1, {automa: true, boardName: BoardName.HELLAS, modularMA: run.modularMA});

      expect(game.automaHooks!.marsBot.marsBotBoard.definitions).eq(run.expected);
    });
  }

  it("adds the Venus track after the map's tracks with Venus Next", () => {
    const [game] = testGame(1, {automa: true, expansions: {venus: true}});

    const expected = [...THARSIS_MARSBOT_BOARD, VENUS_MARSBOT_TRACK];
    expect(game.automaHooks!.marsBot.marsBotBoard.definitions).deep.eq(expected);
  });

  it('leaves Mons Insurance out of the corporations, even when picked by hand', () => {
    const [game, human] = testGame(1, {
      automa: true,
      customCorporationsList: [CardName.MONS_INSURANCE, CardName.CREDICOR, CardName.ECOLINE],
    });

    const corporations = [...game.corporationDeck.drawPile, ...human.dealtCorporationCards].map(toName);
    expect(corporations).to.have.members([CardName.CREDICOR, CardName.ECOLINE]);
  });

  it('leaves Recession out of the preludes, even when picked by hand', () => {
    const [game, human] = testGame(1, {
      automa: true,
      customPreludes: [CardName.RECESSION, CardName.ALLIED_BANK, CardName.SUPPLIER],
    });

    const preludes = [...game.preludeDeck.drawPile, ...human.dealtPreludeCards].map(toName);
    expect(preludes).to.have.members([CardName.ALLIED_BANK, CardName.SUPPLIER]);
  });

  it('keeps what MarsBot owns when the game is loaded', () => {
    const [game] = testGame(1, {automa: true, expansions: {turmoil: true}});
    const botPlayer = game.marsBotPlayer!;
    const city = addCity(botPlayer);
    Turmoil.getTurmoil(game).sendDelegateToParty(botPlayer, PartyName.GREENS, game);
    game.claimedMilestones.push({milestone: game.milestones[0], player: botPlayer});
    game.fundedAwards.push({award: game.awards[0], player: botPlayer});

    const loaded = Game.deserialize(game.serialize());

    const loadedBot = loaded.marsBotPlayer!;
    expect(loaded.board.getSpaceOrThrow(city.id).player).eq(loadedBot);
    const turmoil = Turmoil.getTurmoil(loaded);
    expect(turmoil.getPartyByName(PartyName.GREENS).delegates.get(loadedBot)).eq(1);
    expect(turmoil.delegateReserve.get(loadedBot)).eq(DELEGATES_PER_PLAYER - 1);
    expect(loaded.claimedMilestones[0].player).eq(loadedBot);
    expect(loaded.fundedAwards[0].player).eq(loadedBot);
  });
});
