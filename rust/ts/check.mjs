// Compares the cards and rules of the game with those of the Rust bot and writes what differs to build/bot-rules.json, where the server reads it.
// The build of the Docker image runs it. It never fails: without bots the game is still fine.
import {spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const MINUTES = 5;

/** What a script says that differs, or undefined when it took too long. */
function run(script, setting) {
  const tsx = createRequire(import.meta.url).resolve('tsx/cli');
  const {status, error, stdout, stderr} = spawnSync(process.execPath, [tsx, join('rust', 'ts', script), setting],
    {cwd: root, encoding: 'utf8', maxBuffer: 1e8, timeout: MINUTES * 60_000, killSignal: 'SIGKILL'});
  if (error?.code === 'ETIMEDOUT') {
    return undefined;
  }
  if (status === 0) {
    return [];
  }
  const lines = stdout.split('\n').filter((line) => line !== '' && !/^(Preload|\d+ (games|of) )/.test(line));
  return lines.length > 0 ? lines.map((line) => line.slice(0, 500)) : [`${script}: ${error ?? stderr.slice(-1000)}`];
}

let result;
try {
  const games = JSON.parse(readFileSync(join(here, 'games.json'), 'utf8'));
  const found = [run('cards.ts', '--check'), ...games.map((settings) => run('record.ts', JSON.stringify(settings)))];
  const differences = found.flatMap((lines) => lines ?? []);
  // What has been found counts, also when something else took too long
  result = differences.length > 0 || !found.includes(undefined) ? {differences} : {};
} catch (e) {
  result = {differences: [String(e)]};
}
try {
  mkdirSync(join(root, 'build'), {recursive: true});
  writeFileSync(join(root, 'build', 'bot-rules.json'), JSON.stringify(result, null, 1) + '\n');
} catch (e) {
  console.error(e);
}
console.log(result.differences === undefined ? `The rules of the bot could not be compared within ${MINUTES} minutes.` :
  result.differences.length === 0 ? 'The bot has the cards and rules of the game.' :
    `THE BOT DOESN'T HAVE THE CARDS AND RULES OF THE GAME ANY MORE, see rust/README.md:\n${result.differences.join('\n')}`);
