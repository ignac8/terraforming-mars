import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {ICard} from '@/server/cards/ICard';
import {IProjectCard, isIProjectCard} from '@/server/cards/IProjectCard';
import {IStandardProjectCard} from '@/server/cards/IStandardProjectCard';
import {ICorporationCard} from '@/server/cards/corporation/ICorporationCard';
import {InputResponse} from '@/common/inputs/InputResponse';
import {Payment} from '@/common/inputs/Payment';
import {OrOptions} from '@/server/inputs/OrOptions';
import {AndOptions} from '@/server/inputs/AndOptions';
import {SelectOption} from '@/server/inputs/SelectOption';
import {SelectCard} from '@/server/inputs/SelectCard';
import {SelectCardToPlay} from '@/server/inputs/SelectCardToPlay';
import {SelectInitialCards} from '@/server/inputs/SelectInitialCards';
import {SelectSpace} from '@/server/inputs/SelectSpace';
import {SelectPlayer} from '@/server/inputs/SelectPlayer';
import {SelectAmount} from '@/server/inputs/SelectAmount';
import {SelectPayment} from '@/server/inputs/SelectPayment';
import {SelectResource} from '@/server/inputs/SelectResource';
import {CardName} from '@/common/cards/CardName';
import {Phase} from '@/common/Phase';
import {asArray} from '@/common/utils/utils';
import {enabledCards, freeCorporations, PASS_TITLE} from './fallbackAnswer';
import {copyWithCorporation} from './copyPlayer';
import {payFor, payForCard} from './payment';
import {tileKindOf} from './tileKind';
import {Mind} from './Mind';
import {Prices, TileKind, Unit, View} from './View';
import {effects, gain, gainedToo, hasPlayed, hungryWorth, isTournament, missingWorth, oceans, potential, raise, resourceWorth, useWorth} from './cardWorth';

type Scored = {score: number, response: InputResponse, card?: ICard};

/** The card a player used last, whose declared choices the questions that follow are about. */
const lastCard = new WeakMap<IPlayer, ICard>();

const textOf = (input: {title: string | {message: string}}): string => (typeof input.title === 'string' ? input.title : input.title.message);
const dataOf = (input: PlayerInput): ReadonlyArray<string> => typeof input.title === 'string' ? [] : (input.title.data ?? []).map((one) => String(one.value));

/**
 * The bot's answer to a question that `player` is asked.
 *
 * It scores every option from the table as it is and leaves the game unchanged. No move is played out on a copy of the
 * game, so an answer takes about as long as any other request. Throws an error for a kind of question that it has no rule for.
 */
export function chooseAnswer(input: PlayerInput, player: IPlayer, mind: Mind): InputResponse {
  const view = new View(player, mind);
  if (input instanceof SelectInitialCards) {
    return firstCards(input, view);
  }
  if (input instanceof OrOptions && textOf(input).startsWith('Take your ')) {
    return chooseAction(input, view);
  }
  return answer(input, view).response;
}

/** What each card is worth to a player who starts with `corporation`. */
function worthWith(view: View, corporation: ICorporationCard): (card: IProjectCard) => number {
  const {player, mind} = view;
  // The learned numbers of the printed corporations belong to cards that are priced without the corporation
  const inPlay = isTournament(corporation) ? new View(copyWithCorporation(player, corporation), mind) : undefined;
  const tags = new Set(corporation.tags);
  const discounts = inPlay !== undefined || corporation.cardDiscount === undefined ? [] : asArray(corporation.cardDiscount);
  return (card) => {
    const cheaper = discounts.reduce((sum, one) => sum + (one.tag === undefined || card.tags.includes(one.tag) ? one.amount : 0), 0);
    const value = potential(inPlay ?? view, card);
    return value + (value > 0 ? 0.8 * cheaper + 0.7 * card.tags.filter((tag) => tags.has(tag)).length : 0);
  };
}

/** What it is worth to start with `corporation` and the best of `dealt` for it. */
export function weighCorporation(view: View, corporation: ICorporationCard, dealt: ReadonlyArray<IProjectCard> = view.player.dealtProjectCards): {score: number, cards: Array<CardName>} {
  const {player, w, mind} = view;
  const price = corporation.cardCost ?? player.cardCost;
  const worthOf = worthWith(view, corporation);
  const worth = dealt.map((card) => ({name: card.name, value: worthOf(card) - w.dearBuy * price - w.buyMargin}))
    .filter((one) => one.value > 0).sort((a, b) => b.value - a.value);
  // This one has to discard 3 cards at the start, but only if there are any
  const most = corporation.name === CardName.UNITED_NATIONS_MARS_INITIATIVE_TOURNAMENT ? 0 : Math.floor(Math.max(0, corporation.startingMegaCredits - 12) / price);
  const cards = worth.slice(0, Math.min(10, most));
  return {
    score: corporation.startingMegaCredits + gain(view, corporation) + w.corp * (mind.corps[corporation.name] ?? 0) + cards.reduce((sum, one) => sum + one.value, 0),
    cards: cards.map((one) => one.name),
  };
}

/** The corporation that suits the cards drafted so far best. The corporations are dealt before the first draft. */
function likelyCorporation(view: View): ICorporationCard {
  const {player} = view;
  const scored = freeCorporations(player).map((corporation) => ({corporation, score: weighCorporation(view, corporation, player.draftedCards).score}));
  return scored.reduce((a, b) => b.score > a.score ? b : a).corporation;
}

function firstCards(input: SelectInitialCards, view: View): InputResponse {
  let best: {score: number, corporation: ICorporationCard, cards: Array<CardName>} | undefined;
  for (const corporation of freeCorporations(view.player)) {
    const found = weighCorporation(view, corporation);
    if (best === undefined || found.score > best.score) {
      best = {...found, corporation};
    }
  }
  if (best === undefined) {
    throw new Error('no corporation');
  }
  const chosen = best;
  return {type: 'initialCards', responses: input.options.map((option): InputResponse =>
    ({type: 'card', cards: option === input.inputs.corp ? [chosen.corporation.name] : option === input.inputs.project ? chosen.cards : []}))};
}

/** What a payment costs the player, in M€. */
function priceOf(payment: Payment, p: Prices): number {
  return payment.megacredits * p.stock.megacredits + payment.steel * p.stock.steel + payment.titanium * p.stock.titanium + payment.heat * p.stock.heat;
}

/**
 * How good it is to do something now: what it brings after its price, and what waiting for a generation would lose,
 * both against the size of the bill, because money is what runs out.
 */
function rate(view: View, now: number, later: number, bill: number): number {
  const {w} = view;
  if (now - bill <= 0) {
    return -1;
  }
  const kept = view.keep(view.remaining, Math.max(0, view.remaining - 1)) * (1 - view.last);
  if (w.wait * kept * (later - bill) > now - bill) {
    return -1; // better in the next generation, with its bill
  }
  const loss = now - kept * later;
  return (w.net * (now - w.dearPlay * bill) + w.urgent * Math.max(0, loss)) / Math.pow(w.densityBase + bill, w.density);
}

const PROJECTS: Partial<Record<CardName, (view: View, p: Prices, delay: number) => number>> = {
  [CardName.POWER_PLANT_STANDARD_PROJECT]: (view, p) => p.production.energy + gainedToo(view, p, 'energy', 1) + missingWorth(view, 'energy', 1) + hungryWorth(view, p, 1),
  [CardName.ASTEROID_STANDARD_PROJECT]: (view, p) => raise(view, p, 'temperature', 1),
  [CardName.AQUIFER_STANDARD_PROJECT]: (view, p) => oceans(view, p, 1),
  [CardName.GREENERY_STANDARD_PROJECT]: (view, _p, delay) => view.tile('greenery', delay),
  [CardName.CITY_STANDARD_PROJECT]: (view, p, delay) => view.tile('city', delay) + p.production.megacredits + gainedToo(view, p, 'megacredits', 1),
};

function chooseAction(menu: OrOptions, view: View): InputResponse {
  const {player, w} = view;
  const p = view.prices();
  const next = view.prices(1);
  let best: Scored | undefined;
  let pass = -1;
  let sell = -1;
  const offer = (score: number, index: number, response: InputResponse, card?: ICard) => {
    if (score > (best?.score ?? w.passAt)) {
      best = {score, response: {type: 'or', index, response}, card};
    }
  };
  menu.options.forEach((option, index) => {
    const title = textOf(option);
    if (title === PASS_TITLE) {
      pass = index;
    } else if (title === 'Sell patents') {
      sell = index;
    } else if (title === 'End Turn') {
      return;
    } else if (title === 'Claim a milestone') {
      const claim = claimable(view, option as OrOptions);
      if (claim !== -1 && 5 * p.vp > player.milestoneCost() * p.stock.megacredits) {
        offer(1000, index, {type: 'or', index: claim, response: {type: 'option'}});
      }
    } else if (title.startsWith('Fund an award')) {
      const found = award(view, option as OrOptions);
      if (found !== undefined) {
        offer(found.score, index, {type: 'or', index: found.index, response: {type: 'option'}});
      }
    } else if (option instanceof SelectCardToPlay) {
      const project = title === 'Standard projects';
      for (const card of enabledCards<IProjectCard | IStandardProjectCard>(option.cards, option.config?.enabled)) {
        const payment = payForCard(view, card);
        const bill = priceOf(payment, p) + (project ? w.projectShy : 0);
        const worth = project ? PROJECTS[card.name] : undefined;
        if (project && worth === undefined) {
          continue;
        }
        const bonus = project ? projectBonus(player, card) : 0;
        const now = worth !== undefined ? worth(view, p, 0) + bonus : gain(view, card);
        if (now <= bill) {
          continue;
        }
        const later = worth !== undefined ? worth(view, next, 1) + bonus : gain(view, card, 1);
        offer(rate(view, now, later, bill), index, {type: 'projectCard', card: card.name, payment}, card);
      }
    } else if (option instanceof SelectSpace) { // plants into a greenery
      const plants = player.plantsNeededForGreenery * 0.1 * p.vp;
      if (view.tile('greenery', 0) > plants) {
        offer(100, index, answer(option, view).response);
      }
    } else if (title.startsWith('Convert 8 heat')) {
      const bill = player.canUseHeatAsMegaCredits ? 8 * p.stock.megacredits : 0;
      const now = raise(view, p, 'temperature', 1);
      if (now > bill + 1) {
        offer(player.canUseHeatAsMegaCredits ? rate(view, now, next.temperature, bill) : 90, index, {type: 'option'});
      }
    } else if (option instanceof SelectCard) { // actions of cards
      for (const card of enabledCards<ICard>(option.cards, option.config.enabled)) {
        const worth = useWorth(view, card, p);
        if (worth > 0.05) {
          const spend = card.actionBehavior?.spend?.megacredits ?? 0;
          // Free ones first. One that costs money competes with cards.
          offer(spend > 4 ? rate(view, worth + spend * p.stock.megacredits, 0.42 * worth, spend * p.stock.megacredits) : 50 + worth, index, {type: 'card', cards: [card.name]}, card);
        }
      }
    }
  });
  // Assigned in a callback, which the compiler doesn't follow
  const chosen = best as Scored | undefined;
  if (chosen === undefined) {
    const sold = sell >= 0 ? sellable(view) : [];
    if (sold.length > 0) {
      return {type: 'or', index: sell, response: {type: 'card', cards: sold}};
    }
    return {type: 'or', index: pass, response: {type: 'option'}};
  }
  if (chosen.card !== undefined) {
    lastCard.set(player, chosen.card);
  }
  return chosen.response;
}

/** The first of these milestones that the player can claim, or -1. Tournament games list the others too. */
function claimable(view: View, option: OrOptions): number {
  const {player, game} = view;
  return !player.canAfford(player.milestoneCost()) ? -1 :
    option.options.findIndex((one) => game.milestones.some((milestone) => milestone.name === one.title && milestone.canClaim(player)));
}

function projectBonus(player: IPlayer, card: ICard): number {
  let bonus = 0;
  if (hasPlayed(player, CardName.STANDARD_TECHNOLOGY)) {
    bonus += 3;
  }
  if ((card.cost ?? 0) >= 20 && hasPlayed(player, CardName.CREDICOR)) {
    bonus += 4;
  }
  return bonus;
}

/** In the last generation, nothing else to do: cards to sell if that pays for one more project. */
function sellable(view: View): Array<CardName> {
  const {player} = view;
  if (view.last < 1) {
    return [];
  }
  const p = view.prices();
  const money = player.megaCredits;
  for (const [cost, worth] of [[23, view.left.oxygen > 0 || view.bestSpot('greenery') > -20 ? view.tile('greenery', 0) : 0], [25, view.bestSpot('city') > -20 ? view.tile('city', 0) : 0]]) {
    if (money < cost && money + player.cardsInHand.length >= cost && worth > 0.5 * p.vp) {
      return [...player.cardsInHand].sort((a, b) => a.cost - b.cost).slice(0, cost - money).map((card) => card.name);
    }
  }
  return [];
}

/** The best award to fund, if its expected points are worth its price. */
function award(view: View, option: OrOptions): {score: number, index: number} | undefined {
  const {player, game, w} = view;
  const p = view.prices();
  const cost = player.awardFundingCost() * p.stock.megacredits;
  // Two players have no second place
  const secondPoints = game.players.length === 2 ? 0 : 2;
  const others = 2 / player.opponents.length;
  let best: {score: number, index: number} | undefined;
  option.options.forEach((one, index) => {
    const found = game.awards.find((candidate) => candidate.name === textOf(one));
    if (found === undefined) {
      return;
    }
    const own = found.getScore(player);
    const scores = player.opponents.map((other) => found.getScore(other)).sort((a, b) => b - a);
    const spread = view.awardSpread(Math.max(own, scores[0]));
    const chance = (margin: number) => 1 / (1 + Math.exp(-2.5 * margin / spread));
    const first = scores.reduce((product, other) => product * chance(own - other), 1);
    const second = (1 - first) * chance(own - (scores[1] ?? 0));
    const points = 5 * first + secondPoints * second;
    const given = 5 + secondPoints - points;
    const value = (points - w.awardWeight * others * given) * p.vp - cost;
    if (value > 1 && (best === undefined || value > best.score)) {
      best = {score: value, index};
    }
  });
  return best === undefined ? undefined : {score: rate(view, best.score + cost, best.score + cost, cost), index: best.index};
}

const SKIP = /^(skip|do nothing|do not|don't|don’t)/i;
const unitOf = (name: string): Unit => (name === 'M€' ? 'megacredits' : name) as Unit;

/** How much it helps to hurt this opponent: the one in front more. */
function rival(player: IPlayer): number {
  return player.terraformRating + player.production.megacredits + 2 * player.production.titanium + 1.5 * player.production.plants;
}

function branchesOf(view: View): Array<{title: string, worth: number}> {
  const card = lastCard.get(view.player);
  if (card === undefined) {
    return [];
  }
  const p = view.prices();
  const found = [];
  for (const behavior of [card.behavior, card.actionBehavior]) {
    for (const branch of behavior?.or?.behaviors ?? []) {
      const spent = branch.spend?.resourcesHere ?? 0;
      const s = {view, player: view.player, card, p};
      // A resource on the card that isn't spent now is worth a little less than its share, as the end may come before it is
      const worth = effects(s, {...branch, spend: spent > 0 ? undefined : branch.spend});
      found.push({title: branch.title, worth: spent > 0 && worth > 0 ? worth + 1 : worth});
    }
  }
  return found;
}

/** What one option of a question is worth, and how to answer it. */
function answer(input: PlayerInput, view: View): Scored {
  const {player} = view;
  const p = view.prices();
  if (input instanceof OrOptions) {
    let best: Scored | undefined;
    let at = 0;
    input.options.forEach((option, index) => {
      const found = answer(option, view);
      if (best === undefined || found.score > best.score) {
        best = found;
        at = index;
      }
    });
    if (best === undefined) {
      throw new Error('nothing to choose from');
    }
    return {score: best.score, response: {type: 'or', index: at, response: best.response}};
  }
  if (input instanceof AndOptions) {
    return {score: 1, response: {type: 'and', responses: input.options.map((option) => answer(option, view).response)}};
  }
  if (input instanceof SelectOption) {
    return {score: optionWorth(input, view), response: {type: 'option'}};
  }
  if (input instanceof SelectSpace) {
    const kind = kindOf(input, view);
    const {space, value} = view.choose(input.spaces, kind) ?? {space: input.spaces[0], value: 0};
    // The last greeneries cost nothing but plants. A bad place can still give points to others.
    return {score: value + p.vp, response: {type: 'space', spaceId: space.id}};
  }
  if (input instanceof SelectCard) {
    return cards(input, view);
  }
  if (input instanceof SelectPlayer) {
    const others = input.players.filter((other) => other !== player);
    const target = [...others].sort((a, b) => rival(b) - rival(a))[0] ?? input.players[0];
    return {score: others.length > 0 ? 1 : -1, response: {type: 'player', player: target.color}};
  }
  if (input instanceof SelectAmount) {
    // The rebalanced Power Infrastructure can be worth using although the energy itself is worth more as heat
    const least = textOf(input) === 'Select amount of energy to spend' && p.stock.energy > p.stock.megacredits;
    return {score: 1, response: {type: 'amount', amount: least ? input.min : input.max}};
  }
  if (input instanceof SelectPayment) {
    return {score: 1, response: {type: 'payment', payment: payFor(view, input.amount, input.paymentOptions)}};
  }
  if (input instanceof SelectResource) {
    const resource = [...input.include].sort((a, b) => p.production[b] - p.production[a])[0];
    return {score: 1, response: {type: 'resource', resource}};
  }
  throw new Error('no rule for ' + input.type);
}

function kindOf(input: SelectSpace, view: View): TileKind {
  const kind = tileKindOf(input);
  return lastCard.get(view.player)?.name === CardName.CAPITAL && kind === 'city' && dataOf(input).length === 0 && textOf(input).includes('special') ? 'oceanNeighbour' : kind;
}

function optionWorth(option: SelectOption, view: View): number {
  const {player} = view;
  const p = view.prices();
  const title = textOf(option);
  if (SKIP.test(title)) {
    return 0;
  }
  for (const branch of branchesOf(view)) {
    if (branch.title === title) {
      return branch.worth;
    }
  }
  const data = dataOf(option);
  const target = player.opponents.find((other) => data.includes(other.color));
  const front = target === undefined ? 0 : 0.01 * rival(target);
  const first = Number(data[0]);
  if (title === 'Steal ${0} steel from ${1}') {
    return first * (p.stock.steel + view.hurt * p.stock.steel) + front;
  }
  if (title === 'Steal ${0} M€ from ${1}') {
    return first * p.stock.megacredits * (1 + view.hurt) + front;
  }
  if (title === 'Remove ${0} plants from ${1}') {
    return first * view.hurt * p.stock.plants + front;
  }
  if (title.startsWith('Remove ${0} ${1} from')) {
    return first * view.hurt * (p.stock[unitOf(data[1])] ?? 1) + front;
  }
  if (title.startsWith('Remove a science resource')) {
    return p.card;
  }
  if (title.startsWith('Add a science resource')) {
    return 0.6 * p.card;
  }
  const plants = /^Gain (\d+) plants?$/.exec(title);
  if (plants !== null) {
    return Number(plants[1]) * p.stock.plants;
  }
  if (title === 'Gain plant') {
    return p.stock.plants;
  }
  // Tournament corporations
  if (title === 'Increase your energy production 1 step') {
    return p.production.energy + missingWorth(view, 'energy', 1);
  }
  if (title === 'Spend 3 M€ to draw a building card') {
    return p.card - 3 * p.stock.megacredits;
  }
  if (title.startsWith('Remove 2 microbes on this card')) {
    return p.production.plants;
  }
  if (title.startsWith('Add ')) {
    const card = player.playedCards.asArray().find((one) => data.includes(one.name));
    const count = title.includes('${1}') ? first : 1;
    return card === undefined ? 0.1 : count * resourceWorth(view, card, p);
  }
  return 1;
}

/** Cards to draft, buy, keep, throw away, or put resources on. */
function cards(input: SelectCard<ICard>, view: View): Scored {
  const {player, w} = view;
  const p = view.prices();
  const {min, max} = input.config;
  const candidates = enabledCards(input.cards, input.config.enabled);
  const title = textOf(input);
  const best = (worth: (card: ICard) => number, count: number, scale = 1): Scored => {
    const sorted = candidates.map((card) => ({card, value: worth(card)})).sort((a, b) => b.value - a.value).slice(0, count);
    return {score: sorted.reduce((sum, one) => sum + one.value * scale, 0), response: {type: 'card', cards: sorted.map((one) => one.card.name)}};
  };
  const worth = (card: ICard) => isIProjectCard(card) ? potential(view, card) : 0;
  const {phase} = player.game;
  const buying = /\bbuy\b/i.test(title);
  if (max === 0) {
    return {score: 0, response: {type: 'card', cards: []}};
  }
  if (phase === Phase.INITIALDRAFTING) {
    const worthOf = worthWith(view, likelyCorporation(view));
    return best((card) => pick(view, card as IProjectCard, worthOf(card as IProjectCard)), max);
  }
  if ((phase === Phase.RESEARCH || phase === Phase.DRAFTING) && min === max && !buying) {
    return best((card) => pick(view, card as IProjectCard), max);
  }
  if (buying || phase === Phase.RESEARCH) {
    const useful = player.cardsInHand.filter((card) => potential(view, card) > 2).length;
    const least = w.dearBuy * player.cardCost * p.stock.megacredits + w.buyMargin + w.buyHand * useful - w.buyRich * Math.max(0, player.megaCredits - 25) - w.buyEarly * view.remaining;
    const planned = player.cardsInHand.reduce((sum, card) => sum + (potential(view, card) > 2 ? player.getCardCost(card) : 0), 0);
    const income = player.terraformRating + player.production.megacredits + 2 * player.production.steel + 3 * player.production.titanium;
    const pressure = w.buyPressure * Math.max(0, planned / (player.megaCredits + Math.min(2, view.remaining) * income) - 0.5);
    const money = player.megaCredits - (view.last > 0.9 ? 0 : w.buyReserve);
    const count = Math.max(0, Math.min(max, Math.floor(money / player.cardCost)));
    const chosen = candidates.map((card) => ({card, value: worth(card)})).filter((one) => one.value > least + pressure * (one.card.cost ?? 0) / 10).sort((a, b) => b.value - a.value).slice(0, count);
    return {score: 1, response: {type: 'card', cards: chosen.map((one) => one.card.name)}};
  }
  if (/discard/i.test(title)) {
    const found = best((card) => -worth(card), Math.max(1, min));
    return {score: p.card + found.score, response: found.response};
  }
  if (/to keep/i.test(title)) {
    return best((card) => pick(view, card as IProjectCard), max);
  }
  if (/remove/i.test(title)) {
    // From the one in front, never from the card itself if there is another
    return best((card) => {
      const owner = player.game.getCardPlayerOrUndefined(card.name);
      const each = resourceWorth(view, card, p);
      return owner === player ? -each - 0.5 : 0.3 * each + 0.01 * (owner === undefined ? 0 : rival(owner)) + 0.2;
    }, Math.max(1, min));
  }
  if (/copy/i.test(title)) {
    return best((card) => effects({view, player, card, p}, {production: card.behavior?.production}), 1);
  }
  const count = /(\d+)/.exec(title)?.[1] ?? dataOf(input)[0];
  return best((card) => resourceWorth(view, card, p), Math.max(1, min), Number(count) || 1);
}

/** Which card of a pack: its worth, and between cards that aren't worth their price the one that comes closest. */
function pick(view: View, card: IProjectCard, worth: number = potential(view, card)): number {
  return worth > 0 ? worth : 0.01 * (gain(view, card) - card.cost);
}
