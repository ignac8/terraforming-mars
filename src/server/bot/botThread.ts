/*
 * A thread in which the Rust bot thinks, started by `RustBot`. It imports nothing of the server, so that it starts fast
 * and nothing of a game can get here but the text of a question.
 */
import {setPriority} from 'node:os';
import {parentPort, workerData} from 'node:worker_threads';

/** What the threads that think about the same question tell each other, each at its own place. */
export type Shared = {
  /** When each has to end, on the clock of `process.hrtime`. */
  ends: BigInt64Array,
  /** Odd while a thread writes its sums. */
  versions: Int32Array,
  /** Room for the sums of each thread, see `Sums` in `rust/src/ahead/think.rs`. */
  sums: Float64Array,
};

export type Task = {
  text: string,
  seed: number,
  /** The place of this thread. */
  number: number,
  /** About how many threads think about it. */
  count: number,
  shared: Shared,
};
/** An answer in the words of `BotWords` and in a second line what the bot remembers, or why there is none. */
export type Reply = {answer: string, error?: undefined} | {answer?: undefined, error: string};

/** What `rust/wasm` exports. */
type Bot = {
  memory: WebAssembly.Memory,
  /** Where to write a text of `length` bytes. */
  room(length: number): number,
  /** Answers the text in `room`. 0: there is an error instead. */
  answer(seed: number, number: number, count: number): number,
  /** Where the answer or the error is, also after a crash. */
  text(): number,
  length(): number,
};

// On Linux this is about this thread alone: the server, which answers people, goes first. Elsewhere it would slow down the server too.
// An Android phone runs Linux, though Node says 'android' there.
if (process.platform === 'linux' || process.platform === 'android') {
  try {
    setPriority(19);
  } catch (e) {
    console.warn('bot: its thread has the same priority as the server', e);
  }
}

let task: Task;
/** The last sums of each other thread. */
let others: Array<Float64Array> = [];
let hasWarned = false;

/** Shows the sums at this place to the other threads and adds theirs. */
function addUp(place: number, length: number) {
  const {number, shared: {versions, sums}} = task;
  const room = sums.length / versions.length;
  if (length > room) {
    if (!hasWarned) {
      hasWarned = true;
      console.warn(`bot: its threads think alone, ${length} sums don't fit into the ${room} of RustBot.MOST_SUMS`);
    }
    return;
  }
  const own = new Float64Array(bot.memory.buffer, place, length);
  Atomics.add(versions, number, 1);
  sums.set(own, number * room);
  Atomics.add(versions, number, 1);
  versions.forEach((_, i) => {
    if (i === number) {
      return;
    }
    // Sums that change meanwhile don't fit together. Then those from before will do
    const version = Atomics.load(versions, i);
    const now = sums.slice(i * room, i * room + length);
    if (version % 2 === 0 && Atomics.load(versions, i) === version) {
      others[i] = now;
    }
    others[i]?.forEach((sum, j) => own[j] += sum);
  });
}

const site = {
  time_left: () => Number(Atomics.load(task.shared.ends, task.number) - process.hrtime.bigint()) / 1e6,
  add_up: addUp,
  clock: () => performance.now(),
};
const bot = new WebAssembly.Instance(workerData as WebAssembly.Module, {site}).exports as Bot;

function answer(): Reply {
  const {text, seed, number, count} = task;
  const bytes = new TextEncoder().encode(text);
  // `room` may enlarge the memory, and then its old buffer is gone
  const room = bot.room(bytes.length);
  new Uint8Array(bot.memory.buffer, room, bytes.length).set(bytes);
  const words = () => new TextDecoder().decode(new Uint8Array(bot.memory.buffer, bot.text(), bot.length()));
  try {
    return bot.answer(seed, number, count) === 0 ? {error: words()} : {answer: words()};
  } catch (e) {
    return {error: `${e}: ${words()}`};
  }
}

parentPort?.on('message', (next: Task) => {
  task = next;
  others = [];
  parentPort?.postMessage(answer());
});
