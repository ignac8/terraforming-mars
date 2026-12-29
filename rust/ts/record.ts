// Plays games with the real game, for the comparison with the Rust rules, and writes down every question, every answer and the whole state after it.
//   record.ts '{"first": 0, "last": 100, "bots": 0.5}'
// `bots`: the part of the games where the bot plays some of the seats. The others answer at random.
// `only`: card names: these come up in the hands as often as possible. `tweak`: false leaves out all changes from outside.
// `edge`: with cards of `only` that place a tile, often leaves only the space on Hellas or Vastitas Borealis that costs M€. "full": and its
// bonus can't happen any more, so that it's paid for nothing. On Amazonis
// Planitia it leaves those that give any resource, for a mine and the tiles after it.
// `boards`: names of the maps to play on, or "all". Tharsis, Hellas and Elysium if it isn't there.
// `goals`: true deals any of the milestones and awards that can come up at random, and names are goals that are always among them. With this or `boards` changes from outside help towards goals.
// `each`: with `goals`, how many milestones and how many awards a game has, for the larger program. 5 if it isn't there.
// `preludes`: 0 leaves them out, 1 has them in every game, and in between in a part of them. Tournament games have none.
// `turmoil`: 0 leaves it out, 1 has it in every game, and in between in a part of them. Tournament games have none.
// `without`: card names: these are banned.
// `government`: the part of the games with World Government Terraforming, 0 if it isn't there. Changes from outside then often bring Mars near its end. Tournament games have none.
// `venus`: the part of the games with Venus, 0 if it isn't there. They have any 5 milestones and awards, as with `goals`. Tournament games have none.
// `promo`: the part of the games with promo cards, all of them or none if it is left out. `only`: "promo" stands for all these cards.
// `colonies`: true plays with the expansion Colonies. `only`: "colonies" stands for all its cards.
// `short`: who gets a card of `only` from outside has about as many M€ as it costs, sometimes not enough. Otherwise it is always enough.
// `numbers`: these games instead of `first` to `last`. `seen`: prints what has happened in each game.
// `corporations`: at least five names of printed ones: all others are banned.
// `keep`: a file for the recording of the last game that differs.
// `big`: always with the larger program. Without it each game goes to the one that the server would choose.
// `both`: with both programs, for games that the smaller one knows. The bots of both have to give the same answers.
// `work`: how much the bots think ahead. Not at all if it isn't there.
// `only`: "venus" stands for all cards that need Venus, "coded" for all cards with effects that are code.
// `pairs`: each prelude of `only` comes up once in every game, together with any other one. `generations`: games end after so many.
//
// The Rust side follows each game and says where it differs. One line each, read by src/replay.rs:
//   game NUMBER NAME=VALUE ...  who begins, the words of BotWords.rules, random numbers and banned cards. In older recordings all go by their places
//   s FIELD=VALUE ...      the state
//   q PLAYER QUESTION      for everybody who is asked something
//   v TEXT                 for each of them what the site would tell a bot in that seat, with tabs between the lines, read by src/told.rs
//   w TEXT                 the same from a copy of the game that was loaded from a save just now, where the real state isn't there to compare
//                          In half of the games nothing is remembered over a save, as if the server had started again.
//   leak WHY               that text depends on something hidden, or an answer in words gives another response
//   t ...                  a change from outside: a card into a hand, resources, parameters, tiles
//   a PLAYER ANSWER        and what became of it: `yes`, `no` (refused, nothing changed) or `broken` (refused but changed, a mistake of the game)
//   end
import './setup';
import {BoardName} from '@/common/boards/BoardName';
import {writeFileSync} from 'fs';
import {ColonyName} from '@/common/colonies/ColonyName';
import {CardName} from '@/common/cards/CardName';
import {InputResponse} from '@/common/inputs/InputResponse';
import {Payment} from '@/common/inputs/Payment';
import {SpendableResource} from '@/common/inputs/Spendable';
import {SeededRandom, StrongRandom} from '@/common/utils/Random';
import {SpaceId} from '@/common/Types';
import {TileType} from '@/common/TileType';
import {newCard} from '@/server/createCard';
import {REBALANCED_CARDS} from '@/server/cards/rebalance/RebalancedCards';
import {PartyName} from '@/common/turmoil/PartyName';
import {printedCardName} from '@/common/cards/CardRebalance';
import {GameCards} from '@/server/GameCards';
import {COLONIES_CARD_MANIFEST} from '@/server/cards/colonies/ColoniesCardManifest';
import {PRELUDE2_CARD_MANIFEST} from '@/server/cards/prelude2/Prelude2CardManifest';
import {PROMO_CARD_MANIFEST} from '@/server/cards/promo/PromoCardManifest';
import {VENUS_CARD_MANIFEST} from '@/server/cards/venusNext/VenusCardManifest';
import {TOURNAMENT_CARD_MANIFEST} from '@/server/cards/tournament/TournamentCardManifest';
import {Game} from '@/server/Game';
import {applyTournamentPreset, DEFAULT_GAME_OPTIONS, GameOptions} from '@/server/game/GameOptions';
import {AndOptions} from '@/server/inputs/AndOptions';
import {GainResources} from '@/server/inputs/GainResources';
import {OrOptions} from '@/server/inputs/OrOptions';
import {SelectAmount} from '@/server/inputs/SelectAmount';
import {SelectCard} from '@/server/inputs/SelectCard';
import {SelectColony} from '@/server/inputs/SelectColony';
import {SelectInitialCards} from '@/server/inputs/SelectInitialCards';
import {SelectOption} from '@/server/inputs/SelectOption';
import {SelectDelegate} from '@/server/inputs/SelectDelegate';
import {SelectParty} from '@/server/inputs/SelectParty';
import {SelectPayment} from '@/server/inputs/SelectPayment';
import {SelectPlayer} from '@/server/inputs/SelectPlayer';
import {SelectProjectCardToPlay} from '@/server/inputs/SelectProjectCardToPlay';
import {SelectResource} from '@/server/inputs/SelectResource';
import {SelectResources} from '@/server/inputs/SelectResources';
import {SelectSpace} from '@/server/inputs/SelectSpace';
import {SelectStandardProjectToPlay} from '@/server/inputs/SelectStandardProjectToPlay';
import {Player} from '@/server/Player';
import {BotTurn} from '@/server/bot/BotTurn';
import {BotWords, PARAMETERS} from '@/server/bot/BotWords';
import cards from '@/server/bot/cards.json';
import {loadBot} from './bot';
import coded from './code.json';
import goals from './goals.json';
import {PlayerInput} from '@/server/PlayerInput';
import {TURMOIL_CARD_MANIFEST} from '@/server/cards/turmoil/TurmoilCardManifest';
import {SpaceBonus} from '@/common/boards/SpaceBonus';
import {awardNames} from '@/common/ma/AwardName';
import {milestoneNames} from '@/common/ma/MilestoneName';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {awardManifest} from '@/server/awards/Awards';
import {BASE_COLONIES_TILES} from '@/server/colonies/ColonyManifest';
import {ColonyBenefit} from '@/common/colonies/ColonyBenefit';
import {isCompatible, MAManifest} from '@/server/ma/MAManifest';
import {milestoneManifest} from '@/server/milestones/Milestones';
import {markAsLiveServer} from '@/server/utils/server';

type Settings = {first: number, last: number, numbers?: Array<number>, bots?: number, only?: string, tweak?: boolean, level?: number, tournament?: boolean, edge?: boolean | 'full', seen?: boolean, boards?: string, goals?: boolean | string, each?: number, preludes?: number, turmoil?: number, without?: string, government?: number, venus?: number, promo?: number, colonies?: boolean, corporations?: string, keep?: string, pairs?: boolean, generations?: number, big?: boolean, both?: boolean, work?: number, short?: boolean};
const settings: Settings = JSON.parse(process.argv[2] ?? '{"first": 0, "last": 300, "bots": 0.5}');
const names: Array<string> = cards;
const list = (text: string | undefined) => (text ?? '').split(',').filter((name) => name !== '');
const promoCards = Object.keys(PROMO_CARD_MANIFEST.projectCards).filter((name) => names.includes(name));
/** All cards that need Venus. */
const venusCards = [VENUS_CARD_MANIFEST, PRELUDE2_CARD_MANIFEST, PROMO_CARD_MANIFEST].flatMap((manifest) =>
  Object.entries({...manifest.projectCards, ...manifest.corporationCards, ...manifest.preludeCards} as Record<string, {compatibility?: string | ReadonlyArray<string>}>)
    .filter(([name, {compatibility}]) => names.includes(name) && (manifest === VENUS_CARD_MANIFEST || [compatibility].flat().includes('venus')))
    .map(([name]) => name));
const coloniesCards = [...Object.keys(COLONIES_CARD_MANIFEST.projectCards), 'Ceres Tech Market', 'L1 Trade Terminal', 'Microgravity Nutrition', 'Soil Studies', 'Venus Allies', 'Venus Trade Hub'];
const turmoilCards = [TURMOIL_CARD_MANIFEST, PRELUDE2_CARD_MANIFEST].flatMap((manifest) =>
  Object.entries({...manifest.projectCards, ...manifest.corporationCards, ...manifest.preludeCards} as Record<string, {compatibility?: string | ReadonlyArray<string>}>)
    .filter(([, {compatibility}]) => manifest === TURMOIL_CARD_MANIFEST || [compatibility].flat().includes('turmoil'))
    .map(([name]) => name));
const named = settings.only === 'coded' ? Object.keys(coded) : settings.only === 'promo' ? promoCards : settings.only === 'venus' ? venusCards : settings.only === 'colonies' ? coloniesCards : list(settings.only);
/** Without Turmoil no game has its cards, and aiming at them would only change the games that others were picked for. */
const wanted = settings.turmoil === undefined ? named.filter((name) => !turmoilCards.includes(name)) : named;
const TOURNAMENT = Object.keys(TOURNAMENT_CARD_MANIFEST.corporationCards);
/** The programs for this game, and all of them so far. */
let programs: ReadonlyArray<string> = [];
const used = new Set<string>();
const ids = new Map<string, number>(names.map((name, i) => [name, i]));
REBALANCED_CARDS.forEach((card) => ids.set(card.name, ids.get(printedCardName(card.name))!));
const RESOURCES = ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'] as const;
const TAGS = ['building', 'space', 'science', 'power', 'earth', 'jovian', 'plant', 'microbe', 'animal', 'city', 'wild'] as const;
const BOARDS = [BoardName.THARSIS, BoardName.HELLAS, BoardName.ELYSIUM, BoardName.UTOPIA_PLANITIA, BoardName.VASTITAS_BOREALIS, BoardName.TERRA_CIMMERIA, BoardName.AMAZONIS_PLANITIA];
const boards = settings.boards === undefined ? BOARDS.slice(0, 3) : settings.boards === 'all' ? BOARDS : list(settings.boards) as Array<BoardName>;
const PARTIES = ['Mars First', 'Scientists', 'Unity', 'Greens', 'Reds', 'Kelvinists'];
const EVENTS: ReadonlyArray<string> = Object.keys(TURMOIL_CARD_MANIFEST.globalEvents);
const COLORS = ['blue', 'red', 'green', 'yellow', 'black'] as const;
const MOST_ANSWERS = 4000;
const MOST_GENERATIONS = settings.generations ?? 40;

console.log = () => {};
markAsLiveServer(); // Cards needn't build their pictures

let recording: Array<string> = [];
const write = (line: string) => void recording.push(line);

function id(name: string): number {
  const found = ids.get(name);
  if (found === undefined) {
    throw new Error('no number for ' + name);
  }
  return found;
}
const idOf = (card: {name: string}) => id(card.name);
const sorted = (numbers: Array<number>) => [...new Set(numbers)].sort((a, b) => a - b).join(',');
const spaceAt = (space: {id: string}) => BotWords.spaceNumber(space.id as SpaceId);
const mask = (spaces: ReadonlyArray<{id: string}>) => spaces.reduce((sum, space) => sum | 1n << BigInt(spaceAt(space)), 0n).toString(16);
const flag = (value: unknown) => value ? 1 : 0;

/** A pile as its size, a number made of all its cards, and the last three. */
function pile(cards: ReadonlyArray<{name: string}>, numberOf = idOf): string {
  let hash = 0x811c9dc5;
  for (const card of cards) {
    hash = Math.imul(hash ^ numberOf(card), 16777619);
  }
  return `${cards.length}:${(hash >>> 0).toString(16)}:${cards.slice(-3).map(numberOf).join(',')}`;
}

/** The government and the global events. */
function governmentOf(game: any): Array<string> {
  const {turmoil, players} = game;
  if (turmoil === undefined) {
    return [];
  }
  const sides = [...players, 'NEUTRAL'];
  const side = (one: any) => one === undefined ? '-' : one === 'NEUTRAL' ? 'n' : players.indexOf(one);
  const counts = (delegates: any) => sides.map((one) => delegates.get(one)).join(',');
  const eventOf = (one: {name: string}) => EVENTS.indexOf(one.name);
  const {drawPile, discardPile} = turmoil.globalEventDealer.deck;
  return [
    `government=${[turmoil.rulingParty, turmoil.dominantParty].map((party) => PARTIES.indexOf(party.name)).join(',')},${side(turmoil.chairman)}`,
    `parties=${PARTIES.map((name) => turmoil.getPartyByName(name)).map((party) => `${side(party.partyLeader)}:${counts(party.delegates)}`).join(';')}`,
    `reserve=${counts(turmoil.delegateReserve)}`,
    `influence=${players.map((player: any) => turmoil.playersInfluenceBonus.get(player.id) ?? 0).join(',')}`,
    `sent=${players.map((player: any) => flag(turmoil.usedFreeDelegateAction.has(player))).join('')}`,
    `policy=${players.map((player: any) => flag(player.turmoilPolicyActionUsed)).join('')}`,
    `events=${[turmoil.currentGlobalEvent, turmoil.comingGlobalEvent, turmoil.distantGlobalEvent].map((one) => one === undefined ? '-' : eventOf(one)).join(',')}`,
    `eventDeck=${pile(drawPile, eventOf)}/${pile(discardPile, eventOf)}`,
  ];
}

/** Whether the players draft their preludes. */
const draftsPreludes = (game: any) => game.phase === 'initial_drafting' && game.gameOptions.expansions.prelude && game.initialDraftIteration === 3;

function stateOf(game: any): string {
  const players: Array<any> = game.players;
  const seat = (player: any) => players.indexOf(player);
  const seats = (set: Set<string>) => players.map((player) => flag(set.has(player.id))).join('');
  const {rng, board} = game;
  const words = rng instanceof SeededRandom ? [(rng as any).current >>> 0] : [rng.a, rng.b, rng.c, rng.d].map((word: number) => word >>> 0);
  const parts = [
    `phase=${game.phase}`, `generation=${game.generation}`, `temperature=${game.temperature}`, `oxygen=${game.oxygenLevel}`,
    `first=${seat(game.first)}`, `active=${seat(game.activePlayer)}`,
    `passed=${seats(game.passedPlayers)}`, ...game.gameOptions.expansions.venus ? [`venus=${game.venusScaleLevel}`] : [], `done=${seats(game.donePlayers)}`, `researched=${seats(game.researchedPlayers)}`,
    `draft=${game.draftRound},${game.initialDraftIteration}`,
    `placers=${[game.tilePlacer, ...game.waitingTilePlacers].filter((player) => player !== undefined).map(seat).join(',')}`,
    `milestones=${game.claimedMilestones.map((one: any) => `${game.milestones.findIndex((m: any) => m.name === one.milestone.name)}:${seat(one.player)}`).join(',')}`,
    `awards=${game.fundedAwards.map((one: any) => `${game.awards.findIndex((a: any) => a.name === one.award.name)}:${seat(one.player)}`).join(',')}`,
    `rng=${words.map((word: number) => word.toString(16)).join(',')}`,
    `deck=${pile(game.projectDeck.drawPile)}`, `discards=${pile(game.projectDeck.discardPile)}`,
    ...BotWords.drawsPreludes(game) ? [`preludes=${pile(game.preludeDeck.drawPile)}/${pile(game.preludeDeck.discardPile)}`] : [],
    ...!BotWords.drawsCorporations(game) ? [] : [`corporations=${pile(game.corporationDeck.drawPile)}/${pile(game.corporationDeck.discardPile)}`],
    `waiting=${game.deferredActions.length}`,
    ...governmentOf(game),
  ];
  const {promo} = game.gameOptions.expansions;
  if (promo) {
    parts.push(`removed=${flag(game.someoneHasRemovedOtherPlayersPlants)}`, `nomads=${game.nomadSpace === undefined ? '-' : spaceAt({id: game.nomadSpace})}`,
      `cathedrals=${game.stJosephCathedrals.map((id: string) => spaceAt({id})).sort((a: number, b: number) => a - b).join(',')}`);
  }
  const tiles = [];
  for (const space of board.spaces.toSorted((a: any, b: any) => spaceAt(a) - spaceAt(b))) {
    if (space.tile !== undefined || space.player !== undefined) {
      const {tile, player} = space;
      tiles.push(`${spaceAt(space)}:${tile === undefined ? '-' : tile.tileType}:${player === undefined ? '-' : seat(player)}:${tile?.card === undefined ? '-' : id(tile.card)}`);
    }
  }
  parts.push('tiles=' + tiles.join(';'));
  if (settings.colonies) {
    parts.push('colonies=' + BotWords.colonies(game));
  }
  const choosing = game.generation === 1 && game.phase === 'research';
  players.forEach((player, p) => {
    const add = (name: string, value: unknown) => parts.push(`${p}.${name}=${value}`);
    const [corporation] = player.playedCards.corporations();
    const table = player.playedCards.asArray().filter((card: any) => card !== corporation);
    const noted = (card: any) => card.name === 'Head Start' ? card.data.actionsRemaining : flag(card.oncePerAction?.lastAction === game.getActionCount());
    add('stock', RESOURCES.map((unit) => player.stock[unit]).join(','));
    add('production', RESOURCES.map((unit) => player.production[unit]).join(','));
    add('rating', `${player.terraformRating},${flag(player.hasIncreasedTerraformRatingThisGeneration)}`);
    if (BotWords.hasPreludes(game)) {
      add('raised', `${flag(player.trThisGeneration > 0)},${flag(player.preservationProgram)}`);
    }
    add('values', `${player.steelValue},${player.titaniumValue},${player.plantsNeededForGreenery},${flag(player.canUseHeatAsMegaCredits)}`);
    add('used', sorted([...player.actionsThisGeneration].map((name) => id(name as string))));
    add('tags', [...TAGS, ...game.gameOptions.expansions.venus ? ['venus' as const] : []].map((tag) => player.playedCards.tags[tag]).join(','));
    add('events', player.playedCards.eventCount);
    add('steps', PARAMETERS.map((parameter) => player.globalParameterSteps[parameter]).join(','));
    if (settings.colonies) {
      add('trading', BotWords.trading(player));
    }
    add('corporation', corporation === undefined ? '-' : `${idOf(corporation)}:${corporation.resourceType === undefined ? 0 : corporation.resourceCount}`);
    add('picked', player.pickedCorporationCard === undefined ? '-' : idOf(player.pickedCorporationCard));
    add('last', player.lastCardPlayed === undefined ? '-' : id(player.lastCardPlayed));
    add('actions', [player.actionsTakenThisRound, ...player.pendingInitialActions.map(idOf)].join(','));
    add('hand', player.cardsInHand.map(idOf).join(','));
    add('table', table.map((card: any) => `${idOf(card)}:${card.resourceType === undefined ? noted(card) : card.resourceCount}`).join(','));
    if (promo) {
      add('hosted', player.getSelfReplicatingRobotsTargetCards().map((card: any) => `${idOf(card)}:${Math.min(255, card.resourceCount)}`).join(','));
      add('attackers', players.map((other) => flag(player.removingPlayers.includes(other.id))).join(''));
      add('disabled', flag(player.playedCards.corporations().some((card: any) => card.isDisabled)));
    }
    const hasChosen = player.pickedCorporationCard !== undefined;
    const drafted = draftsPreludes(game) || choosing && !hasChosen ? player.dealtProjectCards : player.draftedCards;
    const preludes = draftsPreludes(game) ? player.draftedCards : hasChosen ? player.preludeCardsInHand : player.dealtPreludeCards;
    add('drafted', drafted.map(idOf).join(','));
    add('pack', player.draftHand.map(idOf).join(','));
    if (game.gameOptions.expansions.prelude) {
      add('preludes', preludes.map(idOf).join(','));
    }
    add('points', player.getVictoryPoints().total);
  });
  return parts.join(' ');
}

const textOf = (input: PlayerInput) => typeof input.title === 'string' ? input.title : input.title.message;
const isMenu = (input: PlayerInput) => input instanceof OrOptions && textOf(input).startsWith('Take your ');

type Kind = 'claim' | 'greenery' | 'heat' | 'policy' | 'action' | 'play' | 'trade' | 'delegate' | 'end' | 'award' | 'project' | 'tournament' | 'pass' | 'sell';
const ORDER: ReadonlyArray<Kind> = ['claim', 'greenery', 'heat', 'policy', 'action', 'play', 'trade', 'delegate', 'end', 'award', 'project', 'tournament', 'pass', 'sell'];
/** Which entry of the menu this is. */
function kindOf(game: any, option: PlayerInput): Kind {
  const text = textOf(option);
  if (option instanceof OrOptions) {
    return text === 'Claim a milestone' ? game.gameOptions.expansions.tournament ? 'tournament' : 'claim' : text.startsWith('Fund an award') ? 'award' : bad(option);
  }
  if (option instanceof SelectSpace) {
    return 'greenery';
  }
  if (option instanceof AndOptions) {
    return text === 'Trade with a colony tile' ? 'trade' : bad(option);
  }
  if (option instanceof SelectParty) {
    return option.parties.join() === PARTIES.join() ? 'delegate' : bad(option);
  }
  if (option instanceof SelectStandardProjectToPlay) {
    return 'project';
  }
  if (option instanceof SelectProjectCardToPlay) {
    return 'play';
  }
  if (option instanceof SelectCard) {
    return text === 'Sell patents' ? 'sell' : 'action';
  }
  if (text === '${0} (Turmoil ${1})') {
    return 'policy';
  }
  return text === 'Convert 8 heat into temperature' ? 'heat' : text === 'End Turn' ? 'end' : text === 'Pass for this generation' ? 'pass' : bad(option);
}
/** The colony tiles in the order in which the Rust side numbers them. */
const COLONIES = BASE_COLONIES_TILES.map((tile) => tile.colonyName);
const tileSet = (input: PlayerInput) => (input as SelectColony).colonies.reduce((sum, tile) => sum | 1 << COLONIES.indexOf(tile.name), 0).toString(16);
const FEES = ['Pay 1 floater (use ${0} action)', 'Pay ${0} energy', 'Pay ${0} titanium', 'Pay ${0} M€'];
const feeOf = (option: PlayerInput) => FEES.indexOf(textOf(option));

function bad(input: PlayerInput): never {
  throw new Error(`unknown question ${input.type} ${textOf(input)}`);
}

const milestoneAt = (game: any, option: PlayerInput) => game.milestones.findIndex((milestone: any) => milestone.name === textOf(option));
const awardAt = (game: any, option: PlayerInput) => game.awards.findIndex((award: any) => award.name === textOf(option));

/** What cards of the hand or the standard projects cost, with an x for those that can't be chosen. */
function pricesOf(player: any, input: SelectProjectCardToPlay | SelectStandardProjectToPlay): string {
  const enabled = (at: number) => input.config?.enabled?.[at] !== false;
  if (input instanceof SelectStandardProjectToPlay) {
    return `project=${input.cards.map((card, i) => enabled(i) ? card.getAdjustedCost(player) : 'x').join(',')}`;
  }
  const costs = input.cards.map((card, at) => ({at: idOf(card), text: `${idOf(card)}:${enabled(at) ? player.getCardCost(card) : 'x'}`}));
  return `play=${costs.sort((a, b) => a.at - b.at).map((one) => one.text).join(',')}`;
}

/** Whether Stormcraft Incorporated asks how to spend heat. */
const isHeat = (input: PlayerInput) => input instanceof AndOptions && textOf(input) === 'Select how to spend ${0} heat';

/** The parts of an option that is about a resource and an amount of it, or about a resource and a card. */
function resourceAnd(input: PlayerInput): {resource: SelectResource, other: PlayerInput} | undefined {
  if (!(input instanceof AndOptions)) {
    return undefined;
  }
  const resource = input.options.find((option) => option instanceof SelectResource) as SelectResource;
  return {resource, other: input.options.find((option) => option !== resource)!};
}

/** What can be chosen with an option. The Rust side has an option for each resource. */
function choicesOf(game: any, player: any, option: PlayerInput): Array<string> {
  const both = resourceAnd(option);
  if (both !== undefined) {
    return both.resource.include.map(() => questionOf(game, player, both.other, true));
  }
  if (option instanceof SelectParty) {
    return option.parties.map(() => 'o');
  }
  return option instanceof SelectResource ? option.include.map(() => 'o') : [option instanceof SelectOption ? 'o' : questionOf(game, player, option, true)];
}

/** The questions of Banned Delegate, one for each party. */
function aboutDelegates(input: PlayerInput): Array<SelectDelegate> | undefined {
  const all = input instanceof OrOptions ? input.options : [input];
  return all[0] instanceof SelectDelegate ? all as Array<SelectDelegate> : undefined;
}
const partyOf = (input: any): number => PARTIES.indexOf(input.title.data[0].value);

/** A question in the words that src/replay.rs uses too. */
function questionOf(game: any, player: any, input: PlayerInput, inside = false): string {
  if (game.inTurmoil && !inside) {
    return 'event ' + questionOf(game, player, input, true);
  }
  if (input instanceof GainResources) {
    return `resources ${input.count}`;
  }
  const delegates = aboutDelegates(input);
  if (delegates !== undefined) {
    const sides = (one: any) => one.players.map((player: any) => player === 'NEUTRAL' ? 'n' : game.players.indexOf(player)).sort();
    return `delegates ${delegates.flatMap((one) => sides(one).map((side: any) => `${partyOf(one)}:${side}`)).join(',')}`;
  }
  if (input instanceof SelectInitialCards) {
    const {corp, project, prelude} = input.inputs as any as {[key: string]: SelectCard<any>};
    return ['start', ...[corp, project, prelude].filter((one) => one !== undefined).map((one) => sorted(one.cards.map(idOf)))].join(' ');
  }
  if (isMenu(input)) {
    const {options} = input as OrOptions;
    const kinds = options.map((option) => kindOf(game, option));
    if (kinds.join() !== ORDER.filter((kind) => kinds.includes(kind)).join()) {
      throw new Error('unknown order of the menu: ' + kinds.join());
    }
    return 'menu ' + options.map((option, i) => {
      const kind = kinds[i];
      switch (kind) {
      case 'claim':
      case 'tournament':
        return `claim=${(option as OrOptions).options.map((one) => milestoneAt(game, one)).join(',')}`;
      case 'award':
        return `award=${(option as OrOptions).options.map((one) => awardAt(game, one)).join(',')}`;
      case 'greenery':
        return `greenery=${mask((option as SelectSpace).spaces)}`;
      case 'action':
        return `action=${sorted((option as SelectCard<any>).cards.map(idOf))}`;
      case 'trade': {
        const [fees, tiles] = (option as AndOptions).options;
        const costs = (fees as OrOptions).options.map((fee) => feeOf(fee) === 0 ? 'floater:1' : `${['energy', 'titanium', 'money'][feeOf(fee) - 1]}:${(fee.title as any).data[0].value}`);
        return `trade=${costs.join(',')},tiles:${tileSet(tiles)}`;
      }
      case 'play':
      case 'project':
        return pricesOf(player, option as SelectProjectCardToPlay | SelectStandardProjectToPlay);
      case 'sell':
        return `sell=${(option as SelectCard<any>).cards.length}`;
      default:
        return kind;
      }
    }).join(' ');
  }
  if (input instanceof OrOptions && textOf(input.options[0]).startsWith('Take first action of')) {
    const pending = player.pendingInitialActions;
    return `first ${pending.map(idOf).join(',')}${input.options.length > pending.length ? ' pass' : ''}`;
  }
  if (input instanceof OrOptions && textOf(input) === 'Place any final greenery from plants') {
    return `last ${mask((input.options[0] as SelectSpace).spaces)}`;
  }
  if (input instanceof OrOptions) {
    // World Government Advisor asks the same, but then an effect is under way
    const isGovernment = game.phase === 'solar' && game.deferredActions.length === 0 && textOf(input) === 'Select action for World Government Terraforming';
    return `${isGovernment ? 'government ' : ''}or(${input.options.flatMap((option) => choicesOf(game, player, option)).join('|')})`;
  }
  if (isHeat(input)) {
    return `heat ${[(input.title as any).data[0].value, ...((input as AndOptions).options as ReadonlyArray<any>).map(({max}) => max)].join(',')}`;
  }
  // An action with one thing to do can ask for it all the same: Factorum. The Rust side words it as options with one entry.
  if (input instanceof SelectOption || input instanceof SelectResource || input instanceof SelectParty || input instanceof AndOptions) {
    return `or(${choicesOf(game, player, input).join('|')})`;
  }
  if (input instanceof SelectProjectCardToPlay || input instanceof SelectStandardProjectToPlay) {
    return pricesOf(player, input);
  }
  if (input instanceof SelectCard) {
    const {cards, config} = input;
    const enabled = cards.filter((_, i) => config.enabled?.[i] !== false);
    const {preludeCardsInHand} = player;
    const isNextPrelude = game.phase === 'preludes' && textOf(input) === 'Select prelude card to play' && cards.map(idOf).join() === preludeCardsInHand.map(idOf).join();
    const kind = input.optional ? 'again' : isNextPrelude ? 'prelude' : !inside && /draft/.test(game.phase) ? 'draft' : !inside && game.phase === 'research' && game.generation > 1 ? 'buy' : 'cards';
    // Public Plans counts itself, though it has left the hand by then
    const max = Math.max(config.min, Math.min(config.max, enabled.length));
    return `${kind}[${config.min},${max}]${sorted(enabled.map(idOf))}`;
  }
  if (input instanceof SelectSpace) {
    return `space ${mask(input.spaces)}`;
  }
  if (input instanceof SelectColony) {
    return `colony ${tileSet(input)}`;
  }
  if (input instanceof SelectAmount) {
    return `amount[${input.min},${input.max}]`;
  }
  if (input instanceof SelectPlayer) {
    return `player ${input.players.map((one) => game.players.indexOf(one)).sort().join(',')}`;
  }
  if (input instanceof SelectResources) {
    return `resources ${input.count}`;
  }
  if (input instanceof SelectPayment) {
    return `pay ${input.amount},${flag(input.paymentOptions.steel)},${flag(input.paymentOptions.titanium)}`;
  }
  return bad(input);
}

/** Which of the choices of an option was taken, and the card, space, player or number for it. */
function choiceOf(game: any, option: PlayerInput, response: any): [number, number] {
  const both = resourceAnd(option);
  if (both !== undefined) {
    const {options} = option as AndOptions;
    const [resource, other] = [both.resource, both.other].map((one) => response.responses[options.indexOf(one)]);
    return [both.resource.include.indexOf(resource.resource), choiceOf(game, both.other, other)[1]];
  }
  if (option instanceof SelectParty) {
    return [option.parties.indexOf(response.partyName), 0];
  }
  switch (response.type) {
  case 'card': return [0, id(response.cards[0])];
  case 'space': return [0, spaceAt({id: response.spaceId})];
  case 'player': return [0, game.players.findIndex((p: any) => p.color === response.player)];
  case 'amount': return [0, response.amount];
  default: return [0, 0];
  }
}

/** An answer in the words that src/replay.rs reads. */
function answerOf(game: any, player: any, input: PlayerInput, response: any): string {
  if (input instanceof SelectInitialCards) {
    const [corporation, ...others] = response.responses;
    return `start ${id(corporation.cards[0])} ${others.flatMap((one: any) => one.cards.map(id)).join(',')}`;
  }
  const delegates = aboutDelegates(input);
  if (delegates !== undefined) {
    const [one, inner] = response.type === 'or' ? [delegates[response.index], response.response] : [delegates[0], response];
    return `remove ${partyOf(one)} ${inner.player === 'NEUTRAL' ? 'n' : game.players.findIndex((p: any) => p.color === inner.player)}`;
  }
  if (isMenu(input)) {
    const option = (input as OrOptions).options[response.index];
    const inner = response.response;
    const kind = kindOf(game, option);
    switch (kind) {
    case 'claim':
    case 'tournament': return `claim ${milestoneAt(game, (option as OrOptions).options[inner.index])}`;
    case 'award': return `award ${awardAt(game, (option as OrOptions).options[inner.index])}`;
    case 'greenery': return `greenery ${spaceAt({id: inner.spaceId})}`;
    case 'action': return `action ${id(inner.cards[0])}`;
    case 'play': return ['play', id(inner.card), ...BotWords.paid(inner.payment)].join(' ');
    case 'project': return ['project', (option as SelectStandardProjectToPlay).cards.findIndex((card) => card.name === inner.card), ...BotWords.paid(inner.payment)].join(' ');
    case 'trade': {
      const [fee, tile] = inner.responses;
      return `trade ${feeOf(((option as AndOptions).options[0] as OrOptions).options[fee.index])} ${COLONIES.indexOf(tile.colonyName)}`;
    }
    case 'delegate': return `delegate ${PARTIES.indexOf(inner.partyName)}`;
    case 'sell': return `sell ${inner.cards.map(id).join(',')}`;
    default: return kind;
    }
  }
  if (input instanceof OrOptions && textOf(input.options[0]).startsWith('Take first action of')) {
    return textOf(input.options[response.index]).startsWith('Take first') ? `first ${response.index}` : 'pass';
  }
  if (input instanceof OrOptions && textOf(input) === 'Place any final greenery from plants') {
    return response.index === 0 ? `space ${spaceAt({id: response.response.spaceId})}` : 'nogreenery';
  }
  if (input instanceof OrOptions) {
    const before = input.options.slice(0, response.index).flatMap((option) => choicesOf(game, player, option)).length;
    const inner = response.response;
    if (inner.type === 'payment') {
      return ['payoption', before, ...BotWords.paid(inner.payment)].join(' ');
    }
    const [which, detail] = choiceOf(game, input.options[response.index], inner);
    return `option ${before + which} ${detail}`;
  }
  if (input instanceof GainResources) {
    return `units ${response.responses.map((one: any) => one.amount).join(' ')}`;
  }
  if (input instanceof AndOptions && !isHeat(input) || input instanceof SelectParty) {
    return `option ${choiceOf(game, input, response).join(' ')}`;
  }
  switch (response.type) {
  case 'card': return `cards ${response.cards.map(id).join(',')}`;
  case 'space': return `space ${spaceAt({id: response.spaceId})}`;
  case 'colony': return `colony ${COLONIES.indexOf(response.colonyName)}`;
  case 'amount': return `amount ${response.amount}`;
  case 'player': return `player ${game.players.findIndex((p: any) => p.color === response.player)}`;
  case 'payment': return ['pay', ...BotWords.paid(response.payment)].join(' ');
  case 'and': return `heats ${response.responses.map((one: any) => one.amount).join(' ')}`;
  case 'resources': return `units ${RESOURCES.map((unit) => response.units[unit]).join(' ')}`;
  case 'option': return 'option 0 0';
  case 'projectCard': {
    const card = input instanceof SelectProjectCardToPlay ? ['play', id(response.card)] : ['project', (input as SelectStandardProjectToPlay).cards.findIndex((one) => one.name === response.card)];
    return [...card, ...BotWords.paid(response.payment)].join(' ');
  }
  case 'resource': return `option ${(input as SelectResource).include.indexOf(response.resource)} 0`;
  }
  return bad(input);
}

/** What is wrong with the words that the analysis of moves has for what a person answered. They have to give the same response again. */
function whyNotWorded(site: BotWords, player: any, input: PlayerInput, response: InputResponse): string | undefined {
  try {
    const words = site.answer(player, input, response);
    const again = site.response(player, input, words);
    inOrder(input, again);
    return JSON.stringify(plain(again)) === JSON.stringify(plain(response)) ? undefined : `the words ${words} give ${JSON.stringify(again)}`;
  } catch (error) {
    return String(error);
  }
}

/** Selected cards in the order of the question: the Rust side answers with sets. */
function inOrder(input: PlayerInput, response: any): void {
  if (input instanceof SelectInitialCards || input instanceof AndOptions) {
    input.options.forEach((option, i) => inOrder(option, response.responses[i]));
  } else if (input instanceof OrOptions) {
    inOrder(input.options[response.index], response.response);
  } else if (input instanceof SelectCard) {
    const order = input.cards.map((card) => card.name as string);
    response.cards = [...response.cards].sort((a: string, b: string) => order.indexOf(a) - order.indexOf(b));
  }
}

const EMPTY_PAYMENT = Payment.of({});

class Dice {
  private readonly random: SeededRandom;
  constructor(seed: number) {
    this.random = new SeededRandom(seed);
  }
  chance(part: number) {
    return this.random.next() < part;
  }
  below(count: number) {
    return Math.floor(this.random.next() * count);
  }
  one<T>(items: ReadonlyArray<T>): T {
    return items[this.below(items.length)];
  }
  some<T>(items: ReadonlyArray<T>, count: number): Array<T> {
    const left = [...items];
    const taken = [];
    for (let i = 0; i < count && left.length > 0; i++) {
      taken.push(left.splice(this.below(left.length), 1)[0]);
    }
    return taken;
  }
  weighted<T>(items: ReadonlyArray<T>, weight: (item: T) => number): T {
    let at = this.random.next() * items.reduce((sum, item) => sum + weight(item), 0);
    return items.find((item) => (at -= weight(item)) < 0) ?? items[items.length - 1];
  }
}

/**
 * Whether the card asks for a colony on Luna although there are 3 of them.
 *
 * That happens with Poseidon at -4 M€ production. The game has no bonus for a fourth colony, and the player's production is no number any more.
 */
function buildsFourth(player: any, card: any): boolean {
  return ['Minority Refuge', 'Pioneer Settlement'].includes(card.name) && player.production.megacredits <= -4 &&
    player.game.colonies.some((tile: any) => tile.name === ColonyName.LUNA && tile.isFull());
}

/** Answers at random, and now and then with something that isn't allowed. */
class RandomPlayer {
  private readonly weights: Record<Kind, number>;
  private readonly party: PartyName;
  constructor(private readonly dice: Dice, private readonly player: any, private readonly wrong: number) {
    const often = {claim: 6, greenery: 5, heat: 3, action: 6, play: 9, end: 0.4, award: 0.8, project: 1.5, tournament: 0.3, pass: 0.35, sell: 0.25, ...settings.colonies ? {trade: 5} : {}};
    this.party = settings.turmoil === undefined ? PartyName.MARS : dice.one(PARTIES as Array<PartyName>);
    // Everybody likes something else
    const weights = Object.fromEntries(Object.entries(often).map(([kind, weight]) => [kind, weight * dice.one([0.3, 1, 1, 1, 3])]));
    this.weights = {...weights, policy: 3, delegate: 3} as Record<Kind, number>; // Without a random number, so that games without Turmoil stay the same
  }

  private pay(cost: number, can: Partial<Record<SpendableResource, boolean>>, reservedHeat = 0): Payment {
    const {dice, player} = this;
    const payment = {...EMPTY_PAYMENT};
    const kinds = [{unit: 'megacredits', value: 1, most: player.megaCredits}];
    if (can.steel) {
      kinds.push({unit: 'steel', value: player.getSteelValue(), most: player.steel});
    }
    if (can.titanium) {
      kinds.push({unit: 'titanium', value: player.getTitaniumValue(), most: player.titanium});
    }
    if (player.canUseHeatAsMegaCredits) {
      // Not below zero: Local Heat Trapping keeps 5 back, and a payment can't say -3
      kinds.push({unit: 'heat', value: 1, most: Math.max(0, player.availableHeat() - reservedHeat)});
    }
    if (can.plants) {
      kinds.push({unit: 'plants', value: 3, most: Math.max(0, player.plants)});
    }
    for (const {unit, value} of [
      {unit: 'graphene', value: 4}, {unit: 'kuiperAsteroids', value: 1}, {unit: 'microbes', value: 2}, {unit: 'spireScience', value: 2},
      {unit: 'floaters', value: 3},
    ] as const) {
      if (can[unit]) {
        kinds.push({unit, value, most: player.getSpendable(unit)});
      }
    }
    let left = cost;
    // First some of everything, then as much as it takes
    for (const all of [false, true]) {
      for (const {unit, value, most} of dice.some(kinds, kinds.length)) {
        const already = payment[unit as 'steel'];
        const need = Math.min(most - already, Math.max(0, Math.ceil(left / value)));
        const amount = all ? need : dice.below(need + 1);
        payment[unit as 'steel'] += amount;
        left -= amount * value;
      }
    }
    const {promo, venus} = player.game.gameOptions.expansions;
    if (dice.chance(0.03)) {
      const usual = [{unit: 'megacredits'}, {unit: 'steel'}, {unit: 'titanium'}, {unit: 'plants'}, {unit: 'heat'}];
      const {unit} = dice.one([...usual, ...promo ? [{unit: 'graphene'}, {unit: 'kuiperAsteroids'}] : [], ...venus ? [{unit: 'floaters'}] : []]);
      payment[unit as 'steel'] += 1 + dice.below(2); // Too much, or what isn't worth anything here. Perhaps more than there is.
    }
    if (dice.chance(this.wrong)) {
      const unit = dice.one(['megacredits', 'steel', 'titanium', 'heat'] as const);
      payment[unit] = Math.max(0, payment[unit] - 1);
    }
    return payment;
  }

  answer(input: PlayerInput): any {
    const {dice, player, wrong} = this;
    if (input instanceof SelectInitialCards) {
      const {corp, project, prelude} = input.inputs as any as {[key: string]: SelectCard<any>};
      const corporation = dice.one(corp.cards);
      const most = dice.chance(0.1) ? 10 : Math.min(10, Math.floor(corporation.startingMegaCredits / 3));
      const cards = (from: ReadonlyArray<any>) => ({type: 'card', cards: from.map((card) => card.name)});
      const projects = dice.some(project.cards, dice.below(most + 1));
      const preludes = prelude === undefined ? [] : [dice.some(this.favourites(prelude.cards), dice.chance(wrong) ? dice.one([1, 3]) : 2)];
      return {type: 'initialCards', responses: [cards([corporation]), ...preludes.map(cards), cards(projects)]};
    }
    if (input instanceof OrOptions) {
      const option = isMenu(input) ? dice.weighted(input.options, (option) => this.weightOf(option)) : dice.one(input.options);
      return {type: 'or', index: input.options.indexOf(option), response: this.answer(option)};
    }
    if (input instanceof SelectOption) {
      return {type: 'option'};
    }
    if (isHeat(input) && !dice.chance(wrong)) {
      // Two amounts by themselves would hardly ever be right together
      const [heat, floaters] = (input as AndOptions).options as ReadonlyArray<any>;
      const amount = (input.title as any).data[0].value;
      const ways = [];
      for (let count = 0; count <= floaters.max; count++) {
        if (amount - 2 * count <= heat.max) {
          ways.push([Math.max(0, amount - 2 * count), count]);
        }
      }
      return {type: 'and', responses: dice.one(ways).map((amount) => ({type: 'amount', amount}))};
    }
    if (input instanceof SelectColony) {
      // Third colonies and bonuses for several players would be rare
      const crowded = input.colonies.filter((tile) => tile.colonies.length > 1);
      const tile = dice.one(crowded.length > 0 && dice.chance(0.6) ? crowded : input.colonies);
      return {type: 'colony', colonyName: dice.chance(wrong) ? dice.one(COLONIES) : tile.name};
    }
    if (input instanceof SelectStandardProjectToPlay || input instanceof SelectProjectCardToPlay) {
      const enabled = (input.cards as ReadonlyArray<any>).filter((card, i) => input.config?.enabled?.[i] !== false && !buildsFourth(player, card));
      const card = dice.one(enabled.length === 0 || dice.chance(wrong) ? input.cards as ReadonlyArray<any> : enabled);
      const project = input instanceof SelectStandardProjectToPlay;
      const cost = project ? card.getAdjustedCost(player) : player.getCardCost(card);
      const can = project ? {kuiperAsteroids: ['Aquifer', 'Asteroid:SP'].includes(card.name), spireScience: true} : player.paymentOptionsForCard(card);
      const payment = this.pay(cost, can, card.reserveUnits.heat);
      // Plants wasted in this payment are the only way for Moss to leave them below zero
      if ((card.name === CardName.MOSS || card.name === CardName.NITROPHILIC_MOSS) && dice.chance(0.3)) {
        payment.plants = Math.max(0, player.plants);
      }
      return {type: 'projectCard', card: card.name, payment};
    }
    if (input instanceof SelectCard) {
      const enabled = input.cards.filter((_, i) => input.config.enabled?.[i] !== false);
      let {min, max} = input.config;
      if (textOf(input) === 'Sell patents') {
        max = Math.min(max, 1 + dice.below(4));
      }
      max = Math.min(max, enabled.length);
      let count = min + dice.below(Math.max(0, max - min) + 1);
      if (max > 1 && dice.chance(wrong / 2)) {
        count = Math.max(0, count + dice.one([-1, 1]));
      }
      return {type: 'card', cards: dice.some(dice.chance(wrong / 4) ? input.cards : enabled, count).map((card) => card.name)};
    }
    if (input instanceof GainResources) {
      const amounts = input.options.map(() => 0);
      for (let left = dice.chance(wrong) ? input.count + 1 : input.count; left > 0; left--) {
        amounts[dice.below(amounts.length)]++;
      }
      return {type: 'and', responses: amounts.map((amount) => ({type: 'amount', amount}))};
    }
    if (input instanceof AndOptions) {
      return {type: 'and', responses: input.options.map((option) => this.answer(option))};
    }
    if (input instanceof SelectDelegate) {
      const delegate = dice.one(input.players as Array<any>);
      return {type: 'delegate', player: delegate === 'NEUTRAL' ? delegate : delegate.color};
    }
    if (input instanceof SelectParty) {
      // Everybody has a party that they like best, so that there are leaders with several delegates
      return {type: 'party', partyName: dice.chance(0.5) && input.parties.includes(this.party) ? this.party : dice.one(input.parties)};
    }
    if (input instanceof SelectResource) {
      return {type: 'resource', resource: dice.one(input.include)};
    }
    if (input instanceof SelectSpace) {
      // The words have no name for the cities of some promo cards outside of Mars
      const known = (player.game.board.spaces as ReadonlyArray<any>).filter((space) => !Number.isNaN(spaceAt(space)));
      const space = dice.chance(wrong / 2) ? dice.one(known) : dice.one(input.spaces);
      return {type: 'space', spaceId: space.id};
    }
    if (input instanceof SelectAmount) {
      const amount = dice.chance(0.3) ? dice.one([input.min, input.max]) : input.min + dice.below(input.max - input.min + 1);
      return {type: 'amount', amount: dice.chance(wrong) ? input.max + 1 : amount};
    }
    if (input instanceof SelectPlayer) {
      return {type: 'player', player: dice.one(dice.chance(wrong) ? player.game.players as ReadonlyArray<any> : input.players).color};
    }
    if (input instanceof SelectResources) {
      const units = {megacredits: 0, steel: 0, titanium: 0, plants: 0, energy: 0, heat: 0};
      for (let i = dice.chance(wrong) ? 1 : 0; i < input.count; i++) {
        units[dice.one(RESOURCES)]++;
      }
      return {type: 'resources', units};
    }
    if (input instanceof SelectPayment) {
      return {type: 'payment', payment: this.pay(input.amount, input.paymentOptions)};
    }
    return bad(input);
  }

  /** The preludes among these that `only` names, if there are enough. */
  private favourites(cards: ReadonlyArray<any>): ReadonlyArray<any> {
    const found = cards.filter((card) => wanted.includes(card.name));
    return found.length < 2 ? cards : found;
  }

  private weightOf(option: PlayerInput): number {
    const kind = kindOf(this.player.game, option);
    if (kind === 'project' && !(option as SelectStandardProjectToPlay).config!.enabled!.includes(true)) {
      return this.wrong / 10;
    }
    return this.weights[kind];
  }
}

/** Changes from outside, so that rare things happen. Each is also a line for the Rust side. */
class Tweaker {
  /** `projects`: the numbers of the project cards of this game. */
  constructor(private readonly dice: Dice, private readonly game: any, private readonly projects: ReadonlyArray<number>) {}

  private stock(p: number, unit: number, amount: number) {
    this.game.players[p].stock[RESOURCES[unit]] = amount;
    write(`t stock ${p} ${unit} ${amount}`);
  }
  private production(p: number, unit: number, amount: number) {
    this.game.players[p].production[RESOURCES[unit]] = amount;
    write(`t production ${p} ${unit} ${amount}`);
  }
  private hand(p: number, card: number): boolean {
    const {drawPile} = this.game.projectDeck;
    const at = drawPile.findIndex((one: any) => idOf(one) === card);
    if (at === -1) {
      return false;
    }
    this.game.players[p].cardsInHand.push(...drawPile.splice(at, 1));
    write(`t hand ${p} ${card}`);
    return true;
  }
  /** About this price, more often too little than too much. */
  private nearly(price: number): number {
    return Math.max(0, price + 2 - this.dice.below(8));
  }
  /** Another prelude to play before anything else. */
  private prelude(p: number, card: number) {
    const {drawPile} = this.game.preludeDeck;
    const at = drawPile.findIndex((one: any) => idOf(one) === card);
    if (at !== -1) {
      this.game.players[p].preludeCardsInHand.push(...drawPile.splice(at, 1));
      write(`t prelude ${p} ${card}`);
    }
  }

  /** Tells the levels after a change. In a game with Venus that one is changed now too. */
  private levels() {
    const {dice, game} = this;
    if (game.gameOptions.expansions.venus) {
      game.venusScaleLevel = Math.max(game.venusScaleLevel, dice.one([0, 4, 6, 10, 14, 20, 26, 28, 30]));
    }
    write(['t levels', game.temperature, game.oxygenLevel, ...game.gameOptions.expansions.venus ? [game.venusScaleLevel] : []].join(' '));
  }

  private place(tile: TileType, p: number) {
    const {game, dice} = this;
    const {board} = game;
    const player = game.players[p];
    const spaces = tile === TileType.OCEAN ? board.getAvailableSpacesForOcean(player) : board.getAvailableSpacesForType(player, tile === TileType.CITY ? 'city' : 'greenery');
    if (spaces.length === 0 || tile === TileType.OCEAN && !game.canAddOcean()) {
      return;
    }
    const space = dice.one(spaces as ReadonlyArray<any>);
    space.tile = {tileType: tile};
    space.player = tile === TileType.OCEAN ? undefined : player;
    write(`t tile ${p} ${tile} ${spaceAt(space)}`);
  }

  /** Something that milestones and awards count. */
  private helpTowardsGoals(p: number) {
    const {dice, game} = this;
    const player = game.players[p];
    switch (dice.below(7)) {
    case 0:
      return dice.some([0, 1, 2, 3, 4, 5], 3).forEach((unit) => this.production(p, unit, 1 + dice.below(unit === 0 ? 14 : 7)));
    case 1:
      player.globalParameterSteps.temperature = dice.below(8);
      player.globalParameterSteps.oceans = dice.below(6);
      return write(`t steps ${p} ${PARAMETERS.map((parameter) => player.globalParameterSteps[parameter]).join(' ')}`);
    case 2:
      return dice.some([TileType.NUCLEAR_ZONE, TileType.LAVA_FLOWS, TileType.NATURAL_PRESERVE], 1 + dice.below(3)).forEach((tile) => this.place(tile, p));
    case 3:
      return dice.some([TileType.GREENERY, TileType.GREENERY, TileType.CITY, TileType.OCEAN], 3).forEach((tile) => this.place(tile, p));
    case 4:
      for (const card of player.playedCards.asArray().filter((card: any) => card.resourceType !== undefined)) {
        this.store(p, card, 1 + dice.below(4));
      }
      return;
    case 5:
      return [0, 1, 2, 3, 4, 5].forEach((unit) => this.stock(p, unit, unit === 0 ? 8 + dice.below(16) : 1 + dice.below(4)));
    default: {
      // Cards of one kind
      const kind = dice.one<(card: any) => boolean>([
        (card) => card.cost >= 20, (card) => card.cost <= 10, (card) => card.tags.length === 0, (card) => card.requirements.length > 0, (card) => card.type === 'event',
        (card) => card.metadata.victoryPoints !== undefined, (card) => card.resourceType !== undefined, ...TAGS.map((tag) => (card: any) => card.tags.includes(tag))]);
      const cards = dice.some((game.projectDeck.drawPile as ReadonlyArray<any>).filter(kind), 4);
      cards.forEach((card) => this.hand(p, idOf(card)));
      return this.stock(p, 0, 30 + dice.below(80));
    }
    }
  }

  /** Puts a card from the deck in front of a player, as if it had been played long ago. */
  private table(p: number, card: any) {
    const {drawPile} = this.game.projectDeck;
    drawPile.splice(drawPile.indexOf(card), 1);
    const player = this.game.players[p];
    player.playedCards.push(card);
    // It knows the tags that were there before
    const aridor = player.playedCards.get(CardName.ARIDOR);
    aridor?.tagsForCard(card).forEach((tag: any) => aridor.allTags.add(tag));
    write(`t table ${p} ${idOf(card)}`);
  }

  /** Colonies of several players on a tile that gives resources for cards, and for each of them cards to choose from. */
  private helpOwners(tile: any, store: string) {
    const {dice, game} = this;
    tile.isActive = true;
    write(`t wake ${COLONIES.indexOf(tile.name)}`);
    while (tile.colonies.length < 3) {
      this.colony(tile, dice.below(game.players.length));
    }
    for (const player of game.players) {
      const has = player.playedCards.asArray().filter((card: any) => card.resourceType === store).length;
      if (tile.colonies.includes(player.id) && has < 2) {
        const cards = game.projectDeck.drawPile.filter((card: any) => card.resourceType === store);
        dice.some(cards as Array<any>, 2 - has).forEach((card) => this.table(game.players.indexOf(player), card));
      }
    }
  }

  private colony(tile: any, owner: number) {
    tile.colonies.push(this.game.players[owner].id);
    tile.trackPosition = Math.max(tile.trackPosition, tile.colonies.length);
    write(`t colony ${owner} ${COLONIES.indexOf(tile.name)}`);
  }

  /** What cards give for trading: more fleets and a higher marker, but no discount, as 3 would be more than there can be. Sometimes also colonies of others. */
  private helpTrading(p: number) {
    const {dice, game} = this;
    const {colonies} = game.players[p];
    this.stock(p, 4, 3 + dice.below(5));
    colonies.setFleetSize(1 + dice.below(4));
    colonies.tradeOffset = dice.below(3);
    write(`t trading ${p} ${colonies.getFleetSize()} ${colonies.tradeOffset} ${colonies.tradeDiscount}`);
    const feeding = (game.colonies as ReadonlyArray<any>).filter((tile) => tile.metadata.colony.type === ColonyBenefit.ADD_RESOURCES_TO_CARD);
    if (feeding.length > 0 && dice.chance(0.4)) {
      const tile = dice.one(feeding);
      return this.helpOwners(tile, tile.metadata.cardResource);
    }
    const tile = dice.one(game.colonies as ReadonlyArray<any>);
    while (tile.colonies.length < 3 && dice.chance(0.6)) {
      this.colony(tile, dice.below(game.players.length));
    }
  }

  /** Few steps are left of each parameter, so that the World Government comes to the bonuses of the tracks and finishes Mars. */
  private nearTheEnd(p: number) {
    const {dice, game} = this;
    game.temperature = Math.max(game.temperature, dice.one([-2, 4, 6, 8]));
    game.oxygenLevel = Math.max(game.oxygenLevel, dice.one([7, 12, 13, 14]));
    this.levels();
    for (let left = game.max.oceans - game.board.getOceanSpaces().length - dice.below(3); left > 0; left--) {
      this.place(TileType.OCEAN, p);
    }
  }

  /** Often two delegates in the party that a card asks for. */
  private party(p: number, name: CardName) {
    const party = newCard(name)?.requirements.find((one) => one.party !== undefined)?.party;
    const {turmoil} = this.game;
    if (party === undefined || turmoil === undefined || turmoil.delegateReserve.get(this.game.players[p]) < 2 || this.dice.chance(0.3)) {
      return;
    }
    for (let i = 0; i < 2; i++) {
      turmoil.sendDelegateToParty(this.game.players[p], party, this.game);
      write(`t delegate ${p} ${PARTIES.indexOf(party)}`);
    }
  }

  /** Resources on a card, with what the game remembers about them. */
  store(p: number, card: any, count: number) {
    card.resourceCount = count;
    if (card.name === CardName.VERMIN) {
      this.game.verminInEffect = count >= 10;
    }
    write(`t on ${p} ${idOf(card)} ${count}`);
  }

  /** Preludes of `only` that are still in the deck and have to come up. */
  pairs(): Array<number> {
    const drawPile: ReadonlyArray<any> = settings.pairs && this.game.gameOptions.expansions.prelude ? this.game.preludeDeck.drawPile : [];
    return drawPile.filter((card) => wanted.includes(card.name)).map(idOf);
  }

  /** For the player whose turn it is and sometimes for others. */
  now(turn: number) {
    const {dice, game} = this;
    const pairs = this.pairs();
    if (pairs.length > 0) {
      const others = (game.preludeDeck.drawPile as ReadonlyArray<any>).map(idOf).filter((card) => !pairs.includes(card));
      return [dice.one(others), dice.one(pairs)].forEach((card) => this.prelude(turn, card));
    }
    if (settings.colonies && dice.chance(0.4)) {
      return this.helpTrading(dice.chance(0.8) ? turn : dice.below(game.players.length));
    }
    if ((settings.boards !== undefined || settings.goals) && dice.chance(0.6)) {
      return this.helpTowardsGoals(dice.chance(0.8) ? turn : dice.below(game.players.length));
    }
    if (game.gameOptions.solarPhaseOption && dice.chance(0.4)) {
      return this.nearTheEnd(turn);
    }
    // The last free land on Hellas is the space that costs 6 M€, on Vastitas Borealis that for 4 M€
    const isVastitas = game.gameOptions.boardName === BoardName.VASTITAS_BOREALIS;
    if (settings.edge && (isVastitas || game.gameOptions.boardName === BoardName.HELLAS) && dice.chance(0.5)) {
      const name = dice.one(wanted);
      if (this.hand(turn, id(name))) {
        const spot = (game.board.spaces as ReadonlyArray<any>).find((space) => space.spaceType === 'land' && space.bonus.includes(isVastitas ? SpaceBonus.TEMPERATURE : SpaceBonus.OCEAN));
        const besideSpot = game.board.getAdjacentSpaces(spot).map((space: any) => space.id);
        const cities = name === 'Urbanized Area' || name === 'Industrial Center';
        // Sometimes all oceans are placed and nothing is free
        const full = name === 'Artificial Lake' && dice.chance(0.5);
        const isMaxed = settings.edge === 'full';
        const set = (space: any, tile: TileType, p: number) => {
          space.tile = {tileType: tile};
          space.player = tile === TileType.OCEAN ? undefined : game.players[p];
          write(`t tile ${p} ${tile} ${spaceAt(space)}`);
        };
        for (const space of game.board.spaces as ReadonlyArray<any>) {
          if ((full || isMaxed && !isVastitas) && space.spaceType === 'ocean' && space.tile === undefined && game.canAddOcean()) {
            set(space, TileType.OCEAN, turn);
          }
          if (space.spaceType === 'land' && space.tile === undefined && space.player === undefined && (space !== spot || full)) {
            set(space, cities && besideSpot.includes(space.id) ? TileType.CITY : TileType.GREENERY, dice.below(game.players.length));
          }
        }
        const card = game.players[turn].cardsInHand.find((one: any) => idOf(one) === id(name));
        this.party(turn, name as CardName);
        // Frontier Town pays three times for the space
        this.stock(turn, 0, dice.below(game.players[turn].getCardCost(card) + (name === 'Frontier Town' ? 30 : 10)));
        this.stock(turn, 1, dice.below(12));
        this.stock(turn, 2, 0);
        this.production(turn, 4, 1 + dice.below(3));
        this.production(turn, 0, dice.below(6) - 3);
        game.temperature = Math.max(game.temperature, isVastitas ? isMaxed ? 8 : dice.one([-26, -22, -2, 6, 8]) : -6);
        this.levels();
        return;
      }
    }
    // Not before a first action, which could need some of this land
    if (settings.edge && game.gameOptions.boardName === BoardName.AMAZONIS_PLANITIA && game.players.every((one: any) => one.pendingInitialActions.length === 0) && dice.chance(0.5)) {
      const free = (game.board.spaces as ReadonlyArray<any>).filter((space) => space.spaceType === 'land' && space.tile === undefined && space.player === undefined);
      for (const space of free.filter((space) => !space.bonus.includes(SpaceBonus.STANDARD_RESOURCE))) {
        const p = dice.below(game.players.length);
        space.tile = {tileType: TileType.GREENERY};
        space.player = game.players[p];
        write(`t tile ${p} ${TileType.GREENERY} ${spaceAt(space)}`);
      }
      this.hand(turn, id(dice.one([CardName.MINING_RIGHTS, CardName.MINING_AREA])));
      this.stock(turn, 0, 40 + dice.below(40));
      return this.stock(turn, 3, 8 + dice.below(10));
    }
    const preludes = game.gameOptions.expansions.prelude ? (game.preludeDeck.drawPile as ReadonlyArray<any>).map((card) => card.name as string) : [];
    if (preludes.length > 0 && dice.chance(0.5)) {
      const favourites = preludes.filter((name) => wanted.includes(name));
      // Often two, so that one can be about the other
      dice.some(favourites.length > 0 ? favourites : preludes, 1 + dice.below(2)).forEach((name) => {
        this.prelude(turn, id(name));
        // Some preludes have a price, which the game keeps as M€ below zero
        const price = -(newCard(name as CardName) as any).startingMegaCredits;
        if (settings.short && price > 0) {
          this.stock(turn, 0, this.nearly(price));
        }
      });
    }
    const count = game.players.length;
    const any = () => dice.chance(0.7) ? turn : dice.below(count);
    for (const card of dice.some(wanted, 2)) {
      if (this.hand(turn, id(card))) {
        this.stock(turn, 0, settings.short ? this.nearly(newCard(card as CardName)?.cost ?? 0) : 60);
        this.party(turn, card as CardName);
        if (card === 'Frontier Town') {
          this.production(turn, 4, 1 + dice.below(2));
        }
      }
    }
    if (dice.chance(0.04)) {
      // Nearly the last cards
      const {drawPile, discardPile} = game.projectDeck;
      const [drawn, discarded] = [drawPile, discardPile].map((pile) => Math.max(0, pile.length - dice.below(25)));
      drawPile.splice(0, drawn);
      discardPile.splice(0, discarded);
      write(`t drop ${drawn} ${discarded}`);
    }
    const what = dice.below(10);
    if (what < 4) {
      for (let i = 0; i < 3; i++) {
        this.hand(turn, dice.one(this.projects));
      }
      this.stock(turn, 0, 20 + dice.below(80));
    } else if (what < 6) {
      for (let i = 0; i < 3; i++) {
        this.stock(any(), dice.below(6), dice.below(30));
      }
    } else if (what < 7) {
      for (let i = 0; i < 3; i++) {
        this.production(any(), dice.below(6), dice.below(8));
      }
      this.production(any(), 0, dice.below(8) - 5);
    } else if (what < 8) {
      game.temperature = Math.max(game.temperature, -30 + 2 * dice.below((game.max.temperature + 30) / 2 + 1));
      game.oxygenLevel = Math.max(game.oxygenLevel, dice.below(game.max.oxygen + 1));
      this.levels();
    } else if (what < 9) {
      for (let i = dice.below(8); i > 0; i--) {
        this.place(dice.one([TileType.OCEAN, TileType.OCEAN, TileType.CITY, TileType.GREENERY]), dice.below(count));
      }
    } else {
      const p = any();
      const cards = game.players[p].playedCards.asArray().filter((card: any) => card.resourceType !== undefined);
      for (const card of dice.some(cards as Array<any>, 3)) {
        this.store(p, card, card.name === CardName.VERMIN ? dice.below(14) : dice.below(7));
      }
    }
  }
}

/** With the fields in one order. */
function plain(value: any): any {
  return Array.isArray(value) ? value.map(plain) : typeof value !== 'object' ? value : Object.fromEntries(Object.keys(value).sort().map((key) => [key, plain(value[key])]));
}

/** Loads a copy of the game from a save made now and writes what each seat is told there. */
function reload(game: any, site: BotWords): void {
  const copy = Game.deserialize(JSON.parse(JSON.stringify(game.serialize()))) as any;
  for (const player of copy.players as ReadonlyArray<Player>) {
    const input = player.getWaitingFor();
    if (input !== undefined) {
      write('w ' + new BotTurn(site, player).ask(input).replaceAll('\n', '\t'));
    }
  }
}

/** What `f` gives when everything that `viewer` can't see is different. Afterwards the game is as before. */
function withOtherSecrets(dice: Dice, game: any, viewer: any, f: () => string): string {
  const undo: Array<() => void> = [];
  const set = (object: any, key: string, value: unknown) => {
    const old = object[key];
    undo.push(() => object[key] = old);
    object[key] = value;
  };
  const {projectDeck, rng} = game;
  const others = game.players.filter((player: any) => player !== viewer);
  // In its own turn a player has seen what went from the deck to the discard pile
  const own = ['action', 'preludes', 'solar'].includes(game.phase) && game.activePlayer === viewer;
  const piles: Array<[any, string]> = [[projectDeck, 'drawPile'], ...own ? [] : [[projectDeck, 'discardPile']] as Array<[any, string]>,
    ...others.flatMap((other: any) => ['cardsInHand', 'draftedCards', 'draftHand', 'dealtProjectCards'].map((key) => [other, key]))];
  const all = piles.flatMap(([object, key]) => object[key]);
  const mixed = dice.some(all, all.length);
  for (const [object, key] of piles) {
    set(object, key, mixed.splice(0, object[key].length));
  }
  if (own) {
    set(projectDeck, 'discardPile', [...projectDeck.discardPile]);
  }
  const secretPreludes = [...own ? [] : ['discardPile'], 'drawPile'].map((key) => [game.preludeDeck, key]);
  for (const other of others) {
    secretPreludes.push(...['dealtPreludeCards', 'preludeCardsInHand'].map((key) => [other, key]));
  }
  const mixedPreludes = secretPreludes.flatMap(([object, key]) => object[key]);
  const otherPreludes = dice.some(mixedPreludes, mixedPreludes.length);
  secretPreludes.forEach(([object, key]) => set(object, key, otherPreludes.splice(0, object[key].length)));
  if (!own && !game.gameOptions.expansions.tournament) {
    set(game.corporationDeck, 'drawPile', dice.some(game.corporationDeck.drawPile, game.corporationDeck.drawPile.length));
  }
  if (game.turmoil !== undefined) {
    const {deck} = game.turmoil.globalEventDealer;
    set(deck, 'drawPile', dice.some(deck.drawPile, deck.drawPile.length));
  }
  for (const other of others) {
    set(other, 'dealtCorporationCards', other.dealtCorporationCards.map(() => viewer.dealtCorporationCards[0]));
    if (!other.isBot && other.pickedCorporationCard !== undefined && other.playedCards.corporations().length === 0) {
      set(other, 'pickedCorporationCard', viewer.dealtCorporationCards[0]);
    }
    if (game.researchSnapshot !== undefined) {
      set(other.stock, 'megacredits', other.stock.megacredits + 1);
      set(other, 'cardsInHand', other.cardsInHand.slice(1));
      set(other, 'waitingFor', other.waitingFor === undefined ? viewer.waitingFor : undefined);
    }
  }
  for (const key of rng instanceof SeededRandom ? ['currentSeed'] : ['a', 'b', 'c', 'd']) {
    set(rng, key, dice.below(4294967296));
  }
  const text = f();
  undo.reverse().forEach((one) => one());
  return text;
}

function play(number: number) {
  const dice = new Dice(((number * 2654435761 + 12345) % 4294967296) / 4294967296);
  const count = 2 + number % 4;
  const board = BOARDS.indexOf(boards[Math.floor(number / 4) % boards.length]);
  const tournament = settings.goals ? false : settings.tournament ?? dice.chance(0.3);
  const rebalance = settings.level ?? dice.one([0, 0, 1, 2, 3]);
  const players = COLORS.slice(0, count).map((color, seat) => new Player('Player ' + seat, color, false, 0, `p-${number}-${seat}` as any));
  const withPreludes = settings.preludes !== undefined && !tournament && dice.chance(settings.preludes);
  const options: GameOptions = {
    ...DEFAULT_GAME_OPTIONS, boardName: BOARDS[board], expansions: {...DEFAULT_GAME_OPTIONS.expansions, corpera: true},
    draftVariant: dice.chance(0.7), initialDraftVariant: dice.chance(0.3),
  };
  const promo = settings.promo !== undefined ? dice.chance(settings.promo) : withPreludes && dice.chance(0.5);
  if (tournament) {
    applyTournamentPreset(options);
  }
  options.expansions.colonies = settings.colonies === true;
  options.expansions.promo = promo;
  options.boardName = BOARDS[board];
  if (withPreludes) {
    Object.assign(options.expansions, {prelude: true, prelude2: dice.chance(0.7)});
    options.startingPreludes = dice.one([4, 4, 4, 5, 6]);
    options.preludeDraftVariant = dice.chance(0.6);
  }
  options.solarPhaseOption = settings.government !== undefined && !tournament && dice.chance(settings.government);
  options.expansions.venus = settings.venus !== undefined && !tournament && dice.chance(settings.venus);
  const withTurmoil = settings.turmoil !== undefined && !tournament && dice.chance(settings.turmoil);
  options.expansions.turmoil = withTurmoil;
  if (withTurmoil && !withPreludes) {
    // Its project cards without preludes for the players
    options.expansions.prelude2 = dice.chance(0.4);
  }
  options.cardRebalance = rebalance as any;
  options.undoOption = false;
  // Cards that are new in the game. The bot does without them, and everything else should still be the same
  const deck = new GameCards(options);
  const bannedCards: Array<CardName> = [...deck.getProjectCards(), ...deck.getCorporationCards(), ...deck.getPreludeCards()].map((card) => card.name).filter((name) => !ids.has(name));
  const without = list(settings.without) as Array<CardName>;
  // The game deals nothing to the last players when there are too few preludes. Nobody plays like that
  const preludes = deck.getPreludeCards().map((card) => card.name).filter((name) => ids.has(name) && !without.includes(name)).length;
  if (!withPreludes || preludes >= count * 4) {
    bannedCards.push(...without);
    options.startingPreludes = Math.min(options.startingPreludes, Math.floor(preludes / count));
  }
  // Any number of corporations that there are enough of, with some of them banned
  const corporations = deck.getCorporationCards().map((card) => card.name);
  const printed = (names as Array<CardName>).filter((name) => corporations.includes(name) && !TOURNAMENT.includes(name));
  const chosen = list(settings.corporations);
  if (!tournament && chosen.length > 0) {
    bannedCards.push(...printed.filter((name) => !chosen.includes(name)));
  } else if (!tournament && dice.chance(0.2)) {
    bannedCards.push(...dice.some(printed, 1 + dice.below(printed.length - count)));
  } else if (!tournament && promo && dice.chance(0.6)) {
    bannedCards.push(...printed.filter((name) => !(name in PROMO_CARD_MANIFEST.corporationCards)));
  }
  options.bannedCards = bannedCards;
  const most = Math.floor(printed.filter((name) => !options.bannedCards.includes(name)).length / count);
  options.startingCorporations = dice.chance(0.5) ? Math.min(2, most) : 1 + dice.below(most);
  if (settings.goals || options.expansions.venus) {
    // Those of the maps and those that come up at random in modular games, on every map
    const all = new Set(Object.keys(goals));
    const known = <T extends string>(names: ReadonlyArray<T>, manifest: MAManifest<T, unknown>) => names.filter((name) => all.has(name) && isCompatible(name, manifest, options));
    options.randomMA = RandomMAOptionType.MANUAL;
    const always = typeof settings.goals === 'string' ? list(settings.goals) : [];
    const deal = <T extends string>(names: ReadonlyArray<T>): Array<T> => {
      const each = settings.each ?? 5;
      const first = dice.some(names.filter((name) => always.includes(name)), each);
      return [...first, ...dice.some(names.filter((name) => !first.includes(name)), each - first.length)];
    };
    options.customMA = {milestones: deal(known(milestoneNames, milestoneManifest)), awards: deal(known(awardNames, awardManifest))};
  }
  const first = dice.below(count);
  const strong = dice.chance(0.3);
  const words = [0, 1, 2, 3].map(() => dice.below(4294967296));
  const rng = strong ? StrongRandom.newInstance(words) : new SeededRandom(words[0] / 4294967296);
  const saved = Game.prototype.save;
  Game.prototype.save = () => Promise.resolve();
  const log = Game.prototype.log;
  Game.prototype.log = () => {};
  const game = Game.newInstance(`g-${number}` as any, players, players[first].id, `s-${number}` as any, options, rng) as any;
  Game.prototype.save = saved;
  Game.prototype.log = log;
  game.save = () => Promise.resolve();
  game.log = () => {};
  programs = settings.both ? ['', BotWords.BIG] : [settings.big ? BotWords.BIG : BotWords.program(game)];
  programs.forEach((program) => used.add(program));
  const {boardName, expansions, solarPhaseOption} = game.gameOptions as GameOptions;
  if (boardName !== BOARDS[board] || solarPhaseOption !== options.solarPhaseOption || expansions.prelude !== withPreludes || expansions.venus !== options.expansions.venus || expansions.colonies !== options.expansions.colonies || expansions.turmoil !== withTurmoil || expansions.promo !== promo) {
    throw new Error('wrong options');
  }
  const banned = options.bannedCards.filter((name) => ids.has(name)).map(id).join(',');
  write(`game ${number} first=${first} ${BotWords.rules(game)} rng=${(strong ? words : words.slice(0, 1)).join(',')} banned=${banned}`);
  const withBots = dice.chance(settings.bots ?? 0);
  const isBot = players.map(() => withBots && dice.chance(0.7));
  players.forEach((player, p) => player.isBot = isBot[p]);
  const wrong = dice.one([0, 0.02, 0.06]);
  const randoms = players.map((player) => new RandomPlayer(dice, player, wrong));
  const tweaker = new Tweaker(dice, game, deck.getProjectCards().map((card) => ids.get(card.name)).filter((card) => card !== undefined).sort((a, b) => a - b));
  const tweaks = settings.tweak === false || withBots && dice.chance(0.5) ? 0 : dice.one([0, 0.03, 0.1]);

  let state = stateOf(game);
  const site = new BotWords(names);
  let turns = players.map((player) => new BotTurn(site, player));
  const forgets = dice.chance(0.5);
  game.save = () => {
    if (dice.chance(0.05)) {
      reload(game, site);
    }
    // After a restart the server only knows what is saved
    if (forgets) {
      turns = players.map((player) => new BotTurn(site, player));
    }
    return Promise.resolve();
  };
  if (dice.chance(0.3)) {
    reload(game, site);
  }
  // With less than 0 M€, which a rating below 0 brings after many generations, the game takes no answer to the question what cards to buy
  const isStuck = () => players.some((player) => player.megaCredits < 0);
  const ask = () => {
    if (isStuck()) {
      return;
    }
    write('s ' + state);
    players.forEach((player, p) => {
      const input = player.getWaitingFor();
      if (input !== undefined) {
        write(`q ${p} ${questionOf(game, player, input)}`);
      }
    });
    for (const [p, player] of players.entries()) {
      const input = player.getWaitingFor();
      if (input !== undefined) {
        const text = turns[p].ask(input);
        write('v ' + text.replaceAll('\n', '\t'));
        if (dice.chance(0.2)) {
          const other = withOtherSecrets(dice, game, player, () => turns[p].ask(input));
          turns[p].ask(input); // with the real piles again
          if (other !== text) {
            write(`leak ${text} BUT ${other}`.replaceAll('\n', '\t'));
          }
        }
        if (!isBot[p] && !input.optional) {
          turns[p].remember(''); // src/replay.rs does it with the words of the bot
        }
      }
    }
  };
  ask();
  for (let answers = 0; answers < MOST_ANSWERS && game.generation <= MOST_GENERATIONS && game.phase !== 'end' && !isStuck(); answers++) {
    const again = players.filter((player) => player.getWaitingFor()?.optional);
    const asked = players.filter((player) => player.getWaitingFor() !== undefined && !player.getWaitingFor()!.optional);
    const player = again.length > 0 && dice.chance(0.1) ? dice.one(again) : dice.one(asked);
    if (player === undefined) {
      throw new Error(`game ${number}: nobody is asked`);
    }
    const p = players.indexOf(player);
    if (isMenu(player.getWaitingFor()!) && dice.chance(tweaker.pairs().length > 0 ? 0.5 : tweaks * (wanted.length > 0 ? 3 : 1))) {
      tweaker.now(p);
      (player as any).waitingFor = undefined;
      (player as any).waitingForCb = undefined;
      player.takeAction();
      state = stateOf(game);
      ask();
      continue;
    }
    const input = player.getWaitingFor()!;
    let response: InputResponse | undefined;
    if (isBot[p] && !input.optional) {
      const question = `plan work=${settings.work ?? 0}\n${turns[p].ask(input)}`;
      const [reply, other] = programs.map((program) => bot.answer(program + question, 0));
      if (other !== undefined && other !== reply) {
        write(`leak the smaller program answers ${reply}, the larger one ${other}`.replaceAll('\n', '\t'));
      }
      const [answer, memory] = reply.split('\n');
      turns[p].remember(memory);
      response = site.response(player, input, answer);
    }
    response ??= randoms[p].answer(input) as InputResponse;
    inOrder(input, response);
    const answered = answerOf(game, player, input, response);
    write(`a ${p} ${answered}`);
    if (JSON.stringify(plain(site.response(player, input, answered))) !== JSON.stringify(plain(response))) {
      write(`leak the answer ${answered} gives ${JSON.stringify(site.response(player, input, answered))}, not ${JSON.stringify(response)}`);
    }
    const why = whyNotWorded(site, player, input, response);
    if (why !== undefined) {
      write(`leak ${why}, not ${JSON.stringify(response)}`);
    }
    let refused: Error | undefined;
    try {
      player.process(response);
    } catch (error) {
      refused = error as Error;
    }
    const after = stateOf(game);
    if (refused === undefined) {
      write('yes');
      turns[p].answered(answered);
    } else if (after === state) {
      write('no');
      // The game asks the same again, so there is nothing new to compare
      continue;
    } else {
      write('broken');
      write('end');
      return;
    }
    state = after;
    ask();
  }
  write('end');
}

let bot = loadBot();
const seen = new Set<string>();
const different: Array<string> = [];
const numbers = settings.numbers ?? Array.from({length: settings.last - settings.first}, (_, i) => settings.first + i);
let questions = 0;
for (const number of numbers) {
  recording = [];
  let error: unknown;
  try {
    play(number);
  } catch (e) {
    error = e; // Following the game up to here may say better what is wrong
  }
  try {
    questions += recording.filter((line) => line.startsWith('q ')).length;
    const happened = programs.flatMap((program) => bot.follow(program + recording.join('\n')));
    if (error !== undefined) {
      throw error;
    }
    happened.forEach((what) => seen.add(what));
    if (settings.seen) {
      process.stdout.write(JSON.stringify({number, happened}) + '\n');
    }
  } catch (e) {
    const text = String(e).includes('the recording breaks off') ? error ?? e : e;
    different.push(`game ${number}: ${text}`);
    if (settings.keep !== undefined) {
      writeFileSync(settings.keep, recording.join('\n'));
    }
    bot = loadBot(); // One that has crashed is of no use
    if (different.length === 10) {
      break;
    }
  }
}
const expected = Array.from(new Set(Array.from(used).flatMap((program) => bot.follow(program))));
const never = expected.filter((what) => !seen.has(what));
process.stdout.write([
  ...different,
  `${numbers.length} games, ${questions} questions, ${different.length} games with a difference`,
  `${expected.length - never.length} of ${expected.length} things that can happen have happened, but not: ${never.join('; ')}`,
].join('\n') + '\n');
process.exit(different.length > 0 ? 1 : 0);
