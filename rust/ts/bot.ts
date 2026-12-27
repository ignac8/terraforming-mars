import {readFileSync} from 'fs';
import {join} from 'path';

/** The bot as the site uses it, but at once and without a limit of time. */
export function loadBot(file = join(__dirname, '../../assets/bot/bot.wasm')) {
  const compiled = new WebAssembly.Module(readFileSync(file));
  const bot = new WebAssembly.Instance(compiled, {site: {time_left: () => Infinity, add_up: () => {}, clock: () => performance.now()}}).exports as any;
  const ask = (text: string, f: () => number): string => {
    const bytes = new TextEncoder().encode(text);
    const room = bot.room(bytes.length);
    new Uint8Array(bot.memory.buffer, room, bytes.length).set(bytes);
    const words = () => new TextDecoder().decode(new Uint8Array(bot.memory.buffer, bot.text(), bot.length()));
    let isRight;
    try {
      isRight = f() !== 0;
    } catch {
      isRight = false; // it has crashed and left the reason
    }
    if (!isRight) {
      throw new Error(words());
    }
    return words();
  };
  return {
    /** The words of the answer, and in a second line what the bot remembers. */
    answer: (question: string, seed: number) => ask(question, () => bot.answer(seed)),
    /** Follows the recording of one game. What happened in it, one thing in each line. */
    follow: (recording: string) => ask(recording, () => bot.follow()).split('\n'),
  };
}
