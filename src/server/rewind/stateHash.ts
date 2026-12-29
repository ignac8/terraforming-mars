import {createHash} from 'crypto';
import {SerializedAutomaState, SerializedGame} from '../SerializedGame';
import {GameOptions} from '../game/GameOptions';
import {LEGACY_BONUS_CARD_IDS, bonusCardNameFromSave} from '../automa/legacyBonusCards';
import {DIFFICULTY_NAMES} from '../../common/automa/AutomaTypes';
import {LEGACY_AUTOMA_NAMES} from '../../common/automa/legacyAutomaOptions';
import {AutomaOptions} from '../../common/game/NewGameConfig';
import {isObject} from '../../common/utils/utils';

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
// The table state (a freeze, a vote, the request bar) is patched into saves without an input.
// A player turns autopass on and off without an input. It counts as off, which is how recordings hold it.
function comparable(d: SerializedGame): string {
  const {
    gameLog, lastSaveId: _lastSaveId, undoCount: _undoCount, gameAge: _gameAge, inputs: _inputs,
    frozen: _frozen, rewindVote: _rewindVote, rewindRequestLimits: _rewindRequestLimits,
    ...rest
  } = d;
  const players = d.players.map(({timer: _timer, ...player}) => ({...player, autoPass: false}));
  const gameOptions = withLegacyAutomaOptions(d.gameOptions);
  const automaState = d.automaState === undefined ? undefined : withLegacyBonusCards(d.automaState);
  // Hashes recorded before MarsBot could be the first player hold the human, so the comparison keeps that form.
  const first = d.automaState === undefined ? d.first : d.players[0]?.id;
  return canonical({...rest, first, gameOptions, automaState, players, gameLog: gameLog.length} as unknown as Json);
}

// Hashes recorded before the MarsBot options moved into the `automa` bucket hold them on their own, the first one as
// `automaOption` and the difficulty by name, so the comparison keeps that form.
function withLegacyAutomaOptions(options: Partial<GameOptions>): Record<string, unknown> {
  const {automa, ...rest} = options as Record<string, unknown>;
  if (!isObject(automa)) {
    return {...rest, automaOption: automa ?? rest.automaOption};
  }
  const legacy: Record<string, unknown> = {...rest};
  const {enabled, difficulty, ...others} = automa as AutomaOptions;
  legacy.automaOption = enabled;
  legacy[LEGACY_AUTOMA_NAMES.difficulty] = DIFFICULTY_NAMES[difficulty];
  for (const [key, value] of Object.entries(others)) {
    legacy[LEGACY_AUTOMA_NAMES[key as keyof typeof others]] = value;
  }
  return legacy;
}

// Hashes recorded before BonusCardName hold bonus cards by their legacy id, so the comparison keeps that form.
function legacyId(entry: string): string {
  const name = bonusCardNameFromSave(entry);
  return name === undefined ? entry : LEGACY_BONUS_CARD_IDS[name];
}

// Hashes recorded before MarsBot's bonus deck was saved like the other decks hold its piles under their
// own keys, so the comparison keeps that form too.
function withLegacyBonusCards(state: SerializedAutomaState): Omit<SerializedAutomaState, 'bonusDeck'> {
  const actionDeckCardNames = state.actionDeckCardNames?.map(legacyId);
  if (state.bonusDeck === undefined) {
    return {...state, actionDeckCardNames};
  }
  const {bonusDeck, ...rest} = state;
  return {...rest, actionDeckCardNames, bonusDeckDrawPile: bonusDeck.drawPile.map(legacyId), bonusDeckDiscardPile: bonusDeck.discardPile.map(legacyId)};
}

/** sha256 (hex) of the game's state, leaving out what legitimately differs between a live game and a replay of it. */
export function stateHash(d: SerializedGame): string {
  return createHash('sha256').update(comparable(d)).digest('hex');
}

/** The same comparison as stateHash, without hashing: true when the two states match. */
export function sameState(a: SerializedGame, b: SerializedGame): boolean {
  return comparable(a) === comparable(b);
}
