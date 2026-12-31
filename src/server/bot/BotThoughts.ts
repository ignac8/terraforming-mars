import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {ICard} from '@/server/cards/ICard';
import {OrOptions} from '@/server/inputs/OrOptions';
import {SelectCard} from '@/server/inputs/SelectCard';
import {SelectInitialCards} from '@/server/inputs/SelectInitialCards';
import {BOT_FACTS, BOT_PARTS, BotMove, BotOdds, BotThought} from '@/common/bot/BotThought';
import {InputResponse} from '@/common/inputs/InputResponse';
import {Payment} from '@/common/inputs/Payment';
import {BotWords} from './BotWords';
import {Thinking} from './Thinking';

/** The most letters of a thought as JSON. It is stored with the answer in the next save of the game. */
const MOST_LETTERS = 1500;
/** Later in a game thoughts aren't kept. Games of 5 players have fewer than half as many saves. */
const MOST_SAVES = 2500;
const MOST_PARTS = 4;
/** M€ */
const SMALLEST_PART = 1;

/**
 * Puts what the Rust bot thought into a form for people, see `rust/src/ahead/why.rs` for its words.
 *
 * A game must never depend on it, and nothing of a thought may get into the log of the server: it tells the hand of the bot.
 */
export class BotThoughts {
  /**
   * The number of the bot, kept with each thought so that replays know which one played.
   *
   * With some numbers of players an earlier one can play, see `Thinking.bot`.
   * It goes up by 1 whenever new learned numbers, formulas or settings of `Thinking` make the bot play in another way. Other cards and rules don't count.
   */
  public static readonly BOT = 6;

  private hasFailed = false;

  constructor(private readonly words: BotWords) {}

  /** The thought behind `response`, or undefined if there is nothing to keep. `lines`: what the Rust bot says about it, nothing for a plain answer. */
  public of(player: IPlayer, input: PlayerInput, response: InputResponse, lines: ReadonlyArray<string>): BotThought | undefined {
    if (player.game.lastSaveId > MOST_SAVES) {
      return undefined;
    }
    try {
      return BotThoughts.shorten(this.read(player, input, response, lines));
    } catch {
      // The error itself could tell what the bot holds
      if (!this.hasFailed) {
        this.hasFailed = true;
        console.error('bot: a thought could not be kept. Games go on without it, and this is logged only once');
      }
      return undefined;
    }
  }

  private static shorten(thought: BotThought): BotThought | undefined {
    for (let count = thought.moves.length; count > 0; count--) {
      const shorter = {...thought, moves: thought.moves.slice(0, count)};
      if (JSON.stringify(shorter).length <= MOST_LETTERS) {
        return shorter;
      }
    }
    return undefined;
  }

  private read(player: IPlayer, input: PlayerInput, response: InputResponse, lines: ReadonlyArray<string>): BotThought {
    const first = BotThoughts.move(player, input, response);
    const isQuestion = !['start', 'draft', 'buy'].includes(first.kind) && !BotWords.isMenu(input);
    const thought: BotThought = {ended: 'plain', games: 0, tried: 0, moves: [first], bot: Thinking.bot(player.game.players.length), ...(isQuestion ? {about: structuredClone(input.title)} : {})};
    const others: Array<BotMove> = [];
    for (const line of lines) {
      const [entry, ...rest] = line.split(' ');
      switch (entry) {
      case 'thought':
        thought.ended = rest[0] as BotThought['ended'];
        [thought.games, thought.tried] = rest.slice(1).map(Number);
        break;
      case 'move': {
        const odds = BotThoughts.odds(rest.slice(0, 6).map(Number));
        const move = others.length === 0 ? first : BotThoughts.move(player, input, this.words.response(player, input, rest.slice(6).join(' ')));
        others.push(odds[3] === 0 ? move : {...move, odds});
        break;
      }
      case 'apart':
        thought.apart = BotThoughts.named(BOT_FACTS, rest);
        break;
      case 'card': {
        const [worth, price] = rest.map(Number);
        const parts = Object.entries(BotThoughts.named(BOT_PARTS, rest.slice(2))).filter(([, part]) => Math.abs(part) >= SMALLEST_PART);
        parts.sort(([, a], [, b]) => Math.abs(b) - Math.abs(a));
        thought.card = {worth, price, parts: Object.fromEntries(parts.filter(([name], i) => i < MOST_PARTS || name === 'draft'))};
        break;
      }
      }
    }
    return others.length === 0 ? thought : {...thought, moves: others};
  }

  private static odds([win, points, place, games, ahead, error]: ReadonlyArray<number>): BotOdds {
    const percent = (part: number) => Math.round(part * 1000) / 10;
    return [percent(win), points, place, games, percent(ahead), percent(error)];
  }

  private static named<T extends string>(names: ReadonlyArray<T>, fields: ReadonlyArray<string>): Partial<Record<T, number>> {
    const found: Partial<Record<T, number>> = {};
    for (const [name, value] of fields.map((field) => field.split('='))) {
      const known = names.find((one) => one === name);
      if (known !== undefined) {
        found[known] = Number(value);
      }
    }
    return found;
  }

  /** What `response` does, when it answers `input`. */
  public static move(player: IPlayer, input: PlayerInput, response: InputResponse): BotMove {
    if (input instanceof SelectInitialCards) {
      return {kind: 'start', ...BotThoughts.details(response)};
    }
    if (input instanceof OrOptions && response.type === 'or') {
      const option = input.options[response.index];
      if (BotWords.isMenu(input)) {
        const inner = option instanceof OrOptions && response.response.type === 'or' ? {name: structuredClone(option.options[response.response.index].title)} :
          response.response.type === 'party' ? {name: response.response.partyName} : {};
        return {kind: BotWords.entryOf(option), ...inner, ...BotThoughts.details(response)};
      }
      return {kind: 'option', name: structuredClone(option.title), ...BotThoughts.details(response)};
    }
    return {kind: input instanceof SelectCard ? BotThoughts.kindOfChoice(player, input) : BotThoughts.kindOf(response), ...BotThoughts.details(response)};
  }

  private static kindOfChoice(player: IPlayer, input: SelectCard<ICard>): BotMove['kind'] {
    const kind = BotWords.kindOfCards(player.game, input);
    return kind === 'again' ? 'draft' : kind === 'prelude' ? 'cards' : kind;
  }

  private static kindOf({type}: InputResponse): BotMove['kind'] {
    return type === 'space' || type === 'player' || type === 'amount' || type === 'colony' || type === 'option' ? type : type === 'payment' ? 'pay' : 'other';
  }

  private static details(response: InputResponse): Omit<BotMove, 'kind'> {
    switch (response.type) {
    case 'or':
      return BotThoughts.details(response.response);
    case 'initialCards':
      return {cards: response.responses.flatMap((one) => BotThoughts.details(one).cards ?? [])};
    case 'card':
      return {cards: response.cards};
    case 'projectCard':
      return {cards: [response.card], paid: BotThoughts.paid(response.payment)};
    case 'payment':
      return {paid: BotThoughts.paid(response.payment)};
    case 'space':
      return {space: response.spaceId};
    case 'player':
      return response.player === 'NEUTRAL' ? {} : {color: response.player};
    case 'amount':
      return {amount: response.amount};
    case 'colony':
      return {name: response.colonyName};
    case 'and':
      // A trade: the way to pay, and the tile
      return Object.assign({}, ...response.responses.map(BotThoughts.details));
    default:
      return {};
    }
  }

  private static paid(payment: Payment): Partial<Payment> {
    return Object.fromEntries(Object.entries(payment).filter(([, count]) => count > 0));
  }
}
