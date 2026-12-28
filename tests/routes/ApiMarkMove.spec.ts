import {expect} from 'chai';
import {ApiMarkMove} from '@/server/routes/ApiMarkMove';
import {ApiMoveMarks} from '@/server/routes/ApiMoveMarks';
import {IGame} from '@/server/IGame';
import {SerializedGame} from '@/server/SerializedGame';
import {clearReplayCache} from '@/server/replay/ReplayService';
import {RecordedInput} from '@/server/rewind/RecordedInput';
import {BotThought} from '@/common/bot/BotThought';
import {statusCode} from '@/common/http/statusCode';
import {Phase} from '@/common/Phase';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {InMemoryDatabase} from '../testing/InMemoryDatabase';
import {restoreTestDatabase, setTestDatabase} from '../testing/setup';
import {MockResponse} from './HttpMocks';
import {RouteTestScaffolding} from './RouteTestScaffolding';

const viewer = (n: number) => n.toString(16).padStart(32, '0');
const thought: BotThought = {ended: 'time', games: 9, tried: 2, moves: [{kind: 'pass'}, {kind: 'heat'}], version: 'abc1234'};
/** Marks the move that the bot made from save 1. */
const mark = {action: 'mark', viewer: viewer(1), saveId: 1, thought: 0, answer: {better: 1, text: ' too\n early '}};

describe('ApiMarkMove', () => {
  let db: InMemoryDatabase;
  let game: IGame;
  let player: TestPlayer;
  let bot: TestPlayer;

  beforeEach(() => {
    db = new InMemoryDatabase();
    setTestDatabase(db);
    clearReplayCache();
    [game, player, bot] = testGame(2, {judgeLink: true});
    const base: SerializedGame = game.serialize();
    const input: RecordedInput = {playerId: bot.id, prompt: {type: 'or', title: ''}, response: {type: 'option'}, stateHash: '', thought};
    db.games.set(game.id, [base, base, {...base, inputs: [input]}, {...base, phase: Phase.END}]);
    game.phase = Phase.END;
  });

  afterEach(() => {
    restoreTestDatabase();
    clearReplayCache();
  });

  async function post(body: unknown, id: string | undefined = player.id): Promise<MockResponse> {
    const scaffolding = new RouteTestScaffolding();
    await scaffolding.ctx.gameLoader.add(game);
    const res = new MockResponse();
    scaffolding.url = '/api/replay/mark?id=' + id;
    const done = scaffolding.post(ApiMarkMove.INSTANCE, res);
    // The route reads the body once it has found the game
    await new Promise((resolve) => setImmediate(resolve));
    scaffolding.req.emitString(typeof body === 'string' ? body : JSON.stringify(body));
    scaffolding.req.emitter.emit('end');
    await done;
    return res;
  }

  it('keeps what was marked, without the secret of the viewer', async () => {
    expect((await post(mark)).statusCode).eq(statusCode.ok);
    const [kept, ...others] = await db.getMoveMarks();
    expect(others).is.empty;
    expect(kept).deep.include({gameId: game.id, saveId: 1, index: 0, color: bot.color, better: {kind: 'heat'}, text: 'too early', thought});
    expect(JSON.stringify(kept)).does.not.include(mark.viewer);
  });

  it('keeps one mark for each viewer, who can take it back', async () => {
    await post(mark);
    await post({...mark, answer: {}});
    await post({...mark, viewer: viewer(2)}, game.spectatorId);
    expect((await db.getMoveMarks()).map(({better}) => better?.kind)).has.members([undefined, 'heat']);

    await post({action: 'unmark', viewer: viewer(2), saveId: 1, thought: 0});
    expect((await db.getMoveMarks()).map(({better}) => better?.kind)).deep.eq([undefined]);
  });

  it('refuses more marks once a game has 100, but lets viewers change theirs', async () => {
    for (let n = 1; n <= 100; n++) {
      await post({...mark, viewer: viewer(n)});
    }
    expect((await post({...mark, viewer: viewer(101)})).statusCode).eq(statusCode.badRequest);
    expect((await post(mark)).statusCode).eq(statusCode.ok);
    expect(await db.getMoveMarks()).has.length(100);
  });

  for (const run of [
    {what: 'no JSON', body: '{', expected: statusCode.badRequest},
    {what: 'a viewer without a secret', body: {...mark, viewer: 'me'}, expected: statusCode.badRequest},
    {what: 'a text that is too long', body: {...mark, answer: {text: 'a'.repeat(201)}}, expected: statusCode.badRequest},
    {what: 'a huge body', body: {...mark, answer: {text: 'a'.repeat(5000)}}, expected: statusCode.contentTooLarge},
    {what: 'the move that the bot made', body: {...mark, answer: {better: 0}}, expected: statusCode.badRequest},
    {what: 'a better move that was not considered', body: {...mark, answer: {better: 2}}, expected: statusCode.notFound},
    {what: 'a move without a thought', body: {...mark, saveId: 0}, expected: statusCode.notFound},
    {what: 'another thought', body: {...mark, thought: 1}, expected: statusCode.notFound},
  ] as const) {
    it('refuses ' + run.what, async () => {
      expect((await post(run.body)).statusCode).eq(run.expected);
      expect(await db.getMoveMarks()).is.empty;
    });
  }

  it('refuses marks while the game runs', async () => {
    game.phase = Phase.ACTION;
    expect((await post(mark)).statusCode).eq(statusCode.badRequest);
    expect(await db.getMoveMarks()).is.empty;
  });

  it('refuses a judge link without the password once the seat is claimed', async () => {
    game.judgePassword = 'secret';
    expect((await post(mark, game.judgeId)).statusCode).eq(statusCode.unauthorized);
    expect((await post(mark, game.judgeId + '&password=secret')).statusCode).eq(statusCode.ok);
  });

  it('gives the positions of the marks of one game to the operator of the server', async () => {
    await post(mark);
    const scaffolding = new RouteTestScaffolding();
    const res = new MockResponse();
    scaffolding.url = '/api/move-marks?serverId=1&id=' + game.id;
    await scaffolding.get(ApiMoveMarks.INSTANCE, res);
    const [{text, position}] = JSON.parse(res.content);
    expect(text).eq('too early');
    expect(position.save.id).eq(game.id);
    expect(position.answers[0].thought).deep.eq(thought);
  });

  it('keeps a mark whose position cannot be stored', async () => {
    db.saveMarkedPosition = () => Promise.reject(new Error('full'));
    expect((await post(mark)).statusCode).eq(statusCode.ok);
    expect(await db.getMarksWithoutPosition()).has.length(1);
  });

  for (const run of [
    {url: '/api/move-marks', expected: statusCode.forbidden},
    {url: '/api/move-marks?id=g1', expected: statusCode.forbidden},
    {url: '/api/move-marks?serverId=1', expected: statusCode.ok},
  ] as const) {
    it('lists the marks only for the operator of the server ' + JSON.stringify(run), async () => {
      await post(mark);
      const scaffolding = new RouteTestScaffolding();
      const res = new MockResponse();
      scaffolding.url = run.url;
      await scaffolding.get(ApiMoveMarks.INSTANCE, res);
      expect(res.statusCode).eq(run.expected);
      expect(res.content.includes('too early')).eq(run.expected === statusCode.ok);
    });
  }
});
