/*
 * The thread in which the Rust bot thinks, started by `RustBot`. It imports nothing of the server, so that it starts fast
 * and nothing of a game can get here but the text of a question.
 */
import {setPriority} from 'node:os';
import {parentPort, workerData} from 'node:worker_threads';

export type Question = {
  /** How to think, and what `BotTurn` tells. */
  text: string,
  /** After so many milliseconds of thinking the best answer so far counts. */
  ms: number,
  seed: number,
};
/** An answer in the words of `BotWords` and in a second line what the bot remembers, or why there is none. */
export type Reply = {answer: string, error?: undefined} | {answer?: undefined, error: string};

/** What `rust/wasm` exports. */
type Bot = {
  memory: WebAssembly.Memory,
  /** Where to write a text of `length` bytes. */
  room(length: number): number,
  /** Answers the text in `room`. 0: there is an error instead. */
  answer(seed: number): number,
  /** Where the answer or the error is, also after a crash. */
  text(): number,
  length(): number,
};

// On Linux this is about the thread alone: the server, which answers people, goes first. Elsewhere it would slow down the server too.
if (process.platform === 'linux') {
  try {
    setPriority(19);
  } catch (e) {
    console.warn('bot: its thread has the same priority as the server', e);
  }
}

let end = 0;
const site = {is_time_up: () => performance.now() >= end ? 1 : 0};
const bot = new WebAssembly.Instance(workerData as WebAssembly.Module, {site}).exports as Bot;

function ask({text, ms, seed}: Question): Reply {
  end = performance.now() + ms;
  const bytes = new TextEncoder().encode(text);
  // `room` may enlarge the memory, and then its old buffer is gone
  const room = bot.room(bytes.length);
  new Uint8Array(bot.memory.buffer, room, bytes.length).set(bytes);
  const words = () => new TextDecoder().decode(new Uint8Array(bot.memory.buffer, bot.text(), bot.length()));
  try {
    return bot.answer(seed) === 0 ? {error: words()} : {answer: words()};
  } catch (e) {
    return {error: `${e}: ${words()}`};
  }
}

parentPort?.on('message', (question: Question) => parentPort?.postMessage(ask(question)));
