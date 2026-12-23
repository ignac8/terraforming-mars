import {expect} from 'chai';
import {testGame} from '../../TestGame';
import {Election} from '@/server/turmoil/globalEvents/Election';
import {Revolution} from '@/server/turmoil/globalEvents/Revolution';

describe('MarsBotTurmoil', () => {
  it('starts MarsBot on 10 TR', () => {
    const [game] = testGame(1, {automa: true, expansions: {turmoil: true}});

    expect(game.marsBotPlayer!.terraformRating).eq(10);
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
