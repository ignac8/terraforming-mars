import {CardName} from './CardName';

/**
 * How many of the rebalanced cards a game uses.
 *
 * 0 is none of them, 1 the most important ones, 2 adds the next group, and 3 is all of them.
 */
export type CardRebalance = 0 | 1 | 2 | 3;

export const CARD_REBALANCE_VALUES: ReadonlyArray<CardRebalance> = [0, 1, 2, 3];

export function isCardRebalance(val: unknown): val is CardRebalance {
  return (CARD_REBALANCE_VALUES as ReadonlyArray<unknown>).includes(val);
}

const REBALANCED_SUFFIX = ':rebalanced';

/** The name of the printed card that `cardName` is a rebalanced copy of, or `cardName` itself when it is no such copy. */
export function printedCardName(cardName: CardName): CardName {
  return cardName.endsWith(REBALANCED_SUFFIX) ? cardName.slice(0, -REBALANCED_SUFFIX.length) as CardName : cardName;
}
