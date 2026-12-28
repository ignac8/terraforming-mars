/** The most letters of the text that goes with a mark. */
export const MOST_MARK_LETTERS = 200;

/**
 * What a viewer of a replay would have done instead of a bad move of a bot.
 *
 * `better`: the place of the better move among those that the bot has considered. Undefined for a move that isn't among them.
 */
export type MoveMarkAnswer = {better?: number; text?: string};

/**
 * What a browser sends to mark a move of a bot as bad, or to take its mark back.
 *
 * `viewer`: a secret that the browser made up, see `VIEWER_KEY`. `thought`: the place of the bot's thought in the move saved as `saveId`.
 */
export type MoveMarkRequest = {viewer: string; saveId: number; thought: number} & ({action: 'mark'; answer: MoveMarkAnswer} | {action: 'unmark'});

/** The form of the secret by which a browser finds its own marks again. */
export const VIEWER_KEY = /^[0-9a-f]{32}$/;
