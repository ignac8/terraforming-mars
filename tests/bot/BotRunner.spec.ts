import {expect} from 'chai';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {BotRules} from '@/server/bot/BotRules';
import {botRunner} from '@/server/bot/BotRunner';
import {BotThoughts} from '@/server/bot/BotThoughts';
import {RustBot} from '@/server/bot/RustBot';
import {Thinking} from '@/server/bot/Thinking';
import {fallbackAnswer, passAnswer} from '@/server/bot/fallbackAnswer';
import {GameLoader} from '@/server/database/GameLoader';
import {Pets} from '@/server/cards/base/Pets';
import {Sponsors} from '@/server/cards/base/Sponsors';
import {Generalist} from '@/server/milestones/Generalist';
import {Terraformer} from '@/server/milestones/Terraformer';
import {Game} from '@/server/Game';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {SelectCard} from '@/server/inputs/SelectCard';
import {SelectInitialCards} from '@/server/inputs/SelectInitialCards';
import {SelectOption} from '@/server/inputs/SelectOption';
import {OrOptions} from '@/server/inputs/OrOptions';
import {ApiCreateGame} from '@/server/routes/ApiCreateGame';
import {ApiCloneableGame} from '@/server/routes/ApiCloneableGame';
import {ApiGame} from '@/server/routes/ApiGame';
import {ApiGameHistory} from '@/server/routes/ApiGameHistory';
import {ApiGameLogs} from '@/server/routes/ApiGameLogs';
import {ApiJudge} from '@/server/routes/ApiJudge';
import {ApiPlayer} from '@/server/routes/ApiPlayer';
import {ApiReplayMoves} from '@/server/routes/ApiReplayMoves';
import {ApiReplayView} from '@/server/routes/ApiReplayView';
import {ApiRewindVote} from '@/server/routes/ApiRewindVote';
import {ApiSpectator} from '@/server/routes/ApiSpectator';
import {ApiWaitingFor} from '@/server/routes/ApiWaitingFor';
import {EndGameLog} from '@/server/routes/EndGameLog';
import {Handler} from '@/server/routes/Handler';
import {PlayerInput} from '@/server/routes/PlayerInput';
import {Server} from '@/server/models/ServerModel';
import {clearReplayCache} from '@/server/replay/ReplayService';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {DEFAULT_EXPANSIONS} from '@/common/cards/GameModule';
import {NewGameConfig} from '@/common/game/NewGameConfig';
import {statusCode} from '@/common/http/statusCode';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {Phase} from '@/common/Phase';
import {ReplayMovesModel} from '@/common/replay/ReplayModel';
import {Timer} from '@/common/Timer';
import {cast} from '@/common/utils/utils';
import {testGame, TestGameOptions} from '../TestGame';
import {setOxygenLevel, setTemperature} from '../TestingUtils';
import {TestPlayer} from '../TestPlayer';
import {FakeClock} from '../common/FakeClock';
import {MockRequest, MockResponse} from '../routes/HttpMocks';
import {RouteTestScaffolding} from '../routes/RouteTestScaffolding';
import {restoreTestDatabase, restoreTestGameLoader, setTestDatabase, setTestGameLoader} from '../testing/setup';
import {SnapshotDatabase} from '../testing/SnapshotDatabase';
import {writeBrokenBots} from './brokenBots';

/** What the form for a new game sends, with nothing ticked. */
const FORM: Omit<NewGameConfig, 'players'> = {
  expansions: DEFAULT_EXPANSIONS, boards: [BoardName.THARSIS], seed: 0, randomFirstPlayer: false, clonedGamedId: undefined,
  undoOption: false, showTimers: true, fastModeOption: false, showVP: 'yours', playerPasswords: false,
  aresExtremeVariant: false, politicalAgendasExtension: 'Standard', solarPhaseOption: false, removeNegativeGlobalEventsOption: false, modularMA: false,
  draftVariant: false, initialDraft: false, preludeDraftVariant: false, ceosDraftVariant: false, startingCorporations: 2, shuffleMapOption: false,
  randomMA: RandomMAOptionType.NONE, includeFanMA: false, soloTR: false, customCorporationsList: [], bannedCards: [], includedCards: [],
  customColoniesList: [], customPreludes: [], requiresMoonTrackCompletion: false, requiresVenusTrackCompletion: false,
  moonStandardProjectVariant: false, moonStandardProjectVariant1: false, altVenusBoard: false, escapeVelocity: undefined, twoCorpsVariant: false,
  customCeos: [], startingCeos: 0, startingPreludes: 0,
};

/**
 * The most time for a test. `runBots` fails after it, a little before Mocha would.
 *
 * Mocha only reports a test that runs out of time. Its loop would go on for ever, without bots that answer.
 */
const MOST_MS = 20_000;

const BASE_GAME: Partial<TestGameOptions> = {skipInitialCardSelection: false, draftVariant: true, showVP: 'yours'};

describe('BotRunner', () => {
  let db: SnapshotDatabase;
  let loader: GameLoader;
  let scheduled: Array<{f: () => Promise<void>, ms: number}>;
  let paused: Array<number>;
  /** When this test has had all of its time, on the clock of `performance`. */
  let end: number;
  const {schedule, pause, rustBot, thinking} = botRunner;
  const originalError = console.error;
  const originalLog = console.log;
  const originalWarn = console.warn;

  beforeEach(() => {
    db = new SnapshotDatabase();
    setTestDatabase(db);
    restart();
    botRunner.schedule = (f, ms) => scheduled.push({f, ms});
    botRunner.pause = async (ms) => void paused.push(ms);
    paused = [];
    end = performance.now() + MOST_MS;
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
    console.warn = originalWarn;
    clearReplayCache();
    restoreTestDatabase();
    restoreTestGameLoader();
    BotRules.INSTANCE.resetForTesting();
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
    if (performance.now() > end) {
      throw new Error(`the bots have not come to an end in ${MOST_MS} ms`);
    }
    for (let i = 0; i < most && scheduled.length > 0; i++) {
      await scheduled.shift()?.f();
    }
  }

  /** Tells the bots what the build has found. */
  function rulesFromBuild(found: object) {
    const file = join(mkdtempSync(join(tmpdir(), 'rules-')), 'rules.json');
    writeFileSync(file, JSON.stringify(found));
    BotRules.INSTANCE.read(file);
    rmSync(dirname(file), {recursive: true});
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
    {boardName: BoardName.HELLAS, players: 5, tournament: true},
    {boardName: BoardName.THARSIS, players: 5, tournament: false},
    {boardName: BoardName.AMAZONIS_PLANITIA, players: 3, tournament: false},
    {boardName: BoardName.AMAZONIS_PLANITIA, players: 5, tournament: false},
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
      expect(bots.every((bot) => bot.timer.getElapsed() > 0)).is.true;
      expect(scheduled).is.empty;
    }).timeout(30000);
  }

  for (const change of [
    {boards: [BoardName.HELLAS]},
    {boards: [BoardName.ELYSIUM]},
    {cardRebalance: 1},
    {cardRebalance: 2},
    {cardRebalance: 3},
    {expansions: {...DEFAULT_EXPANSIONS, tournament: true}, startingCorporations: 5},
    {draftVariant: true, initialDraft: true, preludeDraftVariant: true, ceosDraftVariant: true},
    {players: {handicap: 5}},
    {players: {handicap: -5}},
    {players: {beginner: true}, initialDraft: true},
    {startingCorporations: 1},
    {startingCorporations: 3, bannedCards: [CardName.HELION, CardName.TERACTOR, CardName.CREDICOR]},
    {startingCorporations: 4, initialDraft: true},
    {bannedCards: [CardName.ANTS, CardName.TREES, CardName.CREDICOR, CardName.EARTH_OFFICE]},
    {undoOption: true, incognito: true},
    {modularMA: true, includeFanMA: true, soloTR: true, seed: 0.3, randomFirstPlayer: true, showVP: 'all'},
    // Nothing of this matters without its expansion
    {
      aresExtremeVariant: true, altVenusBoard: true, requiresMoonTrackCompletion: true, requiresVenusTrackCompletion: true,
      moonStandardProjectVariant: true, moonStandardProjectVariant1: true, removeNegativeGlobalEventsOption: true, politicalAgendasExtension: 'Chairman',
      startingCeos: 3, startingPreludes: 4, judgeLink: true,
    },
  ]) {
    it('knows the rules of a game with ' + JSON.stringify(change), async () => {
      const errors: Array<string> = [];
      console.error = (...args) => errors.push(args.join(' '));
      const seats = (['red', 'blue', 'green'] as const).map((color, i) => ({name: color, color, beginner: false, handicap: 0, first: i === 0, bot: i > 0}));
      const players = seats.map((seat) => ({...seat, ...change.players}));
      const res = await request(new ApiCreateGame([{limit: 1000, perMs: 1}]), '/api/creategame', {...FORM, ...change, players});
      expect(res.statusCode, res.content).eq(statusCode.ok);
      const game = await loader.getGame(JSON.parse(res.content).id);
      const person = game?.players.find((player) => !player.isBot);
      if (game === undefined || person === undefined) {
        throw new Error('no game');
      }

      // The last two change when a game would end
      const last = change.soloTR === true || change.requiresVenusTrackCompletion === true ? 99 : 5;
      while (game.phase !== Phase.END && game.generation < last && errors.length === 0) {
        await runBots();
        // Somebody slow, who mostly doesn't pass
        person.timer.resume();
        Object.assign(person.timer, {sumElapsed: person.timer.getElapsed() + 20_000});
        const input = person.getWaitingFor();
        for (let i = 0; i < 10 && input !== undefined && person.getWaitingFor() === input; i++) {
          try {
            person.process(i < 9 ? fallbackAnswer(input, person) : passAnswer(input) ?? fallbackAnswer(input, person));
          } catch (e) {
            // The game refuses some random answers
          }
        }
        botRunner.wake(game);
      }

      expect(errors).is.empty;
    }).timeout(20000);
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

  it('says when a bot begins to think and when none does any longer', async () => {
    const [game] = await newGame(2);
    const {onThinking} = botRunner;
    const seen: Array<boolean> = [];
    botRunner.onThinking = () => seen.push(botRunner.isThinking);
    botRunner.rustBot = {answer: () => {
      seen.push(botRunner.isThinking);
      return Promise.reject(new Error('broken'));
    }};
    console.error = () => {};
    botRunner.wake(game);
    await runBots(1);
    botRunner.onThinking = onThinking;
    expect(seen.length).is.greaterThan(1);
    expect(seen).does.not.include(false);
    expect(botRunner.isThinking).is.false;
  });

  it('gives each bot another corporation, also when the server restarts while they choose', async () => {
    const [game, person, bots] = await newGame(5, {expansions: {tournament: true}, initialDraftVariant: false});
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
    expect(new Set(names)).has.lengthOf(4);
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

  it('nobody but the judge gets what bots think before the game has ended, and then everybody at the table does', async () => {
    // A number that would show in any answer or line of the log
    const secret = '98765.4';
    botRunner.rustBot = {answer: async (question) => (await rustBot.answer(question)).replace(/\ncard .*|$/, `\ncard ${secret} 1`)};
    const logged: Array<string> = [];
    console.log = console.error = console.warn = (...args) => logged.push(JSON.stringify(args.map(String)));
    const [game, person, [bot]] = await newGame(3, {undoOption: true, judgeUndo: true, judgeLink: true, incognito: true, draftVariant: false});
    const viewers = [person.id, game.spectatorId, game.judgeId];
    // Who opens the link of the judge first claims the seat
    const password = (id: string | undefined) => id === game.judgeId && game.judgePassword !== undefined ? `&password=${game.judgePassword}` : '';
    const askEverything = async () => {
      const save = game.lastSaveId - 1;
      const answers: Array<MockResponse> = [];
      const ofJudge: Array<MockResponse> = [];
      for (const [handler, path] of [
        [ApiPlayer.INSTANCE, ''], [ApiSpectator.INSTANCE, ''], [ApiJudge.INSTANCE, ''], [ApiWaitingFor.INSTANCE, '&gameAge=0&undoCount=0'],
        [ApiGameLogs.INSTANCE, ''], [ApiGameLogs.INSTANCE, '&undone=1'], [EndGameLog.INSTANCE, ''], [ApiRewindVote.INSTANCE, ''],
        [ApiReplayMoves.INSTANCE, ''], [ApiReplayMoves.INSTANCE, '&undone=1'],
        [ApiReplayView.INSTANCE, `&save=${save}&as=all`], [ApiReplayView.INSTANCE, `&save=${save}&as=${person.color}`],
        [ApiReplayView.INSTANCE, `&save=${save}&as=${bot.color}`],
      ] as const) {
        for (const id of viewers) {
          const mayTell = id === game.judgeId && handler === ApiReplayMoves.INSTANCE;
          (mayTell ? ofJudge : answers).push(await request(handler, `/any?id=${id}${path}${password(id)}`));
        }
      }
      for (const handler of [ApiGame.INSTANCE, ApiGameHistory.INSTANCE, ApiCloneableGame.INSTANCE]) {
        answers.push(await request(handler, `/any?id=${game.id}&serverId=1`));
      }
      return {answers, ofJudge};
    };

    const isOver = () => game.phase === Phase.END;
    while (!isOver()) {
      await answer(person);
      await runBots();
      if (game.generation % 4 === 1 && !isOver()) {
        const {answers, ofJudge} = await askEverything();
        expect(ofJudge.filter((res) => res.content.includes(secret))).has.length(2);
        expect(answers.filter((res) => res.statusCode === statusCode.ok)).has.length.greaterThan(12);
        expect(answers.filter((res) => res.content.includes(secret))).is.empty;
      }
    }
    expect(logged.filter((line) => line.includes(secret))).is.empty;
    // They were stored all the time
    expect(JSON.stringify(db.games.get(game.id))).includes(secret);

    restart();
    for (const id of viewers) {
      const url = '/api/replay/moves?id=' + id;
      const found: ReplayMovesModel = JSON.parse((await request(ApiReplayMoves.INSTANCE, url + password(id))).content);
      const thoughts = found.status === 'available' ? found.moves.flatMap((move) => move.thoughts ?? []) : [];
      expect(thoughts.filter(({color}) => color === bot.color)).has.length.greaterThan(30);
      expect(thoughts.every(({color, thought}) => color !== person.color && thought.bot === BotThoughts.BOT)).is.true;
    }
    expect((await request(ApiReplayMoves.INSTANCE, '/api/replay/moves?id=' + game.judgeId)).statusCode).eq(statusCode.unauthorized);
  }).timeout(30000);

  for (const run of [
    {what: 'nonsense', words: 'thought ?\nmove 1\nmove 1 2 3 4 5 6 play 999 1 2', expected: undefined},
    {what: 'a very long thought', words: 'thought time 9 9' + '\nmove 0.5 60 1.5 9 0 0 pass'.repeat(500), expected: 'time'},
    {what: 'no thought', words: '', expected: 'untold'},
  ] as const) {
    it('the game takes the answer of a bot that comes with ' + run.what, async () => {
      const [game, person, [bot]] = await newGame(2, {draftVariant: false});
      while (game.phase !== Phase.ACTION) {
        await answer(person);
        await runBots();
      }
      await answer(person);
      console.error = () => {};
      botRunner.rustBot = {answer: async (question) => (await rustBot.answer(question)).replace(/\nthought [^]*$/, '\n' + run.words)};
      const actions = bot.actionsTakenThisGame;

      await runBots(1);

      expect(bot.actionsTakenThisGame + Number(game.hasPassedThisActionPhase(bot))).greaterThan(actions);
      const last = db.games.get(game.id)?.flatMap((save) => save?.inputs ?? []).filter((input) => input.playerId === bot.id).at(-1);
      expect(last?.thought?.ended).eq(run.expected);
      expect(JSON.stringify(last?.thought ?? '').length).lessThan(1600);
    });
  }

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
      const broken = new RustBot(1, files[run.file], 20);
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

  for (const run of [
    {what: 'costs less than the bots know', change: {cost: 1}, isFound: false},
    {what: 'is known from the build to differ', change: {cost: 1}, isFound: true},
    {what: 'is new', change: {name: 'New Card'}, isFound: false},
  ] as const) {
    it('bots play on without a card that ' + run.what, async () => {
      const [game, person, [bot]] = await newGame(2, {draftVariant: false});
      while (game.phase !== Phase.ACTION) {
        await answer(person);
        await runBots();
      }
      const errors: Array<string> = [];
      console.error = (...args) => errors.push(args.join(' '));
      if (run.isFound) {
        rulesFromBuild({differences: ['Pets: costs 1'], cards: [CardName.PETS]});
      }
      const card = new Pets();
      Object.entries(run.change).forEach(([name, value]) => Object.defineProperty(card, name, {value}));
      bot.cardsInHand = [card, new Sponsors()];
      bot.megaCredits = 60;
      const {generation} = game;

      while (game.generation < generation + 2) {
        await answer(person);
        await runBots();
      }

      expect(errors.filter((error) => error.includes(' answer '))).is.empty;
      expect(bot.playedCards.has(CardName.SPONSORS)).is.true;
      expect(bot.playedCards.asArray()).does.not.contain(card);
    });
  }

  for (const run of [
    {what: 'a card costs more', change: (bot: TestPlayer) => Object.defineProperty(bot.cardsInHand[0], 'cost', {value: 30})},
    {what: 'a card needs more', change: (bot: TestPlayer) => Object.defineProperty(bot.cardsInHand[0], 'canPlay', {value: () => false})},
    {what: 'a standard project costs more', change: (bot: TestPlayer) => {
      bot.cardsInHand = [];
      bot.megaCredits = 100;
      // Points count more than money now
      bot.game.generation = 9;
      setTemperature(bot.game, 4);
      setOxygenLevel(bot.game, 12);
      bot.game.standardProjects.forEach((card) => Object.defineProperty(card, 'cost', {value: card.cost + 1}));
    }},
    {what: 'a greenery costs more plants', change: (bot: TestPlayer) => {
      bot.plants = 9;
      bot.plantsNeededForGreenery = 9;
    }},
  ] as const) {
    it('bots think without what differs when ' + run.what, async () => {
      const [game, person, [bot]] = await newGame(2, {draftVariant: false});
      while (game.phase !== Phase.ACTION) {
        await answer(person);
        await runBots();
      }
      const errors: Array<string> = [];
      console.error = (...args) => errors.push(args.join(' '));
      bot.cardsInHand = [new Sponsors(), new Pets()];
      bot.megaCredits = 60;
      run.change(bot);
      botRunner.thinking = new Thinking('work=2000');
      const {generation} = game;

      while (game.generation === generation) {
        await answer(person);
        await runBots();
      }

      expect(errors.filter((error) => error.includes(' answer '))).is.empty;
      expect(BotRules.INSTANCE.haveChanged).is.true;
    }).timeout(20000);
  }

  for (const run of [
    {what: 'needs more', milestone: new Terraformer(), cards: ['Terraformer']},
    {what: 'is another one', milestone: new Generalist(), cards: ['Terraformer', 'Generalist']},
  ] as const) {
    it('bots do without a milestone that is known from the build to differ: it ' + run.what, async () => {
      const [game, person, [bot]] = await newGame(2, {draftVariant: false, expansions: {tournament: true}});
      while (game.phase !== Phase.ACTION) {
        await answer(person);
        await runBots();
      }
      const errors: Array<string> = [];
      console.error = (...args) => errors.push(args.join(' '));
      // Terraformer is the first one
      game.milestones[0] = Object.assign(run.milestone, {canClaim: () => false});
      rulesFromBuild({differences: ['Terraformer has changed'], cards: run.cards});
      bot.setTerraformRating(40);
      bot.megaCredits = 60;
      // Points count more than production now
      game.generation = 9;
      const {generation} = game;

      while (game.generation === generation) {
        await answer(person);
        await runBots();
      }

      expect(errors.filter((error) => error.includes(' answer '))).is.empty;
    });
  }

  it('bots play on when somebody holds a new card and the deck has run out', async () => {
    const [game, person] = await newGame(2, {draftVariant: false});
    while (game.phase !== Phase.ACTION) {
      await answer(person);
      await runBots();
    }
    const errors: Array<string> = [];
    console.error = (...args) => errors.push(args.join(' '));
    const {drawPile, discardPile} = game.projectDeck;
    const card = Object.defineProperty(new Pets(), 'name', {value: 'New Card'});
    person.cardsInHand.push(card, ...drawPile.splice(0), ...discardPile.splice(0));

    await answer(person);
    await runBots(1);

    expect(errors).is.empty;
  });

  it('takes a card that it does not know without a failure when there is no other', async () => {
    const [game, person, [bot]] = await newGame(2);
    while (game.phase !== Phase.DRAFTING) {
      await answer(person);
      await runBots();
    }
    const errors: Array<string> = [];
    console.error = (...args) => errors.push(args.join(' '));
    cast(bot.getWaitingFor(), SelectCard).cards.forEach((card, i) => Object.defineProperty(card, 'name', {value: 'New Card ' + i}));

    await runBots(1);

    expect(bot.draftedCards[0].name).contains('New Card');
    expect(errors).is.empty;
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

  it('shares the time among questions that people wait for together', async () => {
    botRunner.thinking = Object.assign(new Thinking('work=0'), {ms: 6000});
    let times: Array<number> = [];
    botRunner.rustBot = {answer: async (question) => {
      times.push(question.ms);
      return await rustBot.answer(question);
    }};
    const [game, person, bots] = await newGame(3);
    // Everybody is asked at the same moment
    await runBots(bots.length);
    expect(times[0]).is.within(2900, 3000);

    while (game.phase !== Phase.ACTION) {
      await answer(person);
      await runBots();
    }
    person.popWaitingFor();
    game.playerIsFinishedTakingActions();
    times = [];
    botRunner.wake(game);
    await runBots();
    expect(times[0]).is.within(5900, 6000);

    await answer(person);
    expect(game.hasPassedThisActionPhase(person)).is.true;
    times = [];
    await runBots(1);
    expect(times[0]).is.within(1900, 2000);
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

  it('plays each bot at its own level and misjudges the same cards in a whole game, also after a restart of the server and when the first attempt fails', async () => {
    console.error = () => {};
    const plans: Array<string> = [];
    botRunner.rustBot = {answer: async (question) => {
      plans.push(question.text.split('\n')[0].replace(' why=1', ''));
      if (question.text.includes('why=1')) {
        throw new Error('no');
      }
      return await rustBot.answer(question);
    }};
    const [created, , bots] = await newGame(3, {draftVariant: false});
    bots[0].botLevel = 1;
    bots[1].botLevel = 2;
    let game: IGame = created;
    for (const generation of [1, 2]) {
      while (game.generation === generation) {
        await answer(game.players[0]);
        await runBots();
      }
      await game.save();
      restart();
      game = await loader.getGame(game.id) ?? game;
    }

    const persons = new Set(plans.map((plan) => /^plan work=0 .* (misjudge=\d+ person=\d+)$/.exec(plan)?.[1]));
    expect(plans).has.length.greaterThan(20);
    expect([...persons].map((person) => person?.split(' ')[0])).has.members(['misjudge=78', 'misjudge=43']);
    expect(new Set([...persons].map((person) => person?.split(' ')[1]))).has.lengthOf(2);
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

  it('stops asking the Rust bot for a while when it gets stuck again and again', async () => {
    const errors: Array<string> = [];
    console.error = (...args) => errors.push(args.join(' '));
    botRunner.thinking = new Thinking('work=1000');
    let withThinking = 0;
    botRunner.rustBot = {answer: (question) => {
      if (question.text.includes('work=0')) {
        return rustBot.answer(question);
      }
      withThinking++;
      return Promise.reject(new Error('the bot is stuck'));
    }};
    const [game, person] = await newGame(3);

    while (game.phase !== Phase.ACTION) {
      await answer(person);
      await runBots();
    }

    expect(withThinking).eq(3);
    expect(errors.filter((text) => text.includes('with thinking for 600 seconds'))).has.length(1);
    expect(errors.filter((text) => text.includes('plain answer'))).is.empty;
  });

  it('asks the Rust bot again after a short while when it gets stuck without thinking too', async () => {
    const errors: Array<string> = [];
    console.error = (...args) => errors.push(args.join(' '));
    let asked = 0;
    botRunner.rustBot = {answer: () => {
      asked++;
      return Promise.reject(new Error('the bot is stuck'));
    }};
    const [game, person] = await newGame(3);

    while (game.generation === 1) {
      await answer(person);
      await runBots();
    }

    expect(asked).eq(6);
    expect(errors.filter((text) => text.includes('from the Rust bot for 30 seconds'))).has.length(1);
  });

  it('ends the turn instead of the generation when it knows no better', async () => {
    const [game, person, [bot]] = await newGame(2, {draftVariant: false});
    while (game.phase !== Phase.ACTION) {
      await answer(person);
      await runBots();
    }
    person.clearWaitingFor();
    game.playerIsFinishedTakingActions();
    // It has taken its first action of the turn
    bot.clearWaitingFor();
    bot.actionsTakenThisRound = 1;
    bot.takeAction();
    console.error = () => {};
    botRunner.rustBot = {answer: () => Promise.reject(new Error('no'))};

    botRunner.wake(game);
    await runBots(1);

    expect(game.hasPassedThisActionPhase(bot)).is.false;
    expect(game.activePlayer).eq(person);
  });

  it('says once and loudly that a bot only passes, with the reason', async () => {
    const errors: Array<string> = [];
    console.error = (...args) => errors.push(args.join(' '));
    botRunner.rustBot = {answer: () => Promise.reject(new Error('the game has 63 points'))};
    const [game, person] = await newGame(3, {draftVariant: false});

    while (game.generation < 8) {
      await answer(person);
      await runBots();
    }

    const loud = errors.filter((text) => text.includes('A BOT ONLY PASSES'));
    expect(loud).has.length(1);
    expect(loud[0]).contains(game.id).and.contains('Reason: a card or rule has changed').and.contains('the game has 63 points');
  });

  it('counts none of the time that bots think for the clock of a person', async () => {
    const [game, person] = await newGame(2);
    while (game.phase !== Phase.ACTION) {
      await answer(person);
      await runBots();
    }
    botRunner.rustBot = {answer: async (question) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return await rustBot.answer(question);
    }};
    person.clearWaitingFor();
    const before = person.timer.getElapsed();
    game.playerIsFinishedTakingActions();
    botRunner.wake(game);
    await runBots();

    expect(person.getWaitingFor()).is.not.undefined;
    expect(person.timer.getElapsed() - before).is.lessThan(400);
  });

  it('counts for a bot what it waits and thinks, and not what others do, while all draft', async () => {
    const [game, person, [bot]] = await newGame(2, {initialDraftVariant: true});
    const clock = new FakeClock();
    clock.millis = Date.now();
    game.players.forEach((player) => player.timer = Timer.newInstance(clock));
    // Clocks start with the second card
    await answer(person);
    await runBots(1);
    botRunner.rustBot = {answer: (question) => {
      clock.millis += 2_000;
      return rustBot.answer(question);
    }};
    botRunner.pause = async () => void (clock.millis += 100);

    await runBots();
    clock.millis += 60_000;

    expect(bot.timer.getElapsed()).eq(2_100);
    expect(person.timer.getElapsed()).eq(62_100);
  });

  it('counts none of the time without a server for the clock of a bot', async () => {
    const [game, person, [bot]] = await newGame(2, {draftVariant: false});
    while (game.phase !== Phase.ACTION) {
      await answer(person);
      await runBots();
    }
    while (person.getWaitingFor() !== undefined) {
      await answer(person);
    }
    const saved = structuredClone(game.serialize());
    const {sumElapsed} = bot.timer.serialize();
    Reflect.set(Timer, 'lastStoppedAt', 0);
    saved.players.forEach((player) => player.timer.lastStoppedAt = Date.now() - 3_600_000);

    const loaded = Game.deserialize(saved).getPlayerById(bot.id);

    expect(loaded.timer.serialize().running).is.true;
    expect(loaded.timer.getElapsed() - sumElapsed).is.lessThan(1000);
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
}).timeout(MOST_MS + 5000);
