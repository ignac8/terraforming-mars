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
const MINUTES = Number(process.env.BOT_CHECK_MINUTES) || 5;
const end = Date.now() + MINUTES * 60_000;

/** There was no time or no memory for all of it, or the comparison itself has a fault. That says nothing about the rules. */
class NotCompared extends Error {}
/** What a script prints, line by line, and whether it has found a difference. */
function run(script, ...settings) {
  // Not `npx tsx`: that is a process of its own, and ending it would leave this one running
  const {status, stdout, stderr, error} = spawnSync(process.execPath, ['--import=tsx', join('rust', 'ts', script), ...settings],
    {cwd: root, encoding: 'utf8', maxBuffer: 1e8, timeout: Math.max(1, end - Date.now()), killSignal: 'SIGKILL'});
  // Without a status something has ended it: this limit, or the computer when it has no more memory.
  if (status === null || Date.now() >= end) {
    throw new NotCompared(`${script} was ended${Date.now() >= end ? ` after ${MINUTES} minutes` : ''}: ${error ?? stderr.slice(-300)}`);
  }
  const lines = stdout.split('\n').filter((line) => line !== '' && !/^Preload|^\d+ (games, |of \d+ things )/.test(line)).map((line) => line.trim());
  if (status !== 0 && lines.length === 0) {
    throw new NotCompared(`${script} doesn't work: ${stderr.slice(-1000)}`);
  }
  return {lines, isDifferent: status !== 0};
}

/** What the server reads, see `Comparison` in `src/server/bot/BotRules.ts`. */
function compare() {
  const found = run('cards.ts', '--check', '--json');
  // It stops at a declaration for which the bot has no word
  const {changed, cards, rewritten} = found.isDifferent ? {changed: found.lines, cards: [], rewritten: {}} : JSON.parse(found.lines.at(-1));
  const differences = [...changed];
  try {
    for (const settings of JSON.parse(readFileSync(join(here, 'games.json'), 'utf8'))) {
      const {lines, isDifferent} = run('record.ts', JSON.stringify(settings));
      differences.push(...isDifferent ? lines : []);
    }
  } catch (e) {
    if (changed.length === 0) {
      throw e;
    }
  }
  // The original project often writes cards in another way without changing what they do
  const words = Object.entries(rewritten).map(([name, methods]) => `${name}: its code has changed (${methods.join(', ')})`);
  return {differences: differences.map((line) => line.slice(0, 500)), cards, rewritten: words};
}

let result;
try {
  setPriority(19);
} catch (e) {
  console.warn(String(e));
}
try {
  result = compare();
} catch (e) {
  // A fault in the comparison says nothing about the rules either
  result = {notCompared: String(e.message ?? e)};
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
