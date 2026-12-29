import {expect} from 'chai';
import {Question, RustBot} from '@/server/bot/RustBot';
import {BotTurn} from '@/server/bot/BotTurn';
import {BotWords} from '@/server/bot/BotWords';
import cards from '@/server/bot/cards.json';
import {BoardName} from '@/common/boards/BoardName';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {testGame, TestGameOptions} from '../TestGame';
import {writeBrokenBots} from './brokenBots';

const QUESTION: Question = {program: '', text: 'pass or what?', ms: 0, seed: 1};

describe('RustBot', () => {
  const {files, remove} = writeBrokenBots();
  let bot: RustBot;

  afterEach(() => bot.stop());
  after(remove);

  it('answers questions one after the other', async () => {
    bot = new RustBot(1, files.echo);
    const answers = ['pass', 'heat', 'sell'].map((text) => bot.answer({...QUESTION, text}));
    expect(await Promise.all(answers)).deep.eq(['pass', 'heat', 'sell']);
  });

  for (const run of [
    {what: 'map', options: {boardName: BoardName.UTOPIA_PLANITIA}, expected: 'the bot does not know the board UtopiaPlanitia'},
    {what: 'goal', options: {
      randomMA: RandomMAOptionType.MANUAL,
      customMA: {milestones: ['Briber', 'Mayor', 'Gardener', 'Builder', 'Planner'], awards: ['Landlord', 'Scientist', 'Banker', 'Thermalist', 'Miner']},
    }, expected: 'only the larger program knows these goals'},
  ] as ReadonlyArray<{what: string, options: Partial<TestGameOptions>, expected: string}>) {
    it('only the larger program answers in a game with a new ' + run.what, async () => {
      bot = new RustBot(1);
      const [/* game */, player] = testGame(2, {...run.options, skipInitialCardSelection: false});
      const text = 'plan work=0\n' + new BotTurn(new BotWords(cards), player).ask(player.getWaitingFor() ?? expect.fail('nothing is asked'));

      expect(await bot.answer({...QUESTION, program: BotWords.BIG, text})).matches(/^start /);
      expect(await bot.answer({...QUESTION, text}).catch((e) => e.message)).eq(run.expected);
    });
  }

  it('questions that wait share the time, so that the last answer comes when it should', async () => {
    bot = new RustBot(1, files.slow);
    await bot.answer(QUESTION);
    const start = performance.now();
    void bot.answer({...QUESTION, ms: 100});
    const times = await Promise.all([1, 2, 3, 4, 5].map(async () => {
      await bot.answer({...QUESTION, ms: 1000});
      return performance.now() - start;
    }));
    expect(times[0]).is.within(199, 600);
    expect(times[4]).is.within(999, 1600);
  });

  it('questions at the same moment have the whole time when there are enough threads', async () => {
    bot = new RustBot(3, files.slow);
    await Promise.all([1, 2, 3].map(() => bot.answer(QUESTION)));
    const start = performance.now();
    await Promise.all([1, 2, 3].map(async () => {
      await bot.answer({...QUESTION, ms: 500});
      expect(performance.now() - start).is.within(499, 1000);
    }));
  });

  it('a question that comes later gets threads at once', async () => {
    bot = new RustBot(3, files.slow);
    await bot.answer({...QUESTION, ms: 200});
    let isFirstDone = false;
    const first = bot.answer({...QUESTION, ms: 800}).then(() => isFirstDone = true);
    await bot.answer({...QUESTION, ms: 200});
    expect(isFirstDone).is.false;
    await first;
  });

  it('the other threads answer when one crashes', async () => {
    for (let i = 0; i < 8; i++) {
      const crash = new Promise<string>((resolve) => {
        bot = new RustBot(3, files.firstCrashes, 5000, (error) => resolve(error.message));
      });
      const answer = bot.answer({...QUESTION, ms: 2000});
      const first = await Promise.race([crash, answer]);
      expect(await answer).eq('pass');
      bot.stop();
      if (first !== 'pass') {
        expect(first).eq('RuntimeError: unreachable: pass');
        return;
      }
      // On a busy computer the others may be done before the crash. Then it says nothing about them
    }
    expect.fail('no crash came before the answer');
  });

  it('the other threads answer when one never ends', async () => {
    const faults: Array<string> = [];
    bot = new RustBot(3, files.firstEndless, 300, (error) => faults.push(error.message));
    for (let i = 0; i < 5; i++) {
      expect(await bot.answer({...QUESTION, ms: 5000})).eq('pass');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(faults).includes('the bot is stuck');
  });

  for (const run of ([
    {file: 'error', graceMs: 5000, expected: 'pass'},
    {file: 'crash', graceMs: 5000, expected: 'unreachable: pass'},
    {file: 'endless', graceMs: 50, expected: 'the bot is stuck'},
    {file: 'nonsense', graceMs: 5000, expected: 'expected magic word'},
    {file: 'missing', graceMs: 5000, expected: 'no such file'},
  ] as const).flatMap((run) => [{...run, threads: 1}, {...run, threads: 3}])) {
    it('tells what went wrong, for every question that waits ' + JSON.stringify(run), async () => {
      bot = new RustBot(run.threads, files[run.file], run.graceMs);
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
}).timeout(20000);
