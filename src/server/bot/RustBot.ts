import {readFile} from 'node:fs/promises';
import {extname, join} from 'node:path';
import {Worker} from 'node:worker_threads';
import {BotAnswers} from './BotAnswers';
import {Program} from './BotWords';
import {Reply, Shared, Task} from './botThread';

/** Thinking stops by itself. A thread gets so much longer for everything else before it counts as stuck. */
const GRACE_MS = 2000;
/** A question with less time than this is late already. The others don't hurry for it. */
const LATE_MS = 50;
/** The length of `Sums` in Rust for so many answers, with its 10 `Facts`. */
const sumsOf = (answers: number) => 2 + (3 + 10) * answers + (3 + 2 * 10) * answers * answers;
/**
 * What a thread can tell the others: enough for 26 single answers, and for these and 24 pairs of actions together.
 *
 * 26 are the most `ideas` in `Thinking`, 2 answers that are given and those that `sells.rs` adds. 24 is `MOST_PAIRS` in Rust.
 */
const MOST_SUMS = sumsOf(26) + sumsOf(26 + 24);

export type Question = {
  /** Which of the two programs answers, from `BotWords.program`. */
  program: Program,
  /** How to think, and what `BotTurn` tells. */
  text: string,
  /** After so many milliseconds of thinking the best answer so far counts. */
  ms: number,
  seed: number,
};

/** A question that has no answer yet. */
type Thought = {
  question: Question,
  /** When it should have an answer, on the clock of `performance`. */
  end: number,
  /** What its threads tell each other. */
  shared: Shared,
  /** The places of all threads that have ever thought about it. Each can do so once. */
  joined: Set<number>,
  /** From a thread that had to leave, in case that the others fail. */
  spare?: string,
  resolve: (answer: string) => void,
  reject: (error: Error) => void,
};

type Thread = {
  worker?: Worker,
  /** What it thinks about, also when that has its answer already. */
  thought?: Thought,
  /** Whether it was told to end, because it is needed elsewhere or the thought has its answer. */
  isLeaving: boolean,
  timeout?: ReturnType<typeof setTimeout>,
};

/**
 * The bot that is written in Rust, see `rust/README.md`. It answers questions of all games on this server in threads of its own,
 * so that the server goes on meanwhile.
 *
 * All threads think about one question together. When there are more questions, they share the threads, and the time if there
 * are more questions than threads.
 *
 * Whatever goes wrong in a thread, a crash, an endless loop or a missing file, ends only that thread. The answer comes from
 * the others, and fails if there is none. A later question gets a new thread then.
 */
export class RustBot {
  private readonly threads: ReadonlyArray<Thread>;
  /** In the order in which they were asked. */
  private readonly thoughts: Array<Thought> = [];
  private compiled: Promise<WebAssembly.Module> | undefined;

  /**
   * `count`: the number of threads. `file`: the bot as WebAssembly.
   * `onFault`: gets to know what goes wrong in a thread when the question has its answer from another one.
   */
  constructor(
    count = 1,
    private readonly file = join('assets', 'bot', 'bot.wasm'),
    private readonly graceMs = GRACE_MS,
    private readonly onFault: (error: Error) => void = BotAnswers.threadFailed) {
    this.threads = Array.from({length: count}, () => ({isLeaving: false}));
  }

  /**
   * Answers what `BotTurn` tells, in the words of `BotWords`.
   *
   * `ms` starts now. When there are more questions than threads, they share the time so that all have their answers when they should.
   */
  public answer(question: Question): Promise<string> {
    const {length} = this.threads;
    const shared = {
      ends: new BigInt64Array(new SharedArrayBuffer(8 * length)),
      versions: new Int32Array(new SharedArrayBuffer(4 * length)),
      sums: new Float64Array(new SharedArrayBuffer(8 * length * MOST_SUMS)),
    };
    return new Promise((resolve, reject) => {
      this.thoughts.push({question, end: performance.now() + question.ms, shared, joined: new Set(), resolve, reject});
      this.arrange();
    });
  }

  /** Ends all threads. The next question starts new ones. */
  public stop(): void {
    this.thoughts.splice(0).forEach(({reject}) => reject(new Error('the bot was stopped')));
    this.threads.forEach((thread) => this.close(thread));
  }

  /** The threads that go on with this thought. */
  private helpers(thought: Thought): Array<Thread> {
    return this.threads.filter((thread) => thread.thought === thought && !thread.isLeaving);
  }

  /** Shares out the threads and the time. */
  private arrange(): void {
    const now = performance.now();
    const {threads, thoughts} = this;
    const count = thoughts.length;
    // What doesn't come out even goes to those that were asked first
    const wanted = thoughts.map(({question}, i) => question.ms === 0 ? 1 : Math.max(1, Math.floor((threads.length + count - 1 - i) / count)));
    thoughts.forEach((thought, i) => this.helpers(thought).slice(wanted[i]).forEach((thread) => this.leave(thread)));

    thoughts.forEach((thought, i) => {
      const helpers = this.helpers(thought).length;
      const more = threads.filter((thread, place) => thread.thought === undefined && !thought.joined.has(place)).slice(0, Math.max(0, wanted[i] - helpers));
      if (more.length > 0 && thought.joined.size === 0) {
        thought.end = Math.min(thought.end, this.fairEnd(now, thoughts.slice(i), 1));
      }
      more.forEach((thread) => void this.begin(thread, thought, helpers + more.length));
    });

    // Nobody thinks about these yet, and no thread will be free for them in a moment
    const waiting = thoughts.filter(({joined}) => joined.size === 0).slice(threads.filter(({isLeaving}) => isLeaving).length);
    const end = this.fairEnd(now, waiting, 2);
    for (const thought of thoughts.filter((thought) => thought.joined.size > 0 && thought.end > end)) {
      thought.end = end;
      this.helpers(thought).forEach((thread) => this.limit(thread, end));
    }
  }

  /** When thoughts have to end so that all of these have their time too, one round of all threads after the other, from this round on. */
  private fairEnd(now: number, thoughts: ReadonlyArray<Thought>, round: number): number {
    const inTime = thoughts.filter(({end}, i) => i === 0 && round === 1 || end - now > LATE_MS);
    return now + Math.max(0, Math.min(...inTime.map(({end}, i) => (end - now) / (Math.floor(i / this.threads.length) + round))));
  }

  private async begin(thread: Thread, thought: Thought, count: number): Promise<void> {
    const {question: {program, text, seed}, shared} = thought;
    const number = this.threads.indexOf(thread);
    thought.joined.add(number);
    thread.thought = thought;
    this.limit(thread, thought.end);
    try {
      const compiled = await (this.compiled ??= readFile(this.file).then((bytes) => WebAssembly.compile(bytes)));
      if (thread.thought === thought) {
        const task: Task = {text: program + text, seed, number, count, shared};
        (thread.worker ??= this.start(thread, compiled)).postMessage(task);
      }
    } catch (e) {
      this.compiled = undefined;
      if (thread.thought === thought) {
        this.fail(thread, e instanceof Error ? e : new Error(String(e)));
      }
    }
  }

  private start(thread: Thread, compiled: WebAssembly.Module): Worker {
    const worker = new Worker(join(__dirname, 'botThread' + extname(__filename)), {workerData: compiled});
    // One that was closed before has nothing to do with the thought of now
    const ifOpen = (f: () => void) => () => thread.worker === worker && f();
    worker.on('message', (reply: Reply) => ifOpen(() => this.replied(thread, reply))());
    worker.on('error', (error) => ifOpen(() => this.fail(thread, error as Error))());
    worker.on('exit', ifOpen(() => this.fail(thread, new Error('the thread of the bot has ended'))));
    // It doesn't keep the server from ending
    worker.unref();
    return worker;
  }

  /** Has a thread end its thought at that time. If it doesn't, it is closed. */
  private limit(thread: Thread, end: number): void {
    const left = Math.max(0, end - performance.now());
    if (thread.thought !== undefined) {
      Atomics.store(thread.thought.shared.ends, this.threads.indexOf(thread), process.hrtime.bigint() + BigInt(Math.round(left * 1e6)));
    }
    clearTimeout(thread.timeout);
    thread.timeout = setTimeout(() => this.fail(thread, new Error('the bot is stuck')), left + this.graceMs);
  }

  /** Has a thread end its thought now, because others go on with it or it has its answer. */
  private leave(thread: Thread): void {
    thread.isLeaving = true;
    this.limit(thread, 0);
  }

  private replied(thread: Thread, reply: Reply): void {
    if (reply.error !== undefined) {
      this.fail(thread, new Error(reply.error));
      return;
    }
    const {thought, isLeaving} = thread;
    this.free(thread);
    if (thought !== undefined && isLeaving && this.helpers(thought).length > 0) {
      thought.spare = reply.answer;
    } else if (thought !== undefined) {
      this.settle(thought, () => thought.resolve(reply.answer));
    }
    this.arrange();
  }

  /** Something went wrong in a thread, so that it can't be used any more. */
  private fail(thread: Thread, error: Error): void {
    const {thought} = thread;
    this.close(thread);
    const isLast = thought !== undefined && this.thoughts.includes(thought) && !this.threads.some((other) => other.thought === thought);
    if (!isLast || thought.spare !== undefined) {
      this.onFault(error);
    }
    if (isLast) {
      const {spare} = thought;
      this.settle(thought, () => spare === undefined ? thought.reject(error) : thought.resolve(spare));
    }
    this.arrange();
  }

  /** Ends a thought, unless it has its answer already. */
  private settle(thought: Thought, answer: () => void): void {
    const place = this.thoughts.indexOf(thought);
    if (place !== -1) {
      this.thoughts.splice(place, 1);
      answer();
      this.helpers(thought).forEach((thread) => this.leave(thread));
    }
  }

  private free(thread: Thread): void {
    clearTimeout(thread.timeout);
    thread.thought = undefined;
    thread.isLeaving = false;
  }

  private close(thread: Thread): void {
    const {worker} = thread;
    this.free(thread);
    thread.worker = undefined;
    void worker?.terminate();
  }
}
