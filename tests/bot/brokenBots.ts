import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const I32 = 0x7f;
const F64 = 0x7c;
const section = (id: number, items: ReadonlyArray<ReadonlyArray<number>>) => {
  const content = [items.length, ...items.flat()];
  return [id, content.length, ...content];
};
const text = (words: string) => [words.length, ...Buffer.from(words)];
/** Functions that give 1024, the place in memory, and 4, the length. */
const PLACE = [0, 0x41, 0x80, 0x08, 0x0b];
const LENGTH = [0, 0x41, 4, 0x0b];

/** What `answer` does in a file that takes the place of the Rust bot, as WebAssembly. */
const ANSWERS = {
  /** Gives the first four letters of the question back. */
  echo: [0, 0x41, 1, 0x0b],
  /** The same as an error. */
  error: [0, 0x41, 0, 0x0b],
  crash: [0, 0x00, 0x0b],
  endless: [0, 0x03, 0x40, 0x0c, 0, 0x0b, 0x00, 0x0b],
  /** The first thread crashes while the others are as `slow`. */
  firstCrashes: [0, 0x20, 1, 0x45, 0x04, 0x40, 0x00, 0x0b, 0x03, 0x40, 0x10, 0, 0x44, 0, 0, 0, 0, 0, 0, 0, 0, 0x64, 0x0d, 0, 0x0b, 0x41, 1, 0x0b],
  /** The first thread never ends, the others are as `echo`. */
  firstEndless: [0, 0x20, 1, 0x45, 0x04, 0x40, 0x03, 0x40, 0x0c, 0, 0x0b, 0x0b, 0x41, 1, 0x0b],
  /** Takes all the time it gets, then the same as `echo`. */
  slow: [0, 0x03, 0x40, 0x10, 0, 0x44, 0, 0, 0, 0, 0, 0, 0, 0, 0x64, 0x0d, 0, 0x0b, 0x41, 1, 0x0b],
};

function build(answer: ReadonlyArray<number>): Uint8Array {
  return Uint8Array.from([
    0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
    ...section(1, [[0x60, 1, I32, 1, I32], [0x60, 2, I32, I32, 1, I32], [0x60, 0, 1, I32], [0x60, 0, 1, F64]]),
    ...section(2, [[...text('site'), ...text('time_left'), 0, 3]]),
    ...section(3, [[0], [1], [2], [2]]),
    ...section(5, [[0, 2]]),
    ...section(7, [[...text('memory'), 2, 0], [...text('room'), 0, 1], [...text('answer'), 0, 2], [...text('text'), 0, 3], [...text('length'), 0, 4]]),
    ...section(10, [PLACE, answer, PLACE, LENGTH].map((body) => [body.length, ...body])),
  ]);
}

/** Files that take the place of the Rust bot, and what to call to remove them. */
export function writeBrokenBots(): {files: Record<keyof typeof ANSWERS | 'nonsense' | 'missing', string>, remove: () => void} {
  const folder = mkdtempSync(join(tmpdir(), 'bots-'));
  const file = (name: string, content?: string | Uint8Array) => {
    const path = join(folder, name + '.wasm');
    if (content !== undefined) {
      writeFileSync(path, content);
    }
    return path;
  };
  return {
    files: {
      echo: file('echo', build(ANSWERS.echo)),
      error: file('error', build(ANSWERS.error)),
      crash: file('crash', build(ANSWERS.crash)),
      endless: file('endless', build(ANSWERS.endless)),
      firstCrashes: file('first-crashes', build(ANSWERS.firstCrashes)),
      firstEndless: file('first-endless', build(ANSWERS.firstEndless)),
      slow: file('slow', build(ANSWERS.slow)),
      nonsense: file('nonsense', 'nonsense'),
      missing: file('missing'),
    },
    remove: () => rmSync(folder, {recursive: true}),
  };
}
