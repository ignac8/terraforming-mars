/** What a game must have before MarsBot can play some milestone or award. */
export const MARSBOT_GOAL_NEEDS = ['venus', 'turmoil', 'amazonisPlanitia'] as const;
export type MarsBotGoalNeed = typeof MARSBOT_GOAL_NEEDS[number];

/** The parts of a game that decide which hand-picked milestones and awards MarsBot can play. */
export type MarsBotGoalGame = Readonly<Record<MarsBotGoalNeed, boolean>>;

export class MarsBotGoals {
  private constructor() {}

  /**
   * Whether MarsBot can play a hand-picked milestone or award with these `needs` in `game`.
   *
   * `needs` is undefined for one MarsBot can't play in any game.
   */
  public static canPlay(needs: ReadonlyArray<MarsBotGoalNeed> | undefined, game: MarsBotGoalGame): boolean {
    return needs !== undefined && needs.every((need) => game[need]);
  }
}
