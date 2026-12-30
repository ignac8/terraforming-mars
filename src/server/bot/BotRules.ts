import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import prometheus from '@prometheus-io/client';

const differences = new prometheus.Gauge({
  name: 'bot_rules_differences',
  help: 'How many cards and rules are known to differ from those of the Rust bot. -1: not compared.',
  registers: [prometheus.register],
});
differences.set(-1);
const rewritten = new prometheus.Gauge({
  name: 'bot_cards_rewritten',
  help: 'Cards that declare the same as before, but whose code has changed. They don\'t count as different.',
  registers: [prometheus.register],
});

const unplayed = new prometheus.Gauge({
  name: 'bot_rules_unplayed',
  help: 'What differs from the Rust bot only in expansions, maps and goals that bots don\'t play yet. They don\'t count as different.',
  registers: [prometheus.register],
});

/** More aren't kept. */
const MOST = 30;

/** What `rust/ts/check.mjs` has found. */
type Comparison = {
  /** Each card or rule that differs, in words. */
  differences?: ReadonlyArray<string>,
  /** The cards, milestones and awards that bots do without, by their names. */
  cards?: ReadonlyArray<string>,
  /** Cards of which only the code has changed, in words. */
  rewritten?: ReadonlyArray<string>,
  /** What differs only in expansions, maps and goals that bots don't play yet, in words. */
  unplayed?: ReadonlyArray<string>,
  /** Why the comparison didn't get to its end. */
  notCompared?: string,
};

/**
 * Whether the bots on this server still have the cards and rules of the game.
 *
 * They have them once more in Rust, and a merge can change the game without them. The build compares the two sides.
 */
export class BotRules {
  public static readonly INSTANCE = new BotRules();
  private readonly found = new Set<string>();
  private cards: ReadonlySet<string> = new Set();

  /** Whether something differs, so that bots may play badly. */
  public get haveChanged(): boolean {
    return this.found.size > 0;
  }

  /** Whether this card, milestone or award is known to differ. Bots do without it then. */
  public hasChanged(name: string): boolean {
    return this.cards.has(name);
  }

  /** Reads what the build has found, and logs it. Whatever is wrong with the file, the server goes on. */
  public read(file = join('build', 'bot-rules.json')): void {
    try {
      const comparison: Comparison = JSON.parse(readFileSync(file, 'utf8'));
      rewritten.set(comparison.rewritten?.length ?? 0);
      comparison.rewritten?.forEach((one) => console.log('bot:', one));
      unplayed.set(comparison.unplayed?.length ?? 0);
      comparison.unplayed?.slice(0, MOST).forEach((one) => console.log('bot: not played by bots yet:', one));
      if (comparison.differences !== undefined) {
        differences.set(0);
        this.changed(...comparison.differences);
        this.cards = new Set(comparison.cards);
        return;
      }
      console.warn('bot:', comparison.notCompared);
    } catch (e) {
      console.warn('bot:', String(e));
    }
    console.warn('bot: nobody knows whether the bots have the rules of this version. `npm run bot:check` compares them.');
  }

  /** Notes that a card or rule differs. */
  public changed(...what: ReadonlyArray<string>): void {
    const news = what.map((one) => one.replace(/\s+/g, ' ')).filter((one) => !this.found.has(one)).slice(0, MOST - this.found.size);
    if (news.length === 0) {
      return;
    }
    news.forEach((one) => this.found.add(one));
    differences.set(this.found.size);
    console.error(`bot: !!!!!!!!!! THE BOTS DON'T KNOW THE RULES OF THIS VERSION and may play badly. See rust/README.md. What differs:\n  ${news.join('\n  ')}`);
  }

  public resetForTesting(): void {
    this.found.clear();
    this.cards = new Set();
    differences.set(-1);
    rewritten.set(0);
    unplayed.set(0);
  }
}
