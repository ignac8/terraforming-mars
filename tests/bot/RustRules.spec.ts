import {expect} from 'chai';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {BotThoughts} from '@/server/bot/BotThoughts';

const ROOT = join(__dirname, '../..');
const HELP = `
The Rust bot has the rules and cards of the base game once more, and they are not the same as here any more.
Until they are, bots only pass or answer at random where this comes up. See rust/README.md for what to do.
`;

/** Runs a script of `rust/ts` in a process of its own, because it changes the game that it plays. Fails with what it prints. */
function run(script: string, setting: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = [require.resolve('tsx/cli'), join('rust', 'ts', script), setting];
    execFile(process.execPath, args, {cwd: ROOT, maxBuffer: 1e8}, (error, stdout, stderr) => {
      if (error === null) {
        resolve();
      } else {
        reject(new Error(HELP + stdout.slice(0, 5000) + stderr.slice(-2000)));
      }
    });
  });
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
const KNOWN = {bot: 2, hash: '244dc46e4012462b53d6d5071655fa3fd68d387635ff238f0bdadbf3fb4939a8'};

describe('RustRules', () => {
  it('has the number of the bot that is there', () => {
    const hash = createHash('sha256').update(readFileSync(join(ROOT, 'assets', 'bot', 'bot.wasm'))).digest('hex');
    expect({bot: BotThoughts.BOT, hash}, 'if the bot plays in another way now, raise BotThoughts.BOT, and in any case change KNOWN here').deep.eq(KNOWN);
  });

  it('Rust knows what the cards and boards declare, and the code of the cards has not changed', async () => {
    await run('cards.ts', '--check');
  }).timeout(60_000);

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
