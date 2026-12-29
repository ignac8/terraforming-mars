const path = require('path');
const fs = require('fs');
import {tmpdir} from 'os';

import {describeDatabaseSuite} from '../database/databaseSuite';
import {ITestDatabase, Status} from '../database/ITestDatabase';
import {IGame} from '../../src/server/IGame';
import {LocalFilesystem} from '../../src/server/database/LocalFilesystem';
import {GameId} from '../../src/common/Types';
import {expect} from 'chai';
import {Game} from '../../src/server/Game';
import {TestPlayer} from '../TestPlayer';
import {testGame} from '../TestGame';
import {StoredAnalysis} from '../../src/server/analysis/StoredAnalysis';

/*
 * This test can be run with `npm run test:integration` as long as the test is set up
 * correctly.
 */
class TestLocalFilesystem extends LocalFilesystem implements ITestDatabase {
  public lastSaveGamePromise: Promise<void> = Promise.resolve();
  public readonly promises: Array<Promise<void>> = [];

  constructor() {
    super(fs.mkdtempSync(path.join(tmpdir(), 'local-filesystem-test')));
    console.log(`running in ${this.dbFolder}`);
  }

  // Tests can wait for saveGamePromise since save() is called inside other methods.
  public override async saveGame(game: IGame): Promise<void> {
    this.lastSaveGamePromise = super.saveGame(game);
    this.promises.push(this.lastSaveGamePromise);
    return this.lastSaveGamePromise;
  }

  public async afterEach() {
    fs.rmSync(this.dbFolder, {recursive: true});
  }

  public override async stats(): Promise<{[key: string]: string | number}> {
    const response = await super.stats();
    response['path'] = 'abc';
    response['history_path'] = 'def';
    return response;
  }

  public status(_gameId: GameId): Promise<Status> {
    throw new Error('Not yet implemented');
  }

  async completedTime(_gameId: GameId): Promise<number | undefined> {
    throw new Error('Not yet implemented');
  }

  async setCompletedTime(_gameId: GameId, _timestampSeconds: number): Promise<void> {
    throw new Error('Not yet implemented');
  }

  hasGameResults(gameId: GameId): Promise<boolean> {
    return Promise.resolve(fs.existsSync(this.completedFilename(gameId)));
  }
}

describeDatabaseSuite({
  name: 'LocalFilesystem',
  constructor: () => new TestLocalFilesystem(),
  omit: {
    markFinished: true,
    purgeUnfinishedGames: true,
    storeParticipants: true,
    compression: true,
  },
  stats: {
    'history_path': 'def',
    'path': 'abc',
    'type': 'Local Filesystem',
  },
  otherTests: (dbFactory) => {
    it('reopenFinishedGame removes the stored results', async () => {
      const db = dbFactory();
      await db.initialize();
      const player = TestPlayer.BLACK.newPlayer();
      const game = Game.newInstance('game-reopened', [player], player.id, 'spectatorid');
      db.saveGameResults(game.id, 1, 5, game.gameOptions, []);
      expect(await db.hasGameResults(game.id)).is.true;

      await db.reopenFinishedGame(game.id);
      expect(await db.hasGameResults(game.id)).is.false;
      // Reopening a game without stored results does nothing.
      await db.reopenFinishedGame(game.id);
    });
  },
});

describe('LocalFilesystem in the Android app', () => {
  let folder: string;
  let db: LocalFilesystem;

  beforeEach(async () => {
    folder = fs.mkdtempSync(path.join(tmpdir(), 'local-filesystem-test'));
    db = new LocalFilesystem(folder);
    await db.initialize();
  });

  afterEach(() => {
    delete process.env.GZIP_SAVES;
    fs.rmSync(folder, {recursive: true});
  });

  it('gzips saves when told to, and still opens plain ones', async () => {
    const [game] = testGame(1);
    await db.saveGame(game);
    process.env.GZIP_SAVES = '1';
    await db.saveGame(game);

    expect(fs.readFileSync(path.join(folder, `${game.id}.json`))[0]).to.eq(0x1f);
    expect((await db.getGame(game.id)).lastSaveId).to.eq(1);
    expect((await db.getGameVersion(game.id, 0)).id).to.eq(game.id);
  });

  it('keeps move analyses after a restart', async () => {
    const analysis: StoredAnalysis = {gameId: 'g-analysis', saveId: 3, color: 'blue', analyses: []};
    await db.saveMoveAnalysis(analysis);

    expect(await new LocalFilesystem(folder).getMoveAnalyses(analysis.gameId)).to.deep.eq([analysis]);
  });

  it('does not write a deleted game again', async () => {
    const [game] = testGame(1);
    fs.writeFileSync(path.join(folder, `${game.id}.deleted`), '');
    await db.saveGame(game);

    expect(await db.getGameIds()).to.be.empty;
  });
});
