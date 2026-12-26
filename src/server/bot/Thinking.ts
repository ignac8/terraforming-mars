/** What each setting is unless `BOT_THINKING` says something else, and the most that it can be. */
const SETTINGS = {
  work: [500_000, 1e8],
  ideas: [6, 100],
  deals: [12, 1e6],
  drop: [2.5, 100],
  little: [0.003, 1],
  trust: [1.5, 100],
  ms: [5000, 60_000],
} as const;

/**
 * How bots think, changed by `BOT_THINKING`, for example `work=100000 ms=3000`.
 *
 * All but `ms`, the most milliseconds for a question, are for the Rust bot, see `Plan` there. `work=0`: they don't think ahead.
 */
export class Thinking {
  public readonly ms: number;
  /** The first line of a question to the Rust bot. */
  public readonly plan: string;

  constructor(changes: string) {
    const settings = new Map<string, number>(Object.entries(SETTINGS).map(([name, [usual]]) => [name, usual]));
    for (const change of changes.split(/[ ,;]+/).filter((text) => text !== '')) {
      const [name, value] = change.split('=');
      const most = Object.entries(SETTINGS).find(([known]) => known === name)?.[1][1] ?? -1;
      if (value === undefined || value === '' || !(Number(value) >= 0 && Number(value) <= most)) {
        const known = Object.entries(SETTINGS).map(([name, [, most]]) => `${name} up to ${most}`).join(', ');
        console.error(`bot: BOT_THINKING has ${change}, but only numbers for ${known} mean something`);
        continue;
      }
      settings.set(name, Number(value));
    }
    this.ms = settings.get('work') === 0 ? 0 : settings.get('ms') ?? 0;
    settings.delete('ms');
    this.plan = 'plan ' + Array.from(settings, ([name, value]) => `${name}=${value}`).join(' ');
  }
}
