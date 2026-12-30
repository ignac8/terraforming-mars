/* Taken from the random player of the wrybit fork of this repo (GPL-3.0), cut down to the questions of the base game. */
import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {IStandardProjectCard, isIStandardProjectCard} from '@/server/cards/IStandardProjectCard';
import {ICorporationCard} from '@/server/cards/corporation/ICorporationCard';
import {AndOptions} from '@/server/inputs/AndOptions';
import {GainResources} from '@/server/inputs/GainResources';
import {OrOptions} from '@/server/inputs/OrOptions';
import {SelectAmount} from '@/server/inputs/SelectAmount';
import {SelectCard} from '@/server/inputs/SelectCard';
import {SelectCardToPlay} from '@/server/inputs/SelectCardToPlay';
import {SelectInitialCards} from '@/server/inputs/SelectInitialCards';
import {SelectOption} from '@/server/inputs/SelectOption';
import {SelectDelegate} from '@/server/inputs/SelectDelegate';
import {SelectParty} from '@/server/inputs/SelectParty';
import {SelectPayment} from '@/server/inputs/SelectPayment';
import {SelectPlayer} from '@/server/inputs/SelectPlayer';
import {SelectProductionToLose} from '@/server/inputs/SelectProductionToLose';
import {SelectResource} from '@/server/inputs/SelectResource';
import {SelectResources} from '@/server/inputs/SelectResources';
import {SelectSpace} from '@/server/inputs/SelectSpace';
import {InputResponse} from '@/common/inputs/InputResponse';
import {PRODUCTION_MINIMUMS} from '@/common/constants';
import {Payment, PaymentOptions} from '@/common/inputs/Payment';
import {Units} from '@/common/Units';

const PASS_TITLE = 'Pass for this generation';
const END_TURN_TITLE = 'End Turn';

function pickOne<T>(items: ReadonlyArray<T>): T {
  if (items.length === 0) {
    throw new Error('nothing to pick from');
  }
  return items[Math.floor(Math.random() * items.length)];
}

function pickSome<T>(items: ReadonlyArray<T>, count: number): Array<T> {
  const rest = [...items];
  const picked: Array<T> = [];
  while (picked.length < count && rest.length > 0) {
    picked.push(...rest.splice(Math.floor(Math.random() * rest.length), 1));
  }
  return picked;
}

/** The cards that `enabled` doesn't grey out. */
function enabledCards<T>(cards: ReadonlyArray<T>, enabled: ReadonlyArray<boolean> | undefined): Array<T> {
  return cards.filter((_card, index) => enabled?.[index] !== false);
}

/**
 * The corporations that a bot chooses from: those dealt to it that no other bot of the game has picked, or all when none is left.
 *
 * In tournament games everybody is dealt the same ones. What a person has picked is still a secret, so it doesn't count.
 */
function freeCorporations(player: IPlayer): ReadonlyArray<ICorporationCard> {
  const taken = player.opponents.filter((other) => other.isBot).map((other) => other.pickedCorporationCard?.name);
  const free = player.dealtCorporationCards.filter((corporation) => !taken.includes(corporation.name));
  return free.length > 0 ? free : player.dealtCorporationCards;
}

/** False when nothing can be chosen here, e.g. from standard projects that all cost too much. */
function hasChoice(option: PlayerInput): boolean {
  if (option instanceof SelectCardToPlay) {
    return enabledCards(option.cards, option.config?.enabled).length > 0;
  }
  if (option instanceof SelectCard) {
    return enabledCards(option.cards, option.config.enabled).length >= option.config.min;
  }
  return !(option instanceof SelectSpace) || option.spaces.length > 0;
}

function loseProduction(input: SelectProductionToLose, player: IPlayer): InputResponse {
  const units = {...Units.EMPTY};
  let rest = input.unitsToLose;
  for (const unit of pickSome(Units.keys, Units.keys.length)) {
    units[unit] = Math.min(rest, player.production[unit] - PRODUCTION_MINIMUMS[unit]);
    rest -= units[unit];
  }
  return {type: 'productionToLose', units};
}

/** Pays `cost` with metal where that is allowed, then with M€, then with heat. The caller has checked that it is enough. */
function payFor(player: IPlayer, cost: number, allowed: Partial<PaymentOptions>): Payment {
  const payment = {titanium: 0, steel: 0, megacredits: 0, heat: 0};
  const values = {titanium: player.getTitaniumValue(), steel: player.getSteelValue(), megacredits: 1, heat: 1};
  const stock = {titanium: player.titanium, steel: player.steel, megacredits: player.megaCredits, heat: player.heat};
  const units = (['titanium', 'steel', 'megacredits', 'heat'] as const)
    .filter((unit) => unit === 'megacredits' || allowed[unit] === true || unit === 'heat' && player.canUseHeatAsMegaCredits);
  let rest = cost;
  for (const unit of units) {
    payment[unit] = Math.min(stock[unit], Math.floor(rest / values[unit]));
    rest -= payment[unit] * values[unit];
  }
  // One more unit of metal covers what is left
  const more = units.find((unit) => stock[unit] > payment[unit]);
  if (rest > 0 && more !== undefined) {
    payment[more]++;
  }
  return Payment.of(payment);
}

function payForCard(player: IPlayer, card: IProjectCard | IStandardProjectCard): Payment {
  if (isIStandardProjectCard(card)) {
    return payFor(player, card.getAdjustedCost(player), card.canPayWith(player));
  }
  const options = player.affordOptionsForCard(card);
  return payFor(player, options.cost, options);
}

/**
 * A random answer in the right form, for when the bot has failed. No thought is behind it.
 *
 * The game may refuse it.
 */
export function fallbackAnswer(input: PlayerInput, player: IPlayer): InputResponse {
  if (input instanceof SelectInitialCards) {
    // A corporation, as many preludes as it has to take and no cards, which it can always pay for
    const corporation = pickOne(freeCorporations(player)).name;
    return {type: 'initialCards', responses: input.options.map((option) => option === input.inputs.corp ? {type: 'card', cards: [corporation]} : fallbackAnswer(option, player))};
  }
  if (input instanceof OrOptions) {
    const possible = input.options.filter(hasChoice);
    // Passing is the last resort
    const others = possible.filter((option) => option.title !== PASS_TITLE);
    const option = pickOne(others.length > 0 ? others : possible);
    return {type: 'or', index: input.options.indexOf(option), response: fallbackAnswer(option, player)};
  }
  if (input instanceof GainResources) {
    return {type: 'and', responses: input.options.map((_option, i) => ({type: 'amount', amount: i === 0 ? input.count : 0}))};
  }
  if (input instanceof AndOptions) {
    return {type: 'and', responses: input.options.map((option) => fallbackAnswer(option, player))};
  }
  if (input instanceof SelectOption) {
    return {type: 'option'};
  }
  if (input instanceof SelectCardToPlay) {
    const card = pickOne(enabledCards(input.cards, input.config?.enabled));
    return {type: 'projectCard', card: card.name, payment: payForCard(player, card)};
  }
  if (input instanceof SelectCard) {
    return {type: 'card', cards: pickSome(enabledCards(input.cards, input.config.enabled), input.config.min).map((card) => card.name)};
  }
  if (input instanceof SelectSpace) {
    return {type: 'space', spaceId: pickOne(input.spaces).id};
  }
  if (input instanceof SelectPlayer) {
    return {type: 'player', player: pickOne(input.players).color};
  }
  if (input instanceof SelectDelegate) {
    const delegate = pickOne(input.players);
    return {type: 'delegate', player: delegate === 'NEUTRAL' ? 'NEUTRAL' : delegate.color};
  }
  if (input instanceof SelectParty) {
    return {type: 'party', partyName: pickOne(input.parties)};
  }
  if (input instanceof SelectAmount) {
    return {type: 'amount', amount: input.min};
  }
  if (input instanceof SelectPayment) {
    return {type: 'payment', payment: payFor(player, input.amount, input.paymentOptions)};
  }
  if (input instanceof SelectProductionToLose) {
    return loseProduction(input, player);
  }
  if (input instanceof SelectResource) {
    return {type: 'resource', resource: pickOne(input.include)};
  }
  if (input instanceof SelectResources) {
    return {type: 'resources', units: Units.of({[pickOne(Units.keys)]: input.count})};
  }
  throw new Error('no answer to a question of type ' + input.type);
}

function optionCalled(title: string, input: PlayerInput): InputResponse | undefined {
  const index = input instanceof OrOptions ? input.options.findIndex((option) => option.title === title) : -1;
  return index === -1 ? undefined : {type: 'or', index, response: {type: 'option'}};
}

/** Passes for the generation, when the question allows it. */
export function passAnswer(input: PlayerInput): InputResponse | undefined {
  return optionCalled(PASS_TITLE, input);
}

/** Ends the turn and stays in the generation, when the question allows it. */
export function endTurnAnswer(input: PlayerInput): InputResponse | undefined {
  return optionCalled(END_TURN_TITLE, input);
}
