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
    boards: ['tharsis'], seed: 0.5, randomFirstPlayer: false, undoOption: true, showTimers: true, fastModeOption: false, showVP: 'yours',
    aresExtremeVariant: false, politicalAgendasExtension: 'Standard', solarPhaseOption: false, removeNegativeGlobalEventsOption: false,
    modularMA: false, draftVariant: true, initialDraft: true, preludeDraftVariant: false, ceosDraftVariant: false, startingCorporations: 5,
    shuffleMapOption: false, randomMA: 'No randomization', includeFanMA: false, soloTR: false, customCorporationsList: [], bannedCards: [],
    includedCards: [], customColoniesList: [], customPreludes: [], requiresMoonTrackCompletion: false, requiresVenusTrackCompletion: false,
    moonStandardProjectVariant: false, moonStandardProjectVariant1: false, altVenusBoard: false, twoCorpsVariant: false, customCeos: [],
    startingCeos: 0, startingPreludes: 0,
  });
}

const title = (option) => String(option.title?.message ?? option.title);

/** The shortest way on: pass, take as few cards as possible, and otherwise the first thing that is offered. */
function answer(input) {
  const least = (cards) => cards.slice(0, input.min).map((card) => card.name);
  switch (input.type) {
  case 'initialCards':
    return {type: input.type, responses: input.options.map((option) => ({type: 'card', cards: option.cards.slice(0, option.min).map((card) => card.name)}))};
  case 'card':
    return {type: input.type, cards: least(input.cards)};
  case 'or': {
    const pass = input.options.findIndex((option) => /pass for this generation/i.test(title(option)));
    const index = pass === -1 ? 0 : pass;
    return {type: input.type, index, response: answer(input.options[index])};
  }
  case 'space':
    return {type: input.type, spaceId: input.spaces[0]};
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
      await request('/player/input?id=' + playerId, {requestId: model.requestId, runId: model.runId, ...answer(model.waitingFor)});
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
    await request('/player/input?id=' + playerId, {requestId: model.requestId, runId: model.runId, ...answer(model.waitingFor)});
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
