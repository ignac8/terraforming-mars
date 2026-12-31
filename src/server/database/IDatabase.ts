import {IGame, Score} from '../IGame';
import {GameOptions} from '../game/GameOptions';
import {GameId, ParticipantId} from '../../common/Types';
import {SerializedGame} from '../SerializedGame';
import {Session, SessionId} from '../auth/Session';
import {TableStatePatch} from '../rewind/tableState';
import {MarkedPosition} from '../replay/MarkedPosition';
import {StoredAnalysis} from '@/server/analysis/StoredAnalysis';
import {MoveMark, MoveMarkKey} from '../replay/MoveMark';
import {IAccountStore} from '@/server/database/IAccountStore';

export type GameIdLedger = {gameId: GameId, participantIds: Array<ParticipantId>}

/**
 * A game store. Load, save, you know the drill.
 *
 * Each game has a unique ID represented below as `gameId`. As games proceed,
 * the game is saved at later states. Individual saves of a game's state have a
 * unique and growing `saveId`. A game's initial _save point_ is always 0.
 *
 * Game state is stored as a single JSON string, which is why the `game` parameter is
 * often JSON.
 *
 * Finally, `players` as a number merely represents the number of players
 * in the game. Why, I have no idea, says kberg.
*/
export interface IDatabase {
    /**
     * Creates any tables needed
     */
    initialize(): Promise<unknown>;

    /**
     * Pulls most recent version of game
     * @param gameId the game id to load
     */
    getGame(gameId: string): Promise<SerializedGame>;

    /**
     * Finds the game id associated with the given player.
     *
     * This is not yet written efficiently in Postgres, so use sparingly.
     *
     * @param id the `PlayerId` or `SpectatorId` associated with a game
     */
    getGameId(id: ParticipantId): Promise<GameId>;

    /**
     * Get all the save ids associated with a game.
     */
    getSaveIds(gameId: GameId): Promise<Array<number>>;

    /**
     * Load a game at a specific save point.
     */
    getGameVersion(gameId: GameId, saveId: number): Promise<SerializedGame>;

    /**
     * Return a list of all game IDs.
     *
     * When the server starts games will be loaded from first to last. The postgres implementation
     * speeds up loading by sorting game ids so games most recently updated are loaded first, thereby
     * being available sooner than other games.
     */
    getGameIds(): Promise<Array<GameId>>;

    /**
     * Get the player count for a game.
     *
     * @param gameId the game id to search for
     */
    getPlayerCount(gameId: GameId): Promise<number>;

    /**
     * Saves the current state of the game. at a supplied save point. Used for
     * interim game updates.
     *
     * Do not call directly.
     */
    saveGame(game: IGame): Promise<void>;

    /**
     * Sets the TableStatePatch fields of save `saveId`, in place, when that save is the game's newest. `false` or
     * `undefined` removes the key. Adds no row, changes no other field, never touches the shared log. Resolves false
     * and changes nothing when `saveId` is missing or not the newest.
     */
    updateNewestSave(gameId: GameId, saveId: number, patch: TableStatePatch): Promise<boolean>;

    /**
     * Stores the results of a game in perpetuity in a separate table from normal
     * games. Called at a game's conclusion along with {@link markFinished}.
     *
     * This is not implemented in {@link SQLite}.
     *
     * @param generations the generation number at the end of the game
     * @param gameOptions the options used for this game.
     * @param scores an array of scores correlated to the player's corporation.
     * @returns a promise that settles when the row is written, from a backend that writes it
     * asynchronously. Ending a game does not wait for it. A caller that must know the row is back,
     * like a rewind that writes it back after a failure, does.
     */
    saveGameResults(gameId: GameId, players: number, generations: number, gameOptions: GameOptions, scores: Array<Score>): void | Promise<void>;

    /**
     * Deletes the last `rollbackCount` saves of the specified game.
     *
     * Used as part of undo, reset, and via API to roll back a broken game.
     *
     * A game that was finished is no longer queued for compression afterwards. It is queued
     * again if it finishes again.
     */
    deleteGameNbrSaves(gameId: GameId, rollbackCount: number): Promise<void>;

    /**
     * A maintenance task on a single game to mark it as complete.
     *
     * It will:
     *
     * * Mark the game as finished.
     * * Put it on queue to compress it after a given amount of time.
     *   (Purges all saves between `(0, last save]`.)
     */
    markFinished(gameId: GameId): Promise<void>;

    /**
     * A finished game plays on after a rewind. Removes its results and takes it off the compression
     * queue. Its status stays 'finished', so the purge of unfinished games never deletes it.
     */
    reopenFinishedGame(gameId: GameId): Promise<void>;

    /**
     * A maintenance task that purges abandoned solo games older
     * than a given date range.
     *
     * Behavior when the environment variable is absent is system-dependent:
     * * In PostgreSQL, it uses a default of 10 days
     * * In Sqlite, it doesn't purge
     * * This whole method is ignored in LocalFilesystem.
     *
     * Returns a list of purged Game IDs.
     */
    purgeUnfinishedGames(maxGameDays?: string): Promise<Array<GameId>>;

    /**
     * A maintenance task that compresses completed games.
     */
    compressCompletedGames(maxGameDays?: string): Promise<unknown>;

    /**
     * Generate database statistics for admin purposes.
     *
     * Key/value responses will vary between databases.
     */
    stats(): Promise<{[key: string]: string | number}>;

    storeParticipants(entry: GameIdLedger): Promise<void>;
    getParticipants(): Promise<Array<GameIdLedger>>;

    /**
     * Stores the mark, in place of an earlier one with the same key, whose position stays.
     *
     * Marks and their positions outlive the saves of their game.
     */
    saveMoveMark(mark: MoveMark): Promise<void>;
    /** Does nothing if there is no such mark. */
    deleteMoveMark(key: MoveMarkKey): Promise<void>;
    /** The marks of one game, or of all games. */
    getMoveMarks(gameId?: GameId): Promise<Array<MoveMark>>;
    /** Stores the position with the mark. Does nothing if there is no such mark. */
    saveMarkedPosition(key: MoveMarkKey, position: MarkedPosition): Promise<void>;
    /** The position of the mark, or undefined if none is stored. */
    getMarkedPosition(key: MoveMarkKey): Promise<MarkedPosition | undefined>;
    getMarksWithoutPosition(): Promise<Array<MoveMark>>;

    /** Stores the analysis of a move, in place of an earlier one. It goes with the saves in the middle of the game. */
    saveMoveAnalysis(analysis: StoredAnalysis): Promise<void>;
    getMoveAnalyses(gameId: GameId): Promise<Array<StoredAnalysis>>;
    deleteMoveAnalyses(gameId: GameId): Promise<void>;

    createSession(session: Session): Promise<void>;
    deleteSession(sessionId: SessionId): Promise<void>;
    getSessions(): Promise<Array<Session>>;

    /**
     * Remove every expired session, returning how many were removed.
     */
    deleteExpiredSessions(): Promise<number>;

    /** The account store, or undefined when this database doesn't store accounts. */
    readonly accounts?: IAccountStore;
}
