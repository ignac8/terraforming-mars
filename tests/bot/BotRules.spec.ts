import {expect} from 'chai';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import prometheus from '@prometheus-io/client';
import {BotRules} from '@/server/bot/BotRules';

describe('BotRules', () => {
  const folder = mkdtempSync(join(tmpdir(), 'rules-'));
  const {error, warn, log} = console;
  let logged: Array<string>;

  beforeEach(() => {
    logged = [];
    console.error = console.warn = console.log = (...args) => logged.push(args.join(' '));
  });
  afterEach(() => {
    Object.assign(console, {error, warn, log});
    BotRules.INSTANCE.resetForTesting();
  });
  after(() => rmSync(folder, {recursive: true}));

  for (const run of [
    {file: {differences: []}, expected: {haveChanged: false, differences: 0, rewritten: 0, log: ''}},
    {file: {differences: [], rewritten: ['Pets: 10 games']}, expected: {haveChanged: false, differences: 0, rewritten: 1, log: 'bot: Pets: 10 games'}},
    {file: {differences: ['Pets: now\ncosts 9', 'game 2']}, expected: {haveChanged: true, differences: 2, rewritten: 0, log: 'RULES OF THIS VERSION and may play badly. See rust/README.md. What differs:\n  Pets: now costs 9\n  game 2'}},
    {file: {differences: [], unplayed: ['Venus Governor: now costs 5']}, expected: {haveChanged: false, differences: 0, rewritten: 0, unplayed: 1, log: 'bot: not played by bots yet: Venus Governor: now costs 5'}},
    {file: {notCompared: 'too slow'}, expected: {haveChanged: false, differences: -1, rewritten: 0, log: 'bot: too slow\nbot: nobody knows'}},
    {file: {notCompared: 'too slow', rewritten: ['Pets: its code']}, expected: {haveChanged: false, differences: -1, rewritten: 1, log: 'bot: Pets: its code\nbot: too slow'}},
    {file: 'nonsense', expected: {haveChanged: false, differences: -1, rewritten: 0, log: 'nobody knows'}},
    {file: undefined, expected: {haveChanged: false, differences: -1, rewritten: 0, log: 'nobody knows'}},
  ] as const) {
    it('reads what the build has found ' + JSON.stringify(run), async () => {
      const file = join(folder, 'rules.json');
      rmSync(file, {force: true});
      if (run.file !== undefined) {
        writeFileSync(file, JSON.stringify(run.file).replace('"nonsense"', 'nonsense'));
      }
      BotRules.INSTANCE.read(file);
      expect(BotRules.INSTANCE.haveChanged).eq(run.expected.haveChanged);
      const metric = async (name: string) => (await prometheus.register.getSingleMetric(name)?.get())?.values[0].value;
      expect(await metric('bot_rules_differences')).eq(run.expected.differences);
      expect(await metric('bot_cards_rewritten')).eq(run.expected.rewritten);
      expect(await metric('bot_rules_unplayed')).eq('unplayed' in run.expected ? run.expected.unplayed : 0);
      expect(logged.join('\n')).contains(run.expected.log);
    });
  }
});
