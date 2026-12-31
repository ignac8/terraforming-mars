import {GameIdLedger, IDatabase} from './IDatabase';
import {IGame, Score} from '../IGame';
import {GameOptions} from '../game/GameOptions';
import {GameId, isGameId, ParticipantId} from '../../common/Types';
import {SerializedGame} from '../SerializedGame';
import {Dirent, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync} from 'fs';
import {gunzipSync, gzipSync} from 'zlib';
import {Session, SessionId} from '../auth/Session';
import {toID} from '../../common/utils/utils';
import {TableStatePatch, withTableState} from '../rewind/tableState';
import {MarkedPosition, MarkedPositions} from '../replay/MarkedPosition';
import {StoredAnalysis} from '@/server/analysis/StoredAnalysis';
import {MoveMark, MoveMarkKey} from '../replay/MoveMark';
import {LocalFilesystemAccountStore} from '@/server/database/LocalFilesystemAccountStore';

const path = require('path');
const defaultDbFolder = path.resolve(process.cwd(), './db/files');

export class LocalFilesystem implements IDatabase {
  protected readonly dbFolder: string;
  private readonly historyFolder: string;
  private readonly completedFolder: string;
  private readonly sessionsFolder: string;
  private readonly marksFolder: string;
  private readonly analysisFolder: string;
  public readonly accounts: LocalFilesystemAccountStore;
  public static quiet: boolean = false;

  constructor(dbFolder: string = defaultDbFolder) {
    this.dbFolder = dbFolder;
    this.historyFolder = path.resolve(dbFolder, 'history');
    this.completedFolder = path.resolve(dbFolder, 'completed');
    this.sessionsFolder = path.resolve(dbFolder, 'sessions');
    this.marksFolder = path.resolve(dbFolder, 'marks');
    this.analysisFolder = path.resolve(dbFolder, 'analysis');
    this.accounts = new LocalFilesystemAccountStore(dbFolder);
  }

  public initialize(): Promise<void> {
    console.log(`Starting local database at ${this.dbFolder}`);
    const dirs = [this.dbFolder, this.historyFolder, this.completedFolder, this.sessionsFolder, this.marksFolder, this.analysisFolder];
    for (const folder of dirs) {
      if (!existsSync(folder)) {
        mkdirSync(folder);
      }
    }
    this.accounts.initialize();
    return Promise.resolve();
  }

  private filename(gameId: GameId): string {
    return path.resolve(this.dbFolder, `${gameId}.json`);
  }

  private historyFilename(gameId: GameId, saveId: number) {
    const saveIdString = saveId.toString().padStart(5, '0');
    return path.resolve(this.historyFolder, `${gameId}-${saveIdString}.json`);
  }

  protected completedFilename(gameId: GameId) {
    return path.resolve(this.completedFolder, `${gameId}.json`);
  }

  private sessionFilename(sessionId: SessionId) {
    return path.resolve(this.sessionsFolder, `${sessionId}.json`);
  }

  saveGame(game: IGame): Promise<void> {
    console.log(`saving ${game.id} at position ${game.lastSaveId}`);
    this.saveSerializedGame(game.serialize());
    game.lastSaveId++;
    return Promise.resolve();
  }

  saveSerializedGame(serializedGame: SerializedGame): void {
    const text = JSON.stringify(serializedGame, null, 2);
    LocalFilesystem.replaceFile(this.filename(serializedGame.id), text);
    LocalFilesystem.replaceFile(this.historyFilename(serializedGame.id, serializedGame.lastSaveId), text);
  }

  /** Writes a save in one step: a process that is killed meanwhile leaves the old file, not a part of the new one. */
  private static replaceFile(filename: string, text: string): void {
    // Not named .json, or it would be listed as a game or a save
    const temporary = filename.replace(/json$/, 'tmp');
    // Gzipped where storage is scarce, as on a phone
    writeFileSync(temporary, process.env.GZIP_SAVES === '1' ? gzipSync(text) : text);
    renameSync(temporary, filename);
  }

  /** Reads a file that `replaceFile` wrote, gzipped or plain. */
  private static readText(filename: string): string {
    const data = readFileSync(filename);
    // Every gzip file starts with these two bytes
    const isGzipped = data[0] === 0x1f && data[1] === 0x8b;
    return (isGzipped ? gunzipSync(data) : data).toString();
  }

  getGame(gameId: GameId): Promise<SerializedGame> {
    try {
      console.log(`Loading ${gameId}`);
      const serializedGame = JSON.parse(LocalFilesystem.readText(this.filename(gameId)));
      return Promise.resolve(serializedGame);
    } catch (e) {
      const error = e instanceof Error ? e : new Error(String(e));
      throw error;
    }
  }

  async getGameId(participantId: ParticipantId): Promise<GameId> {
    const participants = await this.getParticipants();
    for (const entry of participants) {
      if (entry.participantIds.includes(participantId)) {
        return entry.gameId;
      }
    }
    throw new Error(`participant id ${participantId} not found`);
  }

  getSaveIds(gameId: GameId): Promise<Array<number>> {
    return Promise.resolve(this.saveIdsOf(gameId));
  }

  private saveIdsOf(gameId: GameId): Array<number> {
    const results: Array<number> = [];
    const entries = readdirSync(this.historyFolder, {withFileTypes: true});
    for (const dirent of entries) {
      if (dirent.name.startsWith(gameId + '-') && dirent.isFile()) {
        const match = dirent.name.match(/(.*)-(.*).json/);
        if (match !== null) {
          const saveIdAsString = match[2];
          results.push(Number(saveIdAsString));
        }
      }
    }
    return results;
  }

  updateNewestSave(gameId: GameId, saveId: number, patch: TableStatePatch): Promise<boolean> {
    // The newest save is both the game file and its history file. Patched synchronously, so no save comes between.
    try {
      if (Math.max(...this.saveIdsOf(gameId)) !== saveId) {
        return Promise.resolve(false);
      }
      const saved: SerializedGame = JSON.parse(LocalFilesystem.readText(this.historyFilename(gameId, saveId)));
      const text = JSON.stringify(withTableState(saved, patch), null, 2);
      LocalFilesystem.replaceFile(this.filename(gameId), text);
      LocalFilesystem.replaceFile(this.historyFilename(gameId, saveId), text);
      return Promise.resolve(true);
    } catch (e) {
      return Promise.reject(e);
    }
  }

  getGameVersion(gameId: GameId, saveId: number): Promise<SerializedGame> {
    try {
      if (!LocalFilesystem.quiet) {
        console.log(`Loading ${gameId} at ${saveId}`);
      }
      const serializedGame = JSON.parse(LocalFilesystem.readText(this.historyFilename(gameId, saveId)));
      return Promise.resolve(serializedGame);
    } catch (e) {
      console.log(e);
      return Promise.reject(new Error(`Game ${gameId} not found at save_id ${saveId}`));
    }
  }

  async getPlayerCount(gameId: GameId): Promise<number> {
    const gameIds = await this.getGameIds();
    const found = gameIds.find((gId) => gId === gameId && existsSync(this.historyFilename(gameId, 0)));
    if (found === undefined) {
      throw new Error(`${gameId} not found`);
    }
    const serializedGame = JSON.parse(LocalFilesystem.readText(this.historyFilename(gameId, 0))) as SerializedGame;
    return serializedGame.players.length;
  }

  getGameIds(): Promise<Array<GameId>> {
    const gameIds: Array<GameId> = [];

    readdirSync(this.dbFolder, {withFileTypes: true}).forEach((dirent: Dirent) => {
      const gameId = this.asGameId(dirent);
      if (gameId !== undefined) {
        gameIds.push(gameId);
      }
    });
    return Promise.resolve(gameIds);
  }

  saveGameResults(gameId: GameId, players: number, generations: number, gameOptions: GameOptions, scores: Array<Score>): void {
    const obj = {gameId, players, generations, gameOptions, scores};
    const text = JSON.stringify(obj, null, 2);
    writeFileSync(this.completedFilename(gameId), text);
  }

  markFinished(_gameId: GameId): Promise<void> {
    // Not implemented here.
    return Promise.resolve();
  }

  reopenFinishedGame(gameId: GameId): Promise<void> {
    const filename = this.completedFilename(gameId);
    if (existsSync(filename)) {
      unlinkSync(filename);
    }
    return Promise.resolve();
  }

  purgeUnfinishedGames(): Promise<Array<GameId>> {
    // Not implemented.
    return Promise.resolve([]);
  }

  compressCompletedGames(): Promise<unknown> {
    // Not implemented.
    return Promise.resolve();
  }

  deleteGameNbrSaves(gameId: GameId, rollbackCount: number): Promise<void> {
    if (rollbackCount <= 0) {
      console.error(`invalid rollback count for ${gameId}: ${rollbackCount}`);
      // Should this be an error?
      return Promise.resolve();
    }

    return this.getSaveIds(gameId).then((saveIds) => {
      const versionsToDelete = saveIds.slice(-rollbackCount);
      for (const version of versionsToDelete) {
        this.deleteVersion(gameId, version);
      }
      return undefined;
    });
  }

  public stats(): Promise<{[key: string]: string | number}> {
    return Promise.resolve({
      type: 'Local Filesystem',
      path: this.dbFolder.toString(),
      history_path: this.historyFolder.toString(),
    });
  }

  public storeParticipants(_entry: GameIdLedger): Promise<void> {
    // Not necessary.
    return Promise.resolve();
  }

  private asGameId(dirent: Dirent): GameId | undefined {
    if (!dirent.isFile()) {
      return undefined;
    }
    const re = /(.*).json/;
    const result = dirent.name.match(re);
    if (result === null) {
      return undefined;
    }
    return isGameId(result[1]) ? result[1] : undefined;
  }

  public getParticipants(): Promise<Array<GameIdLedger>> {
    const gameIds: Array<GameIdLedger> = [];
    const entries = readdirSync(this.dbFolder, {withFileTypes: true});
    for (const dirent of entries) {
      const gameId = this.asGameId(dirent);
      if (gameId !== undefined) {
        try {
          const game: SerializedGame = JSON.parse(LocalFilesystem.readText(this.filename(gameId)));
          const participantIds: Array<ParticipantId> = game.players.map(toID);
          if (game.spectatorId) {
            participantIds.push(game.spectatorId);
          }
          if (game.judgeId) {
            participantIds.push(game.judgeId);
          }
          gameIds.push({gameId, participantIds});
        } catch (e) {
          console.error(`While reading ${gameId} `, e);
        }
      }
    }
    return Promise.resolve(gameIds);
  }

  private marksFilename(gameId: GameId): string {
    return path.resolve(this.marksFolder, `${gameId}.json`);
  }

  private marksWithout({gameId, saveId, index, viewer}: MoveMarkKey): Array<MoveMark> {
    return this.marksOf(gameId).filter((mark) => mark.saveId !== saveId || mark.index !== index || mark.viewer !== viewer);
  }

  private marksOf(gameId: GameId): Array<MoveMark> {
    const filename = this.marksFilename(gameId);
    return existsSync(filename) ? JSON.parse(readFileSync(filename).toString()) : [];
  }

  saveMoveMark(mark: MoveMark): Promise<void> {
    writeFileSync(this.marksFilename(mark.gameId), JSON.stringify([...this.marksWithout(mark), mark], null, 2));
    return Promise.resolve();
  }

  deleteMoveMark(key: MoveMarkKey): Promise<void> {
    if (existsSync(this.marksFilename(key.gameId))) {
      writeFileSync(this.marksFilename(key.gameId), JSON.stringify(this.marksWithout(key), null, 2));
    }
    return Promise.resolve();
  }

  getMoveMarks(gameId?: GameId): Promise<Array<MoveMark>> {
    if (gameId !== undefined) {
      return Promise.resolve(this.marksOf(gameId));
    }
    const gameIds = readdirSync(this.marksFolder, {withFileTypes: true}).flatMap((dirent) => this.asGameId(dirent) ?? []);
    return Promise.resolve(gameIds.flatMap((id) => this.marksOf(id)));
  }

  saveMarkedPosition(): Promise<void> {
    // Not necessary, as no save is ever deleted for its age.
    return Promise.resolve();
  }

  getMarkedPosition(key: MoveMarkKey): Promise<MarkedPosition | undefined> {
    return MarkedPositions.read(this, key);
  }

  getMarksWithoutPosition(): Promise<Array<MoveMark>> {
    return Promise.resolve([]);
  }

  private analysesFilename(gameId: GameId): string {
    return path.resolve(this.analysisFolder, `${gameId}.json`);
  }

  private analysesOf(gameId: GameId): Array<StoredAnalysis> {
    const filename = this.analysesFilename(gameId);
    return existsSync(filename) ? JSON.parse(LocalFilesystem.readText(filename)) : [];
  }

  saveMoveAnalysis(analysis: StoredAnalysis): Promise<void> {
    const others = this.analysesOf(analysis.gameId).filter((one) => one.saveId !== analysis.saveId || one.color !== analysis.color);
    LocalFilesystem.replaceFile(this.analysesFilename(analysis.gameId), JSON.stringify([...others, analysis]));
    return Promise.resolve();
  }

  getMoveAnalyses(gameId: GameId): Promise<Array<StoredAnalysis>> {
    return Promise.resolve(this.analysesOf(gameId));
  }

  deleteMoveAnalyses(gameId: GameId): Promise<void> {
    if (existsSync(this.analysesFilename(gameId))) {
      unlinkSync(this.analysesFilename(gameId));
    }
    return Promise.resolve();
  }

  createSession(session: Session): Promise<void> {
    const text = JSON.stringify(session, null, 2);
    writeFileSync(this.sessionFilename(session.id), text);
    return Promise.resolve();
  }
  deleteSession(sessionId: SessionId): Promise<void> {
    unlinkSync(this.sessionFilename(sessionId));
    return Promise.resolve();
  }
  async deleteExpiredSessions(): Promise<number> {
    let deleted = 0;
    const now = Date.now();
    for (const dirent of readdirSync(this.sessionsFolder, {withFileTypes: true})) {
      if (!dirent.isFile() || !dirent.name.endsWith('.json')) {
        continue;
      }
      const filename = path.resolve(this.sessionsFolder, dirent.name);
      try {
        const session: Session = JSON.parse(readFileSync(filename).toString());
        if (session.expirationTimeMillis <= now) {
          await this.deleteSession(session.id);
          deleted++;
        }
      } catch (e) {
        // A corrupt session file can never be pruned, so it has to be skipped rather than
        // allowed to abort the sweep over every other file.
        console.error(`While pruning ${dirent.name} `, e);
      }
    }
    return deleted;
  }

  getSessions(): Promise<Array<Session>> {
    const sessions: Array<Session> = [];
    const now = Date.now();
    const entries = readdirSync(this.sessionsFolder, {withFileTypes: true});
    for (const dirent of entries) {
      if (dirent.isFile() && dirent.name.endsWith('.json')) {
        try {
          const text = readFileSync(this.sessionsFolder + '/' + dirent.name);
          const session: Session = JSON.parse(text.toString());
          if (session.expirationTimeMillis > now) {
            sessions.push(session);
          }
        } catch (e) {
          console.error(`While reading ${dirent.name} `, e);
        }
      }
    }
    return Promise.resolve(sessions);
  }

  private deleteVersion(gameId: GameId, version: number) {
    unlinkSync(this.historyFilename(gameId, version));
  }
}
