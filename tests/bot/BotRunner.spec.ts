import {expect} from 'chai';
import {botRunner} from '@/server/bot/BotRunner';
import {RustBot} from '@/server/bot/RustBot';
import {Thinking} from '@/server/bot/Thinking';
import {fallbackAnswer, passAnswer} from '@/server/bot/fallbackAnswer';
import {GameLoader} from '@/server/database/GameLoader';
import {Game} from '@/server/Game';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {SelectInitialCards} from '@/server/inputs/SelectInitialCards';
import {SelectOption} from '@/server/inputs/SelectOption';
import {OrOptions} from '@/server/inputs/OrOptions';
import {ApiPlayer} from '@/server/routes/ApiPlayer';
import {ApiRewindVote} from '@/server/routes/ApiRewindVote';
import {ApiWaitingFor} from '@/server/routes/ApiWaitingFor';
import {Handler} from '@/server/routes/Handler';
import {PlayerInput} from '@/server/routes/PlayerInput';
import {Server} from '@/server/models/ServerModel';
import {BoardName} from '@/common/boards/BoardName';
import {statusCode} from '@/common/http/statusCode';
import {Phase} from '@/common/Phase';
import {cast} from '@/common/utils/utils';
import {testGame, TestGameOptions} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {FakeClock} from '../common/FakeClock';
import {MockRequest, MockResponse} from '../routes/HttpMocks';
import {RouteTestScaffolding} from '../routes/RouteTestScaffolding';
import {restoreTestDatabase, restoreTestGameLoader, setTestDatabase, setTestGameLoader} from '../testing/setup';
import {SnapshotDatabase} from '../testing/SnapshotDatabase';
import {writeBrokenBots} from './brokenBots';

const BASE_GAME: Partial<TestGameOptions> = {skipInitialCardSelection: false, draftVariant: true, showVP: 'yours'};

describe('BotRunner', () => {
  let db: SnapshotDatabase;
  let loader: GameLoader;
  let scheduled: Array<{f: () => Promise<void>, ms: number}>;
  let paused: Array<number>;
  const {schedule, pause, rustBot, thinking} = botRunner;
  const originalError = console.error;
  const originalLog = console.log;

  beforeEach(() => {
    db = new SnapshotDatabase();
    setTestDatabase(db);
    restart();
    botRunner.schedule = (f, ms) => scheduled.push({f, ms});
    botRunner.pause = async (ms) => void paused.push(ms);
    paused = [];
    botRunner.thinking = new Thinking('work=0');
    console.log = () => {};
  });

  afterEach(() => {
    botRunner.schedule = schedule;
    botRunner.pause = pause;
    botRunner.rustBot = rustBot;
    botRunner.thinking = thinking;
    console.error = originalError;
    console.log = originalLog;
    restoreTestDatabase();
    restoreTestGameLoader();
  });

  /** Forgets every game in memory, as a server restart does. The database stays. */
  function restart() {
    botRunner.resetForTesting();
    scheduled = [];
    loader = GameLoader.newTestInstance({sleepMillis: 0, evictMillis: 100, idleMillis: 0, recentAccessMillis: 0, sweep: 'manual'}, new FakeClock());
    setTestGameLoader(loader);
  }

  /** Lets bots answer until no answer is scheduled, or `most` times. */
  async function runBots(most = 100) {
    for (let i = 0; i < most && scheduled.length > 0; i++) {
      await scheduled.shift()?.f();
    }
  }

  /** A game of one person, who comes first, and bots. */
  async function newGame(count: number, options: Partial<TestGameOptions> = {}): Promise<[IGame, TestPlayer, ReadonlyArray<TestPlayer>]> {
    const [game, person, ...bots] = testGame(count, {...BASE_GAME, ...options});
    bots.forEach((bot) => bot.isBot = true);
    await loader.add(game);
    return [game, person, bots];
  }

  async function request(handler: Handler, url: string, body?: object): Promise<MockResponse> {
    const req = new MockRequest();
    const res = new MockResponse();
    const scaffolding = new RouteTestScaffolding(req);
    scaffolding.ctx.gameLoader = loader;
    scaffolding.url = url;
    if (body === undefined) {
      await scaffolding.get(handler, res);
      return res;
    }
    const post = scaffolding.post(handler, res);
    while (req.emitter.listenerCount('end') === 0 && !res.headersSent) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    req.emitString(JSON.stringify(body));
    req.emitter.emit('end');
    await post;
    return res;
  }

  /** The person's page posts an answer: a pass if that is possible, otherwise the first one that will do. */
  async function answer(person: IPlayer): Promise<void> {
    const input = person.getWaitingFor();
    if (input === undefined) {
      throw new Error('the person is not asked anything');
    }
    const response = passAnswer(input) ?? fallbackAnswer(input, person);
    const res = await request(PlayerInput.INSTANCE, `/player/input?id=${person.id}`, {requestId: person.requestId, ...response});
    expect(res.statusCode, res.content).eq(statusCode.ok);
  }

  for (const run of [
    {boardName: BoardName.THARSIS, players: 3, tournament: true},
    {boardName: BoardName.HELLAS, players: 4, tournament: false},
    {boardName: BoardName.ELYSIUM, players: 2, tournament: false},
  ] as const) {
    it('plays a whole game with a person ' + JSON.stringify(run), async () => {
      console.error = (...args) => {
        throw new Error(args.join(' '));
      };
      const [game, person, bots] = await newGame(run.players, {
        boardName: run.boardName, cardRebalance: 3, expansions: {tournament: run.tournament}, initialDraftVariant: run.tournament,
      });

      while (game.phase !== Phase.END) {
        await answer(person);
        await runBots();
        await runBots();
      }

      expect(game.generation).greaterThan(5);
      expect(bots.every((bot) => bot.playedCards.length > 5)).is.true;
      expect(bots.every((bot) => bot.timer.getElapsed() === 0)).is.true;
      expect(scheduled).is.empty;
    }).timeout(30000);
  }

  it('goes on after the server restarts', async () => {
    const [game, person, [bot]] = await newGame(2, {draftVariant: false});
    while (game.generation < 3) {
      await answer(person);
      await runBots();
    }
    // Once the person passes, the bot has the rest of the generation for itself.
    while (person.getWaitingFor() !== undefined) {
      await answer(person);
    }
    await game.save();
    const actions = bot.actionsTakenThisGame;
    restart();

    // Two pages load the game at the same time
    const url = `/api/waitingfor?id=${person.id}&gameAge=0&undoCount=0`;
    await Promise.all([request(ApiWaitingFor.INSTANCE, url), request(ApiWaitingFor.INSTANCE, url)]);
    await runBots();

    const loaded = await loader.getGame(game.id);
    expect(loaded).is.not.eq(game);
    expect(loaded?.getPlayerById(bot.id).actionsTakenThisGame).greaterThan(actions);
    // The bot waits for the person now
    expect(loaded?.getPlayerById(bot.id).getWaitingFor()).is.undefined;
  });

  it('gives each bot another corporation, also when the server restarts while they choose', async () => {
    const [game, person, bots] = await newGame(4, {expansions: {tournament: true}, initialDraftVariant: false});
    await runBots(1);
    const [picked, ...others] = bots.map((bot) => bot.pickedCorporationCard?.name).filter((name) => name !== undefined);
    expect(picked).is.not.undefined;
    expect(others).is.empty;
    await game.save();
    restart();

    await request(ApiWaitingFor.INSTANCE, `/api/waitingfor?id=${person.id}&gameAge=0&undoCount=0`);
    await runBots();

    const loaded = await loader.getGame(game.id);
    const names = bots.map((bot) => loaded?.getPlayerById(bot.id).pickedCorporationCard?.name);
    expect(names).includes(picked);
    expect(names).does.not.include(undefined);
    expect(new Set(names)).has.lengthOf(3);
  });

  it('leaves the corporation of another bot alone in a random answer too', async () => {
    const [/* game */, /* person */, [bot, other]] = await newGame(3, {expansions: {tournament: true}, initialDraftVariant: false});
    const [taken, free] = bot.dealtCorporationCards;
    bot.dealtCorporationCards = [taken, free];
    other.pickedCorporationCard = taken;

    for (let i = 0; i < 20; i++) {
      const answer = fallbackAnswer(cast(bot.getWaitingFor(), SelectInitialCards), bot);
      expect(JSON.stringify(answer)).includes(`"${free.name}"`).and.does.not.include(`"${taken.name}"`);
    }
  });

  it('nobody gets the link, the hand or the seat of a bot while the game runs', async () => {
    const [game, person, [bot]] = await newGame(2);

    expect(Server.getSimpleGameModel(game).players.map(({id, isBot}) => ({id, isBot}))).has.deep.members([
      {id: person.id, isBot: undefined},
      {id: undefined, isBot: true},
    ]);
    const page = await request(ApiPlayer.INSTANCE, `/api/player?id=${person.id}`);
    expect(page.content).does.not.contain(bot.id);
    expect((await request(ApiPlayer.INSTANCE, `/api/player?id=${bot.id}`)).statusCode).eq(statusCode.forbidden);
    // Nor with the link of the server's operator
    expect((await request(ApiPlayer.INSTANCE, `/api/player?id=${bot.id}&serverId=1`)).statusCode).eq(statusCode.forbidden);
    expect((await request(PlayerInput.INSTANCE, `/player/input?id=${bot.id}`, {requestId: bot.requestId})).statusCode).eq(statusCode.forbidden);

    game.phase = Phase.END;
    expect((await request(ApiPlayer.INSTANCE, `/api/player?id=${bot.id}`)).statusCode).eq(statusCode.ok);
    expect((await request(ApiRewindVote.INSTANCE, `/api/rewind/vote?id=${bot.id}`)).statusCode).eq(statusCode.forbidden);
  });

  it('waits while the game is frozen and while people vote about a rewind', async () => {
    const [game, person, [bot]] = await newGame(2);
    const question = bot.getWaitingFor();

    game.rewindVote = {id: 1, requester: person.id, saveId: 0, moveNumber: 1, generation: 1, cards: 'same', yes: [], status: 'open', expiresAt: 0};
    await runBots(3);
    expect(bot.getWaitingFor()).eq(question);

    game.rewindVote = undefined;
    game.frozen = true;
    await runBots();
    expect(bot.getWaitingFor()).eq(question);
    expect(scheduled).is.empty;

    game.frozen = false;
    await request(ApiWaitingFor.INSTANCE, `/api/waitingfor?id=${person.id}&gameAge=0&undoCount=0`);
    await runBots();
    expect(bot.getWaitingFor()).is.undefined;
  });

  for (const run of [
    {file: 'error'},
    {file: 'crash'},
    {file: 'endless'},
    {file: 'nonsense'},
    {file: 'missing'},
    {file: 'echo'}, // Not an answer to anything
  ] as const) {
    it('the game goes on without the Rust bot ' + JSON.stringify(run), async () => {
      const {files, remove} = writeBrokenBots();
      const errors: Array<unknown> = [];
      console.error = (e) => errors.push(e);
      const broken = new RustBot(files[run.file], 20);
      botRunner.rustBot = broken;
      const [game, person, [bot]] = await newGame(2, {draftVariant: false});

      while (game.generation < 3) {
        await answer(person);
        await runBots();
      }

      expect(bot.pickedCorporationCard ?? bot.playedCards.corporations()[0]).is.not.undefined;
      expect(errors.length).greaterThan(3);
      expect(errors[0]).contains('bot: no good answer (rust)');
      broken.stop();
      remove();
    }).timeout(10000);
  }

  it('the game goes on when a card has changed that Rust knows as it was', async () => {
    const errors: Array<unknown> = [];
    console.error = (...args) => errors.push(String(args[2]));
    const [game, person, [bot]] = await newGame(2, {draftVariant: false});
    while (game.phase !== Phase.ACTION) {
      await answer(person);
      await runBots();
    }
    bot.cardsInHand.forEach((card) => Object.defineProperty(card, 'cost', {value: 0}));
    const {generation} = game;

    while (game.generation === generation) {
      await answer(person);
      await runBots();
    }

    expect(errors.join()).contains('Error: question: the game has play=');
  });

  for (const run of [
    {thinking: 0, expected: 1000},
    {thinking: 400, expected: 600},
    {thinking: 1100, expected: 0},
  ] as const) {
    it('a move waits only for what is left of a second after thinking ' + JSON.stringify(run), async () => {
      const [game, person] = await newGame(2);
      while (game.phase !== Phase.ACTION) {
        await answer(person);
        await runBots();
      }
      await answer(person);
      paused = [];
      botRunner.rustBot = {answer: async (question) => {
        const answer = await rustBot.answer(question);
        await new Promise((resolve) => setTimeout(resolve, run.thinking));
        return answer;
      }};
      await runBots(1);
      expect(paused[0]).is.within(Math.max(0, run.expected - 200), run.expected);
    }).timeout(10000);
  }

  it('bots that are asked together share the time', async () => {
    botRunner.thinking = Object.assign(new Thinking('work=0'), {ms: 5000});
    const times: Array<number> = [];
    botRunner.rustBot = {answer: async (question) => {
      times.push(question.ms);
      return await rustBot.answer(question);
    }};
    const [game, person, bots] = await newGame(3);
    await runBots(bots.length);
    expect(times.every((ms) => ms > 2400 && ms <= 2500)).is.true;

    while (game.phase !== Phase.ACTION) {
      await answer(person);
      await runBots();
    }
    times.splice(0);
    await answer(person);
    await runBots(1);
    expect(times[0]).is.within(4900, 5000);
  }).timeout(10000);

  it('asks again and then without thinking before it gives a plain answer', async () => {
    botRunner.thinking = new Thinking('work=1000');
    console.error = () => {};
    const asked: Array<string | undefined> = [];
    botRunner.rustBot = {answer: async (question) => {
      const work = /work=(\d+)/.exec(question.text)?.[1];
      asked.push(work);
      if (work !== '0') {
        throw new Error('no');
      }
      return await rustBot.answer(question);
    }};
    const [, , [bot]] = await newGame(2);

    await runBots(1);

    expect(asked).deep.eq(['1000', '1000', '0']);
    expect(bot.pickedCorporationCard).is.not.undefined;
  });

  for (const run of [
    {what: 'a rewind', change: (game: IGame) => game.retired = true},
    {what: 'a new copy of the game', change: (game: IGame) => loader.add(Game.deserialize(game.serialize()))},
    {what: 'a freeze', change: (game: IGame) => game.frozen = true},
  ]) {
    it('throws away the answer that comes after ' + run.what, async () => {
      const [game, , [bot]] = await newGame(2);
      const question = bot.getWaitingFor();
      botRunner.rustBot = {answer: async (told) => {
        const answer = await rustBot.answer(told);
        await run.change(game);
        return answer;
      }};

      await runBots(1);

      expect(bot.getWaitingFor()).eq(question);
      expect(bot.pickedCorporationCard).is.undefined;
    });
  }

  it('thinks about games one after the other when they ask at the same moment', async () => {
    console.error = (...args) => {
      throw new Error(args.join(' '));
    };
    const games: Array<IGame> = [];
    for (let i = 0; i < 3; i++) {
      const [game, /* person */, ...bots] = testGame(3, {...BASE_GAME, draftVariant: false}, `-${i}`);
      bots.forEach((bot) => bot.isBot = true);
      await loader.add(game);
      games.push(game);
    }
    expect(scheduled).has.lengthOf(3);

    while (scheduled.length > 0) {
      await Promise.all(scheduled.splice(0).map(({f}) => f()));
    }

    const bots = games.flatMap((game) => game.players.slice(1));
    expect(bots.every((bot) => bot.pickedCorporationCard !== undefined)).is.true;
  });

  it('falls back to another answer when the game refuses the best one', async () => {
    const [, , [bot]] = await newGame(2);
    const errors: Array<unknown> = [];
    console.error = (e) => errors.push(e);
    const process = bot.process.bind(bot);
    let refused = 0;
    bot.process = (response) => {
      if (refused++ < 3) {
        throw new Error('no');
      }
      process(response);
    };

    expect(bot.getWaitingFor()).is.instanceOf(SelectInitialCards);
    await runBots();

    expect(bot.pickedCorporationCard).is.not.undefined;
    // What went wrong, and that the answer was a plain one
    expect(errors).has.length(2);
    expect(errors[1]).matches(/plain answer to initialCards .* so far: other: 1$/);
  });

  it('tries again later, with a longer pause each time, when the game takes no answer', async () => {
    const [, , [bot]] = await newGame(2);
    const errors: Array<unknown> = [];
    console.error = (e) => errors.push(e);
    bot.process = () => {
      throw new Error('no');
    };

    await runBots(1);
    const first = scheduled[0].ms;
    await runBots(1);

    expect(scheduled[0].ms).eq(2 * first);
    expect(errors).has.length(1);
  });

  it('gives up after many failures until somebody visits the game', async () => {
    const [, person, [bot]] = await newGame(2);
    console.error = () => {};
    const process = bot.process.bind(bot);
    bot.process = () => {
      throw new Error('no');
    };
    await runBots();
    expect(scheduled).is.empty;

    bot.process = process;
    await request(ApiWaitingFor.INSTANCE, `/api/waitingfor?id=${person.id}&gameAge=0&undoCount=0`);
    await runBots();

    expect(bot.pickedCorporationCard).is.not.undefined;
  });

  it('passes when nothing else is taken', async () => {
    const [game, , [bot]] = await newGame(2);
    console.error = () => {};
    bot.popWaitingFor();
    let passed = false;
    const broken = new SelectOption('Broken').andThen(() => {
      throw new Error('broken');
    });
    bot.setWaitingFor(new OrOptions(broken, new SelectOption('Pass for this generation').andThen(() => {
      passed = true;
      return undefined;
    })));

    botRunner.wake(game);
    await runBots(1);

    expect(passed).is.true;
    cast(bot.getWaitingFor(), undefined);
  });
});
