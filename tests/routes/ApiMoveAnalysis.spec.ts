import {expect} from 'chai';
import {MoveAnalyzer} from '@/server/analysis/MoveAnalyzer';
import {IGame} from '@/server/IGame';
import {clearReplayCache} from '@/server/replay/ReplayService';
import {ApiMoveAnalysis} from '@/server/routes/ApiMoveAnalysis';
import {statusCode} from '@/common/http/statusCode';
import {Phase} from '@/common/Phase';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {InMemoryDatabase} from '../testing/InMemoryDatabase';
import {restoreTestDatabase, setTestDatabase} from '../testing/setup';
import {MockResponse} from './HttpMocks';
import {RouteTestScaffolding} from './RouteTestScaffolding';

const NOT_ENDED = {status: 'cannot', reason: 'The game has not ended.'};

describe('ApiMoveAnalysis', () => {
  let game: IGame;
  let player: TestPlayer;

  beforeEach(() => {
    const db = new InMemoryDatabase();
    setTestDatabase(db);
    clearReplayCache();
    [game, player] = testGame(2, {judgeLink: true});
    db.games.set(game.id, [game.serialize(), {...game.serialize(), phase: Phase.END}]);
    game.phase = Phase.END;
  });

  afterEach(() => {
    delete process.env.MOVE_ANALYSIS;
    MoveAnalyzer.INSTANCE.resetForTesting();
    restoreTestDatabase();
    clearReplayCache();
  });

  async function request(id: string | undefined, body?: string): Promise<MockResponse> {
    const scaffolding = new RouteTestScaffolding();
    await scaffolding.ctx.gameLoader.add(game);
    const res = new MockResponse();
    scaffolding.url = '/api/move-analysis?id=' + id;
    if (body === undefined) {
      await scaffolding.get(ApiMoveAnalysis.INSTANCE, res);
      return res;
    }
    const done = scaffolding.post(ApiMoveAnalysis.INSTANCE, res);
    // The route reads the body once it has found the game
    await new Promise((resolve) => setImmediate(resolve));
    scaffolding.req.emitString(body);
    scaffolding.req.emitter.emit('end');
    await done;
    return res;
  }

  it('offers the moves of people in a finished game', async () => {
    const offer = JSON.parse((await request(game.spectatorId)).content);
    expect(offer).deep.eq({status: 'ready', movers: game.players.map(({color}) => color), known: []});
  });

  it('tells about a whole game', async () => {
    // Its saves have no answers of anybody
    expect(JSON.parse((await request(player.id, JSON.stringify({whole: true, color: player.color}))).content)).deep.eq({
      status: 'done', summary: {
        moves: 0, seen: 0, grades: {beats: 0, best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0}, marked: [], average: 0, unread: 0, differences: [],
      },
    });
  });

  it('can be turned off for the whole server', async () => {
    process.env.MOVE_ANALYSIS = 'off';
    expect(JSON.parse((await request(player.id)).content)).deep.eq({status: 'off'});
    expect(JSON.parse((await request(player.id, JSON.stringify({saveId: 0, color: player.color}))).content).status).eq('cannot');
  });

  for (const who of ['player', 'spectator', 'judge'] as const) {
    it('tells nothing about a running game to the ' + who, async () => {
      game.phase = Phase.ACTION;
      const id = {player: player.id, spectator: game.spectatorId, judge: game.judgeId}[who];
      expect(JSON.parse((await request(id)).content)).deep.eq(NOT_ENDED);
      expect(JSON.parse((await request(id, JSON.stringify({saveId: 0, color: player.color}))).content)).deep.eq(NOT_ENDED);
      expect(JSON.parse((await request(id, JSON.stringify({whole: true, color: player.color}))).content)).deep.eq(NOT_ENDED);
    });
  }

  for (const run of [
    {what: 'no JSON', body: '{', expected: statusCode.badRequest},
    {what: 'no move', body: '{"color":"blue"}', expected: statusCode.badRequest},
    {what: 'an unknown color', body: '{"saveId":1,"color":"neutral"}', expected: statusCode.badRequest},
    {what: 'a negative save', body: '{"saveId":-1,"color":"blue"}', expected: statusCode.badRequest},
    {what: 'a huge body', body: '{"saveId":1,"color":"blue","text":"' + 'a'.repeat(500) + '"}', expected: statusCode.contentTooLarge},
  ] as const) {
    it('refuses ' + run.what, async () => {
      expect((await request(player.id, run.body)).statusCode).eq(run.expected);
    });
  }

  it('does not know other games', async () => {
    expect((await request('p-other')).statusCode).eq(statusCode.notFound);
  });
});
