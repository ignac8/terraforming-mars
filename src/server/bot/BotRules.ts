import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import prometheus from '@prometheus-io/client';

const differences = new prometheus.Gauge({
  name: 'bot_rules_differences',
  help: 'How many cards and rules are known to differ from those of the Rust bot. With any, there are no new games with bots. -1: not compared.',
  registers: [prometheus.register],
});
differences.set(-1);

/** More aren't kept. */
const MOST = 30;

/** What `rust/ts/check.mjs` has found. */
type Comparison = {
  /** Each card or rule that differs, in words. Missing when there was no time to compare. */
  differences?: ReadonlyArray<string>,
};

/**
 * Whether the bots on this server still have the cards and rules of the game.
 *
 * They have them once more in Rust, and a merge can change the game without them. The build compares the two sides.
 */
export class BotRules {
  public static readonly INSTANCE = new BotRules();
  private readonly found = new Set<string>();

  /** Whether something differs, so that bots would play badly and there should be no new games with them. */
  public get haveChanged(): boolean {
    return this.found.size > 0;
  }

  /** Reads what the build has found, and logs it. Whatever is wrong with the file, the server goes on. */
  public read(file = join('build', 'bot-rules.json')): void {
    try {
      const comparison: Comparison = JSON.parse(readFileSync(file, 'utf8'));
      if (comparison.differences !== undefined) {
        differences.set(0);
        this.changed(...comparison.differences);
        return;
      }
    } catch (e) {
      console.warn('bot:', String(e));
    }
    console.warn('bot: nobody knows whether the bots have the rules of this version. `npm run bot:check` compares them.');
  }

  /** Notes that a card or rule differs. */
  public changed(...what: ReadonlyArray<string>): void {
    const news = what.filter((one) => !this.found.has(one)).slice(0, MOST - this.found.size);
    if (news.length === 0) {
      return;
    }
    news.forEach((one) => this.found.add(one));
    differences.set(this.found.size);
    console.error(`bot: !!!!!!!!!! THE BOTS DON'T KNOW THE RULES OF THIS VERSION. No new games with bots. See rust/README.md. What differs:\n  ${news.join('\n  ')}`);
  }

  public resetForTesting(): void {
    this.found.clear();
    differences.set(-1);
  }
}
