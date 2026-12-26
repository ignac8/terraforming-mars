import {expect} from 'chai';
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
    {changes: '', plan: 'plan work=22000 ideas=6 deals=12 drop=2.5 trust=1.5', ms: 1000, errors: 0},
    {changes: 'work=60000 trust=2, ms=3000', plan: 'plan work=60000 ideas=6 deals=12 drop=2.5 trust=2', ms: 3000, errors: 0},
    {changes: 'work=0', plan: 'plan work=0 ideas=6 deals=12 drop=2.5 trust=1.5', ms: 0, errors: 0},
    {changes: 'work=a lot ideas= luck=7 drop=-1', plan: 'plan work=22000 ideas=6 deals=12 drop=2.5 trust=1.5', ms: 1000, errors: 5},
  ]) {
    it('reads the settings ' + JSON.stringify(run.changes), () => {
      const {plan, ms} = new Thinking(run.changes);
      expect({plan, ms, errors}).deep.eq({plan: run.plan, ms: run.ms, errors: run.errors});
    });
  }
});
