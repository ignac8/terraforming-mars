import {createHash} from 'crypto';
import {SerializedGame} from '../SerializedGame';

type Json = string | number | boolean | null | undefined | ReadonlyArray<Json> | {readonly [key: string]: Json};

// JSON with sorted keys and without undefined values. A live object and a loaded one can hold
// the same data with keys inserted in a different order.
function canonical(value: Json): string {
  if (value === undefined || value === null) {
    return 'null';
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonical).join(',') + ']';
  }
  if (typeof value === 'object') {
    const object = value as {readonly [key: string]: Json};
    const members: Array<string> = [];
    for (const key of Object.keys(object).sort()) {
      if (object[key] !== undefined) {
        members.push(JSON.stringify(key) + ':' + canonical(object[key]));
      }
    }
    return '{' + members.join(',') + '}';
  }
  return JSON.stringify(value);
}

// Leaves out what legitimately differs between a live game and a replay of it. The log is
// replaced by its length: timestamps differ in a replay, but a missing or extra line still shows.
// Seat passwords are claimed by page loads, not by inputs, so a replay can't reproduce them.
// The table state (a freeze, a vote, the request bar) is patched into saves without an input.
// What a bot remembers comes with its answers, but not from them, so a replay doesn't have it.
// A player turns autopass on and off without an input. It counts as off, which is how recordings hold it.
// A game without MarsBot has `false` as its automa option, which is how older recordings hold it.
function comparable(d: SerializedGame): string {
  const {
    gameLog, lastSaveId: _lastSaveId, undoCount: _undoCount, gameAge: _gameAge, inputs: _inputs, judgePassword: _judgePassword,
    frozen: _frozen, rewindVote: _rewindVote, rewindRequestLimits: _rewindRequestLimits,
    ...rest
  } = d;
  const players = d.players.map(({timer: _timer, password: _password, botMemory: _botMemory, ...player}) => ({...player, autoPass: false}));
  const {automa} = d.gameOptions;
  const gameOptions = {...d.gameOptions, automa: automa?.enabled === false ? false : automa};
  return canonical({...rest, gameOptions, players, gameLog: gameLog.length} as unknown as Json);
}

/** sha256 (hex) of the game's state, leaving out what legitimately differs between a live game and a replay of it. */
export function stateHash(d: SerializedGame): string {
  return createHash('sha256').update(comparable(d)).digest('hex');
}

/** The same comparison as stateHash, without hashing: true when the two states match. */
export function sameState(a: SerializedGame, b: SerializedGame): boolean {
  return comparable(a) === comparable(b);
}
