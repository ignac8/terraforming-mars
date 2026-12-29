import {expect} from 'chai';
import {MoveAnalysis} from '@/common/bot/MoveAnalysis';
import {MoveGrade, MoveGrader} from '@/common/bot/MoveGrader';
import {CardName} from '@/common/cards/CardName';

/** `ahead` is what the first move has more than the second one, in points of percent of the chance to win. */
function analysis(verdict: MoveAnalysis['verdict'], played: 0 | 1, ahead: number, error = 1, games = 400): MoveAnalysis {
  return {verdict, played, thought: {
    ended: 'sure', games: 800, tried: 9,
    moves: [{kind: 'heat', odds: [50, 70, 1.5, 400, 0, 0]}, {kind: 'pass', odds: [45, 70, 1.6, games, ahead, error]}],
  }};
}

describe('MoveGrader', () => {
  // One point of lead is 3.125 points of percent
  for (const run of [
    {what: 'the same move', analysis: analysis('same', 0, 20), expected: 'best'},
    {what: 'a move that is about equal', analysis: analysis('equal', 1, 2), expected: 'good'},
    {what: 'a move that is about equal but came out worse by far', analysis: analysis('equal', 1, 30, 20), expected: 'good'},
    {what: 'a move that is clearly better than the bot\'s', analysis: analysis('equal', 0, 3, 1), expected: 'beats'},
    {what: 'a move that could be better than the bot\'s by luck', analysis: analysis('equal', 0, 2.9, 1), expected: 'good'},
    {what: 'a move that is hardly better than the bot\'s', analysis: analysis('equal', 0, 0.9, 0.1), expected: 'good'},
    {what: 'a move that the bot found worse when it measured again', analysis: analysis('equal', 0, -3, 0.5), expected: 'good'},
    {what: 'a clearly worse move', analysis: analysis('better', 1, 4.6), expected: 'inaccuracy'},
    {what: 'a mistake of 1.5 points', analysis: analysis('better', 1, 4.7), expected: 'mistake'},
    {what: 'a mistake short of a blunder', analysis: analysis('better', 1, 9.3), expected: 'mistake'},
    {what: 'a blunder of 3 points', analysis: analysis('better', 1, 9.4), expected: 'blunder'},
  ] as const) {
    it('marks ' + run.what, () => {
      expect(MoveGrader.grade(run.analysis)).eq(run.expected);
    });
  }

  for (const run of [
    {what: 'the move of the bot', analysis: analysis('same', 0, 6.25), expected: 0},
    {what: 'a better move than the bot\'s', analysis: analysis('equal', 0, 6.25), expected: 2},
    {what: 'a worse move than the bot\'s', analysis: analysis('better', 1, 6.25), expected: -2},
  ]) {
    it('values ' + run.what + ' in points of lead', () => {
      expect(MoveGrader.value(run.analysis)).eq(run.expected);
    });
  }

  for (const run of [
    {games: 8, expected: {verdict: 'equal', grade: 'good', value: 0}},
    {games: 29, expected: {verdict: 'equal', grade: 'good', value: 0}},
    {games: 30, expected: {verdict: 'better', grade: 'blunder', value: -4}},
  ]) {
    it(`reads a worse move that was compared on ${run.games} games`, () => {
      const read = MoveGrader.asRead(analysis('better', 1, 12.5, 1, run.games));
      expect({verdict: read.verdict, grade: MoveGrader.grade(read), value: MoveGrader.value(read)}).deep.eq(run.expected);
    });
  }

  it('gives no plus for a lead from few games', () => {
    expect(MoveGrader.grade(analysis('equal', 0, 12.5, 1, 8))).eq('good');
  });

  for (const run of [
    {what: 'far behind', ahead: 12.5, expected: {grade: 'inaccuracy', value: -1.5}},
    {what: 'hardly behind', ahead: 3.125, expected: {grade: 'inaccuracy', value: -1}},
  ]) {
    it('counts a move that only came in another order as an inaccuracy at most, ' + run.what, () => {
      const later: MoveAnalysis = {...analysis('better', 1, run.ahead, 0.1), later: true};
      expect({grade: MoveGrader.grade(later), value: MoveGrader.value(later)}).deep.eq(run.expected);
    });
  }

  for (const run of [
    {one: {kind: 'play', cards: [CardName.BIRDS], paid: {megacredits: 8}}, other: {kind: 'play', cards: [CardName.BIRDS], paid: {megacredits: 10}}, expected: true},
    {one: {kind: 'play', cards: [CardName.BIRDS]}, other: {kind: 'play', cards: [CardName.PETS]}, expected: false},
    {one: {kind: 'play', cards: [CardName.BIRDS]}, other: {kind: 'action', cards: [CardName.BIRDS]}, expected: false},
    {one: {kind: 'claim', name: 'Mayor'}, other: {kind: 'claim', name: 'Builder'}, expected: false},
    {one: {kind: 'greenery', space: '05'}, other: {kind: 'greenery', space: '09'}, expected: true},
    {one: {kind: 'pass'}, other: {kind: 'pass'}, expected: false},
    {one: {kind: 'draft', cards: [CardName.BIRDS]}, other: {kind: 'draft', cards: [CardName.BIRDS]}, expected: false},
  ] as const) {
    it('tells whether two turns are the same: ' + JSON.stringify(run), () => {
      expect(MoveGrader.isSameTurn(run.one, run.other)).eq(run.expected);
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
