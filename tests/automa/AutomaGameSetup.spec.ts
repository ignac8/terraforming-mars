import {expect} from 'chai';
import {testGame} from '../TestGame';
import {addCity} from '../TestingUtils';
import {setTrack} from './FakeMarsBot';
import {Tag} from '@/common/cards/Tag';
import {ColonyName} from '@/common/colonies/ColonyName';
import {AutomaGameSetup} from '@/server/automa/AutomaGameSetup';
import {Pioneer} from '@/server/milestones/arabiaTerra/Pioneer';
import {Constructor} from '@/server/awards/modular/Constructor';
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
import {Energizer} from '@/server/milestones/Energizer';

describe('AutomaGameSetup', () => {
  it('plays a one player automa game against MarsBot instead of the solo rules', () => {
    const [game, human] = testGame(1, {automa: {enabled: true}});

    const botPlayer = game.marsBotPlayer!;
    expect(game.players).deep.eq([human]);
    expect(game.playersPlusMarsBot).deep.eq([human, botPlayer]);
    expect(botPlayer.game).eq(game);
    expect(game.gameMode).eq('automa');
    const tiledSpaces = game.board.spaces.filter((space) => space.tile !== undefined);
    expect(tiledSpaces).is.empty;
  });

  it("adds the Venus track after the map's tracks with Venus Next", () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {venus: true}});

    const expected = [...THARSIS_MARSBOT_BOARD, VENUS_MARSBOT_TRACK];
    expect(game.marsBot!.marsBotBoard.definitions).deep.eq(expected);
  });

  it('leaves Mons Insurance out of the corporations, even when picked by hand', () => {
    const [game, human] = testGame(1, {
      automa: {enabled: true},
      customCorporationsList: [CardName.MONS_INSURANCE, CardName.CREDICOR, CardName.ECOLINE],
    });

    const corporations = [...game.corporationDeck.drawPile, ...human.dealtCorporationCards].map(toName);
    expect(corporations).to.have.members([CardName.CREDICOR, CardName.ECOLINE]);
  });

  it('keeps what MarsBot owns when the game is loaded', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {turmoil: true}});
    const botPlayer = game.marsBotPlayer!;
    const city = addCity(botPlayer);
    // Enough to outnumber the neutral delegates, so MarsBot leads Greens.
    for (let i = 0; i < 3; i++) {
      Turmoil.getTurmoil(game).sendDelegateToParty(botPlayer, PartyName.GREENS, game);
    }
    Turmoil.getTurmoil(game).chairman = botPlayer;
    game.claimedMilestones.push({milestone: game.milestones[0], player: botPlayer});
    game.fundedAwards.push({award: game.awards[0], player: botPlayer});
    const greens = Turmoil.getTurmoil(game).getPartyByName(PartyName.GREENS);
    expect(greens.delegates.get(botPlayer)).eq(3);
    expect(greens.partyLeader).eq(botPlayer);

    const loaded = Game.deserialize(game.serialize());

    const loadedBot = loaded.marsBotPlayer!;
    expect(loaded.board.getSpaceOrThrow(city.id).player).eq(loadedBot);
    const turmoil = Turmoil.getTurmoil(loaded);
    expect(turmoil.getPartyByName(PartyName.GREENS).delegates.get(loadedBot)).eq(3);
    expect(turmoil.getPartyByName(PartyName.GREENS).partyLeader).eq(loadedBot);
    expect(turmoil.chairman).eq(loadedBot);
    expect(turmoil.delegateReserve.get(loadedBot)).eq(DELEGATES_PER_PLAYER - 3);
    expect(loaded.claimedMilestones[0].player).eq(loadedBot);
    expect(loaded.fundedAwards[0].player).eq(loadedBot);
  });

  for (const run of [
    {modularMA: false, expected: HELLAS_MARSBOT_BOARD},
    {modularMA: true, expected: THARSIS_MARSBOT_BOARD},
  ] as const) {
    it('gives MarsBot the board of the map, or Tharsis with the Milestones & Awards expansion, modularMA: ' + run.modularMA, () => {
      const [game] = testGame(1, {automa: {enabled: true}, boardName: BoardName.HELLAS, modularMA: run.modularMA});

      expect(game.marsBot!.marsBotBoard.definitions).eq(run.expected);
    });
  }

  it('sets up Colonies as for two players, with every tile active and no solo penalty', () => {
    const customColoniesList = [ColonyName.TITAN, ColonyName.ENCELADUS, ColonyName.MIRANDA, ColonyName.LUNA, ColonyName.CERES];
    const [game, human] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, customColoniesList});

    expect(game.colonies).has.length(5);
    expect(game.colonies.every((colony) => colony.isActive)).is.true;
    expect(human.production.megacredits).eq(0);
    expect(game.deferredActions).has.length(0);
  });

  for (const run of [
    {goal: 'Pioneer', boardName: BoardName.THARSIS, colonies: true, expected: ['1:7', '1:10', '4:8']},
    {goal: 'Constructor', boardName: BoardName.THARSIS, colonies: true, expected: ['1:7', '1:10', '4:8']},
    {goal: 'Pioneer', boardName: BoardName.UTOPIA_PLANITIA, colonies: true, expected: []},
    {goal: undefined, boardName: BoardName.THARSIS, colonies: true, expected: []},
    {goal: 'Constructor', boardName: BoardName.THARSIS, colonies: false, expected: []},
  ] as const) {
    it('places the colony cubes of the modular Pioneer and Constructor, ' + JSON.stringify(run), () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: run.colonies}, boardName: run.boardName});
      game.milestones = run.goal === 'Pioneer' ? [new Pioneer()] : [];
      game.awards = run.goal === 'Constructor' ? [new Constructor()] : [];

      const marsBot = AutomaGameSetup.setup(game, game.marsBotPlayer!);

      expect(Array.from(marsBot.colonyCubePositions)).deep.eq(run.expected);
    });
  }

  it('keeps the colony cubes not reached yet when the game is loaded', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}});
    const marsBot = game.marsBot!;
    marsBot.colonyCubePositions = new Set(['1:7', '1:10']);
    setTrack(marsBot, Tag.SPACE, 6);
    marsBot.advanceTrack(1);
    expect(Array.from(marsBot.colonyCubePositions)).deep.eq(['1:10']);

    const loaded = Game.deserialize(game.serialize());

    expect(Array.from(loaded.marsBot!.colonyCubePositions)).deep.eq(['1:10']);
  });

  for (const run of [
    {name: 'Mayor', expansions: {}, expected: true},
    {name: 'Trader', expansions: {}, expected: false},
    {name: 'Trader', expansions: {venus: true}, expected: true},
    {name: 'Planetologist', expansions: {}, expected: false},
    {name: 'Lobbyist', expansions: {}, expected: false},
    {name: 'Lobbyist', expansions: {turmoil: true}, expected: true},
    {name: 'Minimalist', expansions: {}, expected: false},
    {name: 'Hoverlord', expansions: {venus: true}, expected: true},
  ] as const) {
    it('supportsMilestone ' + JSON.stringify(run), () => {
      const [game] = testGame(1, {expansions: run.expansions});
      expect(AutomaGameSetup.supportsMilestone(run.name, game.gameOptions)).eq(run.expected);
    });
  }

  for (const run of [
    {name: 'Banker', expansions: {}, expected: true},
    {name: 'Venuphile', expansions: {}, expected: false},
    {name: 'Venuphile', expansions: {venus: true}, expected: true},
    {name: 'Entrepreneur', expansions: {}, expected: false},
  ] as const) {
    it('supportsAward ' + JSON.stringify(run), () => {
      const [game] = testGame(1, {expansions: run.expansions});
      expect(AutomaGameSetup.supportsAward(run.name, game.gameOptions)).eq(run.expected);
    });
  }

  it("swaps a milestone MarsBot can't play, in its place in the map's set", () => {
    const [game] = testGame(1, {automa: {enabled: true}, boardName: BoardName.UTOPIA_PLANITIA});

    const names = game.milestones.map((milestone) => milestone.name);
    expect(names).deep.eq(['Land Specialist', 'Pioneer', names[2], 'Smith', 'Researcher']);
    expect(names[2]).not.eq('Trader');
    expect(AutomaGameSetup.supportsMilestone(names[2], game.gameOptions)).is.true;
  });

  for (const run of [
    {position: 5, expected: false},
    {position: 6, expected: true},
  ] as const) {
    it('lets MarsBot claim Energizer from space 6 of its energy track ' + JSON.stringify(run), () => {
      const [game] = testGame(1, {automa: {enabled: true}, boardName: BoardName.HELLAS});
      setTrack(game.marsBot!, Tag.POWER, run.position);

      expect(game.marsBot!.canClaimMilestone(new Energizer())).eq(run.expected);
    });
  }

  it('loads a save without the state of MarsBot without a MarsBot', () => {
    const [game] = testGame(2, {automa: {enabled: true}});

    const loaded = Game.deserialize(game.serialize());

    expect(loaded.marsBotPlayer).is.undefined;
    expect(loaded.playersPlusMarsBot).deep.eq(loaded.players);
  });
});
