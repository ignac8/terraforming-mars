import {expect} from 'chai';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {BotThoughts} from '@/server/bot/BotThoughts';

const ROOT = join(__dirname, '../..');
const HELP = `
The Rust bot has the rules and cards of the base game once more, and they are not the same as here any more.
Until they are, bots only pass or answer at random where this comes up. See rust/README.md for what to do.
`;

/** Runs a script of `rust/ts` in a process of its own, because it changes the game that it plays. Fails with what it prints. */
function run(script: string, ...settings: ReadonlyArray<string>): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = [require.resolve('tsx/cli'), join('rust', 'ts', script), ...settings];
    execFile(process.execPath, args, {cwd: ROOT, maxBuffer: 1e8}, (error, stdout, stderr) => {
      if (error === null) {
        resolve();
      } else {
        reject(new Error(HELP + stdout.slice(0, 5000) + stderr.slice(-2000)));
      }
    });
  });
}

/** What the server reads after a build in which these games are played and `then` stands in `file` instead of `now`. */
async function check(games: ReadonlyArray<object>, file = 'rust/src/data.rs', now = '', then = ''): Promise<{differences: ReadonlyArray<string>, unplayed: ReadonlyArray<string>, cards?: ReadonlyArray<string>}> {
  const root = mkdtempSync(join(tmpdir(), 'check-'));
  try {
    for (const one of ['rust/src/data.rs', 'rust/src/bot/data.rs', 'rust/ts/code.json', 'rust/ts/goals.json', 'rust/ts/turmoil.json', 'rust/ts/played.json', 'src/server/bot/cards.json']) {
      mkdirSync(dirname(join(root, one)), {recursive: true});
      cpSync(join(ROOT, one), join(root, one));
    }
    const text = readFileSync(join(root, file), 'utf8');
    expect(text).to.contain(now);
    writeFileSync(join(root, file), text.replace(now, then));
    writeFileSync(join(root, 'rust', 'ts', 'games.json'), JSON.stringify(games));
    await new Promise<void>((resolve, reject) => {
      const env = {...process.env, BOT_CHECK_FOLDER: join(root, 'rust', 'ts')};
      execFile(process.execPath, [join('rust', 'ts', 'check.mjs')], {cwd: ROOT, env}, (error) => error === null ? resolve() : reject(error));
    });
    return JSON.parse(readFileSync(join(root, 'build', 'bot-rules.json'), 'utf8'));
  } finally {
    rmSync(root, {recursive: true});
  }
}

/** Picked from 1,200 games, then from 150 with Prelude and from 70 with Turmoil: nearly everything that the cards can do happens in them. */
const GAMES: ReadonlyArray<object> = JSON.parse(readFileSync(join(ROOT, 'rust', 'ts', 'games.json'), 'utf8'));

/** The same for the promo cards. The build of the server doesn't play these: bots don't get such games yet. */
const PROMO_GAMES: ReadonlyArray<object> = [
  {numbers: [40001, 40002, 40003, 40017, 40027, 40035, 40040, 40044, 40079, 40089, 40098, 40103, 40135, 40152, 40155], bots: 0.5, promo: 1, only: 'promo'},
  // The deck and the discard pile run out in the middle of a turn
  {numbers: [73228], bots: 0.4, promo: 1, only: 'promo', boards: 'all', goals: true},
];

/** The same for the expansion Colonies: its cards, the way home of the fleets before the World Government acts, Mars Nomads beside the space with a colony, a debt of plants, resources that another player chooses, and heat paid with floaters. */
const COLONIES_GAMES: ReadonlyArray<object> = [
  {numbers: [2000, 2019, 2027, 2047, 2052, 2053, 2066, 2110, 2114, 2117], bots: 0.3, colonies: true, only: 'colonies'},
  {numbers: [2000, 2006, 2010, 2020], colonies: true, venus: 1, government: 1},
  {numbers: [10214], bots: 0.3, colonies: true, preludes: 1, promo: 1, venus: 1, government: 0.5, boards: 'all', goals: true, only: 'colonies', short: true},
  {numbers: [20006], bots: 0.3, colonies: true, preludes: 0.7, promo: 0.7, venus: 0.7, government: 0.5, boards: 'all', goals: true},
  {numbers: [20647], bots: 0.3, colonies: true, preludes: 1, promo: 1, venus: 1, government: 0.5, boards: 'all', goals: true, only: 'venus', short: true},
  {numbers: [20814], bots: 0.3, colonies: true, preludes: 1, promo: 1, venus: 1, government: 0.5, boards: 'all', goals: true, only: 'Merger', pairs: true, corporations: 'Aridor,Viron,Stormcraft Incorporated,Celestic,Helion,Morning Star Inc.,Manutech,Poseidon,Arklight,Polyphemos'},
];

/** Where promo cards and those of Prelude meet: an action that needs cards in the hand, a bill paid with what is worth nothing for it, questions to others in all parts of a turn, and one to another player while World Government Advisor acts. */
const BOTH_GAMES: ReadonlyArray<object> = [
  {numbers: [50402, 57011, 50431], bots: 0.4, preludes: 1, promo: 1, tournament: false},
  {numbers: [9321, 9457], bots: 0.3, preludes: 1, promo: 1, tournament: false, only: 'Double Down,Merger', pairs: true, generations: 1},
];

/** Every card that needs Venus but not Colonies is played in one of these, and every action used. Two of them have World Government. */
const VENUS_GAMES = {
  numbers: [120068, 120085, 120102, 120154, 120181],
  bots: 0.3,
  venus: 1,
  government: 0.5,
  preludes: 0.6,
  promo: 0.5,
  boards: 'all',
  only: 'venus',
};

/** The bot with the number `BotThoughts.BOT`. */
const KNOWN = {bot: 5, hash: '163b85630ea877e3e0e35403cc78806ea90190a0e2efa92b63559a78eb51cb85'};

describe('RustRules', () => {
  it('has the number of the bot that is there', () => {
    const hash = createHash('sha256').update(readFileSync(join(ROOT, 'assets', 'bot', 'bot.wasm'))).digest('hex');
    expect({bot: BotThoughts.BOT, hash}, 'if the bot plays in another way now, raise BotThoughts.BOT, and in any case change KNOWN here').deep.eq(KNOWN);
  });

  it('Rust knows what the cards and boards declare, and the code of the cards has not changed', async () => {
    await run('cards.ts', '--check');
  }).timeout(60_000);

  it('knows which of them bots play', async () => {
    await run('cards.ts', '--check', '--played');
  }).timeout(60_000);

  for (const run of [
    {title: 'a card of the base game', now: '"Algae", cost: 10', then: '"Algae", cost: 9', expected: {differences: ['"Algae": now Def'], unplayed: []}},
    {title: 'a card of Venus', now: '"Venus Governor", cost: 4', then: '"Venus Governor", cost: 5', expected: {differences: [], unplayed: ['"Venus Governor": now Def']}},
    {title: 'a name of a Venus card that the bot does not have', file: 'src/server/bot/cards.json', now: ' "Venus Governor",\n', then: '', expected: {differences: [], unplayed: ['src/server/bot/cards.json: now "Venus Governor"']}},
    {title: 'a milestone of the first maps', file: 'rust/ts/goals.json', now: '"threshold": "8"', then: '"threshold": "9"', expected: {differences: ['Builder: now needs 8'], unplayed: []}},
    {title: 'a map of the larger program', now: 'name: "Utopia Planitia",\n        land: 0x5', then: 'name: "Utopia Planitia",\n        land: 0x4', expected: {differences: ['src/data.rs: now land'], unplayed: []}},
    {title: 'a map that bots do not play', now: 'name: "Amazonis Planitia",\n        land: 0x1f', then: 'name: "Amazonis Planitia",\n        land: 0x1e', expected: {differences: [], unplayed: ['src/data.rs: now land']}},
    {title: 'a game that bots play', games: [{numbers: [3], build: [3], only: 'No Such Card'}], expected: {differences: ['game 3: '], unplayed: []}},
    {title: 'a game with promo cards', games: [{numbers: [3], build: [3], only: 'No Such Card', tournament: true, promo: 1}], expected: {differences: [], unplayed: ['game 3: ']}},
  ]) {
    it('only a change of what bots play counts as a difference: ' + run.title, async () => {
      const {differences, unplayed} = await check(run.games ?? [], run.file, run.now, run.then);
      const begins = (found: ReadonlyArray<string>, expected: ReadonlyArray<string>) =>
        expect(found.map((line, i) => line.slice(0, expected[i]?.length)), found.join('\n')).deep.eq(expected);
      begins(differences, run.expected.differences);
      begins(unplayed, run.expected.unplayed);
    }).timeout(120_000);
  }

  for (const [i, settings] of GAMES.entries()) {
    it(`games go on in Rust as they do here ${i}`, async () => {
      await run('record.ts', JSON.stringify(settings));
    }).timeout(180_000);
  }

  it('games with promo cards go on in Rust as they do here', async () => {
    for (const games of PROMO_GAMES) {
      await run('record.ts', JSON.stringify(games));
    }
  }).timeout(180_000);

  for (const [i, settings] of COLONIES_GAMES.entries()) {
    it(`games with colonies go on in Rust as they do here ${i}`, async () => {
      await run('record.ts', JSON.stringify(settings));
    }).timeout(180_000);
  }

  for (const [i, settings] of BOTH_GAMES.entries()) {
    it(`games with promo cards and Prelude go on in Rust as they do here ${i}`, async () => {
      await run('record.ts', JSON.stringify(settings));
    }).timeout(180_000);
  }

  it('games with Venus go on in Rust as they do here', async () => {
    await run('record.ts', JSON.stringify(VENUS_GAMES));
  }).timeout(180_000);

  it('tells what to do about a difference', async () => {
    // A card that nobody has put into Rust
    const error = await run('record.ts', JSON.stringify({numbers: [3], only: 'No Such Card'})).then(() => undefined, (e) => e);
    expect(String(error)).to.contain('rust/README.md').and.to.contain('No Such Card');
  }).timeout(60_000);
});
