/** How well the computer players of a game play: a place in `BOT_LEVELS`, from 1. */
export type BotLevel = number;

type Level = {
  /** What people see. */
  name: string,
  /** What it does, in one line. */
  description: string,
  /** What is different from the best play. */
  play: {
    /** Moves that are tried out for one question at most. 0: no thinking ahead. */
    work?: number,
    /** Answers that are tried, and the games that each should get. */
    ideas?: number,
    deals?: number,
    /** A card looks better by up to so many M€, another part of that for each card. So it buys and plays too many cards, and the wrong ones. */
    misjudge?: number,
  },
};

/**
 * The levels from the easiest to the hardest, with everything that people see of them and everything that makes them play as they do.
 *
 * The numbers come from games of two players in which each level wins clearly more often than the one before it. Nothing else changes with the
 * level: all play by the same rules and see the same cards.
 */
export const BOT_LEVELS: ReadonlyArray<Level> = [
  {name: 'I\'ll Take Them All', description: 'Falls for nearly every card, buys far too many and never thinks ahead.', play: {work: 0, misjudge: 78}},
  {name: 'This One Too', description: 'Overrates many cards, buys too many and never thinks ahead.', play: {work: 0, misjudge: 43}},
  {name: 'I Like This One', description: 'Overrates some cards and never thinks ahead.', play: {work: 0, misjudge: 23}},
  {name: 'Looks Good to Me', description: 'Judges cards well, but takes what looks best at first sight and never thinks ahead.', play: {work: 0}},
  {name: 'Let Me Think', description: 'Thinks ahead a little: tries a few moves in a few imagined games.', play: {work: 3000, ideas: 4, deals: 6}},
  {name: 'I Have a Plan', description: 'Thinks ahead more: tries more moves in more imagined games.', play: {work: 40_000, ideas: 6}},
  {name: 'All Worked Out', description: 'Thinks ahead as hard as it can, sometimes for several seconds.', play: {}},
];

/** The level of games that don't say one, such as all from before there were levels. */
export const HARDEST_BOT_LEVEL: BotLevel = BOT_LEVELS.length;

export function isBotLevel(val: unknown): val is BotLevel {
  return typeof val === 'number' && BOT_LEVELS[val - 1] !== undefined;
}
