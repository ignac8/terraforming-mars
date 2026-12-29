import {expect} from 'chai';
import {MoveAnalysis} from '@/common/bot/MoveAnalysis';
import {MoveGrade, MoveGrader} from '@/common/bot/MoveGrader';

/** `ahead` and `points` are what the first move has more than the second one. */
function analysis(verdict: MoveAnalysis['verdict'], played: 0 | 1, ahead: number, error = 1, points = 0): MoveAnalysis {
  return {verdict, played, thought: {
    ended: 'sure', games: 800, tried: 9,
    moves: [{kind: 'heat', odds: [50, 70 + points, 1.5, 400, 0, 0]}, {kind: 'pass', odds: [45, 70, 1.6, 400, ahead, error]}],
  }};
}

describe('MoveGrader', () => {
  for (const run of [
    {what: 'the same move', analysis: analysis('same', 0, 20), players: 2, expected: 'best'},
    {what: 'a move that is about equal', analysis: analysis('equal', 1, 2), players: 2, expected: 'good'},
    {what: 'a move that is about equal but came out worse by far', analysis: analysis('equal', 1, 30, 20), players: 2, expected: 'good'},
    {what: 'a move that is clearly better than the bot\'s', analysis: analysis('equal', 0, 3, 1), players: 2, expected: 'beats'},
    {what: 'a move that could be better than the bot\'s by luck', analysis: analysis('equal', 0, 2.9, 1), players: 2, expected: 'good'},
    {what: 'a move that is hardly better than the bot\'s', analysis: analysis('equal', 0, 0.9, 0.1), players: 2, expected: 'good'},
    {what: 'a move that the bot found worse when it measured again', analysis: analysis('equal', 0, -3, 0.5), players: 2, expected: 'good'},
    {what: 'a clearly worse move', analysis: analysis('better', 1, 4.9), players: 2, expected: 'inaccuracy'},
    {what: 'a mistake of 5 points of chance', analysis: analysis('better', 1, 5), players: 2, expected: 'mistake'},
    {what: 'a mistake short of a blunder', analysis: analysis('better', 1, 9.9), players: 2, expected: 'mistake'},
    {what: 'a blunder of 10 points of chance', analysis: analysis('better', 1, 10), players: 2, expected: 'blunder'},
    {what: 'with 3 players, the points count: an inaccuracy', analysis: analysis('better', 1, 20, 1, 2.9), players: 3, expected: 'inaccuracy'},
    {what: 'with 3 players, a mistake of 3 points', analysis: analysis('better', 1, 4, 1, 3), players: 3, expected: 'mistake'},
    {what: 'with 5 players, a blunder of 6 points', analysis: analysis('better', 1, 4, 1, 6), players: 5, expected: 'blunder'},
    {what: 'with 3 players, a clearly worse move that leaves more points', analysis: analysis('better', 1, 20, 1, -8), players: 3, expected: 'inaccuracy'},
  ] as const) {
    it('marks ' + run.what, () => {
      expect(MoveGrader.grade(run.analysis, run.players)).eq(run.expected);
    });
  }

  for (const run of [
    {what: 'the move of the bot', analysis: analysis('same', 0, 4, 1, 2), expected: {chance: 0, points: 0}},
    {what: 'a better move than the bot\'s', analysis: analysis('equal', 0, 4, 1, 2.2), expected: {chance: 4, points: 2.2}},
    {what: 'a worse move than the bot\'s', analysis: analysis('better', 1, 4, 1, 2.2), expected: {chance: -4, points: -2.2}},
  ]) {
    it('values ' + run.what + ' against that of the bot', () => {
      expect(MoveGrader.value(run.analysis)).deep.eq(run.expected);
    });
  }

  it('gives a move with several answers the worst minus, and a plus only without one', () => {
    const overall = (...grades: Array<MoveGrade>) => MoveGrader.overall(grades);
    expect([
      overall('beats', 'inaccuracy', 'blunder', 'mistake'),
      overall('best', 'inaccuracy', 'beats'),
      overall('good', 'beats', 'best'),
      overall('best', 'good'),
      overall('best', 'best'),
      overall(),
    ]).deep.eq(['blunder', 'inaccuracy', 'beats', 'good', 'best', undefined]);
  });
});
