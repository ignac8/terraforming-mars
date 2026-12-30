// Writes what the Rust side needs of the game's own code. With --check it only compares and says what has changed. With --json too it says that
// for ts/check.mjs: `rewritten` has the cards of which only the code of these methods has changed, `changed` everything else. `cards` and
// `rewrittenCards` are the names of the printed cards, milestones and awards that this is about.
//   src/data.rs                  cards, corporations, boards and standard projects
//   src/bot/data.rs              what the bot reads and the rules don't need
//   ts/code.json                 a number for each method of a card that is code: src/cards has the same in Rust
//   ts/goals.json                the same for milestones and awards, and how much a milestone needs: src/aims.rs has it in Rust
//   ts/turmoil.json              the same for the government, parties and global events: src/turmoil.rs and src/events.rs have them in Rust
//   ../src/server/bot/cards.json the names of the cards by their number
//   ts/played.json               the lines of the first two that are different when only what bots play is in them
// With --played it knows nothing but what bots play, see ts/played.ts. A comparison finds then what matters for the games of today.
// It stops at the first thing in the code that src/def.rs has no word for, so nothing is ever left out silently.
import './setup';
import {createHash} from 'crypto';
import {readFileSync, writeFileSync} from 'fs';
import {join} from 'path';
import {ActionCard} from '@/server/cards/ActionCard';
import {ActivePreludeCard} from '@/server/cards/prelude2/ActivePreludeCard';
import {Behavior} from '@/server/behavior/Behavior';
import {Card} from '@/server/cards/Card';
import {CorporationCard, ActiveCorporationCard} from '@/server/cards/corporation/CorporationCard';
import {PreludeCard} from '@/server/cards/prelude/PreludeCard';
import {PRELUDE_CARD_MANIFEST} from '@/server/cards/prelude/PreludeCardManifest';
import {PRELUDE2_CARD_MANIFEST} from '@/server/cards/prelude2/Prelude2CardManifest';
import {BASE_CARD_MANIFEST, CORP_ERA_CARD_MANIFEST} from '@/server/cards/StandardCardManifests';
import {ModuleManifest} from '@/server/cards/ModuleManifest';
import {COLONIES_CARD_MANIFEST} from '@/server/cards/colonies/ColoniesCardManifest';
import {PROMO_CARD_MANIFEST} from '@/server/cards/promo/PromoCardManifest';
import {TURMOIL_CARD_MANIFEST} from '@/server/cards/turmoil/TurmoilCardManifest';
import {floaterCards} from '@/server/cards/venusNext/floaterCards';
import {VENUS_CARD_MANIFEST} from '@/server/cards/venusNext/VenusCardManifest';
import {TOURNAMENT_CARD_MANIFEST} from '@/server/cards/tournament/TournamentCardManifest';
import {REBALANCED_CARDS} from '@/server/cards/rebalance/RebalancedCards';
import {PartyName} from '@/common/turmoil/PartyName';
import {ALL_PARTIES, Turmoil} from '@/server/turmoil/Turmoil';
import {GlobalEvent} from '@/server/turmoil/globalEvents/GlobalEvent';
import {PartyHooks} from '@/server/turmoil/parties/PartyHooks';
import {CardName} from '@/common/cards/CardName';
import {printedCardName} from '@/common/cards/CardRebalance';
import {GameCards} from '@/server/GameCards';
import {GameSetup} from '@/server/GameSetup';
import {DEFAULT_GAME_OPTIONS, GameOptions} from '@/server/game/GameOptions';
import {BoardName} from '@/common/boards/BoardName';
import {GlobalParameter} from '@/common/GlobalParameter';
import {SpaceType} from '@/common/boards/SpaceType';
import {SpaceBonus} from '@/common/boards/SpaceBonus';
import {SeededRandom} from '@/common/utils/Random';
import {milestoneManifest} from '@/server/milestones/Milestones';
import {awardManifest} from '@/server/awards/Awards';
import {newCard} from '@/server/createCard';
import {ICard} from '@/server/cards/ICard';
import {Space} from '@/server/boards/Space';
import {getCandidates} from '@/server/ma/MilestoneAwardSelector';
import {BotWords, MODULES as ALL_MODULES, OFF_MARS, PARAMETERS} from '@/server/bot/BotWords';
import {CARD_COST, TERRA_CIMMERIA_COLONY_COST} from '@/common/constants';
import {ColonyName} from '@/common/colonies/ColonyName';
import {ColonyBenefit} from '@/common/colonies/ColonyBenefit';
import {Resource} from '@/common/Resource';
import {CardResource} from '@/common/CardResource';
import {BASE_COLONIES_TILES} from '@/server/colonies/ColonyManifest';
import {getGlobalParameterTracks, GlobalParameterThreshold, GlobalParameterTrackBonus} from '@/server/boards/GlobalParameterTracks';
import {DEFAULT_EXPANSIONS} from '@/common/cards/GameModule';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {botsPlay} from './played';

const onlyPlayed = process.argv.includes('--played');
const MODULES = ALL_MODULES.filter((module) => !onlyPlayed || botsPlay({expansions: {...DEFAULT_EXPANSIONS, corpera: true, [module]: true}}));

const TAGS = ['building', 'space', 'science', 'power', 'earth', 'jovian', 'plant', 'microbe', 'animal', 'city', 'wild', 'event', 'venus'];
const RESOURCES = ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'];
const CARD_RESOURCES: Record<string, string> = {
  'Microbe': 'Microbe', 'Animal': 'Animal', 'Science': 'Science', 'Fighter': 'Fighter',
  'Asteroid': 'Asteroid', 'Floater': 'Floater', 'Disease': 'Disease', 'Graphene': 'Graphene', 'Hydroelectric resource': 'Hydroelectric',
  'Camp': 'Camp', 'Director': 'Director', 'Preservation': 'Preservation',
};
const PLACES: Record<string, string> = {land: 'Land', ocean: 'Ocean', greenery: 'Greenery', city: 'City', isolated: 'Isolated', volcanic: 'Volcanic', 'away-from-cities': 'AwayFromCities'};
const BOARDS = [BoardName.THARSIS, BoardName.HELLAS, BoardName.ELYSIUM, BoardName.UTOPIA_PLANITIA, BoardName.VASTITAS_BOREALIS, BoardName.TERRA_CIMMERIA, BoardName.AMAZONIS_PLANITIA]
  .filter((board) => !onlyPlayed || botsPlay({boards: [board]}));
/** Those of them that only the larger program has. They come last. */
const LARGE = BOARDS.filter((name) => !BotWords.USUAL_BOARDS.includes(name));
/** Places in `Board::bonus`. */
const BONUSES = [SpaceBonus.STEEL, SpaceBonus.TITANIUM, SpaceBonus.PLANT, SpaceBonus.HEAT, SpaceBonus.DRAW_CARD, SpaceBonus.OCEAN, SpaceBonus.TEMPERATURE, SpaceBonus.ENERGY, SpaceBonus.STANDARD_RESOURCE];

/** Something that the bot has no word for. */
class Unknown extends Error {}

function stop(what: string): never {
  throw new Unknown(what);
}

// On the standard output it is a difference for ts/check.mjs, not a fault
process.on('uncaughtExceptionMonitor', (e) => e instanceof Unknown && process.stdout.write(e.message + '\n'));

/** The cards with such things. The comparison goes on after them. */
const unknown = new Map<string, string>();

/** What `write` says about a card. In the comparison `instead`, if that has something that the bot doesn't know. */
function row(name: string, write: () => string, instead: string): string {
  try {
    return write();
  } catch (e) {
    if (!(e instanceof Unknown) || !process.argv.includes('--json')) {
      throw e;
    }
    unknown.set(name, e.message);
    return instead;
  }
}

function fail(where: string, what: unknown): never {
  stop(`${where}: no word in src/def.rs for ${JSON.stringify(what)}`);
}

/** Checks that `object` has no other keys than `known`. */
function only(where: string, object: object, known: ReadonlyArray<string>) {
  const others = Object.entries(object).filter(([key, value]) => value !== undefined && !known.includes(key));
  if (others.length > 0) {
    fail(where, Object.fromEntries(others));
  }
}

function word(where: string, table: Record<string, string>, key: string): string {
  return table[key] ?? fail(where, key);
}

function index(where: string, list: ReadonlyArray<string>, key: string): number {
  const at = list.indexOf(key);
  return at === -1 ? fail(where, key) : at;
}

/** Only the fields that differ from `NONE` of the type. */
function struct(type: string, fields: Array<[string, unknown, unknown?]>): string {
  const set = fields.filter(([, value, none]) => value !== undefined && value !== none).map(([name, value]) => `${name}: ${value}`);
  return `${type} { ${[...set, `..${type}::NONE`].join(', ')} }`;
}

function counter(where: string, c: any): string {
  only(where, c, ['tag', 'cities', 'greeneries', 'oceans', 'resourcesHere', 'nextToThis', 'all', 'others', 'eventsPlayed', 'floaters', 'colonies', 'each', 'per']);
  // No card has Mars tags in the games that are known here
  const tags = (c.tag === undefined ? [] : [c.tag].flat() as Array<string>).filter((tag) => tag !== 'mars');
  if (Array.isArray(c.tag) && tags.length < 2) {
    fail(where, c);
  }
  return struct('Counter', [
    ['tags', tags.reduce((sum, tag) => sum | 1 << index(where, TAGS, tag), 0), 0],
    ['cities', c.cities && `Some(Where::${word(where, {onmars: 'OnMars', offmars: 'OffMars', everywhere: 'Everywhere'}, c.cities.where ?? 'everywhere')})`],
    ['greeneries', c.greeneries !== undefined, false],
    ['oceans', c.oceans !== undefined, false],
    ['here', c.resourcesHere !== undefined, false],
    ['stored', c.floaters && 'Some(Store::Floater)'],
    ['events', c.eventsPlayed !== undefined, false],
    ['colonies', c.colonies !== undefined, false],
    ['next_to_this', c.nextToThis !== undefined, false],
    ['all', c.all === undefined ? undefined : `Some(${c.all})`],
    ['others', c.others === true, false],
    ['each', c.each ?? 1, 1],
    ['per', c.per ?? 1, 1],
  ]);
}

function count(where: string, c: any): string {
  return typeof c === 'number' ? `N(${c})` : `Of(&${counter(where, c)})`;
}

function counts(where: string, units: any): string | undefined {
  if (units === undefined) {
    return undefined;
  }
  only(where, units, RESOURCES);
  return `Some(units([${RESOURCES.map((unit) => count(where, units[unit] ?? 0)).join(', ')}]))`;
}

function behavior(where: string, b: Behavior & {title?: string, text?: string}): string {
  only(where, b, ['title', 'text', 'or', 'spend', 'production', 'stock', 'addResources', 'addResourcesToAnyCard', 'removeResourcesFromAnyCard', 'decreaseAnyProduction',
    'removeAnyPlants', 'tr', 'global', 'city', 'greenery', 'ocean', 'tile', 'titaniumValue', 'steelValue', 'drawCard', 'greeneryDiscount', 'colonies', 'standardResource', 'turmoil']);
  only(where, b.turmoil ?? {}, ['influenceBonus', 'sendDelegates']);
  only(where, b.turmoil?.sendDelegates ?? {}, ['count', 'manyParties']);
  const spend = b.spend as Record<string, any> | undefined;
  if (spend !== undefined) {
    only(where, spend, [...RESOURCES, 'resourcesHere', 'resourceFromAnyCard', 'cards', 'canUseSteel', 'canUseTitanium']);
    only(where, spend.resourceFromAnyCard ?? {}, ['type']);
  }
  const draw = b.drawCard;
  if (typeof draw === 'object') {
    only(where, draw, ['count', 'keep', 'pay', 'tag']);
    if (draw.tag !== undefined && (draw.keep !== undefined || draw.pay !== undefined)) {
      fail(where, draw);
    }
  }
  if (typeof b.standardResource === 'object') {
    fail(where, b.standardResource);
  }
  const add = b.addResourcesToAnyCard === undefined ? [] : [b.addResourcesToAnyCard].flat() as Array<any>;
  add.forEach((a) => only(where, a, ['count', 'type', 'tag', 'mustHaveCard', 'min', 'robotCards', 'autoSelect']));
  const remove = b.removeResourcesFromAnyCard;
  if (remove !== undefined) {
    only(where, remove, ['type', 'count', 'source']);
  }
  only(where, b.global ?? {}, ['temperature', 'oxygen', 'venus']);
  if (Object.values(b.global ?? {}).some((steps) => steps < 0)) {
    fail(where, b.global);
  }
  only(where, b.city ?? {}, ['space', 'on']);
  only(where, b.colonies ?? {}, ['buildColony', 'addTradeFleet', 'tradeOffset', 'tradeDiscount']);
  only(where, b.colonies?.buildColony ?? {}, ['allowDuplicates']);
  only(where, b.ocean ?? {}, ['count', 'on', 'firstPlayerPlaces']);
  only(where, b.tile ?? {}, ['type', 'on', 'title', 'adjacencyBonus']);
  only(where, b.or ?? {}, ['behaviors', 'autoSelect', 'title']);
  if (b.or !== undefined && (spend !== undefined || remove !== undefined || b.or.behaviors.some((sub) => sub.or !== undefined))) {
    fail(where, 'choices with a price or choices inside choices');
  }
  const place = (on: string) => `Place::${word(where, PLACES, on)}`;
  const own = (type: string) => `Store::${word(where, CARD_RESOURCES, type)}`;
  return struct('Behavior', [
    ['or', b.or && `&[${b.or.behaviors.map((sub) => behavior(where, sub)).join(', ')}]`],
    ['or_auto', b.or?.autoSelect === true, false],
    ['spend', spend && `Some(${struct('Spend', [
      ['units', `[${RESOURCES.map((unit) => spend[unit] ?? 0).join(', ')}]`, '[0, 0, 0, 0, 0, 0]'],
      ['here', spend.resourcesHere ?? 0, 0],
      ['from_any', spend.resourceFromAnyCard && `Some(${own(spend.resourceFromAnyCard.type)})`],
      ['cards', spend.cards ?? 0, 0],
      ['steel_too', spend.canUseSteel === true, false],
      ['titanium_too', spend.canUseTitanium === true, false],
    ])})`],
    ['production', counts(where, b.production)],
    ['stock', counts(where, b.stock)],
    ['add_here', b.addResources && `Some(${count(where, b.addResources)})`],
    ['add_to_any', add.length === 0 ? undefined : `&[${add.map((a) => struct('AddTo', [
      ['store', a.type && `Some(${own(a.type)})`],
      ['count', count(where, a.count)],
      ['min', a.min ?? 0, 0],
      ['must', a.mustHaveCard === true, false],
      ['robots', a.robotCards === true, false],
      ['tag', a.tag && `Some(${index(where, TAGS, a.tag)})`],
    ])).join(', ')}]`],
    ['remove_from_any', remove && `Some((${own(remove.type)}, ${count(where, remove.count ?? 1)}, Whose::${word(where, {self: 'Own', opponents: 'Others', all: 'All'}, remove.source ?? 'self')}))`],
    ['decrease_any', b.decreaseAnyProduction && `Some((${index(where, RESOURCES, b.decreaseAnyProduction.type)}, ${b.decreaseAnyProduction.count}))`],
    ['remove_plants', b.removeAnyPlants ?? 0, 0],
    ['tr', b.tr === undefined ? undefined : `Some(${count(where, b.tr)})`],
    ['temperature', b.global?.temperature ?? 0, 0],
    ['oxygen', b.global?.oxygen ?? 0, 0],
    ['venus', b.global?.venus ?? 0, 0],
    ['city', b.city && b.city.space === undefined ? `Some(${place(b.city.on ?? 'city')})` : undefined],
    ['city_at', b.city?.space === undefined ? undefined : `Some(${index(where, OFF_MARS, b.city.space)})`],
    ['greenery', b.greenery && `Some(${place(b.greenery.on ?? 'greenery')})`],
    ['oceans', b.ocean === undefined ? 0 : b.ocean.count ?? 1, 0],
    ['ocean_on', b.ocean?.on && place(b.ocean.on), 'Place::Ocean'],
    ['ocean_by_first', b.ocean?.firstPlayerPlaces === true, false],
    ['tile', b.tile && `Some((${b.tile.type}, ${place(b.tile.on)}))`],
    ['titanium_value', b.titaniumValue ?? 0, 0],
    ['steel_value', b.steelValue ?? 0, 0],
    ['draw', draw === undefined ? undefined : `Some(${struct('Draw', [
      ['count', count(where, typeof draw === 'number' ? draw : draw.count)],
      ['keep', typeof draw === 'number' ? 0 : draw.keep ?? 0, 0],
      ['pay', typeof draw === 'number' ? false : draw.pay === true, false],
      ['tag', typeof draw === 'number' || draw.tag === undefined ? undefined : `Some(${index(where, TAGS, draw.tag)})`],
    ])})`],
    ['greenery_discount', b.greeneryDiscount ?? 0, 0],
    ['colony', b.colonies?.buildColony && `Some(${b.colonies.buildColony.allowDuplicates === true})`],
    ['fleets', b.colonies?.addTradeFleet ?? 0, 0],
    ['trade_offset', b.colonies?.tradeOffset ?? 0, 0],
    ['trade_discount', b.colonies?.tradeDiscount ?? 0, 0],
    ['any_resource', b.standardResource ?? 0, 0],
    ['delegates', b.turmoil?.sendDelegates && `Some(${count(where, b.turmoil.sendDelegates.count)})`],
    ['many_parties', b.turmoil?.sendDelegates?.manyParties === true, false],
    ['influence', b.turmoil?.influenceBonus ?? 0, 0],
  ]);
}

const party = (name: PartyName) => `Party::${BotWords.oneWord(name)}`;
/** The parameters as cards name them, and in Rust. */
const PARAMETER_NAMES = {temperature: 'Temperature', oxygen: 'Oxygen', oceans: 'Oceans', venus: 'Venus'};
function requirement(where: string, r: any): string {
  only(where, r, ['tag', 'oceans', 'oxygen', 'temperature', 'greeneries', 'cities', 'production', 'venus', 'tr', 'floaters', 'count', 'max', 'all', 'text', 'nextTo',
    'resourceTypes', 'plantsRemoved', 'colonies', 'party', 'partyLeader', 'chairman']);
  const kinds: Array<[string, string]> = [...Object.entries(PARAMETER_NAMES).map(([key, name]): [string, string] => [key, `Level(Parameter::${name})`]),
    ['greeneries', 'Greeneries'], ['cities', 'Cities'], ['tr', 'Rating'], ['floaters', 'Stored(Store::Floater)'], ['resourceTypes', 'ResourceTypes'],
    ['plantsRemoved', 'PlantsRemoved'], ['colonies', 'Colonies'], ['partyLeader', 'PartyLeaders'], ['chairman', 'Chairman']];
  if (r.party !== undefined) {
    return `Requirement { kind: Needs::Party(${party(r.party)}), count: 1, max: false, all: false }`;
  }
  const kind = r.tag !== undefined ? `Tag(${index(where, TAGS, r.tag)})` : r.production !== undefined ? `Production(${index(where, RESOURCES, r.production)})` :
    kinds.find(([key]) => r[key] !== undefined)?.[1] ?? fail(where, r);
  return `Requirement { kind: Needs::${kind}, count: ${r.count ?? (typeof r.partyLeader === 'number' ? r.partyLeader : 1)}, max: ${r.max === true}, all: ${r.all === true} }`;
}

/** A number made of some code. How it is written doesn't matter. */
function numberOf(text: string): string {
  return createHash('sha1').update(text.replace(/__name\(|[\s'"`;,(){}]/g, '')).digest('hex').slice(0, 8);
}

const BORING = new Set<object>([Card.prototype, ActionCard.prototype, CorporationCard.prototype, ActiveCorporationCard.prototype, PreludeCard.prototype, ActivePreludeCard.prototype, GlobalEvent.prototype, Object.prototype]);
/** The methods that the card's own class or a class between it and `Card` defines: effects that are code. Each with a number made of its code. */
function code(card: object): Record<string, string> {
  const found: Record<string, string> = {};
  for (let level = Object.getPrototypeOf(card); !BORING.has(level); level = Object.getPrototypeOf(level)) {
    for (const [name, {value, get}] of Object.entries(Object.getOwnPropertyDescriptors(level))) {
      if (!['constructor', 'name', 'cost'].includes(name)) {
        found[name] ??= numberOf(String(value ?? get));
      }
    }
  }
  return found;
}

/** Whether the milestone Philantropist counts the card, if it isn't an event. */
function showsPoints(card: ICard): boolean {
  const points = card.metadata.victoryPoints;
  return points !== undefined && (typeof points === 'number' ? points : points.points) > 0;
}

/** What a card says that it raises. For most cards that follows from their effects. */
function raises(where: string, tr: any): string {
  only(where, tr, ['tr', 'temperature', 'oxygen', 'oceans', 'venus']);
  return `Raises { rating: ${tr.tr ?? 0}, steps: [${[tr.temperature, tr.oxygen, tr.oceans, tr.venus].map((steps) => steps ?? 0).join(', ')}] }`;
}

const coded: Record<string, Record<string, string>> = {};
function definition(name: string): string {
  const card = newCard(name as any) as any;
  const p = card.properties;
  only(name, p, ['adjacencyBonus', 'action', 'behavior', 'cardDiscount', 'type', 'cost', 'initialActionText', 'firstAction', 'globalParameterRequirementBonus', 'metadata',
    'requirements', 'compiledRequirements', 'name', 'resourceType', 'protectedResources', 'startingMegaCredits', 'cardCost', 'tags', 'tr', 'victoryPoints', 'reserveUnits', 'tilesBuilt']);
  const easier = p.globalParameterRequirementBonus;
  only(name, easier ?? {}, ['steps', 'nextCardOnly', 'parameter']);
  only(name, Object.fromEntries(Object.entries(p.reserveUnits ?? {}).filter(([, amount]) => amount !== 0)), ['heat']);
  const own = code(card);
  const isCoded = Object.keys(own).length > 0;
  if (isCoded) {
    coded[name] = own;
  }
  const vp = p.victoryPoints;
  const discounts = p.cardDiscount === undefined ? [] : [p.cardDiscount].flat();
  discounts.forEach((d: any) => only(name, d, ['tag', 'amount', 'per']));
  return struct('Def', [
    ['name', JSON.stringify(name)],
    ['cost', card.cost, 0],
    ['kind', `Kind::${word(name, {event: 'Event', active: 'Active', automated: 'Automated', corporation: 'Corporation', prelude: 'Prelude'}, card.type)}`],
    ['tags', `tags([${TAGS.map((tag) => card.tags.filter((t: string) => t === tag).length).join(', ')}])`],
    ['requirements', p.requirements.length === 0 ? undefined : `&[${p.requirements.map((r: any) => requirement(name, r)).join(', ')}]`],
    ['behavior', p.behavior && `Some(&${behavior(name, p.behavior)})`],
    ['action', p.action && `Some(&${behavior(name, p.action)})`],
    ['first', p.firstAction && `Some(&${behavior(name, p.firstAction)})`],
    ['points', vp === undefined || vp === 0 ? undefined : vp === 'special' ? 'Points::Code' : typeof vp === 'number' ? `Points::N(${vp})` : `Points::Of(&${counter(name, vp)})`],
    ['about_floaters', floaterCards.has(name as any) || p.resourceType === 'Floater', false],
    ['store', p.resourceType && `Some(Store::${word(name, CARD_RESOURCES, p.resourceType)})`],
    ['protected', p.protectedResources === true, false],
    ['raises', p.tr && `Some(${raises(name, p.tr)})`],
    ['discounts', discounts.length === 0 ? undefined : `&[${discounts.map((d: any) =>
      `Discount { tag: ${d.tag === undefined ? 'None' : `Some(${index(name, TAGS, d.tag)})`}, amount: ${d.amount}, once: ${d.per === 'card'} }`).join(', ')}]`],
    ['easier', easier && `Some(Easier { steps: ${easier.steps}, what: ${easier.parameter === undefined ? 'None' :
      `Some(Parameter::${(PARAMETER_NAMES as Record<string, string>)[easier.parameter] ?? fail(name, easier)})`}, next_only: ${easier.nextCardOnly === true} })`],
    ['reserved_heat', p.reserveUnits?.heat ?? 0, 0],
    // For a prelude it is only what the game shows
    ['start_money', card.type === 'corporation' ? p.startingMegaCredits ?? 0 : 0, 0],
    ['card_price', p.cardCost ?? CARD_COST, CARD_COST],
    ['coded', isCoded, false],
    ['shows_points', showsPoints(card), false],
  ]);
}

const EVERY_MODULE = (1 << MODULES.length) - 1;
/** The bits of games with only one of these, or 0 without it. */
const bit = (module: typeof ALL_MODULES[number]) => MODULES.includes(module) ? 1 << MODULES.indexOf(module) : 0;
const [COLONIES, VENUS, TURMOIL] = [bit('colonies'), bit('venus'), bit('turmoil')];
const options = (tournament: boolean, boardName = BoardName.THARSIS, modules = 0): GameOptions => ({
  ...DEFAULT_GAME_OPTIONS, boardName, expansions: {
    ...DEFAULT_GAME_OPTIONS.expansions, corpera: true, tournament,
    ...Object.fromEntries(MODULES.map((module, i) => [module, (modules >> i & 1) === 1])),
  },
});
const newBoard = (name: BoardName) => GameSetup.newBoard(options(false, name), new SeededRandom(0));
const spaceIds = newBoard(BoardName.THARSIS).spaces.map((space) => space.id as string);

/** Whether any of these modules has preludes. */
const hasPreludes = (modules: number) => (modules & ~(COLONIES | VENUS | TURMOIL)) !== 0;
const decks = Array.from({length: EVERY_MODULE + 1}, (_, modules) => {
  const cards = new GameCards(options(false, BoardName.THARSIS, modules));
  const inDeck = (cards: ReadonlyArray<{name: string}>) => cards.map((card) => card.name);
  // Without a module that has preludes the game shuffles those of Prelude, which nobody gets
  return {projects: inDeck(cards.getProjectCards()), preludes: hasPreludes(modules) ? inDeck(cards.getPreludeCards()) : [], corporations: inDeck(cards.getCorporationCards())};
});
/** The modules that a game needs to have this card, and those that take it out again, as bits. Nothing if no game has it. */
function modulesOf(name: string): [number, number] | undefined {
  const having = decks.flatMap((deck, modules) => Object.values(deck).flat().includes(name) ? [modules] : []);
  return having.length === 0 ? undefined :
    [having.reduce((sum, modules) => sum & modules, EVERY_MODULE), EVERY_MODULE & ~having.reduce((sum, modules) => sum | modules, 0)];
}
/** Those that wait for another expansion are left out. */
const cardsOf = (key: 'projectCards' | 'corporationCards' | 'preludeCards', manifests: ReadonlyArray<ModuleManifest>) =>
  manifests.flatMap((manifest) => Object.keys(manifest[key]).filter((name) => modulesOf(name) !== undefined));
const USUAL = [BASE_CARD_MANIFEST, CORP_ERA_CARD_MANIFEST];
/** In the order in which the game builds its decks. */
const manifests = [...USUAL, PRELUDE_CARD_MANIFEST, PRELUDE2_CARD_MANIFEST, VENUS_CARD_MANIFEST, COLONIES_CARD_MANIFEST, TURMOIL_CARD_MANIFEST, PROMO_CARD_MANIFEST];
const [projects, printed, preludes] = [cardsOf('projectCards', manifests), cardsOf('corporationCards', manifests), cardsOf('preludeCards', manifests)];
const tournament = Object.keys(TOURNAMENT_CARD_MANIFEST.corporationCards);
const usual = [...cardsOf('projectCards', USUAL), ...cardsOf('corporationCards', USUAL), ...tournament];
/** The expansions whose cards come one after the other behind all others. A card that needs several of them comes with the last one. */
const LATER = [VENUS, COLONIES, TURMOIL];
const blockOf = (name: string) => LATER.findLastIndex((module) => ((modulesOf(name) ?? [0])[0] & module) !== 0);
/** The numbers of the cards. New ones go to the end, so that no card ever gets another number: small programs have no room for the others. */
const names = [
  ...[
    ...usual, ...cardsOf('projectCards', [PROMO_CARD_MANIFEST]), ...cardsOf('corporationCards', [PROMO_CARD_MANIFEST]),
    ...cardsOf('projectCards', [PRELUDE_CARD_MANIFEST, PRELUDE2_CARD_MANIFEST]), ...cardsOf('corporationCards', [PRELUDE_CARD_MANIFEST, PRELUDE2_CARD_MANIFEST]),
    ...preludes,
  ].filter((name) => blockOf(name) === -1),
  ...LATER.flatMap((_, block) => [...projects, ...printed, ...preludes].filter((name) => blockOf(name) === block)),
];
const modulesOfNames = names.map((name) => modulesOf(name) ?? [0, 0]);
/** The numbers of cards that follow each other, in the order of the cards. */
function ranges(cards: ReadonlyArray<string>): Array<string> {
  const found: Array<[number, number]> = [];
  for (const number of cards.map((card) => names.indexOf(card))) {
    const last = found.at(-1);
    if (last?.[1] === number) {
      last[1]++;
    } else {
      found.push([number, number + 1]);
    }
  }
  return found.map(([first, end]) => `${first}..${end}`);
}

if (TERRA_CIMMERIA_COLONY_COST !== 5) {
  fail('the space with a colony', TERRA_CIMMERIA_COLONY_COST);
}

// The decks before shuffling have to be in the order of our numbers
const same = (a: ReadonlyArray<string>, b: ReadonlyArray<string>) => a.join() === b.join() || fail('decks', a.find((name, i) => b[i] !== name) ?? b.slice(a.length));
decks.forEach((deck, modules) => {
  const inGame = (all: ReadonlyArray<string>) => all.filter((name) => {
    const [needed, without] = modulesOfNames[names.indexOf(name)];
    return (needed & ~modules) === 0 && (without & modules) === 0;
  });
  const known = (all: ReadonlyArray<string>) => all.filter((name) => names.includes(name));
  same(known(deck.projects), inGame(projects));
  same(known(deck.preludes), inGame(preludes));
  same(known(deck.corporations), inGame(printed));
});
const ofTournament = new GameCards(options(true));
same(ofTournament.getProjectCards().map((card) => card.name), decks[0].projects);
same(ofTournament.getCorporationCards().map((card) => card.name), [...decks[0].corporations, ...tournament]);

/** What a space gives, but for delegates: those are only there with Turmoil and have a list of their own. */
function bonusesOf(space: Space): Array<SpaceBonus> {
  return space.bonus.filter((bonus) => bonus !== SpaceBonus.DELEGATE);
}

const largeOnly = (name: BoardName) => LARGE.includes(name) ? '#[cfg(feature = "big")]\n    ' : '';

const TRACK_BONUSES: Record<GlobalParameterTrackBonus, string> = {
  heatproduction: 'HeatProduction', plant: 'PlantProduction', drawcard: 'Card', tr: 'Rating', colony: 'Colony', ocean: 'Ocean', temperature: 'Temperature',
};

function bonusesOnTrack(name: BoardName, parameter: typeof PARAMETERS[number]): string {
  const track: ReadonlyArray<GlobalParameterThreshold> = parameter === GlobalParameter.OCEANS ? [] : getGlobalParameterTracks(name)[parameter];
  return track.map(({value, bonus}) => `(${value}, TrackBonus::${TRACK_BONUSES[bonus] ?? fail(name, bonus)})`).join(', ');
}

/** The space that comes with a colony, in games with Colonies. */
function colonySpace(name: BoardName): string {
  const [space, ...others] = GameSetup.newBoard(options(false, name, COLONIES), new SeededRandom(0)).spaces.filter((space) => space.bonus.includes(SpaceBonus.COLONY));
  return space === undefined ? 'None' : others.length > 0 || space.bonus.length > 1 ? fail(name, space) : `Some(${spaceIds.indexOf(space.id)})`;
}

function board(name: BoardName): string {
  const b = newBoard(name);
  const mask = (test: (space: any) => boolean) => '0x' + b.spaces.reduce((sum, space, i) => test(space) ? sum | 1n << BigInt(i) : sum, 0n).toString(16);
  if (new Set(b.spaces.map((space) => (b as any).spaceCosts(space).megacredits)).size > 2) {
    fail(name, 'spaces with different costs');
  }
  if (colonySpace(name) !== 'None' && b.spaces.some((space) => (b as any).spaceCosts(space).megacredits > 0)) {
    fail(name, 'a space with a colony next to others that cost M€');
  }
  const types = new Set([SpaceType.LAND, SpaceType.OCEAN, SpaceType.COLONY]);
  for (const space of b.spaces) {
    if (!types.has(space.spaceType) || bonusesOf(space).some((bonus) => !BONUSES.includes(bonus))) {
      fail(name, space);
    }
  }
  return `Board {
        name: ${JSON.stringify(name)},
        land: ${mask((space) => space.spaceType === SpaceType.LAND)},
        ocean: ${mask((space) => space.spaceType === SpaceType.OCEAN)},
        volcanic: ${mask((space) => space.volcanic === true)},
        south: ${mask((space) => space.y > b.equatorRow)},
        bottom: ${mask((space) => space.y >= b.bottomRow - 1)},
        edge: ${mask((space) => space.edge === true)},
        noctis: ${b.noctisCitySpaceId === undefined ? 'None' : `Some(${spaceIds.indexOf(b.noctisCitySpaceId)})`},
        costly: ${mask((space) => (b as any).spaceCosts(space).megacredits > 0)},
        cost: ${Math.max(...b.spaces.map((space) => (b as any).spaceCosts(space).megacredits))},
        colony: ${colonySpace(name)},
        delegates: &[${b.spaces.flatMap((space, i) => space.bonus.includes(SpaceBonus.DELEGATE) ? [`(${i}, ${space.bonus.filter((bonus) => bonus === SpaceBonus.DELEGATE).length})`] : []).join(', ')}],
        bonus: for_spaces([${b.spaces.map((space) => `[${BONUSES.map((bonus) => bonusesOf(space).filter((s) => s === bonus).length).join(', ')}]`).join(', ')}], [0; bonus::COUNT]),
        next: for_spaces([${b.spaces.map((space) => { const next = b.getAdjacentSpaces(space); return mask((other) => next.includes(other)); }).join(', ')}], 0),
        max: [${PARAMETERS.map((parameter) => b.max[parameter]).join(', ')}],
        track: [${PARAMETERS.map((parameter) => `&[${bonusesOnTrack(name, parameter)}]`).join(', ')}],
        goals: GoalSet {
            milestones: Few::of([${milestoneManifest.boards[name].map((m) => `Milestone::${BotWords.oneWord(m)}`).join(', ')}]),
            awards: Few::of([${awardManifest.boards[name].map((a) => `Award::${BotWords.oneWord(a)}`).join(', ')}]),
        },
    }`;
}

function standardProjects(modules: number): string {
  const wanted: Record<string, string> = {
    'Power Plant:SP': 'PowerPlant', 'Asteroid:SP': 'Asteroid', 'Aquifer': 'Aquifer', 'Greenery': 'Greenery', 'City': 'City', 'Air Scrapping': 'AirScrapping', 'Build Colony': 'Colony',
  };
  // As Game.computeStandardProjects does
  const cards = new GameCards(options(false, undefined, modules)).getStandardProjects().filter((card) => card.name in wanted).toSorted((a, b) => a.cost - b.cost);
  return `&[${cards.map((card) => `(Project::${wanted[card.name]}, ${card.cost})`).join(', ')}]`;
}

function colonyTile(tile: typeof BASE_COLONIES_TILES[number]): string {
  const {name, metadata, isActive} = new tile.Factory();
  const {build, trade, colony, cardResource, shouldIncreaseTrack} = metadata;
  const benefit = (type: ColonyBenefit, quantity: number, resource: Resource | undefined, store: CardResource | undefined = cardResource) => {
    switch (type) {
    case ColonyBenefit.GAIN_RESOURCES: return `(Benefit::Stock(${index(name, RESOURCES, resource ?? '')}), ${quantity})`;
    case ColonyBenefit.GAIN_PRODUCTION: return `(Benefit::Production(${index(name, RESOURCES, resource ?? '')}), ${quantity})`;
    case ColonyBenefit.ADD_RESOURCES_TO_CARD: return `(Benefit::Add(Store::${word(name, CARD_RESOURCES, store ?? '')}), ${quantity})`;
    case ColonyBenefit.DRAW_CARDS: return `(Benefit::Draw, ${quantity})`;
    case ColonyBenefit.DRAW_CARDS_AND_DISCARD_ONE: return '(Benefit::DrawAndDiscard, 1)';
    case ColonyBenefit.PLACE_OCEAN_TILE: return '(Benefit::Ocean, 1)';
    default: return fail(name, type);
    }
  };
  const places = trade.quantity.map((quantity, at) => benefit(trade.type, quantity, Array.isArray(trade.resource) ? trade.resource[at] : trade.resource));
  if (isActive !== (cardResource === undefined) || !['yes', 'ask'].includes(shouldIncreaseTrack)) {
    fail(name, metadata);
  }
  return `    Printed { name: ${JSON.stringify(name)}, build: [${build.quantity.map((quantity) => benefit(build.type, quantity, build.resource)).join(', ')}], ` +
    `trade: [${places.join(', ')}], owner: ${benefit(colony.type, colony.quantity, colony.resource)}, ` +
    `sleeps: ${cardResource === undefined ? 'None' : `Some(Store::${word(name, CARD_RESOURCES, cardResource)})`}, asks: ${shouldIncreaseTrack === 'ask'} },`;
}

/** Global events in the order of the deck before it is shuffled. */
const events = (TURMOIL === 0 ? [] : Object.values(TURMOIL_CARD_MANIFEST.globalEvents)).map(({Factory, compatibility}) => ({event: new Factory(), needs: compatibility === undefined ? [] : [compatibility].flat()}));
const parties = Object.values(ALL_PARTIES).map((Party) => new Party());
const eventRows = events.map(({event, needs}) => {
  const bits = needs.map((module) => (MODULES as ReadonlyArray<string>).includes(module) ? `module::${module.toUpperCase()}` : 'module::UNKNOWN');
  return `EventDef { name: ${JSON.stringify(event.name)}, revealed: ${party(event.revealedDelegate)}, current: ${party(event.currentDelegate)}, needs: ${[...new Set(bits)].join(' | ') || 0} },`;
});

const copies = REBALANCED_CARDS.filter((card) => names.includes(printedCardName(card.name)));
const rows = [...names, ...copies.map((card) => card.name)];
const levels = [0, 1, 2, 3].map((level) => names.map((name, i) => {
  const at = copies.findIndex((card) => printedCardName(card.name) === name && card.level <= level);
  return at === -1 ? i : names.length + at;
}));
/** A number that has to be the same with all modules. */
function always(where: string, count: (cards: GameCards) => number): number {
  const [first, ...others] = decks.map((_, modules) => count(new GameCards(options(false, BoardName.THARSIS, modules))));
  return others.every((other) => other === first) ? first : fail(where, others);
}
const tagsInGame = always('kinds of tags', (cards) =>
  new Set([cards.getProjectCards(), cards.getCorporationCards(), cards.getPreludeCards(), cards.getCeoCards()].flat().flatMap((card) => card.tags)
    .filter((tag) => tag !== 'wild' && tag !== 'event' && tag !== 'clone' && tag !== 'venus')).size);
const ceos = always('CEOs', (cards) => cards.getCeoCards().length);
if (preludes.includes('By-Election') && preludes.includes('The New Space Race')) {
  fail('preludes', 'an order of its own'); // The game moves one of them behind the other
}
const cities = OFF_MARS.flatMap((space) => names.filter((name) => (newCard(name as any) as any).properties.behavior?.city?.space === space).slice(0, 1));
const colonies = COLONIES === 0 ? [] : BASE_COLONIES_TILES;
const constant = (name: string) => name.normalize('NFD').replace(/['.]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^\d+_|_$/g, '').toUpperCase();

const data = `// Made by ts/cards.ts from the code of the game. Don't edit it.
#![cfg_attr(rustfmt, rustfmt_skip)]
use std::ops::Range;

use crate::def::{Count::*, *};

/// Cards of games without expansions, which have the first numbers: the projects, then the corporations.
pub const USUAL: usize = ${usual.length};
pub const USUAL_PROJECTS: usize = ${cardsOf('projectCards', USUAL).length};
/// The numbers of all cards of a kind, in the order of the decks.
pub const PROJECTS: [Range<u16>; ${ranges(projects).length}] = [${ranges(projects).join(', ')}];
pub const PRELUDES: [Range<u16>; ${ranges(preludes).length}] = [${ranges(preludes).join(', ')}];
pub const CORPORATIONS: [Range<u16>; ${ranges(printed).length}] = [${ranges(printed).join(', ')}];
pub const TOURNAMENT_CORPORATIONS: [Range<u16>; ${ranges(tournament).length}] = [${ranges(tournament).join(', ')}];
/// Cards of a deck that these games shuffle but never use. Each takes one random number.
pub const OTHER_SHUFFLED: usize = ${ceos};
/// Preludes that the game shuffles if no module has any.
pub const PRELUDES_WITHOUT_MODULE: usize = ${Object.keys(PRELUDE_CARD_MANIFEST.preludeCards).length};
/// Kinds of tags on the cards of the decks, without wild and event tags. With Venus it is one more.
pub const TAGS_IN_GAME: i16 = ${tagsInGame};
/// In the order of the game: without Venus and Colonies, with Venus, with Colonies and with both.
pub static STANDARD_PROJECTS: [&[(Project, u8)]; 4] = [${[0, VENUS, COLONIES, VENUS | COLONIES].map(standardProjects).join(', ')}];

/// The colony tiles in the order in which the game deals them.
pub static COLONIES: [Printed; ${colonies.length}] = [
${colonies.map(colonyTile).join('\n')}
];
/// The number of the tile that some cards name.
pub const LUNA: u8 = ${colonies.findIndex((tile) => tile.colonyName === ColonyName.LUNA)};

/// The number of each card, the same for a printed card and its changed copies.
pub mod card {
    use crate::def::Card;
${names.map((name, i) => `    pub const ${constant(name)}: Card = Card(${i});`).join('\n')}
}

/// The cards that place a city off Mars, in the order of \`OFF_MARS\` in src/server/bot/BotWords.ts.
pub const CITIES_OFF_MARS: [Card; ${cities.length}] = [${cities.map((name) => `card::${constant(name)}`).join(', ')}];

/// Every printed card and corporation by its number, then the changed copies.
pub static DEFS: [Def; ${rows.length}] = [
${rows.map((name) => row(name, () => `    ${definition(name)},`, '')).join('\n')}
];

/// Which row of \`DEFS\` a card has in a game with card rebalance 0 to 3.
pub static ROWS: [[u16; ${names.length}]; 4] = [
${levels.map((level) => `    [${level.join(', ')}],`).join('\n')}
];

/// The expansions with cards that are here, as bits of \`Setup::modules\`.
pub mod module {
${MODULES.map((name, i) => `    pub const ${name.replace(/(\d+)$/, '_$1').toUpperCase()}: u8 = ${1 << i};`).join('\n')}
    /// Stands for an expansion that these rules don't know yet, so no game has it.
    pub const UNKNOWN: u8 = 128;
    /// The game's names for them, in the order of the bits.
    pub const NAMES: [&str; ${MODULES.length}] = [${MODULES.map((name) => `"${name}"`).join(', ')}];
}

/// The modules that a game needs to have a card, and those that take it out again, as bits of \`module\`.
pub static MODULES: [(u8, u8); ${names.length}] = [${modulesOfNames.map((both) => `(${both.join(', ')})`).join(', ')}];

/// The global events of Turmoil in the order of the deck before it is shuffled.
pub static EVENTS: [EventDef; ${events.length}] = [
${eventRows.map((row) => `    ${row}`).join('\n')}
];

/// The numbers of the events.
pub mod event {
    use crate::def::Event;
${events.map(({event}, i) => `    pub const ${constant(event.name)}: Event = Event(${i});`).join('\n')}
}
/// How many maps this program knows.
pub const MAPS: usize = if cfg!(feature = "big") { ${BOARDS.length} } else { ${BOARDS.length - LARGE.length} };

pub static BOARDS: [Board; MAPS] = [
    ${BOARDS.map((name) => largeOnly(name) + board(name)).join(',\n    ')},
];
`;
const titles: Array<string> = [];
/** An option by its title: the same number for the same words, and what the bot thinks of it if the title is all it knows. */
function option(title: string): string {
  if (!titles.includes(title)) {
    titles.push(title);
  }
  const plants = /^Gain (\d+) plants?$/.exec(title)?.[1] ?? (title === 'Gain plant' ? 1 : undefined);
  const special = /^(skip|do nothing|do not|don't|don’t)/i.test(title) || /^(Steal|Remove a science|Add a science|Increase your energy production 1 step$|Spend 3 M€ to draw|Remove 2 microbes on this)/.test(title);
  if (special || plants !== undefined) {
    stop('the bot has a rule for the option ' + title + ', which src/bot/choose.rs has to know');
  }
  return `(${titles.indexOf(title)}, ${title.startsWith('Add ') ? '0.1' : '1.0'})`;
}

const extras = rows.map((name) => row(name, () => {
  const card = newCard(name as any) as any;
  const branches = (behavior: any) => `&[${(behavior?.or?.behaviors ?? []).map((one: any) => option(one.title)).join(', ')}]`;
  return `    Extra { tags: &[${card.tags.map((tag: string) => TAGS.indexOf(tag)).join(', ')}], play: ${branches(card.behavior)}, action: ${branches(card.properties.action)} }, // ${name}`;
}, ''));
const bonuses = BOARDS.map((name) => {
  const {spaces} = newBoard(name);
  return `    ${largeOnly(name)}for_spaces([${spaces.map((space) => `&[${bonusesOf(space).map((bonus) => BONUSES.indexOf(bonus)).join(', ')}]`).join(', ')}], &[]),`;
});

const botData = `// Made by ts/cards.ts from the code of the game. Don't edit it.
#![cfg_attr(rustfmt, rustfmt_skip)]
use crate::data::MAPS;
use crate::def::{SPACES, for_spaces};

pub struct Extra {
    /// The tags in the order of the card. Sums of numbers with many digits depend on it.
    pub tags: &'static [u8],
    /// The options of \`behavior\` and \`action\`: a number for the title, and what an option with this title is worth if it isn't one of the last card.
    pub play: &'static [(u8, f64)],
    pub action: &'static [(u8, f64)],
}

/// By the rows of \`data::DEFS\`.
pub static EXTRAS: [Extra; ${rows.length}] = [
${extras.join('\n')}
];

/// What each space gives, in the order of the game's lists.
pub static BONUSES: [[&[u8]; SPACES]; MAPS] = [
${bonuses.join('\n')}
];
`;

/** What a player has to do for the milestones and awards of the boards and of Venus, and for those that can come up at random without goals of fans. */
const goals: typeof coded = {};
const [milestones, awards] = onlyPlayed && !botsPlay({randomMA: RandomMAOptionType.LIMITED}) ? [[], []] :
  getCandidates({...options(false, undefined, EVERY_MODULE), modularMA: true});
for (const name of new Set([...BOARDS.flatMap((board) => milestoneManifest.boards[board]), ...milestones, ...VENUS === 0 ? [] : milestoneManifest.expansions.venus])) {
  const one = milestoneManifest.createOrThrow(name);
  const {canClaim, ...others} = methodsOf(one);
  const needs = [['threshold', (one as any).threshold], ['quantity', (one as any).quantity]].filter(([, value]) => value !== undefined);
  goals[name] = {...Object.fromEntries(needs.map(([key, value]) => [key, String(value)])), ...canClaim === undefined ? {} : {canClaim}, ...others};
}
for (const name of new Set([...BOARDS.flatMap((board) => awardManifest.boards[board]), ...awards, ...VENUS === 0 ? [] : awardManifest.expansions.venus])) {
  goals[name] = methodsOf(awardManifest.createOrThrow(name));
}
/** The methods of a milestone or award that count something for players. */
function methodsOf(one: object): Record<string, string> {
  return Object.fromEntries(Object.entries(code(one)).filter(([name]) => !['marsBotScore', 'marsBotCanClaim', 'stepsToMeet'].includes(name)));
}

/** The same as in `coded` for the global events, the first bonus and policy of each party, and the government. */
const turmoil: typeof coded = TURMOIL === 0 ? {} : {
  ...Object.fromEntries(events.map(({event}) => [event.name, {...code(event), behavior: numberOf(JSON.stringify((event as GlobalEvent).behavior ?? {}))}])),
  ...Object.fromEntries(parties.map(({name, bonuses, policies}) => [name, {...code(bonuses[0]), ...code(policies[0])}])),
  'Turmoil': {...code(Object.create(Turmoil.prototype)), ...code(parties[0]), ...code(Object.create({...statics(PartyHooks), resolve: GlobalEvent.prototype.resolve}))},
};
/** The static methods of a class. */
function statics(from: object): Record<string, unknown> {
  return Object.fromEntries(Object.getOwnPropertyNames(from).filter((name) => typeof (from as any)[name] === 'function').map((name) => [name, (from as any)[name]]));
}

const files: Record<string, string> = {
  '../src/data.rs': data,
  '../src/bot/data.rs': botData,
  'code.json': JSON.stringify(coded, null, 1) + '\n',
  'goals.json': JSON.stringify(goals, null, 1) + '\n',
  'turmoil.json': JSON.stringify(turmoil, null, 1) + '\n',
  '../../src/server/bot/cards.json': JSON.stringify(names, null, 1) + '\n',
};
/** The folder that stands for this one: tests compare with changed copies of the files. */
const folder = process.env.BOT_CHECK_FOLDER ?? __dirname;
const linesOf = (file: string) => readFileSync(join(folder, file), 'utf8').split(/\r?\n/);
/** Those of `files` that are compared line by line. */
const byLine = Object.entries(files).filter(([file]) => !['code.json', 'goals.json', 'turmoil.json'].includes(file));
if (onlyPlayed && !process.argv.includes('--check')) {
  const others = byLine.map(([file, text]) => {
    const known = new Set(linesOf(file));
    return [file, text.split('\n').filter((line) => !known.has(line))];
  });
  writeFileSync(join(__dirname, 'played.json'), JSON.stringify(Object.fromEntries(others), null, 1) + '\n');
} else if (!process.argv.includes('--check')) {
  const words = readFileSync(join(__dirname, '../src/def.rs'), 'utf8').split(/\W+/);
  Object.keys(goals).filter((name) => !words.includes(BotWords.oneWord(name))).forEach((name) => fail('goals', name));
  Object.entries(files).forEach(([file, text]) => writeFileSync(join(__dirname, file), text));
  console.log(`${names.length} cards, ${rows.length - names.length} changed copies, ${Object.keys(coded).length} with effects that are code`);
} else {
  const changed = Array.from(unknown, ([name, what]) => what.startsWith(name) ? what : `${name}: ${what}`);
  const apart = new Set(unknown.keys());
  const rewritten: Record<string, Array<string>> = {};
  for (const [file, after] of [['code.json', coded], ['goals.json', goals], ['turmoil.json', turmoil]] as const) {
    const before = JSON.parse(readFileSync(join(folder, file), 'utf8')) as typeof coded;
    // A card that is gone changes how many there are, so what bots play needs no look at names that aren't in it
    for (const name of new Set([...onlyPlayed ? [] : Object.keys(before), ...Object.keys(after)])) {
      const [then, now] = [before[name] ?? {}, after[name] ?? {}];
      const methods = Object.keys({...then, ...now}).filter((method) => then[method] !== now[method]);
      if (file === 'code.json' && methods.length > 0 && name in before && name in after) {
        rewritten[name] = methods;
      } else if (methods.length > 0) {
        apart.add(name);
        changed.push(!(name in after) ? `${name}: isn't there any more` : `${name}: ${methods.map((method) => method === 'threshold' ? `now needs ${now[method]}` : `the code of ${method}`).join(', ')}`);
      }
    }
  }
  // A board can have a milestone or award of another board, or the same ones at other places
  const listsOf = (text: string) => new Map(text.split('Board {\n').slice(1).map((board) =>
    [/name: "(.*)"/.exec(board)?.[1], Array.from(board.matchAll(/^ +(?:milestones|awards): Few::of\(\[(.*)\]\)/gm), ([, list]) => list.split(', '))]));
  const listsBefore = listsOf(linesOf('../src/data.rs').join('\n'));
  listsOf(data).forEach((lists, board) => lists.forEach((list, i) => list.filter((one, place) => one !== listsBefore.get(board)?.[i][place]).forEach((one) => {
    const word = one.replace(/^\w+::/, '');
    Object.keys(goals).filter((name) => BotWords.oneWord(name) === word).forEach((name) => apart.add(name));
  })));
  const played: Record<string, ReadonlyArray<string>> = onlyPlayed ? JSON.parse(linesOf('played.json').join('\n')) : {};
  for (const [file, text] of byLine) {
    const then = new Set([...linesOf(file), ...played[file] ?? []]);
    for (const line of text.split('\n').filter((line) => line !== '' && !then.has(line))) {
      const name = /^ +Def { name: "([^"]+)"/.exec(line)?.[1];
      if (name !== undefined) {
        apart.add(name);
      }
      changed.push(`${name !== undefined ? `"${name}"` : file.replace(/^(\.\.\/)+/, '')}: now ${line.trim().slice(0, 300)}`);
    }
  }
  if (process.argv.includes('--json')) {
    // One more card changes the numbers of many others. That alone tells nothing, unless there is nothing else
    const isNumber = (line: string) => /: now (pub const \w+: (Card = Card\(|usize = )|pub static \w+: .*= \[$|\[\d+, \d+, \d+, )/.test(line);
    const isNamed = (line: string) => line.startsWith('"');
    const others = changed.filter((line) => !isNumber(line));
    if (others.length > 0) {
      changed.splice(0, Infinity, ...others.filter(isNamed), ...others.filter((line) => !isNamed(line)));
    }
    const printed = (names: Iterable<string>) => Array.from(new Set(Array.from(names, (name) => printedCardName(name as CardName))));
    process.stdout.write(JSON.stringify({changed, cards: printed(apart), rewritten, rewrittenCards: printed(Object.keys(rewritten))}) + '\n');
    process.exit(0);
  }
  changed.push(...Object.entries(rewritten).map(([name, methods]) => `${name}: the code of ${methods.join(', ')}`));
  if (changed.length > 0) {
    console.log(changed.join('\n'));
    process.exit(1);
  }
}
