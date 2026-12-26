/**
 * How bots think, changed by `BOT_THINKING`, for example `work=60000 ms=3000`.
 *
 * All but `ms`, the most milliseconds for a question, are for the Rust bot, see `Plan` there. `work=0`: they don't think ahead.
 */
export class Thinking {
  private static readonly USUAL = {work: 22_000, ideas: 6, deals: 12, drop: 2.5, trust: 1.5, ms: 1000};

  public readonly ms: number;
  /** The first line of a question to the Rust bot. */
  public readonly plan: string;

  constructor(changes: string) {
    const settings: Record<string, number> = {...Thinking.USUAL};
    for (const change of changes.split(/[ ,;]+/).filter((text) => text !== '')) {
      const [name, value] = change.split('=');
      if (!(name in settings) || !(Number(value) >= 0) || value === '') {
        console.error(`bot: BOT_THINKING has ${change}, but only ${Object.keys(settings).join(', ')} with numbers mean something`);
        continue;
      }
      settings[name] = Number(value);
    }
    const {ms, ...plan} = settings;
    this.ms = plan.work === 0 ? 0 : ms;
    this.plan = 'plan ' + Object.entries(plan).map(([name, value]) => `${name}=${value}`).join(' ');
  }
}
