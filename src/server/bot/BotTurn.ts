import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {ICard} from '@/server/cards/ICard';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {SelectCard} from '@/server/inputs/SelectCard';
import {Phase} from '@/common/Phase';
import {BotWords} from './BotWords';

/** What the log tells everybody when the project deck has run out, see `Deck`. */
const SHUFFLED = 'The project discard pile has been shuffled to form a new deck.';

/** The piles and the own cards when a question was asked. */
type Cards = {
  drawPile: ReadonlyArray<IProjectCard>,
  discardPile: ReadonlyArray<IProjectCard>,
  hand: ReadonlyArray<IProjectCard>,
  /** Those in the hand and those to choose from. */
  own: ReadonlySet<ICard>,
  /** The decks of preludes and corporations, from which cards draw some to choose from. */
  others: ReadonlyArray<{drawPile: ReadonlyArray<ICard>, discardPile: ReadonlyArray<ICard>}>,
};

/** A question with what the seat saw when it was asked. */
type Step = {
  cards: Cards,
  isOwnTurn: boolean,
  question: string,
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
  /** Cards that the seat has drawn and seen discarded since it remembered them the last time. */
  private opened: ReadonlyArray<IProjectCard>;

  /** `opened`: `unremembered` of the turn that this one goes on from. */
  constructor(private readonly words: BotWords, private readonly player: IPlayer, opened: ReadonlyArray<IProjectCard> = []) {
    this.opened = opened;
  }

  /** Cards that the seat has seen discarded and that aren't in its memory yet. */
  public get unremembered(): ReadonlyArray<IProjectCard> {
    return this.opened;
  }

  /** Everything about the question that `player` is asked now, one fact in each line. */
  public ask(input: PlayerInput): string {
    const question = this.words.question(this.player, input);
    const cards = this.look(input);
    // The same question again, maybe after an answer of somebody else
    this.steps = BotWords.isWhole(question) || BotWords.isAside(this.player, input) ? [] : this.steps.filter((step) => step.answer !== undefined);
    const before = this.steps[this.steps.length - 1];
    const shuffles = this.player.game.gameLog.filter((entry) => entry?.message === SHUFFLED).length;
    const drawn = before === undefined ? [] : ['drawn ' + this.words.ids([...this.drawn(before, cards), ...this.drawnFromOthers(before, cards)])];
    this.steps.push({cards, isOwnTurn: this.isOwnTurn(), question, lines: [...drawn, 'state ' + this.words.state(this.player), 'ask ' + question]});
    return [
      'setup ' + this.words.setup(this.player),
      ...this.player.botMemory === undefined ? [] : ['memory ' + this.player.botMemory],
      ...this.opened.length === 0 ? [] : ['opened ' + this.words.ids(this.opened)],
      ...shuffles === 0 ? [] : ['shuffled ' + shuffles],
      ...this.steps.flatMap(({lines, answer}) => answer === undefined ? lines : [...lines, 'answer ' + answer]),
    ].join('\n');
  }

  /**
   * Keeps the answer that the game has taken to the last question.
   *
   * Without words for it nobody can tell how the effect goes on. Then the bot is lost until the next question that the state alone explains.
   */
  public answered(answer: string | undefined): void {
    const last = this.steps[this.steps.length - 1];
    if (answer === undefined || last === undefined) {
      this.steps = [];
      return;
    }
    last.answer = answer;
    if (last.isOwnTurn && !this.isShuffled(last.cards)) {
      const {discardPile} = this.player.game.projectDeck;
      this.opened = [...this.opened, ...last.cards.drawPile.filter((card) => discardPile.includes(card))];
    }
  }

  /** Keeps what the bot remembers of the cards up to now, in its own words. */
  public remember(memory: string): void {
    this.player.botMemory = memory;
    this.opened = [];
  }

  private look(input: PlayerInput): Cards {
    const {drawPile, discardPile} = this.player.game.projectDeck;
    const offered = input instanceof SelectCard ? input.cards : [];
    const hand = [...this.player.cardsInHand];
    const {preludeDeck, corporationDeck} = this.player.game;
    const others = [preludeDeck, corporationDeck].map((deck) => ({drawPile: [...deck.drawPile], discardPile: [...deck.discardPile]}));
    return {drawPile: [...drawPile], discardPile: [...discardPile], hand, own: new Set<ICard>([...hand, ...offered]), others};
  }

  private isOwnTurn(): boolean {
    const {game} = this.player;
    if (game.inTurmoil) {
      return false; // The last active player is still noted, but what others discard now is none of theirs
    }
    return (game.phase === Phase.ACTION || game.phase === Phase.PRELUDES || game.phase === Phase.SOLAR) && game.activePlayer === this.player;
  }

  /** Whether the deck has run out since `before`, so that the discard pile was shuffled. */
  private isShuffled({discardPile}: Cards): boolean {
    const now = new Set(this.player.game.projectDeck.discardPile);
    return !discardPile.every((card) => now.has(card));
  }

  /** The numbers of the cards that an answer in the middle of an effect names. */
  private static named(question: string, answer: string): ReadonlyArray<string> {
    const [kind, first, second] = answer.split(' ');
    const isAboutCards = kind === 'option' && question.slice('or('.length).split('|')[Number(first)]?.startsWith('cards[');
    return kind === 'cards' ? first.split(',') : isAboutCards ? [second] : [];
  }

  /** Cards that this player has drawn since `before`, in that order. What others drew stays their secret. */
  private drawn({cards: before, question, answer}: Step, now: Cards): Array<ICard> {
    // In its own turn a player sees the cards that are drawn only to be discarded
    const open = this.isOwnTurn() ? now.discardPile : [];
    const seen = [...open, ...now.own].filter((card) => !before.own.has(card));
    const discardedBefore = new Set<ICard>(before.discardPile);
    const fromTop = [...before.drawPile].reverse().filter((card) => seen.includes(card));
    // A card that the player has just discarded comes back if the deck ran out
    const discarded = BotTurn.named(question, answer ?? '');
    const again = before.hand.filter((card) => now.hand.includes(card) && discarded.includes(this.words.ids([card])));
    // Then nobody knows the order any more
    return this.isShuffled(before) ? [...fromTop, ...seen.filter((card) => discardedBefore.has(card)), ...again] : [...fromTop, ...again];
  }

  /** The same of preludes and corporations: they are offered, played or discarded at once. */
  private drawnFromOthers({cards: before}: Step, now: Cards): Array<ICard> {
    if (!this.isOwnTurn()) {
      return [];
    }
    return now.others.flatMap(({discardPile}, i) => {
      const {drawPile: drawPileBefore, discardPile: discardPileBefore} = before.others[i];
      // Each kind in the order in which the cards came
      const seen = new Set([...now.own, ...this.player.playedCards.asArray(), ...discardPile]);
      // Also those that were discarded before, if the deck ran out
      return Array.from(seen).filter((card) => drawPileBefore.includes(card) || discardPileBefore.includes(card) && !discardPile.includes(card));
    });
  }
}
