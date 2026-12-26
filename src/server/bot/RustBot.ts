import {readFile} from 'node:fs/promises';
import {extname, join} from 'node:path';
import {Worker} from 'node:worker_threads';
import {Question, Reply} from './botThread';

/** Thinking stops by itself. The thread gets so much longer for everything else before it counts as stuck. */
const GRACE_MS = 2000;

type Waiting = {
  question: Question,
  /** When it should have an answer, on the clock of `performance`. */
  end: number,
  resolve: (answer: string) => void,
  reject: (error: Error) => void,
};

/**
 * The bot that is written in Rust, see `rust/README.md`. It answers questions of all games on this server, one after the other
 * in one thread of its own, so that the server goes on meanwhile.
 *
 * Whatever goes wrong there, a crash, an endless loop or a missing file, only makes the answer to one question fail.
 * The next question gets a new thread then.
 */
export class RustBot {
  private readonly queue: Array<Waiting> = [];
  private thread: Worker | undefined;
  private busy = false;
  private replied: (reply: Reply) => void = () => {};
  private failed: (error: Error) => void = () => {};
  private timeout: ReturnType<typeof setTimeout> | undefined;

  /** `file`: the bot as WebAssembly. */
  constructor(private readonly file = join('assets', 'bot', 'bot.wasm'), private readonly graceMs = GRACE_MS) {}

  /**
   * Answers what `BotTurn` tells, in the words of `BotWords`.
   *
   * `ms` starts now. When several questions wait, they share the time so that all have their answers when they should.
   */
  public answer(question: Question): Promise<string> {
    return new Promise((resolve, reject) => {
      this.queue.push({question, end: performance.now() + question.ms, resolve, reject});
      void this.next();
    });
  }

  /** Ends the thread. The next question starts a new one. */
  public stop(): void {
    const thread = this.thread;
    this.thread = undefined;
    void thread?.terminate();
  }

  private async next(): Promise<void> {
    if (this.busy) {
      return;
    }
    const now = performance.now();
    const ms = Math.max(0, Math.min(...this.queue.map(({end}, i) => (end - now) / (i + 1))));
    const waiting = this.queue.shift();
    if (waiting === undefined) {
      return;
    }
    this.busy = true;
    const {question, resolve, reject} = waiting;
    try {
      resolve(await this.ask({...question, ms}));
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
    }
    this.busy = false;
    void this.next();
  }

  private async ask(question: Question): Promise<string> {
    const thread = this.thread ??= await this.start();
    try {
      const reply = await new Promise<Reply>((resolve, reject) => {
        this.replied = resolve;
        this.failed = reject;
        this.timeout = setTimeout(() => reject(new Error('the bot is stuck')), question.ms + this.graceMs);
        thread.postMessage(question);
      });
      if (reply.error !== undefined) {
        throw new Error(reply.error);
      }
      return reply.answer;
    } catch (e) {
      this.stop();
      throw e;
    } finally {
      clearTimeout(this.timeout);
    }
  }

  private async start(): Promise<Worker> {
    const compiled = await WebAssembly.compile(await readFile(this.file));
    const thread = new Worker(join(__dirname, 'botThread' + extname(__filename)), {workerData: compiled});
    thread.on('message', (reply: Reply) => this.replied(reply));
    thread.on('error', (error) => this.end(thread, error as Error));
    thread.on('exit', () => this.end(thread, new Error('the thread of the bot has ended')));
    // It doesn't keep the server from ending
    thread.unref();
    return thread;
  }

  private end(thread: Worker, error: Error): void {
    // One that was stopped before has nothing to do with the question of now
    if (this.thread === thread) {
      this.thread = undefined;
      this.failed(error);
    }
  }
}
