// Compares the cards and rules of the game with those of the Rust bot and writes what differs to build/bot-rules.json, where the server reads it.
// The build of the Docker image runs it, maybe on the same small computer as the server. So it goes last, ends after some minutes, and never
// fails: the server only warns then.
import {spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {setPriority} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const MINUTES = Number(process.env.BOT_CHECK_MINUTES || 5);
const end = Date.now() + MINUTES * 60_000;

/** There was no time or no memory for all of it. That says nothing about the rules. */
class NotCompared extends Error {}
/** The two sides differ. */
class Different extends Error {
  constructor(lines, cards = []) {
    super(lines.join('\n'));
    Object.assign(this, {lines, cards});
  }
}

/** What a script prints, line by line. */
function run(script, ...settings) {
  // Not `npx tsx`: that is a process of its own, and ending it would leave this one running
  const {status, stdout, stderr, error} = spawnSync(process.execPath, ['--import=tsx', join('rust', 'ts', script), ...settings],
    {cwd: root, encoding: 'utf8', maxBuffer: 1e8, timeout: Math.max(1, end - Date.now()), killSignal: 'SIGKILL'});
  // Without a status something has ended it: this limit, or the computer when it has no more memory.
  if (status === null || Date.now() >= end) {
    throw new NotCompared(`${script} was ended${Date.now() >= end ? ` after ${MINUTES} minutes` : ''}: ${error ?? stderr.slice(-300)}`);
  }
  const lines = stdout.split('\n').filter((line) => line !== '' && !/^Preload/.test(line));
  if (status !== 0) {
    const found = lines.filter((line) => !/^\d+ (games|of) /.test(line)).map((line) => line.slice(0, 500));
    throw new Different(found.length > 0 ? found : [`${script}: ${error ?? stderr.slice(-1000)}`]);
  }
  return lines;
}

/** The cards of which only the code has changed, in words. Throws when something differs. */
function compare() {
  const {changed, cards, rewritten} = JSON.parse(run('cards.ts', '--check', '--json').at(-1));
  if (changed.length > 0) {
    throw new Different(changed.map((line) => line.slice(0, 500)), cards);
  }
  for (const settings of JSON.parse(readFileSync(join(here, 'games.json'), 'utf8'))) {
    run('record.ts', JSON.stringify(settings));
  }
  // The original project often writes cards in another way without changing what they do
  return Object.entries(rewritten).map(([name, methods]) => `${name}: its code has changed (${methods.join(', ')}). The games of the comparison went the same`);
}

let result;
try {
  setPriority(19);
} catch (e) {
  console.warn(String(e));
}
try {
  result = {differences: [], rewritten: compare()};
} catch (e) {
  result = e instanceof NotCompared ? {notCompared: e.message} : e instanceof Different ? {differences: e.lines, cards: e.cards} : {differences: [String(e)]};
}
try {
  mkdirSync(join(root, 'build'), {recursive: true});
  writeFileSync(join(root, 'build', 'bot-rules.json'), JSON.stringify(result, null, 1) + '\n');
} catch (e) {
  console.error(e);
}
console.log(result.notCompared !== undefined ? `The rules of the bot were not compared: ${result.notCompared}` :
  result.differences.length === 0 ? ['The bot has the cards and rules of the game.', ...result.rewritten].join('\n') :
    `THE BOT DOESN'T HAVE THE CARDS AND RULES OF THE GAME ANY MORE, see rust/README.md:\n${result.differences.join('\n')}`);
