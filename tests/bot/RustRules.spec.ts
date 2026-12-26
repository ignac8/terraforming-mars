import {expect} from 'chai';
import {execFile} from 'node:child_process';
import {join} from 'node:path';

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

/** Picked from 1,200 games: nearly everything that the cards of the base game can do happens in them. */
const GAMES = [
  {numbers: [2, 15, 73, 150, 218, 497], bots: 0.5},
  {numbers: [67, 170, 193, 212, 257, 274, 361, 451, 490, 509, 548, 551, 580, 589], bots: 0.2, only: 'coded', edge: true},
];

describe('RustRules', () => {
  it('Rust knows what the cards and boards declare, and the code of the cards has not changed', async () => {
    await run('cards.ts', '--check');
  }).timeout(60_000);

  for (const [i, settings] of GAMES.entries()) {
    it(`games go on in Rust as they do here ${i}`, async () => {
      await run('record.ts', JSON.stringify(settings));
    }).timeout(180_000);
  }

  it('tells what to do about a difference', async () => {
    // A card that nobody has put into Rust
    const error = await run('record.ts', JSON.stringify({numbers: [0], only: 'No Such Card'})).then(() => undefined, (e) => e);
    expect(String(error)).to.contain('rust/README.md').and.to.contain('No Such Card');
  }).timeout(60_000);
});
