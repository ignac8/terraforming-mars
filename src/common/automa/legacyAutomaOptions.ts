import {Difficulty} from '@/common/automa/AutomaTypes';
import {AutomaOptions} from '@/common/game/NewGameConfig';
import {isObject} from '@/common/utils/utils';

/** What each option in the `automa` bucket was called when it stood on its own. */
export const LEGACY_AUTOMA_NAMES = {
  enabled: 'automa',
  difficulty: 'automaDifficulty',
  corporation: 'automaCorpOption',
  turmoilTRReduction: 'automaTurmoilTRReduction',
  turmoilSetupDelegates: 'automaTurmoilSetupDelegates',
  finalGreeneryNoCorpEffects: 'automaFinalGreeneryNoCorpEffects',
  colonyVP: 'automaColonyVP',
  noGenerationLimit: 'automaNoGenerationLimit',
} as const satisfies Record<keyof AutomaOptions, string>;

const LEGACY_DIFFICULTIES: Readonly<Record<string, Difficulty | undefined>> = {
  easy: Difficulty.EASY,
  normal: Difficulty.NORMAL,
  hard: Difficulty.HARD,
  brutal: Difficulty.BRUTAL,
};

/** Converts a difficulty saved as a word to its `Difficulty`. Throws when there is no such difficulty. */
export function difficultyFromLegacy(name: unknown): Difficulty {
  const difficulty = LEGACY_DIFFICULTIES[String(name)];
  if (difficulty === undefined) {
    throw new Error(`Unknown MarsBot difficulty: ${name}`);
  }
  return difficulty;
}

/**
 * Moves the MarsBot options that stand on their own in `options` into its `automa` bucket.
 *
 * Does nothing when the bucket is already there. An option `options` lacks stays out of the bucket, except for the
 * required ones, so a save still tells which options it was made with.
 */
export function moveIntoAutomaBucket(options: object): void {
  const flat = options as Record<string, unknown>;
  if (isObject(flat.automa)) {
    return;
  }
  const bucket: Record<string, unknown> = {};
  for (const [key, name] of Object.entries(LEGACY_AUTOMA_NAMES)) {
    if (flat[name] !== undefined) {
      bucket[key] = flat[name];
    }
    delete flat[name];
  }
  // The first saves call `automa` `automaOption`.
  bucket.enabled = (bucket.enabled ?? flat.automaOption) === true;
  delete flat.automaOption;
  bucket.difficulty = bucket.difficulty === undefined ? Difficulty.NORMAL : difficultyFromLegacy(bucket.difficulty);
  bucket.corporation = bucket.corporation === true;
  flat.automa = bucket;
}
