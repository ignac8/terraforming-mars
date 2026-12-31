import {expect} from 'chai';
import {MoveAnalyzer} from '@/server/analysis/MoveAnalyzer';
import {Busy, SeatWalk} from '@/server/analysis/SeatWalk';
import {WholeGame} from '@/server/analysis/WholeGame';
import {botRunner} from '@/server/bot/BotRunner';
import {BotTurn} from '@/server/bot/BotTurn';
import {BotWords, Program} from '@/server/bot/BotWords';
import cards from '@/server/bot/cards.json';
import {Question, RustBot} from '@/server/bot/RustBot';
import {Thinking} from '@/server/bot/Thinking';
import {Game} from '@/server/Game';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {OrOptions} from '@/server/inputs/OrOptions';
import {SelectCard} from '@/server/inputs/SelectCard';
import {SerializedGame} from '@/server/SerializedGame';
import {GameLoader} from '@/server/database/GameLoader';
import {clearReplayCache} from '@/server/replay/ReplayService';
import {loadSandboxGame} from '@/server/replay/sandbox';
import {stateHash} from '@/server/rewind/stateHash';
import {BotMove} from '@/common/bot/BotThought';
import {MoveGrader} from '@/common/bot/MoveGrader';
import {MoveAnalysis, MoveAnalysisReply} from '@/common/bot/MoveAnalysis';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {Phase} from '@/common/Phase';
import {GameId, ParticipantId, SpaceId} from '@/common/Types';
import {FakeClock} from '../common/FakeClock';
import {testGame, TestGameOptions} from '../TestGame';
import {restoreTestDatabase, restoreTestGameLoader, setTestDatabase, setTestGameLoader} from '../testing/setup';
import {SnapshotDatabase} from '../testing/SnapshotDatabase';

/** What a seat was asked in a running game, and what it did, in the words of the bot. */
type Asked = {player: IPlayer, saveId: number, title: string, text: string, answer: string};

/** Tells what the test wants about the move that was played and about passing. Quick answers come from the Rust bot. */
class FakeBot {
  public readonly thoughts: Array<Question> = [];
  /** Those that were asked anything. */
  public readonly programs = new Set<Program>();
  /** Takes the place of the next thought. */
  public next: (() => Promise<string>) | undefined;
  public onStop = () => {};

  /**
   * `choice`: what it wants to do. `again`: the better one of the two when they are measured again, and by how much.
   * `games`: on how many games, if it ends early. `inFull`: the lead that is left when it doesn't.
   */
  constructor(private readonly quick: RustBot, private readonly choice: 'played' | 'pass',
    private readonly again: {first: 'played' | 'pass', ahead: number, error: number, games?: number, inFull?: number}) {}

  public answer(question: Question): Promise<string> {
    this.programs.add(question.program);
    if (question.text.startsWith('plan work=0')) {
      return this.quick.answer(question);
    }
    this.thoughts.push(question);
    const {next} = this;
    this.next = undefined;
    return next?.() ?? Promise.resolve(this.thought(question.text));
  }

  public stop(): void {
    this.onStop();
  }

  private thought(text: string): string {
    const played = (/ given=(\S+)\n/.exec(text)?.[1] ?? '').replaceAll(':', ' ');
    const {first, ahead, error, games = 200, inFull} = text.includes(' ideas=0 ') ? this.again : {first: this.choice, ahead: 0.2, error: 0.01};
    const moves = first === 'played' ? [played, 'pass'] : ['pass', played];
    const isInFull = inFull !== undefined && text.includes(' drop=100 ');
    const [lead, count] = isInFull ? [inFull, 900] : [ahead, games];
    return [moves[0], '', 'thought sure 40 2', `move 0.6 90 1.4 ${count} 0 0 ${moves[0]}`, `move ${0.6 - lead} 80 1.6 ${count} ${lead} ${error} ${moves[1]}`].join('\n');
  }
}

describe('MoveAnalyzer', () => {
  const quick = new RustBot(1);
  const words = new BotWords(cards, {picksOfBots: false});
  let asked: ReadonlyArray<Asked>;
  let played: ReadonlyArray<SerializedGame | undefined>;
  let db: SnapshotDatabase;
  let game: IGame;
  /** An action in the middle of the game. */
  let action: Asked;
  const originalLog = console.log;
  const originalWarn = console.warn;

  function useDatabase() {
    db = new SnapshotDatabase();
    setTestDatabase(db);
    setTestGameLoader(GameLoader.newTestInstance({sleepMillis: 0, evictMillis: 1e9, idleMillis: 1e9, recentAccessMillis: 0, sweep: 'manual'}, new FakeClock()));
    clearReplayCache();
  }

  /** Plays the first generations of a game with quick answers for the people at the table. Its saves are in `db` then. */
  async function play(generations: number, options: Partial<TestGameOptions> = {}): Promise<{asked: Array<Asked>, played: ReadonlyArray<SerializedGame | undefined>}> {
    useDatabase();
    const asked: Array<Asked> = [];
    const [live, ...people] = testGame(2, {
      skipInitialCardSelection: false, draftVariant: true, initialDraftVariant: true, boardName: BoardName.HELLAS, expansions: {tournament: true}, ...options,
    });
    const program = BotWords.program(live);
    // Its action shows a card that is discarded
    const {drawPile} = live.projectDeck;
    people[0].playedCards.push(...drawPile.splice(drawPile.findIndex((card) => card.name === CardName.SEARCH_FOR_LIFE), 1));
    await live.save();
    await GameLoader.getInstance().add(live);
    const turns = new Map(people.map((person) => [person.id, new BotTurn(words, person)]));
    while (live.generation <= generations) {
      // Who picks a card in a draft can still change it while others are asked
      const player = people.find((person) => person.getWaitingFor() !== undefined);
      people.push(...people.splice(0, player === undefined ? 0 : people.indexOf(player) + 1));
      const input = player?.getWaitingFor();
      const turn = player && turns.get(player.id);
      if (player === undefined || input === undefined || turn === undefined) {
        throw new Error('nobody is asked');
      }
      const text = turn.ask(input);
      const [quickAnswer, memory] = (await quick.answer({program, text: 'plan work=0\n' + text, ms: 0, seed: 0})).split('\n');
      const canSearch = input instanceof OrOptions && input.options.some((option) =>
        option instanceof SelectCard && option.title === 'Perform an action from a played card' && option.cards.some(({name}) => name === CardName.SEARCH_FOR_LIFE));
      const answer = canSearch ? `action ${cards.indexOf(CardName.SEARCH_FOR_LIFE)}` : quickAnswer;
      asked.push({player, saveId: live.lastSaveId - 1, title: typeof input.title === 'string' ? input.title : input.title.message, text, answer});
      turn.remember(memory);
      player.process(words.response(player, input, answer));
      turn.answered(answer);
    }
    live.phase = Phase.END;
    await live.save();
    const played = db.games.get(live.id) ?? [];
    // Nobody keeps what people remember
    played.forEach((save) => save?.players.forEach((player) => delete player.botMemory));
    return {asked, played};
  }

  before(async () => {
    console.log = () => {};
    ({asked, played} = await play(4));
    action = asked.filter(({title, answer, saveId}) =>
      title === 'Take your first action' && answer !== 'pass' && asked.filter((one) => one.saveId === saveId).length === 1)[5];
  }).timeout(20_000);

  function useGame(played: ReadonlyArray<SerializedGame | undefined>) {
    useDatabase();
    const saves = [...played];
    const newest = saves[saves.length - 1];
    if (newest === undefined) {
      throw new Error('the game has no saves');
    }
    db.games.set(newest.id, saves);
    game = Game.deserialize(structuredClone(newest));
  }

  beforeEach(() => {
    console.log = () => {};
    useGame(played);
  });

  afterEach(() => {
    console.log = originalLog;
    console.warn = originalWarn;
    clearReplayCache();
    restoreTestDatabase();
    restoreTestGameLoader();
  });

  after(() => quick.stop());

  /** A save of the game, which the test may change. */
  function save(id: number): SerializedGame {
    const saves = db.games.get(game.id);
    const found = structuredClone(saves?.[id]);
    if (saves === undefined || found === undefined) {
      throw new Error(`there is no save ${id}`);
    }
    saves[id] = found;
    return found;
  }

  function newAnalyzer(bot: FakeBot): MoveAnalyzer {
    return new MoveAnalyzer(new Thinking('work=1000'), bot, () => true);
  }

  const PASS_IS_BETTER = ['pass', {first: 'pass', ahead: 0.05, error: 0.01}] as const;

  async function analyse(analyzer: MoveAnalyzer, one: Asked = action): Promise<MoveAnalysisReply> {
    const request = {saveId: one.saveId, color: one.player.color};
    expect((await analyzer.ask(game, request, 'p-asker')).status).eq('thinking');
    await analyzer.whenDone();
    return analyzer.ask(game, request, 'p-asker');
  }

  it('asks the bot the same as a bot in that seat would have been asked, with all that it remembers', async () => {
    expect(asked.some(({text}) => text.includes('\nmemory ') && text.includes('\nopened '))).is.true;
    for (const {color, id} of game.players) {
      const walk = new SeatWalk(game, color, words, (text) => quick.answer({program: '', text: 'plan work=0\n' + text, ms: 0, seed: 0}));
      const found: Array<[string, string]> = [];
      const own = asked.filter(({player}) => player.id === id);
      for (const saveId of new Set(own.map((one) => one.saveId))) {
        expect(await walk.visit(saveId, async ({text, played}) => void found.push([text, played]))).is.true;
      }
      expect(found).deep.eq(own.map(({text, answer}) => [text, answer]));
    }
  }).timeout(20_000);

  it('knows the state of games from before an option was added', async () => {
    const {saveId} = action;
    const {cardRebalance: _, ...old} = save(saveId).gameOptions;
    const [first] = save(saveId + 1).inputs ?? [];
    first.stateHash = stateHash(Object.assign(save(saveId), {gameOptions: old}));
    expect((await analyse(newAnalyzer(new FakeBot(quick, ...PASS_IS_BETTER)))).status).eq('done');
  });

  for (const recorded of ['before it was loaded', 'after it was loaded'] as const) {
    it(`knows the state of games from when all bots had one level, recorded ${recorded}`, async () => {
      const {saveId, player} = action;
      const old = save(saveId);
      Object.assign(old.gameOptions, {botLevel: 5});
      const bot = old.players.find(({id}) => id !== player.id);
      Object.assign(bot ?? {}, {isBot: true});
      const loaded = loadSandboxGame(old).serialize();
      expect(loaded.players.map(({botLevel}) => botLevel)).includes(5);
      const [first] = save(saveId + 1).inputs ?? [];
      first.stateHash = stateHash(recorded === 'before it was loaded' ? old : loaded);
      expect((await analyse(newAnalyzer(new FakeBot(quick, ...PASS_IS_BETTER)))).status).eq('done');
    });
  }

  it('says nothing about a state that is not the recorded one', async () => {
    console.warn = () => {};
    save(action.saveId).players[0].megaCredits++;
    expect((await analyse(newAnalyzer(new FakeBot(quick, ...PASS_IS_BETTER)))).status).eq('cannot');
  });

  for (const run of [
    {what: 'the same move', choice: 'played', again: {first: 'pass', ahead: 0.2, error: 0.01}, expected: ['same', 0, 1, 'best']},
    {what: 'another one that is clearly better', choice: 'pass', again: {first: 'pass', ahead: 0.05, error: 0.01}, expected: ['better', 1, 2, 'mistake']},
    {what: 'another one that could be better by luck', choice: 'pass', again: {first: 'pass', ahead: 0.05, error: 0.02}, expected: ['equal', 1, 2, 'good']},
    {what: 'another one that is hardly better', choice: 'pass', again: {first: 'pass', ahead: 0.009, error: 0.001}, expected: ['equal', 1, 2, 'good']},
    {what: 'another one that is worse when it is measured again', choice: 'pass', again: {first: 'played', ahead: 0.2, error: 0.01}, expected: ['equal', 0, 2, 'beats']},
  ] as const) {
    it('tells about ' + run.what, async () => {
      const bot = new FakeBot(quick, run.choice, run.again);
      const reply = await analyse(newAnalyzer(bot));
      if (reply.status !== 'done') {
        throw new Error(reply.status);
      }
      const [{verdict, played, thought}] = reply.analyses;
      expect([verdict, played, bot.thoughts.length, MoveGrader.grade(reply.analyses[0])]).deep.eq(run.expected);
      expect(thought.moves[1 - played].kind).eq('pass');
      expect(thought.moves[played].kind).not.eq('pass');
    });
  }

  it('asks the larger program about a game that the smaller one does not know', async () => {
    const other = await play(1, {
      randomMA: RandomMAOptionType.MANUAL,
      customMA: {milestones: ['Briber', 'Mayor', 'Gardener', 'Builder', 'Planner'], awards: ['Landlord', 'Scientist', 'Banker', 'Thermalist', 'Miner']},
    });
    useGame(other.played);
    const bot = new FakeBot(quick, ...PASS_IS_BETTER);
    const last = other.asked.findLast(({title, answer}) => title === 'Take your first action' && answer !== 'pass');
    expect((await analyse(newAnalyzer(bot), last)).status).eq('done');
    expect(bot.thoughts).has.length(2);
    expect(Array.from(bot.programs)).deep.eq(['big\n']);
  }).timeout(20_000);

  for (const run of [
    {what: 'stays', inFull: 0.05, expected: ['better', 'mistake', 3]},
    {what: 'is gone', inFull: 0.004, expected: ['equal', 'good', 3]},
  ]) {
    it('measures a lead from few games again in full, where it ' + run.what, async () => {
      const bot = new FakeBot(quick, 'pass', {first: 'pass', ahead: 0.05, error: 0.01, games: 8, inFull: run.inFull});
      const reply = await analyse(newAnalyzer(bot));
      if (reply.status !== 'done') {
        throw new Error(reply.status);
      }
      expect([reply.analyses[0].verdict, MoveGrader.grade(reply.analyses[0]), bot.thoughts.length]).deep.eq(run.expected);
    });
  }

  /** A stored result for `one`, which says that the other move was far better than the one that was played. */
  async function keepBetter(one: Asked, other: BotMove, games = 400) {
    await db.saveMoveAnalysis({gameId: game.id, saveId: one.saveId, color: one.player.color, analyses: [{
      verdict: 'better', played: 1, thought: {ended: 'sure', games, tried: 5, moves: [
        {...other, odds: [63, 90, 1.4, games, 0, 0]}, {kind: 'end', odds: [50, 87, 1.6, games, 13, 0.8]},
      ]},
    }]});
  }

  async function read(one: Asked): Promise<MoveAnalysis> {
    const reply = await newAnalyzer(new FakeBot(quick, ...PASS_IS_BETTER)).ask(game, {saveId: one.saveId, color: one.player.color}, 'p-asker');
    if (reply.status !== 'done') {
      throw new Error(reply.status);
    }
    return reply.analyses[0];
  }

  it('does not count a stored lead from few games', async () => {
    await keepBetter(action, {kind: 'heat'}, 8);
    expect(await read(action)).deep.include({verdict: 'equal'});
  });

  /** A turn with a card that the player of `action` took after it: in the same generation, or in a later one. */
  function cardPlayedAfter(isSameGeneration: boolean): [Asked, BotMove] {
    for (const one of asked.filter(({title}) => title === 'Take your first action')) {
      const later = asked.find((other) => other.player === one.player && other.saveId > one.saveId && other.answer.startsWith('play ') &&
        (save(other.saveId).generation === save(one.saveId).generation) === isSameGeneration);
      const turn: BotMove = {kind: 'play', cards: [cards[Number(later?.answer.split(' ')[1])] as CardName]};
      if (later !== undefined) {
        return [one, turn];
      }
    }
    throw new Error('nobody played a card afterwards');
  }

  for (const run of [
    {when: 'in the same generation', isSameGeneration: true, expected: 'inaccuracy'},
    {when: 'in a later generation', isSameGeneration: false, expected: 'blunder'},
  ]) {
    it('marks a move by whether the better one was made afterwards, here ' + run.when, async () => {
      const [one, turn] = cardPlayedAfter(run.isSameGeneration);
      await keepBetter(one, turn);
      expect(MoveGrader.grade(await read(one))).eq(run.expected);
      const {known} = await newAnalyzer(new FakeBot(quick, ...PASS_IS_BETTER)).open(game);
      const reply = known?.find(({color}) => color === one.player.color)?.reply;
      expect(reply).has.nested.property('summary.marked[0].grade', run.expected);
    });
  }

  it('measures the two moves again on other games', async () => {
    const bot = new FakeBot(quick, ...PASS_IS_BETTER);
    await analyse(newAnalyzer(bot));
    const [first, second] = bot.thoughts;
    expect(first.seed).not.eq(second.seed);
    expect(second.text).includes(' given=pass given=');
  });

  it('works nothing out twice, not even after a restart', async () => {
    const bot = new FakeBot(quick, ...PASS_IS_BETTER);
    const reply = await analyse(newAnalyzer(bot));
    expect(await newAnalyzer(bot).ask(game, {saveId: action.saveId, color: action.player.color}, 'p-asker')).deep.eq(reply);
    expect(bot.thoughts).has.length(2);
  });

  it('still tells what it found when that cannot be stored', async () => {
    console.warn = () => {};
    db.saveMoveAnalysis = () => Promise.reject(new Error('full'));
    expect((await analyse(newAnalyzer(new FakeBot(quick, ...PASS_IS_BETTER)))).status).eq('done');
  });

  it('stops when a bot of a running game begins to think, and waits until it has finished', async () => {
    const bot = new FakeBot(quick, ...PASS_IS_BETTER);
    const analyzer = newAnalyzer(bot);
    let isBusy = false;
    let waited = 0;
    Object.defineProperty(botRunner, 'isThinking', {configurable: true, get: () => {
      waited += isBusy ? 1 : 0;
      isBusy = isBusy && waited < 2;
      return isBusy;
    }});
    bot.next = () => new Promise((_, reject) => {
      bot.onStop = () => reject(new Error('stopped'));
      isBusy = true;
      botRunner.onThinking();
    });
    expect((await analyse(analyzer)).status).eq('done');
    Reflect.deleteProperty(botRunner, 'isThinking');
    expect(waited).eq(2);
    expect(bot.thoughts).has.length(3);
  });

  it('can be asked again after bots of running games took all the time', async () => {
    let isBusy = true;
    Object.defineProperty(botRunner, 'isThinking', {configurable: true, get: () => isBusy});
    const analyzer = new MoveAnalyzer(new Thinking('work=1000'), new FakeBot(quick, ...PASS_IS_BETTER), () => true, -1);
    const refused = await analyse(analyzer);
    isBusy = false;
    const reply = await analyse(analyzer);
    Reflect.deleteProperty(botRunner, 'isThinking');
    expect([refused.status, reply.status]).deep.eq(['busy', 'done']);
  });

  it('does not go on without the memory of the seat when there is no time to make it', async () => {
    const walk = new SeatWalk(game, action.player.color, words, () => Promise.reject(new Busy()));
    let seen = 0;
    const error = await walk.visit(action.saveId, async () => void seen++).catch((e) => e);
    expect(error).is.instanceOf(Busy);
    expect(seen).eq(0);
  });

  it('refuses a game that has not ended', async () => {
    const bot = new FakeBot(quick, ...PASS_IS_BETTER);
    const analyzer = newAnalyzer(bot);
    await analyse(analyzer);
    game.phase = Phase.ACTION;
    db.games.get(game.id)?.pop();
    clearReplayCache();
    // Not even what is known already
    expect(await analyzer.ask(game, {saveId: action.saveId, color: action.player.color}, 'p-asker')).deep.eq({status: 'cannot', reason: 'The game has not ended.'});
  });

  for (const copies of [1, 2]) {
    it(`refuses while the original still runs, through ${copies} copies`, async () => {
      const [original] = testGame(2, {}, 'original');
      await GameLoader.getInstance().add(original);
      const between: GameId = 'g-between';
      const saveOf = (id: GameId): SerializedGame => ({...save(0), clonedGamedId: '#' + id});
      db.games.set(between, [{...saveOf(original.id), id: between}, {...save(0), id: between, phase: Phase.END}]);
      db.games.get(game.id)?.splice(0, 1, saveOf(copies === 1 ? original.id : between));

      const analyzer = newAnalyzer(new FakeBot(quick, ...PASS_IS_BETTER));
      expect(await analyzer.offer(game)).deep.eq({status: 'cannot', reason: 'The game that this one was copied from is still running.'});
      original.phase = Phase.END;
      expect((await analyzer.offer(game)).status).eq('ready');
    });
  }

  it('is for the moves of people', async () => {
    const [bot, ...people] = game.players;
    Object.assign(bot, {isBot: true});
    const analyzer = newAnalyzer(new FakeBot(quick, ...PASS_IS_BETTER));
    expect(await analyzer.offer(game)).deep.eq({status: 'ready', movers: people.map(({color}) => color)});
    expect((await analyzer.ask(game, {saveId: action.saveId, color: bot.color}, 'p-asker')).status).eq('cannot');
  });

  it('says why it cannot judge a game', async () => {
    Object.assign(game.gameOptions, {boardName: BoardName.HOLLANDIA});
    expect(await newAnalyzer(new FakeBot(quick, ...PASS_IS_BETTER)).offer(game))
      .deep.eq({status: 'cannot', reason: 'Computer players can only play on Tharsis, Hellas, Elysium, Utopia Planitia, Vastitas Borealis and Terra Cimmeria.'});
  });

  describe('a whole game', () => {
    const color = () => action.player.color;
    const own = () => new Set(asked.filter(({player}) => player.id === action.player.id).map(({saveId}) => saveId));

    it('goes through all moves of a player and works nothing out twice', async () => {
      const bot = new FakeBot(quick, ...PASS_IS_BETTER);
      const analyzer = newAnalyzer(bot);
      const [started, ended] = [await analyzer.askWholeGame(game, color(), 'p-one'), await analyzer.whenDone().then(() => analyzer.askWholeGame(game, color(), 'p-one'))];
      expect(started).deep.include({status: 'thinking'});
      if (ended.status !== 'done') {
        throw new Error(ended.status);
      }
      expect(ended.summary).deep.include({moves: own().size, seen: own().size});
      expect(ended.summary.grades.mistake).is.greaterThan(0);
      expect(ended.summary.marked.map(({saveId}) => saveId)).deep.eq([...own()].filter((id) => ended.summary.marked.some(({saveId}) => saveId === id)));
      expect(ended.summary.marked).has.length(ended.summary.seen - ended.summary.unread);

      const {length} = bot.thoughts;
      expect(await newAnalyzer(bot).askWholeGame(game, color(), 'p-two')).deep.eq(ended);
      expect((await newAnalyzer(bot).ask(game, {saveId: ended.summary.differences[0].saveId, color: color()}, 'p-two')).status).eq('done');
      expect(bot.thoughts).has.length(length);
    }).timeout(20_000);

    it('tells what is known when a replay is opened, and starts nothing', async () => {
      const bot = new FakeBot(quick, ...PASS_IS_BETTER);
      const analyzer = newAnalyzer(bot);
      expect(await analyzer.open(game)).deep.include({status: 'ready', known: []});
      const [first, second] = [...own()];
      await db.saveMoveAnalysis({gameId: game.id, saveId: first, color: color(), analyses: [], whole: true});
      const partial = await analyzer.open(game);
      expect(partial.known).has.length(1);
      expect(partial.known?.[0]).deep.include({color: color()}).and.has.nested.property('reply.status', 'partial');
      expect(partial.known?.[0]).has.nested.property('reply.summary.seen', 1);
      expect(bot.thoughts).is.empty;

      bot.next = () => new Promise((_, reject) => bot.onStop = () => reject(new Error('stopped')));
      await analyzer.askWholeGame(game, color(), 'p-one');
      expect((await analyzer.open(game)).known).has.nested.property('[0].reply.status', 'thinking');
      analyzer.resetForTesting();
      bot.onStop();

      for (const saveId of [second, ...own()]) {
        await db.saveMoveAnalysis({gameId: game.id, saveId, color: color(), analyses: [], whole: true});
      }
      expect((await newAnalyzer(bot).open(game)).known).has.nested.property('[0].reply.status', 'done');
    });

    it('goes on where it was after a restart', async () => {
      const bot = new FakeBot(quick, ...PASS_IS_BETTER);
      const known = [...own()].slice(1);
      for (const saveId of known) {
        await db.saveMoveAnalysis({gameId: game.id, saveId, color: color(), analyses: [], whole: true});
      }
      const analyzer = newAnalyzer(bot);
      await analyzer.askWholeGame(game, color(), 'p-one');
      await analyzer.whenDone();
      expect(await analyzer.askWholeGame(game, color(), 'p-one')).has.nested.property('summary.unread').that.is.gte(known.length);
      expect(bot.thoughts.length).is.lessThan(5);
    });

    it('lets single moves go first, and does not count towards their limit', async () => {
      const analyzer = newAnalyzer(new FakeBot(quick, ...PASS_IS_BETTER));
      for (let saveId = 0; saveId < 60; saveId++) {
        await db.saveMoveAnalysis({gameId: game.id, saveId: 10_000 + saveId, color: color(), analyses: [], whole: true});
      }
      await analyzer.askWholeGame(game, color(), 'p-one');
      const {saveId} = action;
      let reply = await analyzer.ask(game, {saveId, color: color()}, 'p-one');
      while (reply.status === 'thinking') {
        await new Promise((resolve) => setTimeout(resolve, 2));
        reply = await analyzer.ask(game, {saveId, color: color()}, 'p-one');
      }
      expect(reply.status).eq('done');
      expect((await analyzer.askWholeGame(game, color(), 'p-one')).status).eq('thinking');
      await analyzer.whenDone();
    }).timeout(20_000);

    it('ends when the game is taken back', async () => {
      const bot = new FakeBot(quick, ...PASS_IS_BETTER);
      const analyzer = newAnalyzer(bot);
      bot.next = () => {
        game.phase = Phase.ACTION;
        return Promise.reject(new Error('gone'));
      };
      console.warn = () => {};
      await analyzer.askWholeGame(game, color(), 'p-one');
      await analyzer.whenDone();
      expect(bot.thoughts).has.length(1);
      expect(await db.getMoveAnalyses(game.id)).is.empty;
    });

    it('is refused to the same person twice at a time, and once when bots take all the time', async () => {
      let isBusy = true;
      Object.defineProperty(botRunner, 'isThinking', {configurable: true, get: () => isBusy});
      const analyzer = new MoveAnalyzer(new Thinking('work=1000'), new FakeBot(quick, ...PASS_IS_BETTER), () => true, 100);
      const other = game.players.find((player) => player.color !== color());
      const statuses = [await analyzer.askWholeGame(game, color(), 'p-one'), await analyzer.askWholeGame(game, other?.color ?? 'red', 'p-one')];
      await analyzer.whenDone();
      isBusy = false;
      statuses.push(await analyzer.askWholeGame(game, color(), 'p-one'), await analyzer.askWholeGame(game, color(), 'p-one'));
      Reflect.deleteProperty(botRunner, 'isThinking');
      expect(statuses.map(({status}) => status)).deep.eq(['thinking', 'busy', 'busy', 'thinking']);
      expect(statuses[2]).has.property('reason').that.includes('is kept').and.not.eq(statuses[1].status === 'busy' && statuses[1].reason);
      await analyzer.whenDone();
    }).timeout(20_000);

    const measured = (verdict: MoveAnalysis['verdict'], other: BotMove, ahead: number, error = 1, about?: string): MoveAnalysis => ({
      verdict, played: 1, thought: {
        ended: 'sure', games: 1, tried: 2, ...(about === undefined ? {} : {about}),
        moves: [{...other, odds: [50, 80, 1.5, 100, 0, 0]}, {kind: 'end', odds: [50, 80, 1.5, 100, ahead, error]}],
      },
    });

    it('lists the same advice for one generation once', () => {
      const play = (card: CardName, megacredits: number): BotMove => ({kind: 'play', cards: [card], paid: {megacredits}});
      const space = (id: string): BotMove => ({kind: 'space', space: id as SpaceId});
      const wholeGame = new WholeGame(game, 'red', new Map([[1, 4], [2, 4], [3, 4], [4, 5], [5, 5], [6, 5], [7, 5], [8, 5]]));
      wholeGame.add(1, [measured('better', play(CardName.BIRDS, 10), 5)]);
      wholeGame.add(2, [measured('equal', play(CardName.PETS, 10), 5), measured('better', play(CardName.BIRDS, 8), 9)]);
      wholeGame.add(3, [measured('equal', play(CardName.BIRDS, 8), 9)]);
      wholeGame.add(4, [measured('better', play(CardName.BIRDS, 10), 6)]);
      wholeGame.add(5, [measured('better', play(CardName.PETS, 10), 8)]);
      wholeGame.add(6, [measured('better', space('30'), 20, 1, 'Where?')]);
      wholeGame.add(7, [measured('better', space('31'), 19, 1, 'Where?')]);
      const {differences, grades, marked} = wholeGame.summary();
      expect(differences.map(({saveId, clearest, more}) => [saveId, clearest, more])).deep.eq([[6, 0, 0], [7, 0, 0], [2, 1, 1], [5, 0, 0], [4, 0, 0]]);
      expect(grades).deep.eq({beats: 0, best: 0, good: 2, inaccuracy: 0, mistake: 4, blunder: 2});
      expect(marked.find(({saveId}) => saveId === 2)).deep.eq({saveId: 2, grade: 'mistake'});
    });

    it('does not list a move that only came in another order', () => {
      const wholeGame = new WholeGame(game, 'red', new Map([[1, 4], [2, 4]]));
      wholeGame.add(1, [{...measured('better', {kind: 'heat'}, 20), later: true}]);
      wholeGame.add(2, [measured('better', {kind: 'pass'}, 5)]);
      expect(wholeGame.summary().differences.map(({saveId}) => saveId)).deep.eq([2]);
    });

    it('knows the generation of each move', async () => {
      const generations = await SeatWalk.generations(game, color());
      expect([...generations.keys()]).deep.eq([...own()]);
      expect(Array.from(generations)).deep.eq(Array.from(generations.keys(), (id) => [id, save(id).generation]));
    });

    it('lists the largest differences first, and uncertain ones later', () => {
      const wholeGame = new WholeGame(game, 'red', new Map(Array.from({length: 14}, (_, i) => [i, 1])));
      const analysis = (verdict: MoveAnalysis['verdict'], ahead: number) => measured(verdict, {kind: 'draft', name: String(ahead)}, ahead, ahead === 15 ? 5 : 1);
      for (let i = 0; i < 11; i++) {
        wholeGame.add(i, [analysis('better', i === 3 ? 50 : 5 + i)]);
      }
      wholeGame.add(11, [analysis('equal', 90), analysis('same', 90)]);
      wholeGame.add(12, []);
      expect(wholeGame.next).eq(13);
      const {differences, ...counts} = wholeGame.summary();
      expect(counts).deep.include({moves: 14, seen: 13, grades: {beats: 0, best: 1, good: 1, inaccuracy: 0, mistake: 4, blunder: 7}, unread: 1});
      expect(differences.map(({saveId}) => saveId)).deep.eq([3, 9, 8, 7, 6, 5, 4, 2, 10, 1]);
    });
  });

  it('takes one move at a time from each person', async () => {
    const bot = new FakeBot(quick, ...PASS_IS_BETTER);
    const analyzer = newAnalyzer(bot);
    const {color} = action.player;
    const [first, second] = asked.filter(({player}) => player.id === action.player.id);
    const ask = async (one: Asked, asker: ParticipantId) => (await analyzer.ask(game, {saveId: one.saveId, color}, asker)).status;
    expect(await ask(first, 'p-one')).eq('thinking');
    expect(await ask(second, 'p-one')).eq('busy');
    expect(await ask(first, 'p-one')).eq('thinking');
    expect(await ask(second, 'p-two')).eq('thinking');
    await analyzer.whenDone();
    expect(await ask(second, 'p-one')).eq('done');
  });

  it('takes a limited number of moves at a time', async () => {
    const bot = new FakeBot(quick, ...PASS_IS_BETTER);
    const analyzer = newAnalyzer(bot);
    bot.next = () => new Promise((_, reject) => bot.onStop = () => reject(new Error('stopped')));
    const own = asked.filter(({player}) => player.id === action.player.id).map(({saveId}) => saveId);
    const replies: Array<MoveAnalysisReply> = [];
    for (const saveId of Array.from(new Set(own)).slice(0, 11)) {
      replies.push(await analyzer.ask(game, {saveId, color: action.player.color}, `p-${saveId}`));
    }
    expect(replies.map(({status}) => status)).deep.eq([...Array(10).fill('thinking'), 'busy']);
    analyzer.resetForTesting();
    bot.onStop();
  });
});
