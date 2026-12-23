import {expect} from 'chai';
import {testGame} from '../../TestGame';
import {runAllActions} from '../../TestingUtils';
import {PartyName} from '@/common/turmoil/PartyName';
import {Game} from '@/server/Game';
import {Turmoil} from '@/server/turmoil/Turmoil';
import {Election} from '@/server/turmoil/globalEvents/Election';
import {Revolution} from '@/server/turmoil/globalEvents/Revolution';

describe('MarsBotTurmoil', () => {
  it('starts MarsBot on 10 TR', () => {
    const [game] = testGame(1, {automa: true, expansions: {turmoil: true}});

    expect(game.marsBotPlayer!.terraformRating).eq(10);
  });

  it('keeps MarsBot delegates, party leader and chair through a reload and the Turmoil phase', () => {
    const [game] = testGame(1, {automa: true, expansions: {turmoil: true}});
    const turmoil = Turmoil.getTurmoil(game);
    // Enough to outnumber the neutral delegates: Scientists becomes dominant and Reds keeps a leader.
    for (let i = 0; i < 4; i++) {
      turmoil.sendDelegateToParty(game.marsBotPlayer!, PartyName.SCIENTISTS, game);
    }
    for (let i = 0; i < 3; i++) {
      turmoil.sendDelegateToParty(game.marsBotPlayer!, PartyName.REDS, game);
    }

    const loaded = Game.deserialize(game.serialize());
    const loadedTurmoil = Turmoil.getTurmoil(loaded);
    loadedTurmoil.runTurmoilPhase(loaded);
    runAllActions(loaded);
    const reloaded = Game.deserialize(loaded.serialize());

    const botPlayer = reloaded.marsBotPlayer!;
    const reloadedTurmoil = Turmoil.getTurmoil(reloaded);
    const reds = reloadedTurmoil.getPartyByName(PartyName.REDS);
    expect(reloadedTurmoil.chairman).eq(botPlayer);
    expect(reds.partyLeader).eq(botPlayer);
    expect(reds.delegates.get(botPlayer)).eq(3);
    // Three of the Scientists delegates return, and the leader takes the chair.
    expect(reloadedTurmoil.delegateReserve.get(botPlayer)).eq(3);
    expect(botPlayer.terraformRating).eq(11);
  });

  for (const run of [
    {Event: Election, tags: {building: 10}, expected: 2},
    {Event: Revolution, tags: {earth: 4}, expected: -2},
  ] as const) {
    it('resolves ' + run.Event.name + ' by the solo rules', () => {
      const [game, player] = testGame(1, {automa: true, expansions: {turmoil: true}});
      player.tagsForTest = run.tags;

      const before = player.terraformRating;

      new run.Event().bespokeResolve(game);

      expect(player.terraformRating - before).eq(run.expected);
    });
  }
});
