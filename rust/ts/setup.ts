// Lets the code of the game run without a database, as `tests/testing/setup.ts` does. The image for Docker is built without the tests.
import {Database} from '../../src/server/database/Database';
import {IDatabase} from '../../src/server/database/IDatabase';
import {globalInitialize} from '../../src/server/globalInitialize';

const nothing = new Proxy({}, {get: () => () => Promise.resolve([])});
Database.getInstance = () => nothing as IDatabase;
globalInitialize();
