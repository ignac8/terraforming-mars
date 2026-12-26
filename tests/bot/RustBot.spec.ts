import {expect} from 'chai';
import {RustBot} from '@/server/bot/RustBot';
import {writeBrokenBots} from './brokenBots';

const QUESTION = {text: 'pass or what?', ms: 0, seed: 1};

describe('RustBot', () => {
  const {files, remove} = writeBrokenBots();
  let bot: RustBot;

  afterEach(() => bot.stop());
  after(remove);

  it('answers questions one after the other', async () => {
    bot = new RustBot(files.echo);
    const answers = ['pass', 'heat', 'sell'].map((text) => bot.answer({...QUESTION, text}));
    expect(await Promise.all(answers)).deep.eq(['pass', 'heat', 'sell']);
  });

  for (const run of [
    {file: 'error', graceMs: 5000, expected: 'pass'},
    {file: 'crash', graceMs: 5000, expected: 'unreachable: pass'},
    {file: 'endless', graceMs: 50, expected: 'the bot is stuck'},
    {file: 'nonsense', graceMs: 5000, expected: 'expected magic word'},
    {file: 'missing', graceMs: 5000, expected: 'no such file'},
  ] as const) {
    it('tells what went wrong, for every question that waits ' + JSON.stringify(run), async () => {
      bot = new RustBot(files[run.file], run.graceMs);
      const failed = [QUESTION, QUESTION].map((question) => bot.answer(question).catch((e) => e.message));
      const [first, second] = await Promise.all(failed);
      expect(first).contains(run.expected);
      expect(second).contains(run.expected);
    });
  }

  it('tells why the real bot has no answer, and answers the next question', async () => {
    bot = new RustBot();
    expect(await bot.answer(QUESTION).catch((e) => e.message)).eq('no question');
    expect(await bot.answer(QUESTION).catch((e) => e.message)).eq('no question');
  });
});
