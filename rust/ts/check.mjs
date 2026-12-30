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
/** Tests compare with changed copies of the files here, and find the result there too. */
const folder = process.env.BOT_CHECK_FOLDER ?? here;
const build = join(folder, '../../build');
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
let result = {};

const lasting = JSON.parse(readFileSync(join(folder, 'games.json'), 'utf8'));
/** The short list: `build` names the games that the build has time for. `tests/bot/RustRules.spec.ts` plays all of them. */
const games = lasting.filter(({build}) => build !== undefined).map(({build, ...settings}) => ({...settings, numbers: build}));
let played = 0;

/** Adds to what is known. It is written at once: nobody knows whether there is time for the rest. */
function note(more) {
  result = {...result, ...more};
  mkdirSync(build, {recursive: true});
  writeFileSync(join(build, 'bot-rules.json'), JSON.stringify(result, null, 1) + '\n');
}

/** What `ts/cards.ts` says about the cards, goals and maps. */
function compareCards(...settings) {
  const found = run('cards.ts', '--check', '--json', ...settings);
  // It stops at something that the bot has no word for, if that isn't about one card
  return found.isDifferent ? {changed: found.lines, cards: [], rewritten: {}, rewrittenCards: []} : JSON.parse(found.lines.at(-1));
}

const isRewritten = (rewritten) => Object.entries(rewritten).map(([name, methods]) => `${name}: its code has changed (${methods.join(', ')})`);

function compare() {
  note({notCompared: 'the comparison was ended'});
  const {changed, cards, rewritten, rewrittenCards} = compareCards('--played');
  let differences = changed.map((line) => line.slice(0, 500));
  // The original project often writes cards in another way without changing what they do
  note({rewritten: isRewritten(rewritten)});
  if (differences.length > 0) {
    note({differences, cards});
  }
  let unplayed = [];
  for (const settings of games) {
    const {lines, isDifferent} = run('record.ts', JSON.stringify(settings));
    const isUnplayed = (line) => line.endsWith('(bots do not play such games yet)');
    unplayed = [...unplayed, ...lines.filter(isUnplayed)];
    if (isDifferent && !lines.every(isUnplayed)) {
      differences = [...differences, ...lines.filter((line) => !isUnplayed(line)).map((line) => line.slice(0, 500))];
      // Nobody knows which card it is, so the bots do without all that may be the reason
      note({differences, cards: Array.from(new Set([...cards, ...rewrittenCards]))});
    }
    played += settings.numbers.length;
  }
  note({differences, unplayed, notCompared: undefined});
  // Everything else that the bot knows. Nobody is warned of that: bots don't play with it yet
  const all = compareCards();
  const others = [...all.changed, ...isRewritten(all.rewritten)].filter((line) => ![...changed, ...result.rewritten].includes(line));
  note({unplayed: [...unplayed, ...others].map((line) => line.slice(0, 500))});
}

try {
  setPriority(19);
} catch (e) {
  console.warn(String(e));
}
try {
  compare();
} catch (e) {
  // A fault in the comparison says nothing about the rules
  const why = String(e.message ?? e);
  // What bots play may have been compared before
  result = result.notCompared === undefined ? {...result, unplayed: [...result.unplayed, why]} : {...result, notCompared: why};
  try {
    note({});
  } catch (e) {
    console.error(e);
  }
}
const count = (games) => games.reduce((sum, {numbers}) => sum + numbers.length, 0);
console.log(`Short list: ${played} of its ${count(games)} games played. The tests play all ${count(lasting)}.`);
console.log(result.differences === undefined ? `The rules of the bot were not compared: ${result.notCompared}` :
  result.differences.length === 0 ? ['The bot has the cards and rules of the game.', ...result.rewritten].join('\n') :
    `THE BOT DOESN'T HAVE THE CARDS AND RULES OF THE GAME ANY MORE, see rust/README.md:\n${result.differences.join('\n')}`);
if (result.unplayed?.length > 0) {
  console.log(`Only in what bots don't play yet:\n${result.unplayed.join('\n')}`);
}
