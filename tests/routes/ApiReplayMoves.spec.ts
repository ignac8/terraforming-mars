import {expect} from 'chai';
import {ApiReplayMoves} from '../../src/server/routes/ApiReplayMoves';
import {incognitoMask} from '../../src/server/incognito/IncognitoMask';
import {IGame} from '../../src/server/IGame';
import {SerializedGame} from '../../src/server/SerializedGame';
import {clearReplayCache} from '../../src/server/replay/ReplayService';
import {LogMessage} from '../../src/common/logs/LogMessage';
import {LogMessageType} from '../../src/common/logs/LogMessageType';
import {BotThought} from '../../src/common/bot/BotThought';
import {Phase} from '../../src/common/Phase';
import {ReplayMove, ReplayMovesModel} from '../../src/common/replay/ReplayModel';
import {statusCode} from '../../src/common/http/statusCode';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {InMemoryDatabase} from '../testing/InMemoryDatabase';
import {restoreTestDatabase, setTestDatabase} from '../testing/setup';
import {MockResponse} from './HttpMocks';
import {RouteTestScaffolding} from './RouteTestScaffolding';
import {storeRewoundSaves, UNDONE_LINES} from './RewoundGame';

describe('ApiReplayMoves', () => {
  let scaffolding: RouteTestScaffolding;
  let res: MockResponse;
  let db: InMemoryDatabase;
  let game: IGame;
  let player: TestPlayer;

  beforeEach(async () => {
    scaffolding = new RouteTestScaffolding();
    res = new MockResponse();
    db = new InMemoryDatabase();
    setTestDatabase(db);
    clearReplayCache();
    [game, player] = testGame(2);
    await scaffolding.ctx.gameLoader.add(game);
  });

  afterEach(() => {
    restoreTestDatabase();
    clearReplayCache();
  });

  // The newest save of a finished game is in the END phase.
  function finishGame() {
    const base: SerializedGame = game.serialize();
    db.games.set(game.id, [base, base, {...base, phase: Phase.END}]);
    game.phase = Phase.END;
  }

  it('fails when id not provided', async () => {
    scaffolding.url = '/api/replay/moves';
    await scaffolding.get(ApiReplayMoves.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).eq('Bad request: missing id parameter');
  });

  it('fails when game not found', async () => {
    scaffolding.url = '/api/replay/moves?id=p-unknown-id';
    await scaffolding.get(ApiReplayMoves.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.notFound);
  });

  it('lists moves of a finished game for a player', async () => {
    finishGame();
    scaffolding.url = '/api/replay/moves?id=' + player.id;
    await scaffolding.get(ApiReplayMoves.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.ok);
    expect(JSON.parse(res.content).status).eq('available');
  });

  it('lists moves of a finished game for a spectator', async () => {
    finishGame();
    scaffolding.url = '/api/replay/moves?id=' + game.spectatorId;
    await scaffolding.get(ApiReplayMoves.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.ok);
    expect(JSON.parse(res.content).status).eq('available');
  });

  describe('tournament access', () => {
    beforeEach(async () => {
      [game, player] = testGame(2, {judgeLink: true, playerPasswords: true});
      game.judgePassword = 'secret';
      await scaffolding.ctx.gameLoader.add(game);
    });

    it('lists moves for a judge with the right password', async () => {
      finishGame();
      scaffolding.url = `/api/replay/moves?id=${game.judgeId}&password=secret`;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      expect(res.statusCode).eq(statusCode.ok);
      expect(JSON.parse(res.content).status).eq('available');
    });

    it('shows a judge and, once the game has ended, a spectator every private log line with its owner', async () => {
      const log = [
        new LogMessage(LogMessageType.DEFAULT, 'public one', []),
        new LogMessage(LogMessageType.DEFAULT, 'private to player', [], player.id),
        new LogMessage(LogMessageType.DEFAULT, 'public two', []),
      ];
      const base: SerializedGame = game.serialize();
      db.games.set(game.id, [
        {...base, gameLog: []},
        {...base, gameLog: log.slice(0, 1)},
        {...base, gameLog: log, phase: Phase.END},
      ]);
      game.phase = Phase.END;

      scaffolding.url = `/api/replay/moves?id=${game.judgeId}&password=secret`;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      const spectatorRes = new MockResponse();
      scaffolding.url = '/api/replay/moves?id=' + game.spectatorId;
      await scaffolding.get(ApiReplayMoves.INSTANCE, spectatorRes);

      const judgeMessages: Array<LogMessage> = JSON.parse(res.content).moves.flatMap((m: ReplayMove) => m.messages);
      expect(judgeMessages.map((m) => m.message)).deep.eq(['public one', 'private to player', 'public two']);
      expect(judgeMessages.map((m) => m.owner)).deep.eq([undefined, player.color, undefined]);
      expect(res.content).not.contains(player.id);
      const spectatorMessages: Array<LogMessage> = JSON.parse(spectatorRes.content).moves.flatMap((m: ReplayMove) => m.messages);
      expect(spectatorMessages.map((m) => m.message)).deep.eq(['public one', 'private to player', 'public two']);
      expect(spectatorMessages.map((m) => m.owner)).deep.eq([undefined, player.color, undefined]);
      expect(spectatorRes.content).not.contains(player.id);
    });

    it('refuses a judge with a wrong password', async () => {
      finishGame();
      scaffolding.url = `/api/replay/moves?id=${game.judgeId}&password=wrong`;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      expect(res.statusCode).eq(statusCode.unauthorized);
    });

    it('refuses a judge without a password', async () => {
      finishGame();
      scaffolding.url = `/api/replay/moves?id=${game.judgeId}`;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      expect(res.statusCode).eq(statusCode.unauthorized);
    });

    it('does not find a judge id that belongs to no game', async () => {
      scaffolding.url = '/api/replay/moves?id=j-unknown-id&password=secret';
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      expect(res.statusCode).eq(statusCode.notFound);
    });

    it('does not claim an unclaimed player seat while the game runs', async () => {
      scaffolding.url = '/api/replay/moves?id=' + player.id;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      expect(res.statusCode).eq(statusCode.ok);
      expect(JSON.parse(res.content)).deep.eq({status: 'not-finished'});
      expect(player.password).is.undefined;
    });

    it('does not claim an unclaimed judge seat while the game runs', async () => {
      game.judgePassword = undefined;
      scaffolding.url = `/api/replay/moves?id=${game.judgeId}`;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      expect(res.statusCode).eq(statusCode.ok);
      expect(JSON.parse(res.content)).deep.eq({status: 'not-finished'});
      expect(game.judgePassword).is.undefined;
    });

    it('lets a judge into a finished game without claiming an unclaimed judge seat', async () => {
      game.judgePassword = undefined;
      finishGame();
      scaffolding.url = `/api/replay/moves?id=${game.judgeId}`;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      expect(res.statusCode).eq(statusCode.ok);
      expect(JSON.parse(res.content).status).eq('available');
      expect(game.judgePassword).is.undefined;
    });

    it('does not claim a player seat on a finished game', async () => {
      finishGame();
      scaffolding.url = '/api/replay/moves?id=' + player.id;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      expect(res.statusCode).eq(statusCode.ok);
      expect(player.password).is.undefined;
    });

    it('says not-finished to a judge with the password while the newest save is not END', async () => {
      const base: SerializedGame = game.serialize();
      db.games.set(game.id, [base, base, {...base, phase: Phase.ACTION}]);
      game.phase = Phase.END;
      scaffolding.url = `/api/replay/moves?id=${game.judgeId}&password=secret`;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      expect(res.statusCode).eq(statusCode.ok);
      expect(JSON.parse(res.content)).deep.eq({status: 'not-finished'});
    });

    it('refuses a claimed judge seat with a wrong password while the game runs, also without Judge undo', async () => {
      scaffolding.url = `/api/replay/moves?id=${game.judgeId}&password=wrong`;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      expect(res.statusCode).eq(statusCode.unauthorized);
    });

    it('answers a player with the password while the game runs', async () => {
      player.password = 'seat-secret';
      scaffolding.url = '/api/replay/moves?id=' + player.id + '&password=seat-secret';
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      expect(res.statusCode).eq(statusCode.ok);
      expect(JSON.parse(res.content)).deep.eq({status: 'not-finished'});
    });

    it('lets a player into a finished game without a password, as everywhere else', async () => {
      player.password = 'seat-secret';
      finishGame();
      scaffolding.url = '/api/replay/moves?id=' + player.id;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
      expect(res.statusCode).eq(statusCode.ok);
    });
  });

  it('rejects a game id', async () => {
    scaffolding.url = '/api/replay/moves?id=' + game.id;
    await scaffolding.get(ApiReplayMoves.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).eq('Bad request: invalid participant id');
  });

  it('says not-finished while the newest save is not in the END phase', async () => {
    const base: SerializedGame = game.serialize();
    db.games.set(game.id, [base, base, {...base, phase: Phase.ACTION}]);
    game.phase = Phase.END;
    scaffolding.url = '/api/replay/moves?id=' + player.id;
    await scaffolding.get(ApiReplayMoves.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.ok);
    expect(JSON.parse(res.content)).deep.eq({status: 'not-finished'});
  });

  it('says expired when fewer than 3 saves remain', async () => {
    const base: SerializedGame = game.serialize();
    db.games.set(game.id, [base, {...base, phase: Phase.END}]);
    game.phase = Phase.END;
    scaffolding.url = '/api/replay/moves?id=' + player.id;
    await scaffolding.get(ApiReplayMoves.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.ok);
    expect(JSON.parse(res.content)).deep.eq({status: 'expired'});
  });

  it('says not-finished for a running game', async () => {
    scaffolding.url = '/api/replay/moves?id=' + player.id;
    await scaffolding.get(ApiReplayMoves.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.ok);
    expect(JSON.parse(res.content)).deep.eq({status: 'not-finished'});
  });
  describe('a running game with history for those who may rewind', () => {
    // Every test game has the same id, so only the newest one is found.
    async function runningGame(options: Parameters<typeof testGame>[1]) {
      const [running, first] = testGame(2, {playerPasswords: true, ...options});
      await scaffolding.ctx.gameLoader.add(running);
      const base: SerializedGame = running.serialize();
      db.games.set(running.id, [base, base]);
      clearReplayCache();
      return {running, first};
    }

    async function read(query: string) {
      res = new MockResponse();
      scaffolding.url = `/api/replay/moves?${query}`;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
    }

    it('asks for a claimed seat\'s password', async () => {
      const seats = [
        {options: {judgeLink: true, judgeUndo: true}, claim: (g: IGame) => {
          g.judgePassword = 'secret';
        }, viewer: (g: IGame) => g.judgeId},
        {options: {undoOption: true}, claim: (_g: IGame, p: TestPlayer) => {
          p.password = 'secret';
        }, viewer: (_g: IGame, p: TestPlayer) => p.id},
      ];
      for (const seat of seats) {
        const {running, first} = await runningGame(seat.options);
        seat.claim(running, first);
        for (const [query, expected] of [['', statusCode.unauthorized], ['&password=wrong', statusCode.unauthorized], ['&password=secret', statusCode.ok]] as const) {
          await read(`id=${seat.viewer(running, first)}${query}`);
          expect(res.statusCode, `${JSON.stringify(seat.options)}${query}`).eq(expected);
          if (expected === statusCode.ok) {
            expect(JSON.parse(res.content).status).eq('available');
          }
        }
      }
    });

    it('does not claim a seat when it is read', async () => {
      const judged = await runningGame({judgeLink: true, judgeUndo: true});
      await read(`id=${judged.running.judgeId}`);
      expect(res.statusCode).eq(statusCode.ok);
      expect(JSON.parse(res.content).status).eq('available');
      expect(judged.running.judgePassword).is.undefined;
      const voted = await runningGame({undoOption: true});
      await read(`id=${voted.first.id}`);
      expect(res.statusCode).eq(statusCode.ok);
      expect(JSON.parse(res.content).status).eq('available');
      expect(voted.first.password).is.undefined;
    });

    it('keeps the history from a player of a game nobody may rewind, with the right password too', async () => {
      const noUndo = await runningGame({undoOption: false});
      noUndo.first.password = 'secret';
      await read(`id=${noUndo.first.id}&password=secret`);
      expect(JSON.parse(res.content)).deep.eq({status: 'not-finished'});
    });
  });

  describe('the undone moves of a rewound game', () => {
    // Every test game has the same id, so only the newest one is found.
    async function rewound(options: Parameters<typeof testGame>[1], finished: boolean) {
      const [rewoundGame, first, second] = testGame(2, {playerPasswords: true, ...options});
      await scaffolding.ctx.gameLoader.add(rewoundGame);
      storeRewoundSaves(db, rewoundGame, finished);
      clearReplayCache();
      return {game: rewoundGame, first, second};
    }

    async function read(query: string) {
      res = new MockResponse();
      scaffolding.url = `/api/replay/moves?${query}`;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
    }

    const texts = (moves: Array<{messages: Array<{message: string}>}>) => moves.flatMap((m) => m.messages.map((l) => l.message));

    for (const finished of [false, true]) {
      it(`shows the judge of a Judge undo game the undone moves when asked, ${finished ? 'after the game' : 'while it runs'}`, async () => {
        const {game: judged} = await rewound({judgeLink: true, judgeUndo: true}, finished);
        judged.judgePassword = 'secret';

        await read(`id=${judged.judgeId}&password=secret&undone=1`);
        expect(res.statusCode).eq(statusCode.ok);
        const moves: Array<ReplayMove> = JSON.parse(res.content).moves;
        expect(moves.map((m) => [m.saveId, m.undone === true])).deep.eq([[0, false], [1, false], [2, true], [3, true], [4, true], [5, false]]);
        expect(texts(moves.filter((m) => m.undone))).deep.eq(UNDONE_LINES);

        await read(`id=${judged.judgeId}&password=secret`);
        const plain: Array<ReplayMove> = JSON.parse(res.content).moves;
        expect(plain.map((m) => m.saveId)).deep.eq([0, 1, 5]);
        expect(plain.some((m) => m.undone !== undefined)).is.false;
        expect(texts(plain)).not.includes('line 5');
      });
    }

    for (const finished of [false, true]) {
      const runs = [
        {who: 'a player', options: {judgeLink: true, judgeUndo: true}, viewer: (_g: IGame, p: TestPlayer) => p.id},
        {who: 'a spectator', options: {judgeLink: true, judgeUndo: true}, viewer: (g: IGame) => g.spectatorId},
        {who: 'a vote player', options: {undoOption: true}, viewer: (_g: IGame, p: TestPlayer) => p.id},
        {who: 'the judge of a game without Judge undo', options: {judgeLink: true}, viewer: (g: IGame) => g.judgeId},
      ];
      for (const run of runs) {
        it(`refuses the undone moves to ${run.who}, ${finished ? 'after the game' : 'while it runs'}`, async () => {
          const {game: other, first} = await rewound(run.options, finished);
          await read(`id=${run.viewer(other, first)}&undone=1`);
          expect(res.statusCode).eq(statusCode.forbidden);
          expect(res.content).not.contains('line');

          // Without the parameter nobody gets a move the rewind undid.
          await read(`id=${run.viewer(other, first)}`);
          expect(res.statusCode).eq(statusCode.ok);
          const answer = JSON.parse(res.content);
          expect(texts(answer.moves ?? [])).not.includes('line 5');
          expect((answer.moves ?? []).some((m: ReplayMove) => m.undone !== undefined)).is.false;
        });
      }
    }

    describe('of a solo game', () => {
      async function solo(options: Parameters<typeof testGame>[1], finished: boolean) {
        const [soloGame, player] = testGame(1, options);
        await scaffolding.ctx.gameLoader.add(soloGame);
        storeRewoundSaves(db, soloGame, finished);
        clearReplayCache();
        return player;
      }

      for (const finished of [false, true]) {
        it(`shows the player of a solo game with Player undo the undone moves when asked, ${finished ? 'after the game' : 'while it runs'}`, async () => {
          const player = await solo({undoOption: true}, finished);

          await read(`id=${player.id}&undone=1`);
          expect(res.statusCode).eq(statusCode.ok);
          const moves: Array<ReplayMove> = JSON.parse(res.content).moves;
          expect(moves.map((m) => [m.saveId, m.undone === true])).deep.eq([[0, false], [1, false], [2, true], [3, true], [4, true], [5, false]]);
          expect(texts(moves.filter((m) => m.undone))).deep.eq(UNDONE_LINES);

          await read(`id=${player.id}`);
          const plain: Array<ReplayMove> = JSON.parse(res.content).moves;
          expect(plain.map((m) => m.saveId)).deep.eq([0, 1, 5]);
          expect(plain.some((m) => m.undone !== undefined)).is.false;
        });
      }

      it('refuses the undone moves to the player of a solo game without Player undo', async () => {
        const player = await solo({}, true);
        await read(`id=${player.id}&undone=1`);
        expect(res.statusCode).eq(statusCode.forbidden);
      });
    });

    it('checks the judge password before it shows the undone moves', async () => {
      const {game: judged} = await rewound({judgeLink: true, judgeUndo: true}, true);
      judged.judgePassword = 'secret';
      for (const query of ['&password=wrong', '']) {
        await read(`id=${judged.judgeId}${query}&undone=1`);
        expect(res.statusCode, query).eq(statusCode.unauthorized);
        expect(res.content).not.contains('line');
      }
    });
  });

  describe('what bots think', () => {
    const PASSWORD = 'secret';
    let person: TestPlayer;
    let bot: TestPlayer;
    let judged: IGame;
    let before: string;

    // The bot thought of the person. The first thought is of a saved answer, the second one of an answer since the newest save.
    async function thoughtfulGame(options: Parameters<typeof testGame>[1], finished: boolean) {
      [judged, person, bot] = testGame(3, {judgeLink: true, playerPasswords: true, ...options});
      bot.isBot = true;
      judged.judgePassword = PASSWORD;
      person.password = PASSWORD;
      await scaffolding.ctx.gameLoader.add(judged);
      const thought = (games: number): BotThought => ({ended: 'time', games, tried: 2, moves: [{kind: 'player', color: person.color}]});
      const input = (games: number) => ({
        playerId: bot.id, prompt: {type: 'player', title: ''}, response: {type: 'player', player: person.color}, stateHash: '', thought: thought(games),
      } as const);
      judged.gameLog.push(new LogMessage(LogMessageType.DEFAULT, 'secret line', [], bot.id));
      const base: SerializedGame = judged.serialize();
      const newest = {...base, inputs: [input(98765)], ...(finished ? {phase: Phase.END} : {})};
      db.games.set(judged.id, finished ? [base, newest, newest] : [base, newest]);
      if (finished) {
        judged.phase = Phase.END;
      } else {
        judged.lastSaveId = 2;
        judged.inputsSinceSave = [input(98766)];
      }
      clearReplayCache();
      before = JSON.stringify([judged.serialize(), db.games.get(judged.id)]);
    }

    async function read(query: string) {
      res = new MockResponse();
      scaffolding.url = `/api/replay/moves?${query}`;
      await scaffolding.get(ApiReplayMoves.INSTANCE, res);
    }

    function thoughts() {
      const found: ReplayMovesModel = JSON.parse(res.content);
      return found.status === 'available' ? found.moves.flatMap((move) => move.thoughts ?? []) : [];
    }

    const everyGame = [
      {},
      {undoOption: true},
      {judgeUndo: true},
      {undoOption: true, judgeUndo: true, incognito: true},
    ];
    const seats = {
      person: () => `id=${person.id}&password=${PASSWORD}`,
      other: () => `id=${judged.players[2].id}`,
      bot: () => `id=${bot.id}`,
      spectator: () => `id=${judged.spectatorId}`,
      judge: () => `id=${judged.judgeId}`,
    };

    for (const options of everyGame) {
      for (const [who, query] of [
        ['the person', () => seats.person()],
        ['the person with a wrong serverId', () => seats.person() + '&serverId=2'],
        ['the person with an empty serverId', () => seats.person() + '&serverId='],
        ['the person who asks for undone moves', () => seats.person() + '&undone=1'],
        ['another player', () => seats.other()],
        ['another player with a wrong serverId', () => seats.other() + '&serverId=2'],
        ['the seat of a bot', () => seats.bot()],
        ['the seat of a bot with a wrong serverId', () => seats.bot() + '&serverId=2'],
        ['a spectator', () => seats.spectator()],
        ['a spectator with the password of the judge', () => seats.spectator() + '&password=' + PASSWORD],
        ['a spectator with a wrong serverId', () => seats.spectator() + '&serverId=2'],
        ['the judge without the password', () => seats.judge()],
        ['the judge with a wrong password', () => seats.judge() + '&password=wrong'],
        ['the judge with a wrong serverId', () => seats.judge() + '&serverId=2'],
        ['the judge of another game', () => 'id=j-another-id&password=' + PASSWORD],
      ] as const) {
        it(`are kept from ${who} while the game runs ${JSON.stringify(options)}`, async () => {
          await thoughtfulGame(options, false);
          await read(query());
          expect(res.content).does.not.match(/thought|9876|secret line/);
          expect(JSON.stringify([judged.serialize(), db.games.get(judged.id)])).eq(before);
        });
      }

      for (const who of ['person', 'bot', 'spectator', 'judge'] as const) {
        it(`are shown to the operator from the seat of ${who} while the game runs, which writes nothing ${JSON.stringify(options)}`, async () => {
          await thoughtfulGame(options, false);
          judged.judgePassword = undefined;
          person.password = undefined;
          before = JSON.stringify([judged.serialize(), db.games.get(judged.id)]);
          await read(`id=${{person, bot, spectator: {id: judged.spectatorId}, judge: {id: judged.judgeId}}[who].id}&serverId=1`);
          expect(res.statusCode).eq(statusCode.ok);
          expect(thoughts().map(({color, thought}) => [color, thought.games])).deep.eq([[bot.color, 98765], [bot.color, 98766]]);
          expect(JSON.stringify([judged.serialize(), db.games.get(judged.id)])).eq(before);
        });
      }

      it(`are shown to the judge while the game runs, if it has a history for the judge ${JSON.stringify(options)}`, async () => {
        await thoughtfulGame(options, false);
        await read(`${seats.judge()}&password=${PASSWORD}`);
        expect(res.statusCode).eq(statusCode.ok);
        expect(thoughts().map(({thought}) => thought.games)).deep.eq(options.judgeUndo ? [98765, 98766] : []);
        if (options.incognito) {
          // By chance the hidden color can be the real one
          const hidden = judged.judgeId && incognitoMask(judged, judged.judgeId)?.colors.get(person.color);
          expect(hidden).is.not.undefined;
          expect(thoughts().every(({color, thought}) => color === bot.color && thought.moves[0].color === hidden)).is.true;
        }
      });

      for (const [who, query, expected] of [
        ['the person', () => seats.person(), statusCode.ok],
        ['another player', () => seats.other(), statusCode.ok],
        ['a spectator', () => seats.spectator(), statusCode.ok],
        ['the judge', () => `${seats.judge()}&password=${PASSWORD}`, statusCode.ok],
        ['the judge without the password', () => seats.judge(), statusCode.unauthorized],
        ['the judge with a wrong serverId', () => seats.judge() + '&serverId=2', statusCode.unauthorized],
        ['the judge of another game', () => 'id=j-another-id&password=' + PASSWORD, statusCode.notFound],
      ] as const) {
        it(`are ${expected === statusCode.ok ? 'shown to' : 'kept from'} ${who} once the game has ended ${JSON.stringify(options)}`, async () => {
          await thoughtfulGame(options, true);
          await read(query());
          expect(res.statusCode).eq(expected);
          expect(res.content.includes('98765')).eq(expected === statusCode.ok);
        });
      }
    }

    it('are kept again from everybody else when a rewind reopens a game that had ended', async () => {
      await thoughtfulGame({undoOption: true, judgeUndo: true}, true);
      await read(seats.person());
      expect(thoughts()).is.not.empty;

      judged.phase = Phase.ACTION;
      for (const query of [seats.person(), seats.other(), seats.spectator()]) {
        await read(query);
        expect(res.content).does.not.contain('98765');
      }
    });

    it('stay with the judge when a player reads the same moves after the judge', async () => {
      await thoughtfulGame({undoOption: true, judgeUndo: true}, false);
      await read(`${seats.judge()}&password=${PASSWORD}`);
      expect(thoughts()).is.not.empty;
      await read(seats.person());
      expect(JSON.parse(res.content).status).eq('available');
      expect(thoughts()).is.empty;
    });
  });
});
