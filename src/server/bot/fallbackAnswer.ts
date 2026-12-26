/* Taken from the random player of the wrybit fork of this repo (GPL-3.0), cut down to the questions of the base game. */
import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {ICorporationCard} from '@/server/cards/corporation/ICorporationCard';
import {AndOptions} from '@/server/inputs/AndOptions';
import {OrOptions} from '@/server/inputs/OrOptions';
import {SelectAmount} from '@/server/inputs/SelectAmount';
import {SelectCard} from '@/server/inputs/SelectCard';
import {SelectCardToPlay} from '@/server/inputs/SelectCardToPlay';
import {SelectInitialCards} from '@/server/inputs/SelectInitialCards';
import {SelectOption} from '@/server/inputs/SelectOption';
import {SelectPayment} from '@/server/inputs/SelectPayment';
import {SelectPlayer} from '@/server/inputs/SelectPlayer';
import {SelectProductionToLose} from '@/server/inputs/SelectProductionToLose';
import {SelectResource} from '@/server/inputs/SelectResource';
import {SelectResources} from '@/server/inputs/SelectResources';
import {SelectSpace} from '@/server/inputs/SelectSpace';
import {InputResponse} from '@/common/inputs/InputResponse';
import {PRODUCTION_MINIMUMS} from '@/common/constants';
import {Units} from '@/common/Units';
import {payFor, payForCard} from './payment';
import {View} from './View';

export const PASS_TITLE = 'Pass for this generation';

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
export function enabledCards<T>(cards: ReadonlyArray<T>, enabled: ReadonlyArray<boolean> | undefined): Array<T> {
  return cards.filter((_card, index) => enabled?.[index] !== false);
}

/**
 * The corporations that a bot chooses from: those dealt to it that no other bot of the game has picked, or all when none is left.
 *
 * In tournament games everybody is dealt the same ones. What a person has picked is still a secret, so it doesn't count.
 */
export function freeCorporations(player: IPlayer): ReadonlyArray<ICorporationCard> {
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

function loseProduction(input: SelectProductionToLose, view: View): InputResponse {
  const units = {...Units.EMPTY};
  let rest = input.unitsToLose;
  for (const unit of pickSome(Units.keys, Units.keys.length)) {
    units[unit] = Math.min(rest, view.player.production[unit] - PRODUCTION_MINIMUMS[unit]);
    rest -= units[unit];
  }
  return {type: 'productionToLose', units};
}

/**
 * A random answer in the right form, for when the bot has no answer of its own or the game refused it.
 *
 * The game may refuse this one too.
 */
export function fallbackAnswer(input: PlayerInput, view: View): InputResponse {
  if (input instanceof SelectInitialCards) {
    // A corporation and no cards, which it can always pay for
    const corporation = pickOne(freeCorporations(view.player)).name;
    return {type: 'initialCards', responses: input.options.map((option) => ({type: 'card', cards: option === input.inputs.corp ? [corporation] : []}))};
  }
  if (input instanceof OrOptions) {
    const possible = input.options.filter(hasChoice);
    // Passing is the last resort
    const others = possible.filter((option) => option.title !== PASS_TITLE);
    const option = pickOne(others.length > 0 ? others : possible);
    return {type: 'or', index: input.options.indexOf(option), response: fallbackAnswer(option, view)};
  }
  if (input instanceof AndOptions) {
    return {type: 'and', responses: input.options.map((option) => fallbackAnswer(option, view))};
  }
  if (input instanceof SelectOption) {
    return {type: 'option'};
  }
  if (input instanceof SelectCardToPlay) {
    const card = pickOne(enabledCards(input.cards, input.config?.enabled));
    return {type: 'projectCard', card: card.name, payment: payForCard(view, card)};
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
  if (input instanceof SelectAmount) {
    return {type: 'amount', amount: input.min};
  }
  if (input instanceof SelectPayment) {
    return {type: 'payment', payment: payFor(view, input.amount, input.paymentOptions)};
  }
  if (input instanceof SelectProductionToLose) {
    return loseProduction(input, view);
  }
  if (input instanceof SelectResource) {
    return {type: 'resource', resource: pickOne(input.include)};
  }
  if (input instanceof SelectResources) {
    return {type: 'resources', units: Units.of({[pickOne(Units.keys)]: input.count})};
  }
  throw new Error('no answer to a question of type ' + input.type);
}

/** Passes, when the question allows it. */
export function passAnswer(input: PlayerInput): InputResponse | undefined {
  const index = input instanceof OrOptions ? input.options.findIndex((option) => option.title === PASS_TITLE) : -1;
  return index === -1 ? undefined : {type: 'or', index, response: {type: 'option'}};
}
