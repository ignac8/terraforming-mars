import {COMPUTER_PLAYER_MARK} from '@/common/constants';
import {PLAYER_COLORS, PLAYER_COLOR_LABELS, PlayerColor} from '@/common/Color';
import {Phase} from '@/common/Phase';
import {ViewModel} from '@/common/models/PlayerModel';
import {isJudgeId} from '@/common/Types';
import {translateText} from '@/client/directives/i18n';
import {translateColorLabel} from '@/client/utils/colorLabel';

const FAKE_NAMES: ReadonlyMap<string, PlayerColor> = new Map(PLAYER_COLORS.map((color) => [PLAYER_COLOR_LABELS[color], color]));

/** What the names of computer players end with. Older games have the second one. */
const COMPUTER_MARKS = [COMPUTER_PLAYER_MARK, ' (bot)'];

function translatedMark(): string {
  return ` (${translateText('computer')})`;
}

/** Returns `name` with the mark of a computer player, if it has one, in the language of the viewer. */
export function translateComputerMark(name: string): string {
  const mark = COMPUTER_MARKS.find((mark) => name.endsWith(mark));
  return mark === undefined ? name : name.slice(0, -mark.length) + translatedMark();
}

/** Whether `name` ends with what `translateComputerMark` puts there. */
export function hasTranslatedComputerMark(name: string): boolean {
  return name.endsWith(translatedMark());
}

/**
 * Translates what the names of players hold in English into the language of the viewer: the mark of a computer player,
 * and the fake opponent names of an incognito game.
 *
 * Until an incognito game ends, the server names each opponent after a color. Returns a translated copy, or
 * `model` itself when no name can hold any English.
 *
 * A judge has no seat, so every name in what a judge sees is a fake, also that of the seat it views as.
 */
export function translateFakeNames<T extends ViewModel>(model: T): T {
  const {incognito, bots} = model.game.gameOptions;
  const fakes = incognito && model.game.phase !== Phase.END ? FAKE_NAMES : new Map();
  if (fakes.size === 0 && bots === undefined) {
    return model;
  }
  return walk(model, fakes, isJudgeId(model.id) ? undefined : model.thisPlayer?.name) as T;
}

// The viewer's own name is real, and may be a color label.
function walk(value: unknown, fakes: typeof FAKE_NAMES, ownName: string | undefined): unknown {
  if (Array.isArray(value)) {
    return value.map((v) => walk(v, fakes, ownName));
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  // A player model has a `color`, and a card model does not.
  const isPlayer = 'color' in value;
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    const holdsPlayerName = key === 'playerName' || (key === 'name' && isPlayer);
    if (holdsPlayerName && typeof v === 'string') {
      const color = v !== ownName ? fakes.get(v) : undefined;
      out[key] = color !== undefined ? translateColorLabel(color) : translateComputerMark(v);
    } else if (key === 'messageArgs' && Array.isArray(v)) {
      // The points for an award name the player who funded it
      out[key] = v.map((arg) => typeof arg === 'string' ? translateComputerMark(arg) : arg);
    } else {
      out[key] = walk(v, fakes, ownName);
    }
  }
  return out;
}
