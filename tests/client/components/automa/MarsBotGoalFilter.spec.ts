import {expect} from 'chai';
import {MarsBotGoalFilter} from '@/client/components/automa/MarsBotGoalFilter';

describe('MarsBotGoalFilter', () => {
  for (const run of [
    {name: 'Mayor', game: {venus: false, turmoil: false, amazonisPlanitia: false}, expected: true},
    {name: 'Banker', game: {venus: false, turmoil: false, amazonisPlanitia: false}, expected: true},
    {name: 'Networker', game: {venus: false, turmoil: false, amazonisPlanitia: false}, expected: false},
    {name: 'Venuphile', game: {venus: false, turmoil: false, amazonisPlanitia: false}, expected: false},
    {name: 'Venuphile', game: {venus: true, turmoil: false, amazonisPlanitia: false}, expected: true},
    {name: 'Lobbyist', game: {venus: false, turmoil: false, amazonisPlanitia: false}, expected: false},
    {name: 'Lobbyist', game: {venus: false, turmoil: true, amazonisPlanitia: false}, expected: true},
  ] as const) {
    it('canPlay ' + JSON.stringify(run), () => {
      expect(MarsBotGoalFilter.canPlay(run.name, run.game)).eq(run.expected);
    });
  }
});
