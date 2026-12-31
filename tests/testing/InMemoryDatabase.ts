import {IGame, Score} from '../../src/server/IGame';
import {GameOptions} from '../../src/server/game/GameOptions';
import {SerializedGame} from '../../src/server/SerializedGame';
import {GameIdLedger, IDatabase} from '../../src/server/database/IDatabase';
import {GameId, ParticipantId} from '../../src/common/Types';
import {Session, SessionId} from '../../src/server/auth/Session';
import {Clock} from '../../src/common/Timer';
import {TableStatePatch, withTableState} from '../../src/server/rewind/tableState';
import {MarkedPosition} from '@/server/replay/MarkedPosition';
import {StoredAnalysis} from '@/server/analysis/StoredAnalysis';
import {MoveMark, MoveMarkKey} from '@/server/replay/MoveMark';
import {IAccountStore} from '@/server/database/IAccountStore';

export class InMemoryDatabase implements IDatabase {
  public games: Map<GameId, Array<SerializedGame | undefined>> = new Map();
  protected completedGames: Map<GameId, Date> = new Map();
  protected finishedGames: Set<GameId> = new Set();
  protected gameResults: Set<GameId> = new Set();
  protected sessions: Map<SessionId, Session> = new Map();
  protected moveMarks: Map<string, MoveMark> = new Map();
  protected moveAnalyses: Map<GameId, Array<StoredAnalysis>> = new Map();
  protected markedPositions: Map<string, MarkedPosition> = new Map();
  /** Unset unless a test wants this database to store accounts. */
  public accounts?: IAccountStore;
  private clock: Clock;

  constructor(clock: Clock = new Clock()) {
    this.clock = clock;
  }
  initialize(): Promise<unknown> {
    return Promise.resolve();
  }

  async getGame(gameId: GameId): Promise<SerializedGame> {
    const row = this.games.get(gameId);
    if (row === undefined || row.length === 0) {
      throw new Error('not found');
    } else {
      const game = row[row.length -1];
      return game!;
    }
  }
  async getGameId(id: ParticipantId): Promise<GameId> {
    // Direct copy of LocalFilesystem. :D
    const participants = await this.getParticipants();
    for (const entry of participants) {
      if (entry.participantIds.includes(id)) {
        return entry.gameId;
      }
    }
    throw new Error(`participant id ${id} not found`);
  }
  getSaveIds(gameId: GameId): Promise<number[]> {
    const row = this.games.get(gameId);
    if (row === undefined || row.length === 0) {
      return Promise.reject(new Error('not found'));
    } else {
      const result = row!.map((value, idx) => value !== undefined ? idx : undefined);
      return Promise.resolve(result.filter((result) => result !== undefined));
    }
  }
  getGameVersion(gameId: GameId, saveId: number): Promise<SerializedGame> {
    const row = this.games.get(gameId);
    if (row === undefined || row.length === 0) {
      return Promise.reject(new Error(`Game ${gameId} not found`));
    }
    const serializedGame = row[saveId];
    if (serializedGame === undefined) {
      return Promise.reject(new Error(`Game ${gameId} not found`));
    }
    return Promise.resolve(serializedGame);
  }
  getGameIds(): Promise<GameId[]> {
    return Promise.resolve(Array.from(this.games.keys()));
  }
  async getPlayerCount(gameId: GameId): Promise<number> {
    const game = await this.getGame(gameId);
    return game.players.length;
  }
  saveGame(game: IGame): Promise<void> {
    const gameId = game.id;
    const row = this.games.get(gameId) || [];
    this.games.set(gameId, row);
    while (row.length <= game.lastSaveId) {
      row.push(undefined);
    }
    row[game.lastSaveId] = game.serialize();
    game.lastSaveId++;
    return Promise.resolve();
  }
  updateNewestSave(gameId: GameId, saveId: number, patch: TableStatePatch): Promise<boolean> {
    const row = this.games.get(gameId);
    const save = row?.[saveId];
    if (row === undefined || save === undefined || saveId !== row.length - 1) {
      return Promise.resolve(false);
    }
    row[saveId] = withTableState(save, structuredClone(patch));
    return Promise.resolve(true);
  }
  saveGameResults(gameId: GameId, _players: number, _generations: number, _gameOptions: GameOptions, _scores: Score[]): void {
    this.gameResults.add(gameId);
  }
  hasGameResults(gameId: GameId): Promise<boolean> {
    return Promise.resolve(this.gameResults.has(gameId));
  }
  loadCloneableGame(gameId: GameId): Promise<SerializedGame> {
    return this.getGameVersion(gameId, 0);
  }

  deleteGameNbrSaves(gameId: GameId, rollbackCount: number): Promise<void> {
    const row = this.games.get(gameId);
    if (row === undefined) {
      throw new Error('Game not found ' + gameId);
    }
    row.splice(row.length - rollbackCount, rollbackCount);
    this.completedGames.delete(gameId);

    return Promise.resolve();
  }
  markFinished(gameId: GameId): Promise<void> {
    this.finishedGames.add(gameId);
    this.completedGames.set(gameId, new Date(this.clock.now()));
    return Promise.resolve();
  }
  reopenFinishedGame(gameId: GameId): Promise<void> {
    this.completedGames.delete(gameId);
    this.gameResults.delete(gameId);
    return Promise.resolve();
  }
  purgeUnfinishedGames(): Promise<Array<GameId>> {
    const keys = [...this.games.keys()].filter((key) => !this.finishedGames.has(key));
    for (const key of keys) {
      this.games.delete(key);
    }
    return Promise.resolve(keys);
  }
  compressCompletedGames(): Promise<unknown> {
    return Promise.resolve();
  }
  stats(): Promise<{[ key: string ]: string | number;}> {
    return Promise.resolve({
      type: 'InMemoryDatabase',
    });
  }
  storeParticipants() {
    return Promise.resolve();
  }
  async getParticipants(): Promise<Array<GameIdLedger>> {
    const entries: Array<GameIdLedger> = [];
    this.games.forEach((games, gameId) => {
      // Last save is always defined
      const lastSave = games[games.length - 1]!;
      const participantIds: Array<ParticipantId> = lastSave.players.map((p) => p.id);
      if (lastSave.spectatorId) {
        participantIds.push(lastSave.spectatorId);
      }
      if (lastSave.judgeId) {
        participantIds.push(lastSave.judgeId);
      }
      entries.push({gameId, participantIds});
    });
    return entries;
  }
  saveMoveMark(mark: MoveMark): Promise<void> {
    this.moveMarks.set(InMemoryDatabase.markId(mark), JSON.parse(JSON.stringify(mark)));
    return Promise.resolve();
  }
  deleteMoveMark(key: MoveMarkKey): Promise<void> {
    this.moveMarks.delete(InMemoryDatabase.markId(key));
    this.markedPositions.delete(InMemoryDatabase.markId(key));
    return Promise.resolve();
  }
  getMoveMarks(gameId?: GameId): Promise<Array<MoveMark>> {
    return Promise.resolve(Array.from(this.moveMarks.values()).filter((mark) => gameId === undefined || mark.gameId === gameId));
  }
  saveMarkedPosition(key: MoveMarkKey, position: MarkedPosition): Promise<void> {
    if (this.moveMarks.has(InMemoryDatabase.markId(key))) {
      this.markedPositions.set(InMemoryDatabase.markId(key), JSON.parse(JSON.stringify(position)));
    }
    return Promise.resolve();
  }
  getMarkedPosition(key: MoveMarkKey): Promise<MarkedPosition | undefined> {
    return Promise.resolve(this.markedPositions.get(InMemoryDatabase.markId(key)));
  }
  getMarksWithoutPosition(): Promise<Array<MoveMark>> {
    return Promise.resolve(Array.from(this.moveMarks.entries()).filter(([id]) => !this.markedPositions.has(id)).map(([, mark]) => mark));
  }
  saveMoveAnalysis(analysis: StoredAnalysis): Promise<void> {
    const others = (this.moveAnalyses.get(analysis.gameId) ?? []).filter((one) => one.saveId !== analysis.saveId || one.color !== analysis.color);
    this.moveAnalyses.set(analysis.gameId, [...others, structuredClone(analysis)]);
    return Promise.resolve();
  }

  getMoveAnalyses(gameId: GameId): Promise<Array<StoredAnalysis>> {
    return Promise.resolve([...this.moveAnalyses.get(gameId) ?? []]);
  }

  deleteMoveAnalyses(gameId: GameId): Promise<void> {
    this.moveAnalyses.delete(gameId);
    return Promise.resolve();
  }

  private static markId({gameId, saveId, index, viewer}: MoveMarkKey): string {
    return [gameId, saveId, index, viewer].join('/');
  }
  createSession(session: Session): Promise<void> {
    this.sessions.set(session.id, session);
    return Promise.resolve();
  }
  deleteSession(sessionId: SessionId): Promise<void> {
    this.sessions.delete(sessionId);
    return Promise.resolve();
  }
  getSessions(): Promise<Array<Session>> {
    const now = this.clock.now();
    return Promise.resolve(Array.from(this.sessions.values()).filter((e) => e.expirationTimeMillis > now));
  }
  deleteExpiredSessions(): Promise<number> {
    const now = this.clock.now();
    let deleted = 0;
    for (const session of Array.from(this.sessions.values())) {
      if (session.expirationTimeMillis <= now) {
        this.sessions.delete(session.id);
        deleted++;
      }
    }
    return Promise.resolve(deleted);
  }
}
