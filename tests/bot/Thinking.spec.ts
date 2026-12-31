import {expect} from 'chai';
import {HARDEST_BOT_LEVEL} from '@/common/bot/BotLevel';
import {Thinking} from '@/server/bot/Thinking';

describe('Thinking', () => {
  const error = console.error;
  let errors = 0;

  beforeEach(() => {
    errors = 0;
    console.error = () => errors++;
  });

  afterEach(() => {
    console.error = error;
  });

  for (const run of [
    {changes: 'threads=1', expected: 1},
    {changes: 'threads=0', expected: 1},
    {changes: 'threads=4.5', expected: 4},
  ]) {
    it('reads how many threads there are ' + JSON.stringify(run), () => {
      expect(new Thinking(run.changes).threads).eq(run.expected);
    });
  }

  for (const run of [
    {changes: '', plan: 'plan work=1000000 ideas=12 deals=12 drop=3.5 little=0.003 trust=1 pairs=1 order=1 wish=1 finish=1 maps=1', ms: 8000, errors: 0},
    {changes: 'work=60000 trust=2, ms=3000', plan: 'plan work=60000 ideas=12 deals=12 drop=3.5 little=0.003 trust=2 pairs=1 order=1 wish=1 finish=1 maps=1', ms: 3000, errors: 0},
    {changes: 'work=0', plan: 'plan work=0 ideas=12 deals=12 drop=3.5 little=0.003 trust=1 pairs=1 order=1 wish=1 finish=1 maps=1', ms: 0, errors: 0},
    {changes: 'work=a lot ideas= luck=7 drop=-1', plan: 'plan work=1000000 ideas=12 deals=12 drop=3.5 little=0.003 trust=1 pairs=1 order=1 wish=1 finish=1 maps=1', ms: 8000, errors: 5},
    {changes: 'work=1e999 ms=Infinity trust=NaN toString=1 ideas', plan: 'plan work=1000000 ideas=12 deals=12 drop=3.5 little=0.003 trust=1 pairs=1 order=1 wish=1 finish=1 maps=1', ms: 8000, errors: 5},
    {changes: 'ms=60000 work=2e8', plan: 'plan work=1000000 ideas=12 deals=12 drop=3.5 little=0.003 trust=1 pairs=1 order=1 wish=1 finish=1 maps=1', ms: 60_000, errors: 1},
  ]) {
    it('reads the settings ' + JSON.stringify(run.changes), () => {
      const {plan, ms} = new Thinking(run.changes).at(2);
      expect({plan, ms, errors}).deep.eq({plan: run.plan, ms: run.ms, errors: run.errors});
    });
  }

  for (const run of [
    {changes: 'work=60000', level: HARDEST_BOT_LEVEL, expected: {plan: 'plan work=60000 ideas=12 deals=12 drop=3.5 little=0.003 trust=1 pairs=1 order=1 wish=1 finish=1 maps=1', ms: 8000}},
    // More than there are, such as in a game from a version with more levels
    {changes: '', level: 100, expected: {plan: 'plan work=1000000 ideas=12 deals=12 drop=3.5 little=0.003 trust=1 pairs=1 order=1 wish=1 finish=1 maps=1', ms: 8000}},
    {changes: '', level: 5, expected: {plan: 'plan work=16000 ideas=4 deals=6 drop=3.5 little=0.003 trust=1 pairs=1 order=1 wish=1 finish=1 maps=1', ms: 8000}},
    {changes: 'work=500', level: 5, expected: {plan: 'plan work=500 ideas=4 deals=6 drop=3.5 little=0.003 trust=1 pairs=1 order=1 wish=1 finish=1 maps=1', ms: 8000}},
    {changes: '', level: 1, expected: {plan: 'plan work=0 ideas=12 deals=12 drop=3.5 little=0.003 trust=1 pairs=1 order=1 wish=1 finish=1 maps=1 misjudge=78 person=7', ms: 0}},
  ]) {
    it('thinks as the level does ' + JSON.stringify(run), () => {
      expect(new Thinking(run.changes).at(2, run.level, 7)).deep.eq(run.expected);
    });
  }

  for (const run of [
    {players: 2, expected: 'pairs=1 order=1 wish=1 finish=1 maps=1'},
    {players: 3, expected: 'pairs=1 order=1 wish=1 finish=2 growFed=0.7 growWhole=1 maps=1'},
    {players: 4, expected: 'pairs=1 order=1 wish=1 finish=2 growFed=0.7 growWhole=1 maps=1'},
    {players: 5, expected: 'pairs=1 order=1 wish=1 finish=2 growFed=0.7 growWhole=1 maps=1'},
  ]) {
    it('has the settings of the bot for this number of players ' + JSON.stringify(run), () => {
      expect(new Thinking('').at(run.players).plan).eq('plan work=1000000 ideas=12 deals=12 drop=3.5 little=0.003 trust=1 ' + run.expected);
    });
  }
});
