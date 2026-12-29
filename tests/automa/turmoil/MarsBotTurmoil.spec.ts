import {expect} from 'chai';
import {testGame} from '../../TestGame';
import {runAllActions} from '../../TestingUtils';
import {DELEGATES_PER_PLAYER} from '@/common/constants';
import {PartyName} from '@/common/turmoil/PartyName';
import {sum, toName} from '@/common/utils/utils';
import {Turmoil} from '@/server/turmoil/Turmoil';
import {getTurmoilModel} from '@/server/models/TurmoilModel';
import {AutomaGameSetup} from '@/server/automa/AutomaGameSetup';
import {GameOptions} from '@/server/game/GameOptions';
import {MicroMills} from '@/server/cards/base/MicroMills';
import {Tardigrades} from '@/server/cards/base/Tardigrades';
import {Election} from '@/server/turmoil/globalEvents/Election';
import {Revolution} from '@/server/turmoil/globalEvents/Revolution';

describe('MarsBotTurmoil', () => {
  for (const run of [
    {options: {}, expected: {tr: 10, delegates: 0}},
    {options: {turmoilTRReduction: 7}, expected: {tr: 13, delegates: 0}},
    {options: {turmoilSetupDelegates: 2}, expected: {tr: 10, delegates: 2}},
  ] as const) {
    it('sets MarsBot up with ' + JSON.stringify(run), () => {
      const [game] = testGame(1, {automa: {enabled: true, ...run.options}, expansions: {turmoil: true}});
      const botPlayer = game.marsBotPlayer!;
      const turmoil = Turmoil.getTurmoil(game);

      expect(botPlayer.terraformRating).eq(run.expected.tr);
      expect(sum(turmoil.parties.map((party) => party.delegates.get(botPlayer)))).eq(run.expected.delegates);
      expect(turmoil.delegateReserve.get(botPlayer)).eq(DELEGATES_PER_PLAYER - run.expected.delegates);
    });
  }

  it('keeps every MarsBot delegate in the reserve, none in the lobby', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {turmoil: true}});

    const model = getTurmoilModel(game)!;

    expect(model.reserve).deep.include({color: 'bronze', number: 7});
    expect(model.lobby).not.include('bronze');
  });

  it("seeds MarsBot's delegates in the parties the revealed card costs pick", () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {turmoil: true}});
    const botPlayer = game.marsBotPlayer!;
    const options: GameOptions = game.gameOptions;
    options.automa.turmoilSetupDelegates = 2;
    // The last card is revealed first, and a cost of 3 picks the third party, 4 the fourth.
    game.projectDeck.drawPile.push(new Tardigrades(), new MicroMills());

    AutomaGameSetup.setup(game, botPlayer);

    const parties = Turmoil.getTurmoil(game).parties.filter((party) => party.delegates.has(botPlayer));
    expect(parties.map(toName)).deep.eq([PartyName.UNITY, PartyName.GREENS]);
  });

  it('gives MarsBot the chair and 1 TR in the Turmoil phase', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {turmoil: true}});
    const botPlayer = game.marsBotPlayer!;
    const turmoil = Turmoil.getTurmoil(game);
    // Enough to outnumber the neutral delegates, so Scientists becomes dominant.
    for (let i = 0; i < 4; i++) {
      turmoil.sendDelegateToParty(botPlayer, PartyName.SCIENTISTS, game);
    }

    turmoil.runTurmoilPhase(game);
    runAllActions(game);

    expect(turmoil.chairman).eq(botPlayer);
    expect(botPlayer.terraformRating).eq(11);
    // The leader takes the chair and the other 3 delegates return.
    expect(turmoil.delegateReserve.get(botPlayer)).eq(6);
  });

  for (const run of [
    {Event: Election, tags: {building: 10}, expected: 2},
    {Event: Revolution, tags: {earth: 4}, expected: -2},
  ] as const) {
    it('resolves ' + run.Event.name + ' by the solo rules', () => {
      const [game, player] = testGame(1, {automa: {enabled: true}, expansions: {turmoil: true}});
      player.tagsForTest = run.tags;

      const before = player.terraformRating;

      new run.Event().bespokeResolve(game);

      expect(player.terraformRating - before).eq(run.expected);
    });
  }
});
