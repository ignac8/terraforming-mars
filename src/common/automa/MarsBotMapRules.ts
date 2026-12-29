import {BoardName} from '@/common/boards/BoardName';

/** The differences in MarsBot's rules on one map, as offsets from the standard maps. */
export type MarsBotMapRules = {
  /** Generations added to MarsBot's generation limit. */
  readonly extraGenerations: number;
  /** Generations by which the thresholds of cards that name a generation move later. */
  readonly generationShift: number;
};

const STANDARD_RULES: MarsBotMapRules = {extraGenerations: 0, generationShift: 0};
const AMAZONIS_PLANITIA_RULES: MarsBotMapRules = {extraGenerations: 2, generationShift: 1};

/** The rules MarsBot follows on `boardName`. */
export function marsBotMapRules(boardName: BoardName): MarsBotMapRules {
  return boardName === BoardName.AMAZONIS_PLANITIA ? AMAZONIS_PLANITIA_RULES : STANDARD_RULES;
}
