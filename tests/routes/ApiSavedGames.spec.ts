import {expect} from 'chai';
import {ApiSavedGames} from '@/server/routes/ApiSavedGames';
import {BoardName} from '@/common/boards/BoardName';
import {statusCode} from '@/common/http/statusCode';
import {InMemoryDatabase} from '../testing/InMemoryDatabase';
import {restoreTestDatabase, setTestDatabase} from '../testing/setup';
import {Game} from '@/server/Game';
import {TestPlayer} from '../TestPlayer';
import {MockResponse} from './HttpMocks';
import {RouteTestScaffolding} from './RouteTestScaffolding';

describe('ApiSavedGames', () => {
  let scaffolding: RouteTestScaffolding;
  let res: MockResponse;
  let database: InMemoryDatabase;

  beforeEach(() => {
    scaffolding = new RouteTestScaffolding();
    res = new MockResponse();
    database = new InMemoryDatabase();
    setTestDatabase(database);
  });

  afterEach(() => {
    delete process.env.ONLY_THIS_DEVICE;
    restoreTestDatabase();
  });

  it('is not there on a server that others can reach', async () => {
    await scaffolding.get(ApiSavedGames.INSTANCE, res);

    expect(res.statusCode).eq(statusCode.notFound);
  });

  it('lists the saved games', async () => {
    process.env.ONLY_THIS_DEVICE = '1';
    const bot = TestPlayer.RED.newPlayer();
    bot.isBot = true;
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('game-id', [bot, player], player.id, 'spectator-id');
    await database.saveGame(game);

    await scaffolding.get(ApiSavedGames.INSTANCE, res);

    expect(JSON.parse(res.content)).deep.eq([
      {id: game.id, board: BoardName.THARSIS, generation: 1, players: 2, seat: 1, createdTimeMs: game.createdTime.getTime()},
    ]);
  });
});
