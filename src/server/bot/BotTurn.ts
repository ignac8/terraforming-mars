import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {SelectCard} from '@/server/inputs/SelectCard';
import {Phase} from '@/common/Phase';
import {BotWords} from './BotWords';

/** The piles and the own cards when a question was asked. */
type Cards = {
  drawPile: ReadonlyArray<IProjectCard>,
  discardPile: ReadonlyArray<IProjectCard>,
  own: ReadonlySet<IProjectCard>,
};

/** A question with what the seat saw when it was asked. */
type Step = {
  cards: Cards,
  /** What has changed since the last step, the state and the question, in words. */
  lines: ReadonlyArray<string>,
  /** The answer that the game has taken. */
  answer?: string,
};

/**
 * What the Rust bot needs to know for the next answer of one seat.
 *
 * The state of a game doesn't show how an effect goes on that has asked something. So this keeps all questions since the
 * last one that the state alone explains, each with the state then, the answer, and the cards that the seat drew after it.
 */
export class BotTurn {
  private steps: Array<Step> = [];

  constructor(private readonly words: BotWords, private readonly player: IPlayer) {}

  /** Everything about the question that `player` is asked now, one fact in each line. */
  public ask(input: PlayerInput): string {
    const question = this.words.question(this.player, input);
    const cards = this.look(input);
    // The same question again, maybe after an answer of somebody else
    this.steps = BotWords.isWhole(question) ? [] : this.steps.filter((step) => step.answer !== undefined);
    const before = this.steps[this.steps.length - 1];
    const drawn = before === undefined ? [] : ['drawn ' + this.words.ids(this.drawn(before.cards, cards))];
    this.steps.push({cards, lines: [...drawn, 'state ' + this.words.state(this.player), 'ask ' + question]});
    return [
      'setup ' + this.words.setup(this.player),
      ...this.steps.flatMap(({lines, answer}) => answer === undefined ? lines : [...lines, 'answer ' + answer]),
    ].join('\n');
  }

  /** Keeps the answer that the game has taken to the last question. */
  public answered(answer: string): void {
    const last = this.steps[this.steps.length - 1];
    if (last !== undefined) {
      last.answer = answer;
    }
  }

  private look(input: PlayerInput): Cards {
    const {drawPile, discardPile} = this.player.game.projectDeck;
    const offered = input instanceof SelectCard ? input.cards : [];
    return {drawPile: [...drawPile], discardPile: [...discardPile], own: new Set([...this.player.cardsInHand, ...offered])};
  }

  /** Cards that this player has drawn since `before`, in that order. What others drew stays their secret. */
  private drawn(before: Cards, now: Cards): Array<IProjectCard> {
    const {game} = this.player;
    // In its own turn a player sees the cards that are drawn only to be discarded
    const open = game.phase === Phase.ACTION && game.activePlayer === this.player ? now.discardPile : [];
    const seen = [...open, ...now.own].filter((card) => !before.own.has(card));
    const fromTop = [...before.drawPile].reverse().filter((card) => seen.includes(card));
    // The deck ran out: the discard pile was shuffled, and nobody knows the order any more
    const reshuffled = before.discardPile.length > 0 && !before.discardPile.every((card) => now.discardPile.includes(card));
    return reshuffled ? [...fromTop, ...seen.filter((card) => before.discardPile.includes(card))] : fromTop;
  }
}
