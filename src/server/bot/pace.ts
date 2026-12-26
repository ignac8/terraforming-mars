/*
 * What a player plays in a generation, by the number of generations that are left after it.
 *
 * Counted in recorded games of strong players. They play few cards early and many late, so a discount or an effect
 * "when you play" pays more late than early.
 */
import {IProjectCard} from '@/server/cards/IProjectCard';
import {CardType} from '@/common/cards/CardType';
import {Tag} from '@/common/cards/Tag';
import {View} from './View';

type Counted = 'card' | 'spaceEvent' | 'dear' | 'project' | 'greenery';
/** What is counted: tags, events and cities by their tag, and these other things. */
export type Play = Tag | Counted;

const USUAL: Partial<Record<Play, ReadonlyArray<number>>> & Record<Tag.CITY, ReadonlyArray<number>> = {
  //              0     1     2     3     4     5     6     7     8     9     10    11 generations left
  card: [4.62, 4.28, 3.89, 3.41, 2.94, 2.56, 2.25, 1.98, 1.80, 1.75, 1.70, 1.75],
  spaceEvent: [0.60, 0.47, 0.41, 0.33, 0.28, 0.24, 0.21, 0.17, 0.17, 0.16, 0.16, 0.17],
  dear: [1.65, 1.02, 0.78, 0.61, 0.51, 0.43, 0.39, 0.31, 0.29, 0.26, 0.28, 0.27], // 20 M€ or more, with standard projects
  project: [0.80, 0.38, 0.22, 0.14, 0.12, 0.10, 0.08, 0.09, 0.09, 0.09, 0.11, 0.13], // standard projects without sold cards
  greenery: [2.34, 1.04, 0.72, 0.51, 0.36, 0.26, 0.17, 0.13, 0.10, 0.06, 0.05, 0.04],
  [Tag.EVENT]: [1.07, 0.86, 0.77, 0.65, 0.55, 0.48, 0.44, 0.38, 0.38, 0.37, 0.36, 0.37],
  [Tag.CITY]: [0.63, 0.45, 0.36, 0.29, 0.24, 0.21, 0.17, 0.16, 0.14, 0.14, 0.19, 0.25], // tiles
  [Tag.SPACE]: [1.29, 1.02, 0.90, 0.77, 0.66, 0.57, 0.50, 0.42, 0.40, 0.38, 0.37, 0.37],
  [Tag.BUILDING]: [1.12, 1.09, 1.05, 1.01, 0.96, 0.89, 0.80, 0.74, 0.66, 0.64, 0.62, 0.66],
  [Tag.EARTH]: [0.71, 0.47, 0.43, 0.39, 0.33, 0.33, 0.33, 0.30, 0.30, 0.31, 0.34, 0.35],
  [Tag.MICROBE]: [0.27, 0.23, 0.22, 0.20, 0.15, 0.14, 0.11, 0.10, 0.09, 0.11, 0.10, 0.12],
  [Tag.SCIENCE]: [0.68, 0.68, 0.68, 0.66, 0.62, 0.57, 0.47, 0.39, 0.36, 0.33, 0.30, 0.31],
  [Tag.JOVIAN]: [0.43, 0.26, 0.21, 0.18, 0.17, 0.15, 0.14, 0.12, 0.10, 0.09, 0.10, 0.09],
  [Tag.PLANT]: [0.83, 0.73, 0.60, 0.45, 0.32, 0.21, 0.15, 0.11, 0.07, 0.07, 0.07, 0.06],
  [Tag.POWER]: [0.27, 0.34, 0.36, 0.38, 0.36, 0.33, 0.27, 0.24, 0.21, 0.20, 0.18, 0.16],
  [Tag.ANIMAL]: [0.42, 0.36, 0.23, 0.14, 0.07, 0.04, 0.03, 0.03, 0.02, 0.02, 0.02, 0.02],
};

/** The part of the deck of each kind. Tags of events don't count, as everywhere else. */
const IN_DECK: Partial<Record<Play, number>> = {
  spaceEvent: 0.08, dear: 0.15, [Tag.EVENT]: 0.18, [Tag.CITY]: 0.06, [Tag.SPACE]: 0.12, [Tag.BUILDING]: 0.32, [Tag.EARTH]: 0.06,
  [Tag.MICROBE]: 0.07, [Tag.SCIENCE]: 0.14, [Tag.JOVIAN]: 0.06, [Tag.PLANT]: 0.10, [Tag.POWER]: 0.13, [Tag.ANIMAL]: 0.04,
};

/** How many times as many a player plays who owns a card that pays for them, counted in the same games. */
const COLLECTED: Partial<Record<Play, number>> = {
  card: 1.1, spaceEvent: 1.6, dear: 1.1, project: 1.5, [Tag.EVENT]: 1.4, [Tag.SPACE]: 1.5, [Tag.BUILDING]: 1.2, [Tag.EARTH]: 1.5,
  [Tag.MICROBE]: 1.9, [Tag.SCIENCE]: 1.4, [Tag.JOVIAN]: 2, [Tag.PLANT]: 1.4, [Tag.POWER]: 1.7, [Tag.ANIMAL]: 1.3,
};

const TAGS: ReadonlySet<Play> = new Set(Object.values(Tag));

/** Usual plays in a generation with `left` more to come. */
function usual(what: Play, left: number): number {
  const row = USUAL[what] ?? USUAL[Tag.CITY];
  const at = Math.max(0, Math.min(row.length - 1, left));
  const low = Math.floor(at);
  return row[low] + (at - low) * ((row[low + 1] ?? row[low]) - row[low]);
}

/** How much more of a tag this player plays than usual. The table shows what somebody collects. */
function leaning(view: View, what: Play): number {
  let lean = view.leaning.get(what);
  if (lean === undefined) {
    lean = 1;
    if (TAGS.has(what) && what !== Tag.EVENT) {
      let had = 0.5;
      for (let past = 11; past > view.remaining; past--) {
        had += usual(what, past);
      }
      lean = 0.7 + 0.3 * Math.max(1, Math.min(4, view.player.tags.count(what as Tag, 'raw') / had));
    }
    view.leaning.set(what, lean);
  }
  return lean;
}

function isOfKind(card: IProjectCard, what: Play): boolean {
  const event = card.type === CardType.EVENT;
  switch (what) {
  case Tag.EVENT: return event;
  case 'spaceEvent': return event && card.tags.includes(Tag.SPACE);
  case 'dear': return card.cost >= 20;
  default: return !event && card.tags.includes(what as Tag);
  }
}

/** A part of how many more cards of a kind the player holds than a hand of this size usually has. Below 0 if it has fewer. */
function handful(view: View, what: Play): number {
  const share = IN_DECK[what];
  if (share === undefined) {
    return 0;
  }
  let more = view.handful.get(what);
  if (more === undefined) {
    const hand = view.player.cardsInHand;
    more = view.w.handful * (hand.filter((card) => isOfKind(card, what)).length - share * hand.length);
    view.handful.set(what, more);
  }
  return more;
}

/** How many of these the player will play in the generations between `from` and `to` generations before the end. */
export function coming(view: View, what: Play, from: number, to: number = 0): number {
  const {player, remaining, w} = view;
  let sum = 0;
  for (let left = from; left > to; left--) {
    sum += usual(what, left - 1) * Math.min(1, left - to);
  }
  if (what === 'greenery') {
    // Half of them as usual, and those that the plants of this player will make
    const plants = (from >= remaining - 0.3 ? player.plants : 0) + player.production.plants * (from - to);
    return (1 - w.ownPlants) * sum + w.ownPlants * (0.5 * sum + plants / player.plantsNeededForGreenery);
  }
  // Most of what is in the hand is played, in the time from now to the end
  const part = (from - to) / Math.max(1, remaining);
  return Math.max(0, sum * leaning(view, what) + handful(view, what) * Math.min(1, part));
}

/** Like `coming`, for the owner of a card that gives something for each of them. */
export function paying(view: View, what: Play, from: number, to: number = 0): number {
  return coming(view, what, from, to) * (COLLECTED[what] ?? 1);
}

/** What 1 M€ for each of them is worth to the owner of a card that pays it, with `from` generations left. */
export function flow(view: View, what: Play, from: number): number {
  const {prodMc} = view.w;
  let sum = 0;
  for (let left = from; left > 0; left--) {
    sum += prodMc * view.keep(from, Math.max(0, left - 1)) * usual(what, left - 1) * Math.min(1, left);
  }
  const soon = prodMc * view.keep(from, 0.67 * from) * Math.min(1, from / Math.max(1, view.remaining));
  return Math.max(0, sum * leaning(view, what) * (COLLECTED[what] ?? 1) + handful(view, what) * soon);
}

/** Generations until the player has played `count` of them, Infinity if that won't happen before the end. */
export function until(view: View, what: Play, count: number): number {
  const lean = leaning(view, what);
  let missing = count;
  let delay = 0;
  for (let left = view.remaining; left > 0; left--) {
    const made = usual(what, left - 1) * lean;
    if (made >= missing) {
      return delay + missing / made;
    }
    missing -= made;
    delay++;
  }
  return Infinity;
}
