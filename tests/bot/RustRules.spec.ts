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

/** Picked from 1,200 games, and the last ones from 150 with Prelude: nearly everything that the cards can do happens in them. */
const GAMES: ReadonlyArray<object> = JSON.parse(readFileSync(join(ROOT, 'rust', 'ts', 'games.json'), 'utf8'));

/** The bot with the number `BotThoughts.BOT`. */
const KNOWN = {bot: 2, hash: 'abff35653dc65a55174e560715cff3079465c544f587e06845f2dc4c39886027'};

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

  it('tells what to do about a difference', async () => {
    // A card that nobody has put into Rust
    const error = await run('record.ts', JSON.stringify({numbers: [3], only: 'No Such Card'})).then(() => undefined, (e) => e);
    expect(String(error)).to.contain('rust/README.md').and.to.contain('No Such Card');
  }).timeout(60_000);
});
