import {expect} from 'chai';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import prometheus from '@prometheus-io/client';
import {BotRules} from '@/server/bot/BotRules';

describe('BotRules', () => {
  const folder = mkdtempSync(join(tmpdir(), 'rules-'));
  const {error, warn} = console;
  let logged: Array<string>;

  beforeEach(() => {
    logged = [];
    console.error = console.warn = (...args) => logged.push(args.join(' '));
  });
  afterEach(() => {
    Object.assign(console, {error, warn});
    BotRules.INSTANCE.resetForTesting();
  });
  after(() => rmSync(folder, {recursive: true}));

  for (const run of [
    {file: '{"differences": []}', expected: {haveChanged: false, metric: 0, log: ''}},
    {file: '{"differences": ["Pets: now costs 9", "game 2: too much"]}', expected: {haveChanged: true, metric: 2, log: 'Pets: now costs 9'}},
    {file: '{}', expected: {haveChanged: false, metric: -1, log: 'nobody knows'}},
    {file: 'nonsense', expected: {haveChanged: false, metric: -1, log: 'nobody knows'}},
    {file: undefined, expected: {haveChanged: false, metric: -1, log: 'nobody knows'}},
  ] as const) {
    it('reads what the build has found ' + JSON.stringify(run), async () => {
      const file = join(folder, 'rules.json');
      rmSync(file, {force: true});
      if (run.file !== undefined) {
        writeFileSync(file, run.file);
      }
      BotRules.INSTANCE.read(file);
      expect(BotRules.INSTANCE.haveChanged).eq(run.expected.haveChanged);
      expect((await prometheus.register.getSingleMetric('bot_rules_differences')?.get())?.values[0].value).eq(run.expected.metric);
      expect(logged.join('\n')).contains(run.expected.log);
    });
  }
});
