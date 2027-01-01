import {expect} from 'chai';
import {ApiGameLogs} from '../../src/server/routes/ApiGameLogs';
import {Game} from '../../src/server/Game';
import {TestPlayer} from '../TestPlayer';
import {MockResponse} from './HttpMocks';
import {RouteTestScaffolding} from './RouteTestScaffolding';
import {use} from 'chai';
import chaiAsPromised from 'chai-as-promised';
import {testGame} from '@tests/TestGame';
import {statusCode} from '@/common/http/statusCode';
import {Phase} from '@/common/Phase';
import {GameLogs} from '@/server/routes/GameLogs';
import {IGame} from '@/server/IGame';
import {LogMessage} from '@/common/logs/LogMessage';
import {LogUpdate} from '@/common/models/LogUpdate';
use(chaiAsPromised);

describe('ApiGameLogs', () => {
  let scaffolding: RouteTestScaffolding;
  let res: MockResponse;

  beforeEach(() => {
    scaffolding = new RouteTestScaffolding();
    res = new MockResponse();
  });

  it('fails when id not provided', async () => {
    scaffolding.url = '/api/game/logs';
    await scaffolding.get(ApiGameLogs.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).eq('Bad request: missing id parameter');
  });

  it('fails with invalid id', async () => {
    scaffolding.url = '/api/game/logs?id=game-id';
    await scaffolding.get(ApiGameLogs.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).eq('Bad request: invalid participant id');
  });

  it('fails when game not found', async () => {
    scaffolding.url = '/api/game/logs?id=player-invalid-id';
    await scaffolding.get(ApiGameLogs.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.notFound);
    expect(res.content).eq('Not found: game not found');
  });

  it('pulls logs when no generation provided', async () => {
    const [game, player] = testGame(1);
    scaffolding.url = '/api/game/logs?id=' + player.id;
    await scaffolding.ctx.gameLoader.add(game);
    game.log('Generation ${0}', (b) => b.forNewGeneration().number(50));
    await scaffolding.get(ApiGameLogs.INSTANCE, res);
    const messages = JSON.parse(res.content);
    expect(messages.length).gt(1);
    expect(messages[messages.length - 1].message).eq('Generation ${0}');
    expect(messages[messages.length - 1].data[0].value).eq('50');
  });

  it('pulls logs for most recent generation', async () => {
    const [game, player] = testGame(1);
    scaffolding.url = '/api/game/logs?id=' + player.id + '&generation=50';
    await scaffolding.ctx.gameLoader.add(game);
    game.log('Generation ${0}', (b) => b.forNewGeneration().number(50));
    await scaffolding.get(ApiGameLogs.INSTANCE, res);
    const messages = JSON.parse(res.content);
    expect(messages).has.length(1);
    expect(messages[messages.length - 1].message).eq('Generation ${0}');
    expect(messages[messages.length - 1].data[0].value).eq('50');
  });

  it('pulls full current generation when explicitly requested', async () => {
    const [game, player] = testGame(1);
    await scaffolding.ctx.gameLoader.add(game);

    game.gameLog.length = 0;
    game.log('Generation ${0}', (b) => b.forNewGeneration().number(1));
    for (let i = 0; i < 60; i++) {
      game.log(`Log ${i}`);
    }

    scaffolding.url = '/api/game/logs?id=' + player.id + '&generation=1';
    await scaffolding.get(ApiGameLogs.INSTANCE, res);
    const messages = JSON.parse(res.content);

    expect(messages).has.length(61);
    expect(messages[0].message).eq('Generation ${0}');
    expect(messages[messages.length - 1].message).eq('Log 59');
  });

  it('pulls logs for first generation', async () => {
    const [game, player] = testGame(1);
    scaffolding.url = '/api/game/logs?id=' + player.id;
    await scaffolding.ctx.gameLoader.add(game);
    await scaffolding.get(ApiGameLogs.INSTANCE, res);
    const messages = JSON.parse(res.content);
    expect(messages.length).gt(1);
    expect(messages[messages.length - 1].message).eq('Generation ${0}');
    expect(messages[messages.length - 1].data[0].value).eq('1');
  });

  it('pulls a generation from a log with holes', async () => {
    const [game, player] = testGame(1);
    await scaffolding.ctx.gameLoader.add(game);
    game.gameLog.length = 0;
    game.log('Generation ${0}', (b) => b.forNewGeneration().number(1));
    game.gameLog.length = 2;
    game.log('After the hole');

    scaffolding.url = '/api/game/logs?id=' + player.id + '&generation=1';
    await scaffolding.get(ApiGameLogs.INSTANCE, res);

    expect(res.statusCode).eq(statusCode.ok);
    expect(JSON.parse(res.content).map((m: {message: string}) => m.message)).deep.eq(['Generation ${0}', 'After the hole']);
  });

  it('pulls logs for missing generation', async () => {
    const [game, player] = testGame(1);
    scaffolding.url = '/api/game/logs?id=' + player.id + '&generation=2';
    await scaffolding.ctx.gameLoader.add(game);
    await scaffolding.get(ApiGameLogs.INSTANCE, res);
    const messages = JSON.parse(res.content);
    expect(messages).is.empty;
  });

  for (const query of ['', '&generation=1']) {
    for (const viewer of ['player', 'judge'] as const) {
      it(`hides the abandoned lines of a rewind from the ${viewer}${query}`, async () => {
        const [game, player] = testGame(1, {judgeLink: true});
        await scaffolding.ctx.gameLoader.add(game);
        game.gameLog.length = 0;
        for (let i = 0; i < 5; i++) {
          game.log(`Log ${i}`);
        }
        game.rewinds = [{saveId: 3, restoredSaveId: 1, logStart: 1, logEnd: 3}];

        scaffolding.url = '/api/game/logs?id=' + (viewer === 'judge' ? game.judgeId : player.id) + query;
        await scaffolding.get(ApiGameLogs.INSTANCE, res);
        expect(JSON.parse(res.content).map((m: {message: string}) => m.message)).deep.eq(['Log 0', 'Log 3', 'Log 4']);
      });
    }
  }

  it('hides the abandoned lines of a rewind from the end of game log', () => {
    const [game] = testGame(1);
    game.gameLog.length = 0;
    for (let i = 0; i < 5; i++) {
      game.log(`Log ${i}`);
    }
    game.rewinds = [{saveId: 3, restoredSaveId: 1, logStart: 1, logEnd: 3}];
    game.phase = Phase.END;

    expect(new GameLogs().getLogsForGameEnd(game)).deep.eq(['Log 0', 'Log 3', 'Log 4']);
  });

  [
    {idx: 0, color: 'Yellow'},
    {idx: 1, color: 'Orange'},
    {idx: 2, color: 'Blue'},
  ].forEach((entry) => {
    it('omits private logs for other players: ' + entry.color, async () => {
      const yellowPlayer = TestPlayer.YELLOW.newPlayer();
      const orangePlayer = TestPlayer.ORANGE.newPlayer();
      const bluePlayer = TestPlayer.BLUE.newPlayer();

      const players = [yellowPlayer, orangePlayer, bluePlayer];
      const playerUnderTest = players[entry.idx];

      const game = Game.newInstance('game-id', players, yellowPlayer.id, 'spectatorid');
      await scaffolding.ctx.gameLoader.add(game);

      // Remove logs to-date to simplify the test
      game.gameLog.length = 0;
      game.log('All players see this.');
      game.log('Yellow player sees this.', (_b) => {}, {reservedFor: yellowPlayer});
      game.log('Orange player sees this.', (_b) => {}, {reservedFor: orangePlayer});
      game.log('Blue player sees this.', (_b) => {}, {reservedFor: bluePlayer});

      scaffolding.url = '/api/game/logs?id=' + playerUnderTest.id;
      await scaffolding.get(ApiGameLogs.INSTANCE, res);
      const messages = JSON.parse(res.content);

      expect(messages).has.length(2);
      expect(messages[0].message).eq('All players see this.');
      expect(messages[1].message).eq(`${entry.color} player sees this.`);
    });
  });

  it('judge logs include private lines tagged with their owner', async () => {
    const yellowPlayer = TestPlayer.YELLOW.newPlayer();
    const orangePlayer = TestPlayer.ORANGE.newPlayer();
    const game = Game.newInstance('game-id', [yellowPlayer, orangePlayer], yellowPlayer.id, 'spectatorid', {judgeLink: true});
    await scaffolding.ctx.gameLoader.add(game);

    game.gameLog.length = 0;
    game.log('All players see this.');
    game.log('Yellow only.', (_b) => {}, {reservedFor: yellowPlayer});
    game.log('Orange only.', (_b) => {}, {reservedFor: orangePlayer});

    scaffolding.url = '/api/game/logs?id=' + game.judgeId;
    await scaffolding.get(ApiGameLogs.INSTANCE, res);
    const messages: Array<LogMessage> = JSON.parse(res.content);

    expect(messages.map((m) => m.message)).deep.eq(['All players see this.', 'Yellow only.', 'Orange only.']);
    expect(messages.map((m) => m.owner)).deep.eq([undefined, yellowPlayer.color, orangePlayer.color]);
    expect(messages.filter((m) => m.playerId !== undefined)).is.empty;
    // The stored log keeps its player ids.
    expect(game.gameLog.map((m) => m.playerId)).deep.eq([undefined, yellowPlayer.id, orangePlayer.id]);
  });

  describe('private lines', () => {
    let yellowPlayer: TestPlayer;
    let orangePlayer: TestPlayer;
    let game: IGame;

    beforeEach(async () => {
      yellowPlayer = TestPlayer.YELLOW.newPlayer();
      orangePlayer = TestPlayer.ORANGE.newPlayer();
      game = Game.newInstance('game-id', [yellowPlayer, orangePlayer], yellowPlayer.id, 'spectatorid', {judgeLink: true});
      await scaffolding.ctx.gameLoader.add(game);
      game.gameLog.length = 0;
      game.log('Generation ${0}', (b) => b.forNewGeneration().number(1));
      game.log('All players see this.');
      game.log('Yellow only.', (_b) => {}, {reservedFor: yellowPlayer});
      game.log('Orange only.', (_b) => {}, {reservedFor: orangePlayer});
    });

    async function read(id: string, query: string = '') {
      res = new MockResponse();
      scaffolding.url = '/api/game/logs?id=' + id + query;
      await scaffolding.get(ApiGameLogs.INSTANCE, res);
      expect(res.statusCode, id).eq(statusCode.ok);
      return JSON.parse(res.content) as Array<{message: string, owner?: string, playerId?: string}>;
    }

    const texts = (messages: Array<{message: string}>) => messages.map((m) => m.message).filter((m) => !m.startsWith('Generation'));

    it('keeps them from the other viewers of a running game', async () => {
      expect(texts(await read(yellowPlayer.id))).deep.eq(['All players see this.', 'Yellow only.']);
      expect(texts(await read(orangePlayer.id))).deep.eq(['All players see this.', 'Orange only.']);
      expect(texts(await read(game.spectatorId))).deep.eq(['All players see this.']);
      expect(texts(await read(game.judgeId!))).deep.eq(['All players see this.', 'Yellow only.', 'Orange only.']);
    });

    it('shows them to every viewer once the game has ended, each marked with its owner', async () => {
      game.phase = Phase.END;

      for (const id of [yellowPlayer.id, orangePlayer.id, game.spectatorId, game.judgeId!]) {
        const messages = await read(id);
        expect(texts(messages), id).deep.eq(['All players see this.', 'Yellow only.', 'Orange only.']);
        expect(messages.map((m) => m.owner), id).deep.eq([undefined, undefined, yellowPlayer.color, orangePlayer.color]);
        expect(messages.some((m) => m.playerId !== undefined), id).is.false;
      }
      // The stored log keeps its player ids.
      expect(game.gameLog.map((m) => m.playerId)).deep.eq([undefined, undefined, yellowPlayer.id, orangePlayer.id]);
    });

    it('shows them for the generation that was asked for, once the game has ended', async () => {
      game.phase = Phase.END;
      for (const id of [yellowPlayer.id, game.spectatorId]) {
        expect(texts(await read(id, '&generation=1')), id).deep.eq(['All players see this.', 'Yellow only.', 'Orange only.']);
        expect(await read(id, '&generation=2'), id).is.empty;
      }
    });

    it('does not show them to a viewer of a game that a rewind opened again', async () => {
      game.phase = Phase.END;
      expect(texts(await read(game.spectatorId))).includes('Orange only.');

      game.phase = Phase.ACTION;

      expect(texts(await read(game.spectatorId))).deep.eq(['All players see this.']);
      expect(texts(await read(yellowPlayer.id))).deep.eq(['All players see this.', 'Yellow only.']);
    });
  });

  it('judge logs refuse a wrong password once the judge password is claimed', async () => {
    const yellowPlayer = TestPlayer.YELLOW.newPlayer();
    const orangePlayer = TestPlayer.ORANGE.newPlayer();
    const game = Game.newInstance('game-id', [yellowPlayer, orangePlayer], yellowPlayer.id, 'spectatorid', {judgeLink: true});
    game.judgePassword = 'secret';
    await scaffolding.ctx.gameLoader.add(game);

    scaffolding.url = '/api/game/logs?id=' + game.judgeId + '&password=wrong';
    await scaffolding.get(ApiGameLogs.INSTANCE, res);

    expect(res.statusCode).eq(statusCode.unauthorized);
  });

  describe('the lines a rewind hid', () => {
    // A rewind of a game that was in generation 2 hid lines 2 and 3, which started generation 3.
    async function rewound(options: Parameters<typeof testGame>[1]) {
      const [game, first] = testGame(2, options);
      await scaffolding.ctx.gameLoader.add(game);
      game.gameLog.length = 0;
      game.log('Generation ${0}', (b) => b.forNewGeneration().number(2));
      game.log('Line 1');
      game.log('Generation ${0}', (b) => b.forNewGeneration().number(3));
      game.log('Line 3');
      game.log('Rewound');
      game.log('Line 5');
      game.rewinds = [{saveId: 3, restoredSaveId: 1, logStart: 2, logEnd: 4}];
      return {game, first};
    }

    async function read(query: string) {
      res = new MockResponse();
      scaffolding.url = '/api/game/logs?' + query;
      await scaffolding.get(ApiGameLogs.INSTANCE, res);
    }

    const texts = (): Array<string> => JSON.parse(res.content).map((m: {message: string}) => m.message);

    it('keeps them for the judge of a Judge undo game when asked, each marked', async () => {
      const {game} = await rewound({judgeLink: true, judgeUndo: true});
      game.judgePassword = 'secret';
      for (const generation of ['', '&generation=2']) {
        await read(`id=${game.judgeId}&password=secret&undone=1${generation}`);
        expect(res.statusCode).eq(statusCode.ok);
        const messages: Array<LogMessage> = JSON.parse(res.content);
        expect(messages.map((m) => m.message)).deep.eq(['Generation ${0}', 'Line 1', 'Generation ${0}', 'Line 3', 'Rewound', 'Line 5']);
        expect(messages.map((m) => m.undone)).deep.eq([undefined, undefined, true, true, undefined, undefined]);
        // The stored log is not marked.
        expect(game.gameLog.some((m) => m.undone !== undefined)).is.false;
      }
      // The hidden generation does not start a generation of its own, and its start does not end the one it was in.
      await read(`id=${game.judgeId}&password=secret&undone=1&generation=3`);
      expect(texts()).is.empty;
    });

    it('hides them from the judge when not asked', async () => {
      const {game} = await rewound({judgeLink: true, judgeUndo: true});
      await read(`id=${game.judgeId}&generation=2`);
      expect(texts()).deep.eq(['Generation ${0}', 'Line 1', 'Rewound', 'Line 5']);
    });

    it('refuses to show them to anyone else, and hides them without the parameter', async () => {
      const runs = [
        {who: 'a player', options: {judgeLink: true, judgeUndo: true}, viewer: (_g: IGame, p: TestPlayer) => p.id},
        {who: 'a spectator', options: {judgeLink: true, judgeUndo: true}, viewer: (g: IGame) => g.spectatorId},
        {who: 'a vote player', options: {undoOption: true}, viewer: (_g: IGame, p: TestPlayer) => p.id},
        {who: 'the judge of a game without Judge undo', options: {judgeLink: true}, viewer: (g: IGame) => g.judgeId + '&password=secret'},
      ];
      for (const run of runs) {
        const {game, first} = await rewound(run.options);
        game.judgePassword = 'secret';
        await read(`id=${run.viewer(game, first)}&undone=1&generation=2`);
        expect(res.statusCode, run.who).eq(statusCode.forbidden);
        expect(res.content).eq('forbidden');

        await read(`id=${run.viewer(game, first)}&generation=2`);
        expect(res.statusCode, run.who).eq(statusCode.ok);
        expect(texts(), run.who).deep.eq(['Generation ${0}', 'Line 1', 'Rewound', 'Line 5']);
        expect(JSON.parse(res.content).some((m: LogMessage) => m.undone !== undefined)).is.false;
      }
    });

    it('checks the judge password before it shows them', async () => {
      const {game} = await rewound({judgeLink: true, judgeUndo: true});
      game.judgePassword = 'secret';
      for (const query of ['&password=wrong', '']) {
        await read(`id=${game.judgeId}${query}&undone=1`);
        expect(res.statusCode, query).eq(statusCode.unauthorized);
      }
    });
  });

  it('refuses a seat claimed by someone else', async () => {
    const player = TestPlayer.BLACK.newPlayer();
    const game = Game.newInstance('game-id', [player], player.id, 'spectatorid', {experiment: {auth: true}});
    await scaffolding.ctx.gameLoader.add(game);
    player.owner = 'discord:111';
    scaffolding.ctx.requireLoginEnabled = true;
    scaffolding.ctx.user = {id: 'discord:222', provider: 'discord', name: 'bob'};

    scaffolding.url = '/api/game/logs?id=' + player.id;
    await scaffolding.get(ApiGameLogs.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.forbidden);
  });

  // Each run starts with a client that has lines a, b and c, with timestamps 1, 2 and 3.
  for (const run of [
    {
      description: 'first request',
      query: 'from=0',
      log: [['a', 1], ['b', 2], ['c', 3]],
      expected: {from: 0, messages: ['a', 'b', 'c'], cursor: {lines: 3, timestamp: 3, view: ''}},
    },
    {
      description: 'empty log',
      query: 'from=0',
      log: [],
      expected: {from: 0, messages: [], cursor: undefined},
    },
    {
      description: 'nothing new',
      query: 'from=3&last=3',
      log: [['a', 1], ['b', 2], ['c', 3]],
      expected: {from: 3, messages: [], cursor: {lines: 3, timestamp: 3, view: ''}},
    },
    {
      description: 'new lines',
      query: 'from=3&last=3',
      log: [['a', 1], ['b', 2], ['c', 3], ['d', 4], ['e', 5]],
      expected: {from: 3, messages: ['d', 'e'], cursor: {lines: 5, timestamp: 5, view: ''}},
    },
    {
      description: 'undo',
      query: 'from=3&last=3',
      log: [['a', 1], ['b', 2]],
      expected: {from: 0, messages: ['a', 'b'], cursor: {lines: 2, timestamp: 2, view: ''}},
    },
    {
      description: 'undo, then the same number of lines',
      query: 'from=3&last=3',
      log: [['a', 1], ['b', 2], ['x', 6]],
      expected: {from: 0, messages: ['a', 'b', 'x'], cursor: {lines: 3, timestamp: 6, view: ''}},
    },
    {
      description: 'undo, then more lines',
      query: 'from=3&last=3',
      log: [['a', 1], ['b', 2], ['x', 6], ['y', 7]],
      expected: {from: 0, messages: ['a', 'b', 'x', 'y'], cursor: {lines: 4, timestamp: 7, view: ''}},
    },
    {
      description: 'missing last',
      query: 'from=3',
      log: [['a', 1], ['b', 2], ['c', 3]],
      expected: {from: 0, messages: ['a', 'b', 'c'], cursor: {lines: 3, timestamp: 3, view: ''}},
    },
  ] as const) {
    it('pulls a log update: ' + run.description, async () => {
      const [game, player] = testGame(1);
      await scaffolding.ctx.gameLoader.add(game);
      game.gameLog.length = 0;
      for (const [message, timestamp] of run.log) {
        game.log(message);
        game.gameLog[game.gameLog.length - 1].timestamp = timestamp;
      }

      scaffolding.url = `/api/game/logs?id=${player.id}&${run.query}`;
      await scaffolding.get(ApiGameLogs.INSTANCE, res);
      const update = JSON.parse(res.content);

      expect(update.from).eq(run.expected.from);
      expect(update.messages.map((message: LogMessage) => message.message)).deep.eq(run.expected.messages);
      expect(update.cursor).deep.eq(run.expected.cursor);
    });
  }

  it('counts but omits private lines for other players in a log update', async () => {
    const [game, player, player2] = testGame(2);
    await scaffolding.ctx.gameLoader.add(game);
    game.gameLog.length = 0;
    game.log('Everyone sees this.');
    game.log('Only player 2 sees this.', (_b) => {}, {reservedFor: player2});
    game.gameLog[1].timestamp = 1234;

    scaffolding.url = '/api/game/logs?id=' + player.id + '&from=0';
    await scaffolding.get(ApiGameLogs.INSTANCE, res);
    const update = JSON.parse(res.content);

    expect(update.messages).has.length(1);
    expect(update.messages[0].message).eq('Everyone sees this.');
    expect(update.cursor).deep.eq({lines: 2, timestamp: 1234, view: ''});
  });

  describe('an update after what a viewer may see has changed', () => {
    let game: IGame;
    let player: TestPlayer;
    let cursor: LogUpdate['cursor'];

    async function update(id: string, query: string = ''): Promise<LogUpdate> {
      res = new MockResponse();
      const position = cursor === undefined ? 'from=0' : `from=${cursor.lines}&last=${cursor.timestamp}&view=${cursor.view}`;
      scaffolding.url = `/api/game/logs?id=${id}&${position}${query}`;
      await scaffolding.get(ApiGameLogs.INSTANCE, res);
      expect(res.statusCode, res.content).eq(statusCode.ok);
      const result: LogUpdate = JSON.parse(res.content);
      cursor = result.cursor;
      return result;
    }

    const read = (result: LogUpdate) => [result.from, ...result.messages.map((message) => message.message)];

    beforeEach(async () => {
      cursor = undefined;
      let player2: TestPlayer;
      [game, player, player2] = testGame(2, {judgeLink: true, judgeUndo: true});
      await scaffolding.ctx.gameLoader.add(game);
      game.gameLog.length = 0;
      game.log('a');
      game.log('b', (_b) => {}, {reservedFor: player2});
      game.log('c');
    });

    it('sends the whole log once the game has ended, when private lines are no longer hidden', async () => {
      expect(read(await update(player.id))).deep.eq([0, 'a', 'c']);

      game.log('d');
      game.phase = Phase.END;
      const ended = await update(player.id);

      expect(read(ended)).deep.eq([0, 'a', 'b', 'c', 'd']);
      expect(ended.messages[1].owner).eq(game.players[1].color);
      expect(ended.messages.some((message) => message.playerId !== undefined)).is.false;
      expect(read(await update(player.id))).deep.eq([4]);
    });

    it('sends the whole log after a rewind, without the lines it hid, and then only new ones', async () => {
      await update(player.id);

      game.log('rewound');
      game.rewinds = [{saveId: 3, restoredSaveId: 1, logStart: 2, logEnd: 3}];
      expect(read(await update(player.id))).deep.eq([0, 'a', 'rewound']);

      game.log('e');
      expect(read(await update(player.id))).deep.eq([4, 'e']);
    });

    it('sends the judge the whole log when the judge asks for the lines that a rewind hid', async () => {
      game.judgePassword = 'secret';
      game.rewinds = [{saveId: 3, restoredSaveId: 1, logStart: 2, logEnd: 3}];
      expect(read(await update(game.judgeId!, '&password=secret'))).deep.eq([0, 'a', 'b']);

      const all = await update(game.judgeId!, '&password=secret&undone=1');
      expect(read(all)).deep.eq([0, 'a', 'b', 'c']);
      expect(all.messages.map((message) => message.undone)).deep.eq([undefined, undefined, true]);
      expect(read(await update(game.judgeId!, '&password=secret&undone=1'))).deep.eq([3]);
    });
  });
});
