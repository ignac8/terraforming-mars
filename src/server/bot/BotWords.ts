import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {escapeVelocityPenalty} from '@/server/game/calculateVictoryPoints';
import {Space} from '@/server/boards/Space';
import {ICard} from '@/server/cards/ICard';
import {OrOptions} from '@/server/inputs/OrOptions';
import {SelectAmount} from '@/server/inputs/SelectAmount';
import {SelectCard} from '@/server/inputs/SelectCard';
import {SelectInitialCards} from '@/server/inputs/SelectInitialCards';
import {SelectOption} from '@/server/inputs/SelectOption';
import {SelectPayment} from '@/server/inputs/SelectPayment';
import {SelectPlayer} from '@/server/inputs/SelectPlayer';
import {SelectProjectCardToPlay} from '@/server/inputs/SelectProjectCardToPlay';
import {SelectSpace} from '@/server/inputs/SelectSpace';
import {SelectStandardProjectToPlay} from '@/server/inputs/SelectStandardProjectToPlay';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {printedCardName} from '@/common/cards/CardRebalance';
import {Tag} from '@/common/cards/Tag';
import {InputResponse} from '@/common/inputs/InputResponse';
import {Payment} from '@/common/inputs/Payment';
import {Phase} from '@/common/Phase';
import {ALL_RESOURCES, Resource} from '@/common/Resource';
import {SpaceId} from '@/common/Types';
import {cast} from '@/common/utils/utils';

/** The orders in which the Rust bot counts. */
const TAGS = [Tag.BUILDING, Tag.SPACE, Tag.SCIENCE, Tag.POWER, Tag.EARTH, Tag.JOVIAN, Tag.PLANT, Tag.MICROBE, Tag.ANIMAL, Tag.CITY, Tag.WILD];
const BOARDS = [BoardName.THARSIS, BoardName.HELLAS, BoardName.ELYSIUM];
const COLONIES = ['c01', 'c02'];

type Named = {name: string};
/** An entry of the menu of a turn. */
type Entry = 'claim' | 'greenery' | 'heat' | 'action' | 'play' | 'end' | 'award' | 'project' | 'pass' | 'sell';

const flag = (value: boolean): string => value ? '1' : '0';

function titleOf(input: PlayerInput): string {
  return typeof input.title === 'string' ? input.title : input.title.message;
}

function unknown(input: PlayerInput): never {
  throw new Error(`the bot has no words for ${input.type} ${titleOf(input)}`);
}

/**
 * The language of the Rust bot: a game as the seat of a bot sees it, what it is asked, and answers.
 *
 * Nothing that people in that seat couldn't see is put into words. Hidden piles are only counted.
 */
export class BotWords {
  private readonly numbers: ReadonlyMap<string, number>;

  /** `names`: all cards in the order in which the Rust bot numbers them. */
  constructor(names: ReadonlyArray<string>) {
    this.numbers = new Map(names.map((name, i) => [name, i]));
  }

  private id(card: Named): number {
    const id = this.numbers.get(printedCardName(card.name as CardName));
    if (id === undefined) {
      throw new Error('the bot does not know the card ' + card.name);
    }
    return id;
  }

  /** The numbers of these cards. */
  public ids(cards: ReadonlyArray<Named>): string {
    return cards.map((card) => this.id(card)).join(',');
  }

  /** Each number once: in a tournament two players can have the same corporation, and an answer takes the first. */
  private sortedIds(cards: ReadonlyArray<Named>): string {
    return Array.from(new Set(cards.map((card) => this.id(card)))).sort((a, b) => a - b).join(',');
  }

  private static spaceNumber(id: SpaceId): number {
    return COLONIES.includes(id) ? COLONIES.indexOf(id) : Number(id) - 1;
  }

  private static spaces(spaces: ReadonlyArray<Space>): string {
    return spaces.reduce((sum, space) => sum | 1n << BigInt(BotWords.spaceNumber(space.id)), 0n).toString(16);
  }

  /** The rules of the game and whose seat it is. */
  public setup(player: IPlayer): string {
    const {game} = player;
    const {boardName, cardRebalance, draftVariant, initialDraftVariant, expansions, bannedCards} = game.gameOptions;
    const {players} = game;
    const bots = players.map((one) => flag(one.isBot)).join('');
    const rules = [players.length, BOARDS.indexOf(boardName), cardRebalance, flag(expansions.tournament), flag(draftVariant), flag(initialDraftVariant)];
    return `${rules.join(' ')} seat ${players.indexOf(player)} bots ${bots} banned ${this.ids(bannedCards.map((name) => ({name})).filter((card) => this.numbers.has(card.name)))}`;
  }

  /** The state of the game as `player` sees it. */
  public state(player: IPlayer): string {
    const {game} = player;
    const {players, board} = game;
    const seat = (one: IPlayer) => players.indexOf(one);
    const seats = (is: (one: IPlayer) => boolean) => players.map((one) => flag(is(one))).join('');
    const passed = game.getPassedPlayers();
    const tiles = board.spaces.filter((space) => space.tile !== undefined || space.player !== undefined).map((space) => [
      BotWords.spaceNumber(space.id),
      space.tile?.tileType ?? '-',
      space.player === undefined ? '-' : seat(space.player),
      space.tile?.card === undefined ? '-' : this.id({name: space.tile.card}),
    ].join(':'));
    return [
      `phase=${game.phase}`,
      `generation=${game.generation}`,
      `temperature=${game.getTemperature()}`,
      `oxygen=${game.getOxygenLevel()}`,
      `first=${seat(game.first)}`,
      `active=${seat(game.activePlayer)}`,
      `passed=${seats((one) => passed.includes(one.color))}`,
      `asked=${seats((one) => this.isAsked(one, player))}`,
      `draft=${game.draftRound},${game.initialDraftIteration}`,
      `milestones=${game.claimedMilestones.map((one) => `${game.milestones.findIndex((milestone) => milestone.name === one.milestone.name)}:${seat(one.player)}`)}`,
      `awards=${game.fundedAwards.map((one) => `${game.awards.findIndex((award) => award.name === one.award.name)}:${seat(one.player)}`)}`,
      `deck=${game.projectDeck.drawPile.length}`,
      `discards=${game.researchSnapshot?.discardPileSize ?? game.projectDeck.discardPile.length}`,
      `tiles=${tiles.join(';')}`,
      ...players.flatMap((one, p) => this.seat(one, player).map((field) => `${p}.${field}`)),
    ].join(' ');
  }

  /** Whether `one` still has to answer something, for all that `viewer` can know. */
  private isAsked(one: IPlayer, viewer: IPlayer): boolean {
    if (one !== viewer && one.game.researchSnapshot !== undefined) {
      return true;
    }
    const input = one.getWaitingFor();
    return input !== undefined && input.optional !== true;
  }

  private seat(one: IPlayer, viewer: IPlayer): Array<string> {
    const {game} = one;
    const own = one === viewer;
    const before = own ? undefined : game.researchSnapshot?.players.get(one.id);
    const corporation = one.playedCards.corporations()[0];
    const table = one.playedCards.asArray().filter((card) => card !== corporation);
    const choosing = game.generation === 1 && game.phase === Phase.RESEARCH && corporation === undefined;
    // Bots tell each other which corporation they have picked, so that they pick different ones. People keep it to themselves.
    const picked = own || one.isBot ? one.pickedCorporationCard : undefined;
    const pile = (cards: ReadonlyArray<Named>) => own ? this.ids(cards) : `#${cards.length}`;
    const units = (amount: (unit: Resource) => number) => ALL_RESOURCES.map(amount).join(',');
    return [
      `stock=${units((unit) => unit === Resource.MEGACREDITS && before !== undefined ? before.megacredits : one.stock[unit])}`,
      `production=${units((unit) => one.production[unit])}`,
      `rating=${one.terraformRating},${flag(one.hasIncreasedTerraformRatingThisGeneration)}`,
      `values=${one.getSteelValue()},${one.getTitaniumValue()},${one.plantsNeededForGreenery},${flag(one.canUseHeatAsMegaCredits)}`,
      `used=${this.sortedIds(Array.from(one.actionsThisGeneration, (name) => ({name})))}`,
      `tags=${TAGS.map((tag) => one.playedCards.tags[tag]).join(',')}`,
      `events=${one.playedCards.eventCount}`,
      `corporation=${corporation === undefined ? '-' : this.played(corporation)}`,
      `offered=${corporation === undefined ? pile(one.dealtCorporationCards) : ''}`,
      `picked=${picked === undefined ? '-' : this.id(picked)}`,
      `last=${one.lastCardPlayed === undefined ? '-' : this.id({name: one.lastCardPlayed})}`,
      `actions=${one.actionsTakenThisRound},${one.pendingInitialActions.length}`,
      `hand=${before === undefined ? pile(one.cardsInHand) : `#${before.cards}`}`,
      `table=${table.map((card) => this.played(card)).join(',')}`,
      `drafted=${pile(choosing && one.pickedCorporationCard === undefined ? one.dealtProjectCards : one.draftedCards)}`,
      `pack=${pile(one.draftHand)}`,
      // Without what a slow player loses to the clock: Rust has the rules of the board only
      `points=${one.getVictoryPoints().total + escapeVelocityPenalty(one)}`,
    ];
  }

  /** A played card with its resources, or with the metal that a mine has found. */
  private played(card: ICard): string {
    const [metal] = (card as {bonusResource?: ReadonlyArray<Resource>}).bonusResource ?? [];
    const mined = metal === undefined ? 0 : ALL_RESOURCES.findIndex((unit) => unit === metal);
    return `${this.id(card)}:${card.resourceType === undefined ? mined : card.resourceCount}`;
  }

  /** What `player` is asked, and the cards of it in the order of the game. */
  public question(player: IPlayer, input: PlayerInput): string {
    const {game} = player;
    if (input instanceof SelectInitialCards) {
      const {corp, project} = BotWords.dealt(input);
      return `start ${this.sortedIds(corp.cards)} ${this.sortedIds(project.cards)} offer ${this.ids(corp.cards)}`;
    }
    if (input instanceof SelectCard) {
      const kind = input.optional ? 'again' :
        game.phase === Phase.DRAFTING || game.phase === Phase.INITIALDRAFTING ? 'draft' :
          game.phase === Phase.RESEARCH && game.generation > 1 ? 'buy' : 'cards';
      return `${this.cards(kind, input)} offer ${this.ids(BotWords.enabled(input))}`;
    }
    return `${BotWords.isMenu(input) ? this.menu(player, input) : this.simple(player, input)} offer `;
  }

  /** Whether these are the words of a question that the state alone explains, not one in the middle of an effect. */
  public static isWhole(question: string): boolean {
    return /^(start|draft|again|buy|menu|first|last)\b/.test(question);
  }

  private static isMenu(input: PlayerInput): input is OrOptions {
    return input instanceof OrOptions && titleOf(input).startsWith('Take your ');
  }

  private static isFirstAction(input: PlayerInput): input is OrOptions {
    return input instanceof OrOptions && titleOf(input.options[0]).startsWith('Take first action of');
  }

  private static isFinalGreenery(input: PlayerInput): input is OrOptions {
    return input instanceof OrOptions && titleOf(input) === 'Place any final greenery from plants';
  }

  private static enabled(input: SelectCard<ICard>): ReadonlyArray<ICard> {
    return input.cards.filter((_card, i) => input.config.enabled?.[i] !== false);
  }

  private static dealt(input: SelectInitialCards): {corp: SelectCard<ICard>, project: SelectCard<ICard>} {
    return {corp: cast(input.inputs.corp, SelectCard), project: cast(input.inputs.project, SelectCard)};
  }

  private cards(kind: string, input: SelectCard<ICard>): string {
    return `${kind}[${input.config.min},${input.config.max}]${this.sortedIds(BotWords.enabled(input))}`;
  }

  private simple(player: IPlayer, input: PlayerInput): string {
    if (BotWords.isFirstAction(input)) {
      return `first ${input.options.length}`;
    }
    if (BotWords.isFinalGreenery(input)) {
      return `last ${this.simple(player, input.options[0]).replace('space ', '')}`;
    }
    if (input instanceof OrOptions) {
      return `or(${input.options.map((option) => option instanceof SelectOption ? 'o' : this.simple(player, option)).join('|')})`;
    }
    if (input instanceof SelectOption) {
      return 'or(o)';
    }
    if (input instanceof SelectCard) {
      return this.cards('cards', input);
    }
    if (input instanceof SelectSpace) {
      return `space ${BotWords.spaces(input.spaces)}`;
    }
    if (input instanceof SelectAmount) {
      return `amount[${input.min},${input.max}]`;
    }
    if (input instanceof SelectPlayer) {
      return `player ${input.players.map((one) => player.game.players.findIndex((other) => other === one)).sort().join(',')}`;
    }
    if (input instanceof SelectPayment) {
      return `pay ${input.amount},${flag(input.paymentOptions.steel === true)},${flag(input.paymentOptions.titanium === true)}`;
    }
    return unknown(input);
  }

  private static entryOf(option: PlayerInput): Entry {
    const title = titleOf(option);
    if (option instanceof OrOptions) {
      return title === 'Claim a milestone' ? 'claim' : title.startsWith('Fund an award') ? 'award' : unknown(option);
    }
    if (option instanceof SelectSpace) {
      return 'greenery';
    }
    if (option instanceof SelectStandardProjectToPlay) {
      return 'project';
    }
    if (option instanceof SelectProjectCardToPlay) {
      return 'play';
    }
    if (option instanceof SelectCard) {
      return title === 'Sell patents' ? 'sell' : 'action';
    }
    switch (title) {
    case 'Convert 8 heat into temperature': return 'heat';
    case 'End Turn': return 'end';
    case 'Pass for this generation': return 'pass';
    default: return unknown(option);
    }
  }

  private static milestone(game: IGame, option: PlayerInput): number {
    return game.milestones.findIndex((milestone) => milestone.name === titleOf(option));
  }

  private static award(game: IGame, option: PlayerInput): number {
    return game.awards.findIndex((award) => award.name === titleOf(option));
  }

  private menu(player: IPlayer, input: OrOptions): string {
    const {game} = player;
    return 'menu ' + input.options.map((option) => {
      const entry = BotWords.entryOf(option);
      if (option instanceof OrOptions) {
        const place = entry === 'claim' ? BotWords.milestone : BotWords.award;
        return `${entry}=${option.options.map((one) => place(game, one)).join(',')}`;
      }
      if (option instanceof SelectSpace) {
        return `${entry}=${BotWords.spaces(option.spaces)}`;
      }
      if (option instanceof SelectStandardProjectToPlay) {
        return `${entry}=${option.cards.map((card, i) => option.config?.enabled?.[i] ? card.getAdjustedCost(player) : 'x').join(',')}`;
      }
      if (option instanceof SelectProjectCardToPlay) {
        const costs = option.cards.map((card, i) => ({id: this.id(card), cost: option.config?.enabled?.[i] ? player.getCardCost(card) : 'x'}));
        return `${entry}=${costs.sort((a, b) => a.id - b.id).map((one) => `${one.id}:${one.cost}`).join(',')}`;
      }
      if (option instanceof SelectCard) {
        return `${entry}=${entry === 'sell' ? option.cards.length : this.sortedIds(option.cards)}`;
      }
      return entry;
    }).join(' ');
  }

  /** Turns an answer in words into the response that the game expects to `input`. */
  public response(player: IPlayer, input: PlayerInput, answer: string): InputResponse {
    const {game} = player;
    const [kind, ...rest] = answer.split(' ');
    const numbers = rest.join(',').split(',').filter((text) => text !== '').map(Number);
    if (input instanceof SelectInitialCards) {
      const {corp, project} = BotWords.dealt(input);
      return {type: 'initialCards', responses: [this.chosen(corp, numbers.slice(0, 1)), this.chosen(project, numbers.slice(1))]};
    }
    if (BotWords.isMenu(input)) {
      const index = input.options.findIndex((option) => BotWords.entryOf(option) === kind);
      return {type: 'or', index, response: this.entryResponse(game, input.options[index], numbers)};
    }
    if (BotWords.isFirstAction(input)) {
      return {type: 'or', index: kind === 'first' ? 0 : 1, response: {type: 'option'}};
    }
    if (BotWords.isFinalGreenery(input)) {
      return kind === 'space' ?
        {type: 'or', index: 0, response: BotWords.space(numbers[0])} :
        {type: 'or', index: 1, response: {type: 'option'}};
    }
    if (input instanceof OrOptions) {
      const [index, detail] = numbers;
      return {type: 'or', index, response: this.detail(game, input.options[index], detail)};
    }
    if (input instanceof SelectCard) {
      return this.chosen(input, numbers);
    }
    if (input instanceof SelectAmount) {
      return {type: 'amount', amount: numbers[0]};
    }
    if (input instanceof SelectPayment) {
      return {type: 'payment', payment: BotWords.payment(numbers)};
    }
    return this.detail(game, input, numbers[0]);
  }

  private entryResponse(game: IGame, option: PlayerInput, numbers: ReadonlyArray<number>): InputResponse {
    if (option instanceof OrOptions) {
      const place = BotWords.entryOf(option) === 'claim' ? BotWords.milestone : BotWords.award;
      return {type: 'or', index: option.options.findIndex((one) => place(game, one) === numbers[0]), response: {type: 'option'}};
    }
    if (option instanceof SelectStandardProjectToPlay) {
      return {type: 'projectCard', card: option.cards[numbers[0]].name, payment: BotWords.payment(numbers.slice(1))};
    }
    if (option instanceof SelectProjectCardToPlay) {
      const card = option.cards.find((one) => this.id(one) === numbers[0]);
      return {type: 'projectCard', card: card?.name ?? unknown(option), payment: BotWords.payment(numbers.slice(1))};
    }
    return option instanceof SelectCard ? this.chosen(option, numbers) : this.detail(game, option, numbers[0]);
  }

  /** The response to a question about one thing. */
  private detail(game: IGame, input: PlayerInput, number: number): InputResponse {
    if (input instanceof SelectCard) {
      return this.chosen(input, [number]);
    }
    if (input instanceof SelectSpace) {
      return BotWords.space(number);
    }
    if (input instanceof SelectPlayer) {
      return {type: 'player', player: game.players[number].color};
    }
    return input instanceof SelectOption ? {type: 'option'} : unknown(input);
  }

  private chosen(input: SelectCard<ICard>, numbers: ReadonlyArray<number>): InputResponse {
    return {type: 'card', cards: numbers.map((number) => (input.cards.find((card) => this.id(card) === number) ?? unknown(input)).name)};
  }

  private static space(number: number): InputResponse {
    return {type: 'space', spaceId: number < COLONIES.length ? COLONIES[number] as SpaceId : String(number + 1).padStart(2, '0') as SpaceId};
  }

  private static payment([megacredits, steel, titanium, heat, plants]: ReadonlyArray<number>): Payment {
    return Payment.of({megacredits, steel, titanium, heat, plants});
  }
}
