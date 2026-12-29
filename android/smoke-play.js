// The game part of smoke-test.sh: one person, who passes and buys nothing, against a computer player.
//
//   node smoke-play.js <server URL> start <state file>    creates a game, plays its first generation and passes in the second
//   node smoke-play.js <server URL> resume <state file>   after a restart: waits for the computer player to go on
//
// No request carries a seat password, which the app's list of saved games lacks too.
'use strict';

const fs = require('fs');
const [base, mode, stateFile] = process.argv.slice(2);
const TIMEOUT_MS = 300_000;
const deadline = Date.now() + TIMEOUT_MS;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(path, body) {
  const response = await fetch(base + path, body === undefined ? {} : {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${path.split('?')[0]}: ${response.status} ${text.slice(0, 300)}`);
  }
  return JSON.parse(text);
}

function createGame() {
  const seat = (name, color, extra) => ({name, color, beginner: false, handicap: 0, first: color === 'blue', ...extra});
  const off = ['promo', 'venus', 'colonies', 'prelude', 'prelude2', 'turmoil', 'community', 'ares', 'moon', 'pathfinders', 'ceo', 'starwars', 'underworld', 'deltaProject'];
  return request('/api/creategame', {
    players: [seat('Me', 'blue'), seat('Bot', 'red', {bot: true})],
    expansions: {corpera: true, tournament: true, ...Object.fromEntries(off.map((name) => [name, false]))},
    boards: ['Tharsis'], seed: 0.5, randomFirstPlayer: false, undoOption: true, showTimers: true, fastModeOption: false, showVP: 'yours',
    aresExtremeVariant: false, politicalAgendasExtension: 'Standard', solarPhaseOption: false, removeNegativeGlobalEventsOption: false,
    modularMA: false, draftVariant: true, initialDraft: true, preludeDraftVariant: false, ceosDraftVariant: false, startingCorporations: 5,
    shuffleMapOption: false, randomMA: 'No randomization', includeFanMA: false, soloTR: false, customCorporationsList: [], bannedCards: [],
    includedCards: [], customColoniesList: [], customPreludes: [], requiresMoonTrackCompletion: false, requiresVenusTrackCompletion: false,
    moonStandardProjectVariant: false, moonStandardProjectVariant1: false, altVenusBoard: false, twoCorpsVariant: false, customCeos: [],
    startingCeos: 0, startingPreludes: 0,
  });
}

const title = (option) => String(option.title?.message ?? option.title);

const PASS = /pass for this generation/i;

/** False when nothing can be chosen here, such as a space when there is none or a card that all cost too much. */
function hasChoice(input, me) {
  switch (input.type) {
  case 'space':
    return input.spaces.length > 0;
  case 'card':
    return input.cards.filter((card) => card.isDisabled !== true).length >= input.min;
  case 'projectCard':
    return affordable(input, me).length > 0;
  default:
    return true;
  }
}

function affordable(input, me) {
  const money = me.megacredits + (input.paymentOptions.heat === true ? me.heat : 0);
  return input.cards.filter((card) => card.isDisabled !== true && card.calculatedCost <= money);
}

/** Pays with metal where that is allowed, then with M€, then with heat. */
function payment(cost, allowed, me) {
  const paid = {megacredits: 0, heat: 0, steel: 0, titanium: 0, plants: 0, microbes: 0, floaters: 0, lunaArchivesScience: 0, spireScience: 0, seeds: 0, auroraiData: 0, graphene: 0, kuiperAsteroids: 0};
  const values = {titanium: me.titaniumValue, steel: me.steelValue, megacredits: 1, heat: 1};
  const units = ['titanium', 'steel', 'megacredits', 'heat'].filter((unit) => unit === 'megacredits' || allowed[unit] === true);
  let rest = cost;
  for (const unit of units) {
    paid[unit] = Math.min(me[unit], Math.floor(rest / values[unit]));
    rest -= paid[unit] * values[unit];
  }
  // One more unit of metal covers what is left
  const more = units.find((unit) => me[unit] > paid[unit]);
  if (rest > 0 && more !== undefined) {
    paid[more]++;
  }
  return paid;
}

function productionToLose(input, me) {
  const units = {megacredits: 0, steel: 0, titanium: 0, plants: 0, energy: 0, heat: 0};
  let rest = input.payProduction.cost;
  for (const unit of Object.keys(units)) {
    // M€ production may go down to -5, the others to 0
    units[unit] = Math.min(rest, input.payProduction.units[unit] + (unit === 'megacredits' ? 5 : 0));
    rest -= units[unit];
  }
  return units;
}

/**
 * The shortest way on: pass, take as few cards as possible, and otherwise the first thing that can be chosen.
 *
 * It answers every question of the base game with Corporate Era and tournament rules, so that no deal fails a build by chance.
 */
function answer(input, me) {
  const enabled = (cards) => cards.filter((card) => card.isDisabled !== true);
  const names = (cards) => cards.slice(0, input.min).map((card) => card.name);
  switch (input.type) {
  case 'initialCards':
  case 'and':
    return {type: input.type, responses: input.options.map((option) => answer(option, me))};
  case 'card':
    return {type: input.type, cards: names(enabled(input.cards))};
  case 'or': {
    const pass = input.options.findIndex((option) => PASS.test(title(option)));
    const index = pass === -1 ? input.options.findIndex((option) => hasChoice(option, me)) : pass;
    return {type: input.type, index, response: answer(input.options[index], me)};
  }
  case 'projectCard': {
    const card = affordable(input, me)[0];
    return {type: input.type, card: card.name, payment: payment(card.calculatedCost, input.paymentOptions, me)};
  }
  case 'payment':
    return {type: input.type, payment: payment(input.amount, input.paymentOptions, me)};
  case 'space':
    return {type: input.type, spaceId: input.spaces[0]};
  case 'player':
    return {type: input.type, player: input.players[0]};
  case 'amount':
    return {type: input.type, amount: input.min};
  case 'productionToLose':
    return {type: input.type, units: productionToLose(input, me)};
  case 'resource':
    return {type: input.type, resource: input.include[0]};
  case 'resources':
    return {type: input.type, units: {megacredits: input.count, steel: 0, titanium: 0, plants: 0, energy: 0, heat: 0}};
  case 'option':
    return {type: input.type};
  default:
    throw new Error(`no answer to a question of type ${input.type}: ${title(input)}`);
  }
}

/** Answers until `isDone` is true for the player's view, and returns that view. */
async function play(playerId, isDone) {
  while (Date.now() < deadline) {
    const model = await request('/api/player?id=' + playerId);
    if (isDone(model)) {
      return model;
    }
    if (model.waitingFor !== undefined && model.waitingFor.optional !== true) {
      await request('/player/input?id=' + playerId, {requestId: model.requestId, runId: model.runId, ...answer(model.waitingFor, model.thisPlayer)});
    } else {
      await wait(500);
    }
  }
  throw new Error(`nothing new after ${TIMEOUT_MS / 1000} s`);
}

const isAskedToAct = (model) => model.game.phase === 'action' && model.waitingFor !== undefined;

async function main() {
  if (mode === 'start') {
    const game = await createGame();
    const playerId = game.players[0].id;
    const model = await play(playerId, (model) => model.game.generation === 2 && isAskedToAct(model));
    // Passing leaves the computer player thinking when the server is stopped
    await request('/player/input?id=' + playerId, {requestId: model.requestId, runId: model.runId, ...answer(model.waitingFor, model.thisPlayer)});
    fs.writeFileSync(stateFile, JSON.stringify({gameId: game.id, playerId}));
    console.log(`game ${game.id}: generation 1 played, the person has passed in generation 2`);
  } else {
    const {gameId, playerId} = JSON.parse(fs.readFileSync(stateFile));
    const model = await play(playerId, (model) => model.game.generation >= 3 && model.waitingFor !== undefined);
    const games = await request('/api/games?serverId=offline');
    if (!games.some((game) => game.gameId === gameId)) {
      throw new Error('the games overview lacks ' + gameId);
    }
    console.log(`after the restart the game went on to generation ${model.game.generation}`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
