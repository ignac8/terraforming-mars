import {expect} from 'chai';
import {testGame} from '../TestGame';
import {OrOptions} from '../../src/server/inputs/OrOptions';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {cast} from '../../src/common/utils/utils';
import {TestPlayer} from '../TestPlayer';
import {IGame} from '../../src/server/IGame';
import {SerializedGame} from '../../src/server/SerializedGame';
import {clearReplayCache, forgetReplay, getReplayMoves, isFinished, loadReplayState} from '../../src/server/replay/ReplayService';
import {RouteError} from '../../src/server/routes/RouteError';
import {LogMessage} from '../../src/common/logs/LogMessage';
import {LogMessageType} from '../../src/common/logs/LogMessageType';
import {Phase} from '../../src/common/Phase';
import {PlayerId} from '../../src/common/Types';
import {ReplayMove, ReplayMovesModel} from '../../src/common/replay/ReplayModel';
import {InMemoryDatabase} from '../testing/InMemoryDatabase';
import {SnapshotDatabase} from '../testing/SnapshotDatabase';
import {restoreTestDatabase, setTestDatabase} from '../testing/setup';

describe('ReplayService', () => {
  let db: InMemoryDatabase;
  let game: IGame;
  let player: TestPlayer;
  let player2: TestPlayer;
  let base: SerializedGame;
  let warnings: Array<Array<unknown>>;
  const originalWarn = console.warn;

  beforeEach(() => {
    warnings = [];
    console.warn = (...args: Array<unknown>) => {
      warnings.push(args);
    };
    db = new InMemoryDatabase();
    setTestDatabase(db);
    clearReplayCache();
    [game, player, player2] = testGame(2);
    base = game.serialize();
  });

  afterEach(() => {
    console.warn = originalWarn;
    restoreTestDatabase();
    clearReplayCache();
  });

  // The log of the final save: message i reads `line i`.
  function logOf(length: number, privateTo: Map<number, PlayerId> = new Map()): Array<LogMessage> {
    return Array.from({length}, (_, i) => new LogMessage(LogMessageType.DEFAULT, `line ${i}`, [], privateTo.get(i)));
  }

  function row(log: Array<LogMessage>, length: number, generation: number = 1): SerializedGame {
    return {...base, generation, gameLog: log.slice(0, length)};
  }

  // Stores rows at the given save ids and marks the live game as finished.
  function storeSaves(saves: Array<[number, SerializedGame]>) {
    const rows: Array<SerializedGame | undefined> = [];
    for (const [saveId, save] of saves) {
      rows[saveId] = save;
    }
    // The newest save of a finished game is in the END phase.
    const last = rows.length - 1;
    rows[last] = {...rows[last]!, phase: Phase.END};
    db.games.set(game.id, rows);
    game.phase = Phase.END;
  }

  function storeLengths(lengths: Array<number>, privateTo?: Map<number, PlayerId>) {
    const log = logOf(Math.max(...lengths), privateTo);
    storeSaves(lengths.map((n, idx) => [idx, row(log, n)]));
  }

  async function moves(viewerId: string = player.id): Promise<Array<ReplayMove>> {
    const r = await getReplayMoves(game, viewerId as PlayerId);
    expect(r.status).eq('available');
    return (r as {moves: Array<ReplayMove>}).moves;
  }

  it('refuses a game that is still running', async () => {
    storeLengths([0, 2, 5]);
    game.phase = Phase.ACTION;
    expect(await getReplayMoves(game, player.id)).deep.eq({status: 'not-finished'});
  });

  it('lists one move per save, collapsing duplicate saves', async () => {
    storeLengths([0, 2, 5, 5, 9]);
    const r = await getReplayMoves(game, player.id);
    expect(r.status).eq('available');
    const list = (r as {moves: Array<ReplayMove>}).moves;
    expect(list.map((m) => m.saveId)).deep.eq([0, 1, 3, 4]);
    expect(list.map((m) => m.messages.length)).deep.eq([2, 3, 4, 0]);
    expect(list[1].messages.map((m) => m.message)).deep.eq(['line 2', 'line 3', 'line 4']);
  });

  it('shows every viewer of a finished game every private line, each marked with its owner', async () => {
    // Line 0 is public, 1 is private to player, 2 is private to player2, 3 is public.
    storeLengths([0, 4, 4, 4], new Map([[1, player.id], [2, player2.id]]));
    for (const viewer of [player.id, player2.id, 's-spectator']) {
      const messages = (await moves(viewer))[0].messages;
      expect(messages.map((m) => m.message), viewer).deep.eq(['line 0', 'line 1', 'line 2', 'line 3']);
      expect(messages.map((m) => m.owner), viewer).deep.eq([undefined, player.color, player2.color, undefined]);
      expect(messages.some((m) => m.playerId !== undefined), viewer).is.false;
    }
  });

  describe('for a judge', () => {
    beforeEach(() => {
      [game, player, player2] = testGame(2, {judgeLink: true});
      base = game.serialize();
      // Line 0 is public, 1 is private to player, 2 is private to player2, 3 is public.
      storeLengths([0, 4, 4, 4], new Map([[1, player.id], [2, player2.id]]));
    });

    it('shows every line, each private one marked with its owner', async () => {
      const messages = (await moves(game.judgeId))[0].messages;
      expect(messages.map((m) => m.message)).deep.eq(['line 0', 'line 1', 'line 2', 'line 3']);
      expect(messages.map((m) => m.owner)).deep.eq([undefined, player.color, player2.color, undefined]);
    });

    it('never shows a player id, to anyone', async () => {
      for (const viewer of [game.judgeId, player.id, player2.id, game.spectatorId]) {
        const list = await moves(viewer);
        const json = JSON.stringify(list);
        expect(json, viewer).not.contains(player.id);
        expect(json, viewer).not.contains(player2.id);
        expect(list[0].messages.some((m) => m.playerId !== undefined), viewer).is.false;
      }
    });

    it('gives players and spectators of a finished game what it gives the judge', async () => {
      const forJudge = JSON.stringify(await moves(game.judgeId));
      for (const viewer of [player.id, player2.id, game.spectatorId]) {
        expect(JSON.stringify(await moves(viewer)), viewer).eq(forJudge);
      }
    });
  });

  it('marks copies of the lines for a viewer and leaves the stored lines as they were', async () => {
    storeLengths([0, 4, 4, 4], new Map([[1, player.id]]));
    const stored = db.games.get(game.id)!.at(-1)!.gameLog;

    const first = (await moves(player2.id))[0].messages[1];
    expect(first.owner).eq(player.color);
    expect(first.playerId).is.undefined;

    expect(stored[1].playerId).eq(player.id);
    expect(stored[1].owner).is.undefined;
    expect((await moves(player.id))[0].messages[1]).not.eq(first);
  });

  it('waits for the END save and does not cache the list built before it', async () => {
    const log = logOf(9);
    // The live game is already in END but the final save has not been written yet.
    const rows: Array<SerializedGame | undefined> = [
      {...row(log, 0), phase: Phase.ACTION},
      {...row(log, 4), phase: Phase.ACTION},
      {...row(log, 7), phase: Phase.ACTION},
    ];
    db.games.set(game.id, rows);
    game.phase = Phase.END;
    expect(await getReplayMoves(game, player.id)).deep.eq({status: 'not-finished'});

    rows.push({...row(log, 9), phase: Phase.END});
    const list = await moves();
    expect(list.map((m) => m.saveId)).deep.eq([0, 1, 2, 3]);
    expect(list.map((m) => m.messages.length)).deep.eq([4, 3, 2, 0]);
  });

  it('reads only the newest save while the END save has not landed', async () => {
    const log = logOf(9);
    const rows: Array<SerializedGame | undefined> = [0, 3, 6, 8].map((n) => ({...row(log, n), phase: Phase.ACTION}));
    db.games.set(game.id, rows);
    game.phase = Phase.END;
    const reads: Array<number> = [];
    const getGameVersion = db.getGameVersion.bind(db);
    db.getGameVersion = (gameId, saveId) => {
      reads.push(saveId);
      return getGameVersion(gameId, saveId);
    };
    expect(await getReplayMoves(game, player.id)).deep.eq({status: 'not-finished'});
    expect(reads).deep.eq([3]);
  });

  it('reports expired once only the first and last save remain', async () => {
    const log = logOf(9);
    storeSaves([[0, row(log, 0)], [9, row(log, 9)]]);
    expect(await getReplayMoves(game, player.id)).deep.eq({status: 'expired'});
  });

  it('sorts save ids numerically, not as text', async () => {
    const log = logOf(30);
    storeSaves([[2, row(log, 4)], [10, row(log, 20)], [9, row(log, 10)], [0, row(log, 0)]]);
    expect((await moves()).map((m) => m.saveId)).deep.eq([0, 2, 9, 10]);
  });

  it('works with gaps from saves trimmed before this shipped', async () => {
    const log = logOf(20);
    storeSaves([[0, row(log, 0)], [57, row(log, 5)], [58, row(log, 12)], [59, row(log, 20)]]);
    expect((await moves()).map((m) => m.saveId)).deep.eq([0, 57, 58, 59]);
  });

  it('keeps the last save even when it repeats the previous log length', async () => {
    storeLengths([0, 3, 3]);
    expect((await moves()).map((m) => m.saveId)).deep.eq([0, 2]);
  });

  it('caches the move list of a finished game', async () => {
    storeLengths([0, 2, 5]);
    const first = await getReplayMoves(game, player.id);
    db.games.delete(game.id);
    expect(await getReplayMoves(game, player.id)).deep.eq(first);
  });

  it('builds the move list once per game, whoever asks', async () => {
    storeLengths([0, 2, 5]);
    await getReplayMoves(game, player.id);
    db.games.delete(game.id);
    expect((await getReplayMoves(game, player2.id)).status).eq('available');
    expect((await getReplayMoves(game, 's-spectator' as PlayerId)).status).eq('available');
  });

  it('answers not-finished for a cached game that runs again', async () => {
    storeLengths([0, 2, 5]);
    expect((await getReplayMoves(game, player.id)).status).eq('available');
    game.phase = Phase.ACTION;
    expect(await getReplayMoves(game, player.id)).deep.eq({status: 'not-finished'});
  });

  it('forgetReplay makes a rolled back game read its saves again', async () => {
    storeLengths([0, 2, 5, 9]);
    const other = testGame(2, {}, '-other')[0];
    db.games.set(other.id, [...db.games.get(game.id)!]);
    other.phase = Phase.END;
    expect(await moves()).has.length(4);
    const otherList = await getReplayMoves(other, other.playersInGenerationOrder[0].id);
    // The rollback removes the END save.
    db.games.get(game.id)!.pop();

    await db.saveMoveAnalysis({gameId: game.id, saveId: 1, color: 'blue', analyses: []});
    forgetReplay(game.id);
    expect(await db.getMoveAnalyses(game.id)).is.empty;

    expect(await getReplayMoves(game, player.id)).deep.eq({status: 'not-finished'});
    expect(await getReplayMoves(other, other.playersInGenerationOrder[0].id)).deep.eq(otherList);
  });

  it('drops the oldest cached game past 50 games', async () => {
    storeLengths([0, 2, 5]);
    const copy = db.games.get(game.id)!;
    function other(i: number): IGame {
      db.games.set(`g-${i}`, copy);
      return {id: `g-${i}`, phase: Phase.END, players: [], gameOptions: {undoOption: false}} as unknown as IGame;
    }
    const first = other(0);
    await getReplayMoves(first, player.id);
    for (let i = 1; i < 50; i++) {
      await getReplayMoves(other(i), player.id);
    }
    let reads = 0;
    const getGameVersion = db.getGameVersion.bind(db);
    db.getGameVersion = (gameId, saveId) => {
      reads++;
      return getGameVersion(gameId, saveId);
    };
    // Still 50 games, so the first one is cached.
    await getReplayMoves(first, player.id);
    expect(reads).eq(0);
    await getReplayMoves(other(50), player.id);
    reads = 0;
    // The 51st game pushed the first one out, so it is built again from the saves.
    await getReplayMoves(first, player.id);
    expect(reads).greaterThan(0);
  });

  it('reads each save once for viewers who ask at the same time', async () => {
    storeLengths([0, 2, 5, 9]);
    const reads: Array<number> = [];
    const getGameVersion = db.getGameVersion.bind(db);
    db.getGameVersion = (gameId, saveId) => {
      reads.push(saveId);
      return getGameVersion(gameId, saveId);
    };
    const results = await Promise.all([
      getReplayMoves(game, player.id),
      getReplayMoves(game, player2.id),
      getReplayMoves(game, 's-spectator' as PlayerId),
    ]);
    for (const r of results) {
      expect(r.status).eq('available');
    }
    expect(reads.sort()).deep.eq([0, 1, 2, 3]);
  });

  it('gives each concurrent viewer of a finished game every line', async () => {
    storeLengths([0, 4, 4, 4], new Map([[1, player.id], [2, player2.id]]));
    const results = await Promise.all([
      getReplayMoves(game, player.id),
      getReplayMoves(game, player2.id),
      getReplayMoves(game, 's-spectator' as PlayerId),
    ]);
    const lines = (r: ReplayMovesModel) => (r as {moves: Array<ReplayMove>}).moves[0].messages.map((m) => m.message);
    for (const result of results) {
      expect(lines(result)).deep.eq(['line 0', 'line 1', 'line 2', 'line 3']);
    }
  });

  it('does not hand one viewer the message array of another', async () => {
    storeLengths([0, 4, 4, 4]);
    const a = await getReplayMoves(game, player.id) as {moves: Array<ReplayMove>};
    const b = await getReplayMoves(game, player2.id) as {moves: Array<ReplayMove>};
    expect(a.moves[0].messages).not.eq(b.moves[0].messages);
  });

  it('shares a failed build, then builds again on the next request', async () => {
    storeLengths([0, 2, 5]);
    const getGameVersion = db.getGameVersion.bind(db);
    db.getGameVersion = () => Promise.reject(new Error('Game not found'));
    const failures = await Promise.all([
      errorOf(getReplayMoves(game, player.id)),
      errorOf(getReplayMoves(game, player2.id)),
    ]);
    for (const e of failures) {
      expect(e).instanceOf(RouteError);
    }

    db.getGameVersion = getGameVersion;
    expect((await moves()).map((m) => m.saveId)).deep.eq([0, 1, 2]);
  });

  it('does not cache a build that forgetReplay superseded', async () => {
    storeLengths([0, 2, 5]);
    const rows = db.games.get(game.id)!;
    const getGameVersion = db.getGameVersion.bind(db);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    db.getGameVersion = async (gameId, saveId) => {
      const save = await getGameVersion(gameId, saveId);
      // Only the last read waits, so the build has the whole old list by then.
      if (saveId === 2) {
        await gate;
      }
      return save;
    };
    const stale = getReplayMoves(game, player.id);
    for (let i = 0; i < 5; i++) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    // A rollback replaces the saves while the build is still reading.
    forgetReplay(game.id);
    rows.pop();
    release();
    // The request that was waiting still gets the list it asked for.
    expect((await stale).status).eq('available');

    db.getGameVersion = getGameVersion;
    expect(await getReplayMoves(game, player.id)).deep.eq({status: 'not-finished'});
  });

  it('does not change the live game', async () => {
    storeLengths([0, 2, 5]);
    const before = JSON.stringify(game.serialize());
    await getReplayMoves(game, player.id);
    await loadReplayState(game, 1);
    expect(JSON.stringify(game.serialize())).eq(before);
  });

  it('loadReplayState returns a sandbox game at that save', async () => {
    const log = logOf(5);
    storeSaves([[0, row(log, 0, 1)], [1, row(log, 2, 4)], [2, row(log, 5, 6)]]);
    const replayed = await loadReplayState(game, 1);
    expect(replayed.isSandbox).is.true;
    expect(replayed.generation).eq(4);
  });

  it('loadReplayState answers notFound for an abandoned save that is already cached', async () => {
    storeLengths([0, 2, 4, 5]);
    await loadReplayState(game, 1);
    game.rewinds = [{saveId: 2, restoredSaveId: 1, logStart: 2, logEnd: 3}];
    expect(await errorOf(loadReplayState(game, 1))).deep.include({kind: 'notFound'});
  });

  describe('after a rewind', () => {
    beforeEach(() => {
      // Save 2 restored save 1, so saves 1 up to 2 are the abandoned line.
      storeLengths([0, 2, 4, 5]);
      const rows = db.games.get(game.id)!;
      const rewinds = [{saveId: 2, restoredSaveId: 1, logStart: 2, logEnd: 3}];
      rows[3] = {...rows[3]!, rewinds};
      game.rewinds = rewinds;
    });

    it('lists only the saves of the line that was kept', async () => {
      expect((await moves()).map((m) => m.saveId)).deep.eq([0, 2, 3]);
    });

    it('loadReplayState answers notFound for an abandoned save', async () => {
      expect(await errorOf(loadReplayState(game, 1))).deep.include({kind: 'notFound'});
      expect((await loadReplayState(game, 2)).isSandbox).is.true;
    });

    it('loadReplayState loads an abandoned save when asked, and still refuses it to the next request', async () => {
      expect((await loadReplayState(game, 1, {undone: true})).isSandbox).is.true;
      expect(await errorOf(loadReplayState(game, 1))).deep.include({kind: 'notFound'});
    });

    it('lists the undone moves for the judge of a Judge undo game, and refuses everyone else', async () => {
      [game, player] = testGame(2, {judgeLink: true, judgeUndo: true});
      base = game.serialize();
      storeLengths([0, 2, 4, 5]);
      const rewinds = [{saveId: 2, restoredSaveId: 1, logStart: 2, logEnd: 3}];
      db.games.get(game.id)![3] = {...db.games.get(game.id)![3]!, rewinds};
      game.rewinds = rewinds;

      const listed = await getReplayMoves(game, game.judgeId!, {undone: true}) as Extract<ReplayMovesModel, {status: 'available'}>;
      expect(listed.moves.map((m) => [m.saveId, m.undone])).deep.eq([[0, undefined], [1, true], [2, undefined], [3, undefined]]);
      for (const viewer of [player.id, game.spectatorId]) {
        expect(await errorOf(getReplayMoves(game, viewer, {undone: true}))).deep.include({kind: 'forbidden'});
      }
    });
  });

  describe('a running game', () => {
    let sdb: SnapshotDatabase;

    beforeEach(() => {
      sdb = new SnapshotDatabase();
      setTestDatabase(sdb);
    });

    // Converts plants into a greenery, an action that saves the game when the next one is taken.
    function act(who: TestPlayer) {
      who.plants = 8;
      who.popWaitingFor();
      who.takeAction();
      const action = cast(who.getWaitingFor(), OrOptions);
      const index = action.options.findIndex((option) => option instanceof SelectSpace);
      const select = cast(action.options[index], SelectSpace);
      who.process({type: 'or', index, response: {type: 'space', spaceId: select.spaces[0].id}});
    }

    function countReads() {
      const reads: Array<number> = [];
      const getGameVersion = sdb.getGameVersion.bind(sdb);
      sdb.getGameVersion = (gameId, saveId) => {
        reads.push(saveId);
        return getGameVersion(gameId, saveId);
      };
      return reads;
    }

    it('lists the moves for its player with Player undo', async () => {
      const [solo, soloPlayer] = testGame(1, {undoOption: true});
      act(soloPlayer);
      act(soloPlayer);
      const r = await getReplayMoves(solo, soloPlayer.id);
      expect(r).to.include({status: 'available', finished: false, canRewind: true, defaultViewAs: soloPlayer.color});
      expect((r as {moves: Array<ReplayMove>}).moves).is.not.empty;
    });

    // Every test game has the same id, so each one starts from an empty database and replay cache.
    function freshDatabase() {
      sdb = new SnapshotDatabase();
      setTestDatabase(sdb);
      clearReplayCache();
    }

    it('lists the moves for everyone who may rewind it', async () => {
      const runs = [
        {options: {judgeLink: true, judgeUndo: true}, viewer: (g: IGame) => g.judgeId!, expected: () => ({canRewind: true, canVoteRewind: false, defaultViewAs: 'all'})},
        {options: {undoOption: true}, viewer: (_g: IGame, p: TestPlayer) => p.id, expected: (p: TestPlayer) => ({canRewind: false, canVoteRewind: true, defaultViewAs: p.color})},
        {options: {undoOption: true}, viewer: (_g: IGame, _p: TestPlayer, p2: TestPlayer) => p2.id, expected: (_p: TestPlayer, p2: TestPlayer) => ({canRewind: false, canVoteRewind: true, defaultViewAs: p2.color})},
      ];
      for (const run of runs) {
        freshDatabase();
        const [g, p, p2] = testGame(2, run.options);
        act(p);
        act(p);
        const r = await getReplayMoves(g, run.viewer(g, p, p2));
        expect(r).to.include({status: 'available', finished: false, ...run.expected(p, p2)});
        expect((r as {moves: Array<ReplayMove>}).moves).is.not.empty;
      }
    });

    it('shows a vote player only their own private lines', async () => {
      const [voted, votedPlayer, votedPlayer2] = testGame(2, {undoOption: true});
      act(votedPlayer);
      voted.log('private to one', undefined, {reservedFor: votedPlayer});
      voted.log('private to two', undefined, {reservedFor: votedPlayer2});
      act(votedPlayer);
      const r = await getReplayMoves(voted, votedPlayer.id) as {moves: Array<ReplayMove>};
      const lines = r.moves.flatMap((m) => m.messages.map((l) => l.message));
      expect(lines).includes('private to one');
      expect(lines).not.includes('private to two');
    });

    it('shows the judge every private line of a running game, each marked with its owner, and a player only their own', async () => {
      const [g, p, p2] = testGame(2, {undoOption: true, judgeLink: true, judgeUndo: true});
      act(p);
      g.log('private to one', undefined, {reservedFor: p});
      g.log('private to two', undefined, {reservedFor: p2});
      act(p);
      const lines = async (viewer: string) => (await getReplayMoves(g, viewer as PlayerId) as {moves: Array<ReplayMove>}).moves.flatMap((m) => m.messages);

      const forJudge = (await lines(g.judgeId!)).filter((m) => m.message.startsWith('private to'));
      expect(forJudge.map((m) => [m.message, m.owner, m.playerId])).deep.eq([['private to one', p.color, undefined], ['private to two', p2.color, undefined]]);
      expect((await lines(p.id)).filter((m) => m.message.startsWith('private to')).map((m) => m.message)).deep.eq(['private to one']);
      expect((await lines(p2.id)).filter((m) => m.message.startsWith('private to')).map((m) => m.message)).deep.eq(['private to two']);
      expect((await lines(p.id)).every((m) => m.owner === undefined)).is.true;
    });

    it('shows a player only their own private lines while the game runs and every line once it has ended', async () => {
      const [g, p, p2] = testGame(2, {undoOption: true});
      act(p);
      g.log('private to two', undefined, {reservedFor: p2});
      act(p);
      const texts = async (viewer: string) => (await getReplayMoves(g, viewer as PlayerId) as {moves: Array<ReplayMove>}).moves.flatMap((m) => m.messages.map((l) => l.message));
      expect(await texts(p.id)).not.includes('private to two');

      const rows = sdb.games.get(g.id)!;
      rows[rows.length - 1] = {...rows[rows.length - 1]!, phase: Phase.END};
      g.phase = Phase.END;

      for (const viewer of [p.id, p2.id, g.spectatorId]) {
        expect(await texts(viewer), viewer).includes('private to two');
      }
    });

    it('keeps the history from everyone else', async () => {
      const runs = [
        {players: 1, options: {undoOption: false}, viewer: (_g: IGame, p: TestPlayer) => p.id},
        {players: 1, options: {undoOption: true}, viewer: (g: IGame) => g.spectatorId},
        {players: 2, options: {judgeLink: true}, viewer: (g: IGame) => g.judgeId!},
        {players: 2, options: {judgeLink: true, judgeUndo: true}, viewer: (_g: IGame, p: TestPlayer) => p.id},
        {players: 2, options: {judgeLink: true, judgeUndo: true}, viewer: (g: IGame) => g.spectatorId},
        {players: 2, options: {undoOption: false}, viewer: (_g: IGame, p: TestPlayer) => p.id},
        {players: 2, options: {undoOption: true}, viewer: (g: IGame) => g.spectatorId},
      ];
      for (const run of runs) {
        freshDatabase();
        const [g, p] = testGame(run.players, run.options);
        act(p);
        expect(await getReplayMoves(g, run.viewer(g, p)), JSON.stringify(run)).deep.eq({status: 'not-finished'});
      }
    });

    it('reads only the new saves on the next request', async () => {
      const [solo, soloPlayer] = testGame(1, {undoOption: true});
      act(soloPlayer);
      act(soloPlayer);
      const first = (await getReplayMoves(solo, soloPlayer.id)) as {moves: Array<ReplayMove>};
      const known = await sdb.getSaveIds(solo.id);
      const reads = countReads();
      act(soloPlayer);
      act(soloPlayer);
      const second = (await getReplayMoves(solo, soloPlayer.id)) as {moves: Array<ReplayMove>};
      const added = (await sdb.getSaveIds(solo.id)).filter((id) => !known.includes(id));
      expect(added).is.not.empty;
      // The newest save seen before is read again, since a reload can save it in place.
      expect(reads.sort()).deep.eq([Math.max(...known), ...added].sort());
      expect(second.moves.length).gt(first.moves.length);
    });

    it('does not remember saves read before a rollback that ran during the first read', async () => {
      const [solo, soloPlayer] = testGame(1, {undoOption: true});
      act(soloPlayer);
      act(soloPlayer);
      const newest = Math.max(...await sdb.getSaveIds(solo.id));
      const getGameVersion = sdb.getGameVersion.bind(sdb);
      sdb.getGameVersion = async (gameId, saveId) => {
        const save = await getGameVersion(gameId, saveId);
        if (saveId === newest) {
          // An undo lands while the list is read: the newest row goes, and the replay is forgotten.
          await sdb.deleteGameNbrSaves(gameId, 1);
          forgetReplay(gameId);
        }
        return save;
      };
      await getReplayMoves(solo, soloPlayer.id);
      sdb.getGameVersion = getGameVersion;
      const r = (await getReplayMoves(solo, soloPlayer.id)) as {moves: Array<ReplayMove>};
      expect(r.moves.map((m) => m.saveId)).does.not.include(newest);
    });

    it('starts over when a row it knew is gone', async () => {
      const [solo, soloPlayer] = testGame(1, {undoOption: true});
      act(soloPlayer);
      act(soloPlayer);
      await getReplayMoves(solo, soloPlayer.id);
      const newest = Math.max(...await sdb.getSaveIds(solo.id));
      // The row goes after the ids were listed and before it is read.
      const getGameVersion = sdb.getGameVersion.bind(sdb);
      let removed = false;
      sdb.getGameVersion = async (gameId, saveId) => {
        if (!removed) {
          removed = true;
          await sdb.deleteGameNbrSaves(gameId, 1);
        }
        return getGameVersion(gameId, saveId);
      };
      const r = (await getReplayMoves(solo, soloPlayer.id)) as {moves: Array<ReplayMove>};
      expect(r.moves.map((m) => m.saveId)).does.not.include(newest);
    });

    it('answers for a finished game with finished and canRewind', async () => {
      const [solo, soloPlayer] = testGame(1, {undoOption: true});
      act(soloPlayer);
      act(soloPlayer);
      const rows = sdb.games.get(solo.id)!;
      rows[rows.length - 1] = {...rows[rows.length - 1]!, phase: Phase.END};
      solo.phase = Phase.END;
      expect(await getReplayMoves(solo, soloPlayer.id)).to.include({status: 'available', finished: true, canRewind: true, canVoteRewind: false, defaultViewAs: 'all'});
      expect(await getReplayMoves(solo, solo.spectatorId)).to.include({status: 'available', finished: true, canRewind: false, canVoteRewind: false});
    });

    it('answers a finished game with who could rewind or vote on it', async () => {
      const runs = [
        {options: {judgeLink: true, judgeUndo: true}, viewer: (g: IGame) => g.judgeId!, expected: {canRewind: true, canVoteRewind: false}},
        {options: {undoOption: true}, viewer: (_g: IGame, p: TestPlayer) => p.id, expected: {canRewind: false, canVoteRewind: true}},
        {options: {undoOption: true}, viewer: (g: IGame) => g.spectatorId, expected: {canRewind: false, canVoteRewind: false}},
      ];
      for (const run of runs) {
        freshDatabase();
        const [g, p] = testGame(2, run.options);
        act(p);
        act(p);
        const rows = sdb.games.get(g.id)!;
        rows[rows.length - 1] = {...rows[rows.length - 1]!, phase: Phase.END};
        g.phase = Phase.END;
        expect(await getReplayMoves(g, run.viewer(g, p)), JSON.stringify(run)).to.include({status: 'available', finished: true, ...run.expected});
      }
    });

    it('names the colour of the player who asks, also when the game is finished and the default view is all hands', async () => {
      freshDatabase();
      const [g, p, p2] = testGame(2, {undoOption: true});
      act(p);
      act(p);
      const rows = sdb.games.get(g.id)!;
      rows[rows.length - 1] = {...rows[rows.length - 1]!, phase: Phase.END};
      g.phase = Phase.END;
      expect(await getReplayMoves(g, p2.id)).to.include({status: 'available', defaultViewAs: 'all', viewerColor: p2.color});
      expect(await getReplayMoves(g, g.spectatorId)).to.include({status: 'available', viewerColor: undefined});
    });
  });

  it('loadReplayState rejects a save id the game does not have', async () => {
    storeLengths([0, 2, 5]);
    for (const saveId of [3, -1]) {
      let error: unknown;
      try {
        await loadReplayState(game, saveId);
      } catch (e) {
        error = e;
      }
      expect(error).instanceOf(RouteError);
      expect((error as RouteError).kind).eq('notFound');
    }
  });

  async function errorOf(promise: Promise<unknown>): Promise<unknown> {
    try {
      await promise;
    } catch (e) {
      return e;
    }
    return undefined;
  }

  it('loadReplayState answers notFound when compression removed the save meanwhile', async () => {
    storeLengths([0, 2, 5]);
    db.getGameVersion = () => Promise.reject(new Error('Game not found'));
    const error = await errorOf(loadReplayState(game, 1));
    expect(error).instanceOf(RouteError);
    expect(error).deep.include({kind: 'notFound', detail: 'save not available'});
    expect(warnings).has.length(1);
    expect(String(warnings[0][0])).contains(game.id).and.contains('1');
    expect((warnings[0][1] as Error).message).eq('Game not found');
  });

  it('loadReplayState answers notFound for a save the code cannot deserialize', async () => {
    storeLengths([0, 2, 5]);
    db.games.get(game.id)![1] = {...base, board: undefined} as unknown as SerializedGame;
    const error = await errorOf(loadReplayState(game, 1));
    expect(error).instanceOf(RouteError);
    expect(error).deep.include({kind: 'notFound', detail: 'save not available'});
    expect(warnings).has.length(1);
    expect(String(warnings[0][0])).contains(game.id);
    expect(warnings[0][1]).instanceOf(TypeError);
  });

  it('getReplayMoves answers notFound when a save cannot be read', async () => {
    storeLengths([0, 2, 5]);
    db.getGameVersion = () => Promise.reject(new Error('Game not found'));
    const error = await errorOf(getReplayMoves(game, player.id));
    expect(error).instanceOf(RouteError);
    expect(error).deep.include({kind: 'notFound', detail: 'save not available'});
    expect(warnings).has.length(1);
  });

  it('loadReplayState keeps a RouteError from the database as it is', async () => {
    storeLengths([0, 2, 5]);
    db.getGameVersion = () => Promise.reject(RouteError.forbidden('no'));
    const error = await errorOf(loadReplayState(game, 1));
    expect(error).deep.include({kind: 'forbidden', detail: 'no'});
    expect(warnings).is.empty;
  });

  it('isFinished does not read the newest save again once it saw it in END', async () => {
    storeLengths([0, 2, 5]);
    let reads = 0;
    const getGameVersion = db.getGameVersion.bind(db);
    db.getGameVersion = (gameId, saveId) => {
      reads++;
      return getGameVersion(gameId, saveId);
    };
    expect(await isFinished(game)).is.true;
    expect(await isFinished(game)).is.true;
    expect(reads).eq(1);
    clearReplayCache();
    expect(await isFinished(game)).is.true;
    expect(reads).eq(2);
  });

  it('isFinished does not remember a game whose END save has not landed', async () => {
    storeLengths([0, 2, 5]);
    const rows = db.games.get(game.id)!;
    rows[2] = {...rows[2]!, phase: Phase.ACTION};
    expect(await isFinished(game)).is.false;
    rows[2] = {...rows[2]!, phase: Phase.END};
    expect(await isFinished(game)).is.true;
  });

  it('answers expired, uncached, when compression removes saves while the list is built', async () => {
    storeLengths([0, 2, 5]);
    const rows = db.games.get(game.id)!;
    const middle = rows[1]!;
    const getGameVersion = db.getGameVersion.bind(db);
    let reads = 0;
    db.getGameVersion = (gameId, saveId) => {
      // The first read is the newest save, for isFinished. Then compression strikes.
      if (++reads === 2) {
        delete rows[1];
      }
      return getGameVersion(gameId, saveId);
    };
    expect(await getReplayMoves(game, player.id)).deep.eq({status: 'expired'});

    rows[1] = middle;
    expect((await moves()).map((m) => m.saveId)).deep.eq([0, 1, 2]);
  });

  describe('sandbox cache', () => {
    let reads: number;

    // Counts every database read, the list of saves included.
    function countReads() {
      reads = 0;
      const getGameVersion = db.getGameVersion.bind(db);
      const getSaveIds = db.getSaveIds.bind(db);
      db.getGameVersion = (gameId, saveId) => {
        reads++;
        return getGameVersion(gameId, saveId);
      };
      db.getSaveIds = (gameId) => {
        reads++;
        return getSaveIds(gameId);
      };
    }

    beforeEach(() => {
      storeLengths([0, 2, 5]);
      countReads();
    });

    it('serves a second view of the same save from memory', async () => {
      const first = await loadReplayState(game, 1);
      const readsAfterFirst = reads;
      const second = await loadReplayState(game, 1);
      expect(second).eq(first);
      expect(reads).eq(readsAfterFirst);
    });

    it('reads the save again after forgetReplay', async () => {
      const first = await loadReplayState(game, 1);
      forgetReplay(game.id);
      expect(await loadReplayState(game, 1)).not.eq(first);
    });

    it('does not keep the newest save of a running game', async () => {
      game.phase = Phase.ACTION;
      const first = await loadReplayState(game, 2);
      expect(await loadReplayState(game, 2)).not.eq(first);
      // Older saves of a running game do not change.
      const older = await loadReplayState(game, 1);
      expect(await loadReplayState(game, 1)).eq(older);
    });

    it('drops the least recently used sandbox beyond eight', async () => {
      storeLengths([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      const loaded = [];
      for (let saveId = 0; saveId <= 7; saveId++) {
        loaded.push(await loadReplayState(game, saveId));
      }
      // A hit makes save 0 the most recent, so save 1 is the oldest.
      expect(await loadReplayState(game, 0)).eq(loaded[0]);
      await loadReplayState(game, 8);
      expect(await loadReplayState(game, 0)).eq(loaded[0]);
      expect(await loadReplayState(game, 1)).not.eq(loaded[1]);
    });

    it('does not keep a failed load', async () => {
      const getGameVersion = db.getGameVersion.bind(db);
      db.getGameVersion = () => Promise.reject(new Error('Game not found'));
      expect(await errorOf(loadReplayState(game, 1))).instanceOf(RouteError);
      db.getGameVersion = getGameVersion;
      expect((await loadReplayState(game, 1)).isSandbox).is.true;
    });

    it('lets simultaneous views share one read', async () => {
      const [a, b] = await Promise.all([loadReplayState(game, 1), loadReplayState(game, 1)]);
      expect(b).eq(a);
      expect(reads).eq(2);
    });
  });
});
