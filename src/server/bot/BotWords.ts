import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {PlayerInput} from '@/server/PlayerInput';
import {escapeVelocityPenalty} from '@/server/game/calculateVictoryPoints';
import {Space} from '@/server/boards/Space';
import {ICard} from '@/server/cards/ICard';
import {HeadStart} from '@/server/cards/promo/HeadStart';
import {TURMOIL_CARD_MANIFEST} from '@/server/cards/turmoil/TurmoilCardManifest';
import {IGlobalEvent} from '@/server/turmoil/globalEvents/IGlobalEvent';
import {ALL_PARTIES, Delegate, Turmoil} from '@/server/turmoil/Turmoil';
import {GainResources} from '@/server/inputs/GainResources';
import {PharmacyUnion} from '@/server/cards/promo/PharmacyUnion';
import {BASE_COLONIES_TILES} from '@/server/colonies/ColonyManifest';
import {IColony} from '@/server/colonies/IColony';
import {AndOptions} from '@/server/inputs/AndOptions';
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
import {awardManifest} from '@/server/awards/Awards';
import {milestoneManifest} from '@/server/milestones/Milestones';
import {incognitoMask, unmaskColor} from '@/server/incognito/IncognitoMask';
import {SelectProjectCardToPlay} from '@/server/inputs/SelectProjectCardToPlay';
import {SelectResource} from '@/server/inputs/SelectResource';
import {SelectResources} from '@/server/inputs/SelectResources';
import {SelectSpace} from '@/server/inputs/SelectSpace';
import {SelectStandardProjectToPlay} from '@/server/inputs/SelectStandardProjectToPlay';
import {BoardName} from '@/common/boards/BoardName';
import {PartyName} from '@/common/turmoil/PartyName';
import {CardName} from '@/common/cards/CardName';
import {Expansion, EXPANSIONS} from '@/common/cards/GameModule';
import {TOURNAMENT_CORPORATION_POOL_SIZE} from '@/common/constants';
import {GlobalParameter} from '@/common/GlobalParameter';
import {printedCardName} from '@/common/cards/CardRebalance';
import {Tag} from '@/common/cards/Tag';
import {InputResponse} from '@/common/inputs/InputResponse';
import {Payment} from '@/common/inputs/Payment';
import {SpendableResource} from '@/common/inputs/Spendable';
import {Phase} from '@/common/Phase';
import {ALL_RESOURCES, Resource} from '@/common/Resource';
import {PlayerId, SpaceId} from '@/common/Types';
import {Units} from '@/common/Units';
import {Message} from '@/common/logs/Message';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {SpaceName} from '@/common/boards/SpaceName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {cast, sum} from '@/common/utils/utils';
import {BotRules} from './BotRules';

/** The orders in which the Rust bot counts. */
const TAGS = [Tag.BUILDING, Tag.SPACE, Tag.SCIENCE, Tag.POWER, Tag.EARTH, Tag.JOVIAN, Tag.PLANT, Tag.MICROBE, Tag.ANIMAL, Tag.CITY, Tag.WILD];
export const PARAMETERS = [GlobalParameter.TEMPERATURE, GlobalParameter.OXYGEN, GlobalParameter.OCEANS, GlobalParameter.VENUS] as const;
/** What a payment consists of, as `source` in `rust/src/def.rs`: the stock and then resources on cards. A new one goes to the end of both. */
const SOURCES: ReadonlyArray<SpendableResource> =
  ['megacredits', 'steel', 'titanium', 'heat', 'plants', 'graphene', 'kuiperAsteroids', 'microbes', 'spireScience', 'floaters'];
/** The places off Mars, as `CITIES_OFF_MARS` in `rust/src/data.rs`. A new one goes to the end, and `npm run bot:cards` reads them from here. */
export const OFF_MARS: ReadonlyArray<SpaceId> = [SpaceName.GANYMEDE_COLONY, SpaceName.PHOBOS_SPACE_HAVEN, SpaceName.STANFORD_TORUS,
  SpaceName.LUNA_METROPOLIS, SpaceName.DAWN_CITY, SpaceName.STRATOPOLIS, SpaceName.MAXWELL_BASE];
/** The number of the first of them. */
const FIRST_OFF_MARS = 200;
/** The colony tiles, as `COLONIES` in `rust/src/data.rs`. */
const COLONIES: ReadonlyArray<ColonyName> = BASE_COLONIES_TILES.map((tile) => tile.colonyName);
/** The ways to pay for a trade by their titles, as `Fee::ALL` in `rust/src/colonies.rs`. */
const FEES: ReadonlyArray<{title: string, name: string}> = [{title: 'Pay 1 floater (use ${0} action)', name: 'floater'}, {title: 'Pay ${0} energy', name: 'energy'}, {title: 'Pay ${0} titanium', name: 'titanium'}, {title: 'Pay ${0} M€', name: 'money'}];
/** Whose cards the Rust bot knows besides those of the base game and Corporate Era. `npm run bot:cards` makes its bits from them, in this order. */
export const MODULES = ['prelude', 'prelude2', 'promo', 'venus', 'colonies', 'turmoil'] as const;
/** The parties and global events in the order in which the Rust bot numbers them. */
const PARTIES = Object.keys(ALL_PARTIES) as ReadonlyArray<PartyName>;
const EVENTS: ReadonlyArray<string> = Object.keys(TURMOIL_CARD_MANIFEST.globalEvents);

type Named = {name: string};
/** What a text for one of the two programs of the Rust bot begins with: nothing for the smaller one. */
export type Program = '' | 'big\n';
/** An entry of the menu of a turn. */
type Entry = 'claim' | 'greenery' | 'heat' | 'policy' | 'action' | 'play' | 'trade' | 'delegate' | 'end' | 'award' | 'project' | 'pass' | 'sell';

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
 *
 * Cards that the Rust bot doesn't have, or has in another way than the game, are left out, as if nobody could see them.
 */
export class BotWords {
  private readonly numbers: ReadonlyMap<string, number>;

  /**
   * `names`: all cards in the order in which the Rust bot numbers them.
   * `picksOfBots`: whether a seat knows which corporations bots have picked. Bots do, people don't.
   */
  constructor(names: ReadonlyArray<string>, private readonly seats: {picksOfBots: boolean} = {picksOfBots: true}) {
    this.numbers = new Map(names.map((name, i) => [name, i]));
  }

  private id(card: Named): number {
    const id = this.numbers.get(printedCardName(card.name as CardName));
    if (id === undefined) {
      throw new Error('the bot does not know the card ' + card.name);
    }
    return id;
  }

  /** Whether the Rust bot has the same card as the game. */
  private knows(card: Named): boolean {
    const name = printedCardName(card.name as CardName);
    return this.numbers.has(name) && !BotRules.INSTANCE.hasChanged(name);
  }

  /** The numbers of these cards. */
  public ids(cards: ReadonlyArray<Named>): string {
    return cards.filter((card) => this.knows(card)).map((card) => this.id(card)).join(',');
  }

  /** Each number once: in a tournament two players can have the same corporation, and an answer takes the first. */
  private sortedIds(cards: ReadonlyArray<Named>): string {
    return BotWords.sorted(this.ids(cards));
  }

  private static sorted(ids: string): string {
    return Array.from(new Set(ids.split(','))).sort((a, b) => Number(a) - Number(b)).join(',');
  }

  private hasNumber(card: Named, number: number): boolean {
    return this.numbers.get(printedCardName(card.name as CardName)) === number;
  }

  /** The number of `card`, or `-` for none. */
  private idOrNone(name: CardName | undefined): string {
    return name === undefined ? '-' : this.ids([{name}]) || '-';
  }

  /** The corporations of these that the bot can choose from, as many as before. All, if it knows none of them. */
  private corporations(cards: ReadonlyArray<Named>): string {
    const known = cards.filter((card) => this.knows(card));
    return cards.map((card, i) => this.id(known.length === 0 ? card : known[Math.min(i, known.length - 1)])).join(',');
  }

  /** How many cards that the Rust bot doesn't have are somewhere where `player` can't see them. */
  private hiddenForeign(player: IPlayer): number {
    const {players, phase, projectDeck: {drawPile, discardPile}} = player.game;
    const elsewhere = players.flatMap((one) => {
      const input = one.getWaitingFor();
      const offered = input instanceof SelectCard ? input.cards : [];
      if (one === player) {
        // The Rust bot takes a card that it doesn't know for another one when the seat draws some to choose from
        return phase === Phase.ACTION ? offered : [];
      }
      const dealt = one.playedCards.corporations().length === 0 ? one.dealtProjectCards : [];
      return [...one.cardsInHand, ...one.draftedCards, ...one.draftHand, ...offered, ...dealt];
    });
    const hidden = new Set([...drawPile, ...discardPile, ...elsewhere].map((card) => printedCardName(card.name)));
    // Cards to choose from can be in play or in the hand too
    [...player.cardsInHand, ...players.flatMap((one) => one.playedCards.asArray())].forEach((card) => hidden.delete(printedCardName(card.name)));
    return Array.from(hidden).filter((name) => !this.numbers.has(name)).length;
  }

  /** The points of `one` on the board and from cards that the Rust bot knows. */
  private points(one: IPlayer): number {
    const points = one.getVictoryPoints();
    // The government's points are listed among those of the cards
    const unknown = points.detailsCards.filter((card) => card.cardName !== 'Turmoil Points' && !this.knows({name: card.cardName}));
    // Without what a slow player loses to the clock: Rust has the rules of the board only
    return points.total + escapeVelocityPenalty(one) - sum(unknown.map((card) => card.victoryPoint));
  }

  /** Whether the seats know what `one` has picked. */
  private tellsPick(one: IPlayer): boolean {
    return one.isBot && this.seats.picksOfBots;
  }

  /** The number of a space or a place off Mars on the Rust side. */
  public static spaceNumber(id: SpaceId): number {
    const place = OFF_MARS.indexOf(id);
    return place === -1 ? Number(id) - 1 : FIRST_OFF_MARS + place;
  }

  /** The number of a colony tile on the Rust side. */
  private static tileNumber(tile: IColony | ColonyName): number {
    const number = COLONIES.indexOf(typeof tile === 'string' ? tile : tile.name);
    if (number === -1) {
      throw new Error(`the bot does not know the colony ${typeof tile === 'string' ? tile : tile.name}`);
    }
    return number;
  }

  private static tileSet(tiles: ReadonlyArray<IColony>): string {
    return tiles.reduce((sum, tile) => sum | 1 << BotWords.tileNumber(tile), 0).toString(16);
  }

  /** All colony tiles of the game: number, marker, owners, whose fleet is there, and whether it is active. */
  public static colonies(game: IGame): string {
    const seat = (id: PlayerId) => game.players.findIndex((player) => player.id === id);
    return game.colonies.map((tile) =>
      [BotWords.tileNumber(tile), tile.trackPosition, tile.colonies.map(seat).join(''), tile.visitors.map(seat).join('') || '-', flag(tile.isActive)].join(':')).join(';');
  }

  private static spaces(spaces: ReadonlyArray<Space>): string {
    return spaces.reduce((sum, space) => sum | 1n << BigInt(BotWords.spaceNumber(space.id)), 0n).toString(16);
  }

  /**
   * The rules of the game, each as a word with a name: `players=2 board=Tharsis`.
   *
   * The Rust bot refuses a name that it doesn't know. `rust/ts/record.ts` starts its games with the same words.
   */
  public static rules(game: IGame): string {
    const {boardName, cardRebalance, draftVariant, initialDraftVariant, startingCorporations, startingPreludes, preludeDraftVariant, solarPhaseOption, expansions} = game.gameOptions;
    const goals = [game.milestones, game.awards].map((goals) => goals.map(({name}) => BotWords.oneWord(name)).join(',')).join('|');
    return [
      `players=${game.players.length}`,
      `board=${BotWords.oneWord(boardName)}`,
      `rebalance=${cardRebalance}`,
      `tournament=${flag(expansions.tournament)}`,
      `draft=${flag(draftVariant)}`,
      `initialDraft=${flag(initialDraftVariant)}`,
      // In a tournament all choose from the same ones, whatever the option says
      `corporations=${expansions.tournament ? TOURNAMENT_CORPORATION_POOL_SIZE : startingCorporations}`,
      `goals=${goals}`,
      // Games without these leave the words out
      ...MODULES.some((module) => expansions[module]) ? [`expansions=${MODULES.filter((module) => expansions[module]).join(',')}`] : [],
      ...expansions.prelude ? [`preludes=${startingPreludes}`, `preludeDraft=${flag(preludeDraftVariant === true)}`] : [],
      ...solarPhaseOption ? ['worldGovernment=1'] : [],
    ].join(' ');
  }

  /** The larger one of the two programs, see `rust/big`. */
  public static readonly BIG: Program = 'big\n';
  /** The expansions that the smaller one knows. */
  private static readonly USUAL_EXPANSIONS: ReadonlyArray<Expansion> = ['corpera', 'tournament'];
  /** The maps that the smaller one knows, with their own milestones and awards. */
  public static readonly USUAL_BOARDS: ReadonlyArray<BoardName> = [
    BoardName.THARSIS, BoardName.HELLAS, BoardName.ELYSIUM, BoardName.UTOPIA_PLANITIA, BoardName.VASTITAS_BOREALIS, BoardName.TERRA_CIMMERIA,
  ];

  /** The program for this game. The larger program is slower, so it only gets what the smaller one doesn't know. */
  public static program({gameOptions: {boardName, expansions, solarPhaseOption}, milestones, awards}: IGame): Program {
    const isUsual = (goals: ReadonlyArray<Named>, {boards}: {boards: Readonly<Record<BoardName, ReadonlyArray<string>>>}) =>
      goals.length === 5 && goals.every(({name}) => BotWords.USUAL_BOARDS.some((board) => boards[board].includes(name)));
    const isSmall = !solarPhaseOption && EXPANSIONS.every((expansion) => !expansions[expansion] || BotWords.USUAL_EXPANSIONS.includes(expansion)) &&
      BotWords.USUAL_BOARDS.includes(boardName) && isUsual(milestones, milestoneManifest) && isUsual(awards, awardManifest);
    return isSmall ? '' : BotWords.BIG;
  }

  /** A name of a board, milestone or award without spaces and dots, as in `rust/src/def.rs`. */
  public static oneWord(name: string): string {
    return name.replace(/[ .]/g, '');
  }

  /** The rules of the game and whose seat it is. */
  public setup(player: IPlayer): string {
    const {game} = player;
    const {players} = game;
    const bots = players.map((one) => flag(this.tellsPick(one))).join('');
    const banned = this.ids(game.gameOptions.bannedCards.map((name) => ({name})).filter((card) => this.numbers.has(card.name)));
    return `${BotWords.rules(game)} seat=${players.indexOf(player)} bots=${bots} banned=${banned}`;
  }

  /** The state of the game as `player` sees it. */
  public state(player: IPlayer): string {
    const {game} = player;
    const {players, board, gameOptions: {expansions}} = game;
    const deck = game.projectDeck.drawPile.length - this.hiddenForeign(player);
    const discards = (game.researchSnapshot?.discardPileSize ?? game.projectDeck.discardPile.length) + Math.min(0, deck);
    // What both piles are too small for is with the other players
    let foreign = Math.max(0, -discards);
    const countHidden = (count: number) => {
      const known = Math.max(0, count - foreign);
      foreign -= count - known;
      return known;
    };
    const seat = (one: IPlayer) => players.indexOf(one);
    const seats = (is: (one: IPlayer) => boolean) => players.map((one) => flag(is(one))).join('');
    const passed = game.getPassedPlayers();
    const tiles = board.spaces.filter((space) => space.tile !== undefined || space.player !== undefined)
      .toSorted((a, b) => BotWords.spaceNumber(a.id) - BotWords.spaceNumber(b.id)).map((space) => [
        BotWords.spaceNumber(space.id),
        space.tile?.tileType ?? '-',
        space.player === undefined ? '-' : seat(space.player),
        this.idOrNone(space.tile?.card),
      ].join(':'));
    return [
      `phase=${game.phase}`,
      `generation=${game.generation}`,
      `temperature=${game.getTemperature()}`,
      `oxygen=${game.getOxygenLevel()}`,
      `first=${seat(game.first)}`,
      `active=${seat(game.activePlayer)}`,
      `passed=${seats((one) => passed.includes(one.color))}`,
      ...game.gameOptions.expansions.venus ? [`venus=${game.getVenusScaleLevel()}`] : [],
      `asked=${seats((one) => this.isAsked(one, player))}`,
      `draft=${game.draftRound},${game.initialDraftIteration}`,
      `milestones=${game.claimedMilestones.map((one) => `${game.milestones.findIndex((milestone) => milestone.name === one.milestone.name)}:${seat(one.player)}`)}`,
      `awards=${game.fundedAwards.map((one) => `${game.awards.findIndex((award) => award.name === one.award.name)}:${seat(one.player)}`)}`,
      `deck=${Math.max(0, deck)}`,
      `discards=${Math.max(0, discards)}`,
      ...BotWords.drawsPreludes(game) ? [`preludes=${game.preludeDeck.drawPile.length}`] : [],
      ...BotWords.drawsCorporations(game) ? [`corporations=${game.corporationDeck.drawPile.length}`] : [],
      ...game.turmoil === undefined ? [] : BotWords.government(game, game.turmoil),
      ...!expansions.promo ? [] : [
        `removed=${flag(game.someoneHasRemovedOtherPlayersPlants)}`,
        `nomads=${game.nomadSpace === undefined ? '-' : BotWords.spaceNumber(game.nomadSpace)}`,
        `cathedrals=${game.stJosephCathedrals.map(BotWords.spaceNumber).sort((a, b) => a - b).join(',')}`,
      ],
      `tiles=${tiles.join(';')}`,
      ...game.gameOptions.expansions.colonies ? [`colonies=${BotWords.colonies(game)}`] : [],
      ...players.flatMap((one, p) => this.seat(one, player, countHidden).map((field) => `${p}.${field}`)),
    ].join(' ');
  }

  /** The government and the global events. Which events are still in the deck and in what order stays a secret. */
  private static government(game: IGame, turmoil: Turmoil): Array<string> {
    const {players} = game;
    const side = (one: Delegate | undefined) => one === undefined ? '-' : one === 'NEUTRAL' ? 'n' : players.indexOf(one);
    const counts = (delegates: {get(one: Delegate): number}) => [...players, 'NEUTRAL' as const].map((one) => delegates.get(one)).join(',');
    const event = (one: IGlobalEvent | undefined) => one === undefined ? '-' : EVENTS.indexOf(one.name);
    return [
      `government=${PARTIES.indexOf(turmoil.rulingParty.name)},${PARTIES.indexOf(turmoil.dominantParty.name)},${side(turmoil.chairman)}`,
      `parties=${turmoil.parties.map((party) => `${side(party.partyLeader)}:${counts(party.delegates)}`).join(';')}`,
      `reserve=${counts(turmoil.delegateReserve)}`,
      `influence=${players.map((one) => turmoil.playersInfluenceBonus.get(one.id) ?? 0).join(',')}`,
      `sent=${players.map((one) => flag(turmoil.usedFreeDelegateAction.has(one))).join('')}`,
      `policy=${players.map((one) => flag(one.turmoilPolicyActionUsed)).join('')}`,
      `events=${[turmoil.currentGlobalEvent, turmoil.comingGlobalEvent, turmoil.distantGlobalEvent].map(event).join(',')}`,
      `past=${turmoil.globalEventDealer.deck.discardPile.map(event).join(',')}`,
      `turmoil=${flag(game.inTurmoil)}`,
    ];
  }

  /** Whether the game has cards of Prelude or Prelude 2. */
  public static hasPreludes({gameOptions: {expansions}}: IGame): boolean {
    return expansions.prelude || expansions.prelude2;
  }

  /** Whether preludes can be drawn during the game, even if nobody starts with any. Then only WG Project does that. */
  public static drawsPreludes({gameOptions: {expansions}}: IGame): boolean {
    return expansions.prelude || expansions.prelude2 && expansions.turmoil;
  }

  /** Whether corporations can still be drawn later in the game. Only Merger does that. */
  public static drawsCorporations(game: IGame): boolean {
    const {expansions} = game.gameOptions;
    return BotWords.drawsPreludes(game) && expansions.promo && !expansions.tournament;
  }

  /** Whether `one` still has to answer something, for all that `viewer` can know. */
  private isAsked(one: IPlayer, viewer: IPlayer): boolean {
    if (one !== viewer && one.game.researchSnapshot !== undefined) {
      return true;
    }
    const input = one.getWaitingFor();
    return input !== undefined && input.optional !== true;
  }

  /** Whether the players draft their preludes. */
  private static draftsPreludes(game: IGame): boolean {
    return game.phase === Phase.INITIALDRAFTING && game.gameOptions.expansions.prelude && game.initialDraftIteration === 3;
  }

  /** `countHidden`: how many of so many hidden project cards the Rust bot has. */
  private seat(one: IPlayer, viewer: IPlayer, countHidden: (count: number) => number): Array<string> {
    const {game} = one;
    const own = one === viewer;
    const before = own ? undefined : game.researchSnapshot?.players.get(one.id);
    const corporation = one.playedCards.corporations()[0];
    const table = one.playedCards.asArray().filter((card) => card !== corporation && this.knows(card));
    const choosing = game.generation === 1 && game.phase === Phase.RESEARCH && corporation === undefined;
    // The picks of a draft of preludes lie where the project cards of the draft before it were
    const draftsPreludes = BotWords.draftsPreludes(game);
    const preludes = draftsPreludes ? one.draftedCards : (corporation ?? one.pickedCorporationCard) === undefined ? one.dealtPreludeCards : one.preludeCardsInHand;
    // Bots tell each other which corporation they have picked, so that they pick different ones. People keep it to themselves.
    const picked = own || this.tellsPick(one) ? one.pickedCorporationCard : undefined;
    const pile = (cards: ReadonlyArray<Named>) => own ? this.ids(cards) : `#${countHidden(cards.length)}`;
    const open = (cards: ReadonlyArray<Named>) => own ? this.ids(cards) : `#${cards.length}`;
    const robots = one.getSelfReplicatingRobotsTargetCards().filter((card) => this.knows(card));
    const units = (amount: (unit: Resource) => number) => ALL_RESOURCES.map(amount).join(',');
    return [
      `stock=${units((unit) => unit === Resource.MEGACREDITS && before !== undefined ? before.megacredits : one.stock[unit])}`,
      `production=${units((unit) => one.production[unit])}`,
      `rating=${one.terraformRating},${flag(one.hasIncreasedTerraformRatingThisGeneration)}`,
      ...BotWords.hasPreludes(game) ? [`raised=${flag(one.trThisGeneration > 0)},${flag(one.preservationProgram)}`] : [],
      `values=${one.getSteelValue()},${one.getTitaniumValue()},${one.plantsNeededForGreenery},${flag(one.canUseHeatAsMegaCredits)}`,
      `used=${this.sortedIds(Array.from(one.actionsThisGeneration, (name) => ({name})))}`,
      `tags=${[...TAGS, ...game.gameOptions.expansions.venus ? [Tag.VENUS] : []].map((tag) => one.playedCards.tags[tag]).join(',')}`,
      `events=${one.playedCards.eventCount}`,
      `steps=${PARAMETERS.map((parameter) => one.globalParameterSteps[parameter])}`,
      ...game.gameOptions.expansions.colonies ? [`trading=${BotWords.trading(one)}`] : [],
      `corporation=${corporation === undefined ? '-' : this.played(corporation, game)}`,
      `offered=${corporation !== undefined ? '' : own ? this.corporations(one.dealtCorporationCards) : `#${one.dealtCorporationCards.length}`}`,
      `picked=${picked === undefined ? '-' : this.id(picked)}`,
      `last=${this.idOrNone(one.lastCardPlayed)}`,
      `actions=${[one.actionsTakenThisRound, ...one.pendingInitialActions.map((card) => this.id(card))].join(',')}`,
      `hand=${before === undefined ? pile(one.cardsInHand) : `#${countHidden(before.cards)}`}`,
      `table=${table.map((card) => this.played(card, game)).join(',')}`,
      ...!game.gameOptions.expansions.promo ? [] : [
        // More robots than 255 make no card cheaper
        `hosted=${robots.map((card) => `${this.id(card)}:${Math.min(255, card.resourceCount)}`).join(',')}`,
        `attackers=${game.players.map((other) => flag(one.removingPlayers.includes(other.id))).join('')}`,
        `disabled=${flag(one.playedCards.corporations().some((card) => card instanceof PharmacyUnion && card.isDisabled))}`,
      ],
      `drafted=${pile(draftsPreludes || choosing && one.pickedCorporationCard === undefined ? one.dealtProjectCards : one.draftedCards)}`,
      `pack=${draftsPreludes ? open(one.draftHand) : pile(one.draftHand)}`,
      ...game.gameOptions.expansions.prelude ? [`preludes=${open(preludes)}`] : [],
      `points=${this.points(one)}`,
    ];
  }

  /** Trade fleets, those that have traded in this generation, by how much a trade raises the marker first, and the discount. */
  public static trading({colonies}: IPlayer): string {
    return [colonies.getFleetSize(), colonies.usedTradeFleets, colonies.tradeOffset, colonies.tradeDiscount].join(',');
  }

  /** A played card with its resources, or with what else it has to remember. */
  private played(card: ICard, game: IGame): string {
    return `${this.id(card)}:${card.resourceType === undefined ? BotWords.noted(card, game) : card.resourceCount}`;
  }

  /** The metal that a mine has found, the actions that Head Start still gives, or whether an effect has already come in this action. */
  private static noted(card: ICard, game: IGame): number {
    const {bonusResource, oncePerAction} = card as {bonusResource?: ReadonlyArray<Resource>, oncePerAction?: {lastAction: number}};
    if (card instanceof HeadStart) {
      return card.data.actionsRemaining;
    }
    if (oncePerAction !== undefined) {
      return oncePerAction.lastAction === game.getActionCount() ? 1 : 0;
    }
    const [metal] = bonusResource ?? [];
    return metal === undefined ? 0 : ALL_RESOURCES.findIndex((unit) => unit === metal);
  }

  /** What `player` is asked, and the cards of it in the order of the game. */
  public question(player: IPlayer, input: PlayerInput): string {
    const {game} = player;
    if (game.inTurmoil) {
      // No question of this seat comes before it, so the Rust bot finds out from the current event what it is about
      return `event ${this.simple(player, input)} offer ${input instanceof SelectCard ? this.ids(input.cards) : ''}`;
    }
    if (input instanceof SelectInitialCards) {
      const {corp, project, prelude} = BotWords.dealt(input);
      const corporations = this.corporations(corp.cards);
      const cards = [project, ...prelude === undefined ? [] : [prelude]].map((one) => this.sortedIds(one.cards)).join(' ');
      return `start ${BotWords.sorted(corporations)} ${cards} offer ${corporations}`;
    }
    if (input instanceof SelectCard) {
      return `${this.cards(BotWords.kindOfCards(game, input), input)} offer ${this.ids(BotWords.enabled(input))}`;
    }
    return `${BotWords.isMenu(input) ? this.menu(player, input) : this.simple(player, input)} offer `;
  }

  /** What kind of question about cards this is. */
  public static kindOfCards(game: IGame, input: SelectCard<ICard>): 'again' | 'draft' | 'buy' | 'prelude' | 'cards' {
    return input.optional ? 'again' :
      BotWords.isPrelude(game, input) ? 'prelude' :
        game.phase === Phase.DRAFTING || game.phase === Phase.INITIALDRAFTING ? 'draft' :
          game.phase === Phase.RESEARCH && game.generation > 1 ? 'buy' : 'cards';
  }

  /** Whether these are the words of a question that the state alone explains, not one in the middle of an effect. */
  public static isWhole(question: string): boolean {
    return /^(start|draft|again|buy|prelude|menu|first|last|government|event)\b/.test(question);
  }

  /** Whether this asks for the next of the preludes that a player starts with. The same question is also asked about preludes that a card draws. */
  private static isPrelude(game: IGame, input: SelectCard<ICard>): boolean {
    const {preludeCardsInHand} = game.activePlayer;
    return game.phase === Phase.PRELUDES && titleOf(input) === 'Select prelude card to play' &&
      input.cards.length === preludeCardsInHand.length && input.cards.every((card, i) => card === preludeCardsInHand[i]);
  }

  /** Whether a card asks `player` this because of what somebody else does, or while all produce. The state and the question explain it. */
  public static isAside(player: IPlayer, input: PlayerInput): boolean {
    const {phase, activePlayer} = player.game;
    if (phase === Phase.SOLAR) {
      // Either World Government Advisor acts in the middle of a turn, or the first player for the World Government
      const isTurn = activePlayer.actionsThisGeneration.has(CardName.WORLD_GOVERNMENT_ADVISOR);
      return player !== (isTurn ? activePlayer : player.game.first);
    }
    return (phase === Phase.ACTION || phase === Phase.PRELUDES) && activePlayer !== player || phase === Phase.PRODUCTION && (activePlayer !== player || input instanceof SelectAmount);
  }

  public static isMenu(input: PlayerInput): input is OrOptions {
    return input instanceof OrOptions && titleOf(input).startsWith('Take your ');
  }

  private static isFirstAction(input: PlayerInput): input is OrOptions {
    return input instanceof OrOptions && titleOf(input.options[0]).startsWith('Take first action of');
  }

  private static isFinalGreenery(input: PlayerInput): input is OrOptions {
    return input instanceof OrOptions && titleOf(input) === 'Place any final greenery from plants';
  }

  /**
   * Whether this is the question between two generations, not that of World Government Advisor.
   *
   * After the card the game still has to go back to the phase before it, so something waits.
   */
  private static isWorldGovernment(game: IGame, input: PlayerInput): boolean {
    return game.phase === Phase.SOLAR && game.deferredActions.length === 0 && titleOf(input) === 'Select action for World Government Terraforming';
  }

  private static enabled(input: SelectCard<ICard>): ReadonlyArray<ICard> {
    return input.cards.filter((_card, i) => input.config.enabled?.[i] !== false);
  }

  private static dealt(input: SelectInitialCards): {corp: SelectCard<ICard>, project: SelectCard<ICard>, prelude: SelectCard<ICard> | undefined} {
    const {corp, project, prelude} = input.inputs;
    return {corp: cast(corp, SelectCard), project: cast(project, SelectCard), prelude: prelude === undefined ? undefined : cast(prelude, SelectCard)};
  }

  private cards(kind: string, input: SelectCard<ICard>): string {
    const cards = BotWords.enabled(input).filter((card) => this.knows(card));
    return `${kind}[${input.config.min},${Math.max(input.config.min, Math.min(input.config.max, cards.length))}]${this.sortedIds(cards)}`;
  }

  private simple(player: IPlayer, input: PlayerInput): string {
    if (BotWords.isFirstAction(input)) {
      const {pendingInitialActions} = player;
      return `first ${this.ids(pendingInitialActions)}${input.options.length > pendingInitialActions.length ? ' pass' : ''}`;
    }
    if (BotWords.isFinalGreenery(input)) {
      return `last ${this.simple(player, input.options[0]).replace('space ', '')}`;
    }
    const removable = BotWords.removable(player.game, input);
    if (removable !== undefined) {
      return `delegates ${removable.map((one) => `${one.party}:${one.side}`).join(',')}`;
    }
    if (input instanceof OrOptions) {
      const kind = BotWords.isWorldGovernment(player.game, input) ? 'government ' : '';
      return `${kind}or(${input.options.flatMap((option) => this.choices(player, option)).join('|')})`;
    }
    if (BotWords.isHeat(input)) {
      return `heat ${[input.title.data[0].value, ...input.options.flatMap((option) => option instanceof SelectAmount ? [option.max] : [])].join(',')}`;
    }
    if (input instanceof GainResources) {
      return `resources ${input.count}`;
    }
    if (input instanceof SelectOption || input instanceof SelectResource || input instanceof SelectParty || input instanceof AndOptions) {
      return `or(${this.choices(player, input).join('|')})`;
    }
    if (input instanceof SelectStandardProjectToPlay || input instanceof SelectProjectCardToPlay) {
      return this.prices(player, input);
    }
    if (input instanceof SelectCard) {
      return this.cards('cards', input);
    }
    if (input instanceof SelectSpace) {
      return `space ${BotWords.spaces(input.spaces)}`;
    }
    if (input instanceof SelectColony) {
      return `colony ${BotWords.tileSet(input.colonies)}`;
    }
    if (input instanceof SelectAmount) {
      return `amount[${input.min},${input.max}]`;
    }
    if (input instanceof SelectPlayer) {
      return `player ${input.players.map((one) => player.game.players.findIndex((other) => other === one)).sort().join(',')}`;
    }
    if (input instanceof SelectResources) {
      return `resources ${input.count}`;
    }
    if (input instanceof SelectPayment) {
      return `pay ${input.amount},${flag(input.paymentOptions.steel === true)},${flag(input.paymentOptions.titanium === true)}`;
    }
    return unknown(input);
  }

  /** What can be chosen with this option of a question: a resource and something else for it is a choice for each resource. */
  private choices(player: IPlayer, option: PlayerInput): ReadonlyArray<string> {
    const both = BotWords.resourceAnd(option);
    if (both !== undefined) {
      return both.resource.include.map(() => this.simple(player, both.other));
    }
    if (option instanceof SelectParty) {
      return option.parties.map(() => 'o');
    }
    return option instanceof SelectResource ? option.include.map(() => 'o') : [option instanceof SelectOption ? 'o' : this.simple(player, option)];
  }

  /**
   * The delegates that a question offers to remove, each with its party by its place and its side: a seat or `n`.
   *
   * Undefined when the question is about something else. `index`: which option of the question it belongs to.
   */
  private static removable(game: IGame, input: PlayerInput): ReadonlyArray<{party: number, side: string, index: number, delegate: Delegate}> | undefined {
    const options = input instanceof OrOptions ? input.options : [input];
    if (!(options[0] instanceof SelectDelegate)) {
      return undefined;
    }
    return options.flatMap((option, index) => {
      if (!(option instanceof SelectDelegate) || typeof option.title === 'string') {
        return unknown(option);
      }
      const party = PARTIES.indexOf(option.title.data[0].value as PartyName);
      const offered = [...game.players, 'NEUTRAL' as const].filter((one) => option.players.includes(one));
      return offered.map((delegate) => ({party, side: delegate === 'NEUTRAL' ? 'n' : String(game.players.indexOf(delegate)), index, delegate}));
    });
  }

  /** The two parts of a question about a resource and an amount of it or a card for it. */
  private static resourceAnd(input: PlayerInput): {resource: SelectResource, other: PlayerInput, isFirst: boolean} | undefined {
    if (!(input instanceof AndOptions) || input.options.length !== 2) {
      return undefined;
    }
    const [first, second] = input.options;
    return first instanceof SelectResource ? {resource: first, other: second, isFirst: true} :
      second instanceof SelectResource ? {resource: second, other: first, isFirst: false} : undefined;
  }

  /** What cards of the hand or the standard projects cost, with an `x` for those that can't be chosen. */
  private prices(player: IPlayer, option: SelectStandardProjectToPlay | SelectProjectCardToPlay): string {
    const isEnabled = (i: number) => option.config?.enabled === undefined || option.config.enabled[i];
    if (option instanceof SelectStandardProjectToPlay) {
      return `project=${option.cards.map((card, i) => isEnabled(i) ? card.getAdjustedCost(player) : 'x').join(',')}`;
    }
    const costs = option.cards.map((card, i) => ({card, cost: isEnabled(i) ? player.getCardCost(card) : 'x'})).filter((one) => this.knows(one.card));
    return `play=${costs.sort((a, b) => this.id(a.card) - this.id(b.card)).map((one) => `${this.id(one.card)}:${one.cost}`).join(',')}`;
  }

  public static entryOf(option: PlayerInput): Entry {
    const title = titleOf(option);
    if (option instanceof OrOptions) {
      return title === 'Claim a milestone' ? 'claim' : title.startsWith('Fund an award') ? 'award' : unknown(option);
    }
    if (option instanceof SelectSpace) {
      return 'greenery';
    }
    if (option instanceof AndOptions) {
      return title === 'Trade with a colony tile' ? 'trade' : unknown(option);
    }
    if (option instanceof SelectParty) {
      return 'delegate';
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
    case '${0} (Turmoil ${1})': return 'policy';
    case 'End Turn': return 'end';
    case 'Pass for this generation': return 'pass';
    default: return unknown(option);
    }
  }

  /** Whether Stormcraft Incorporated asks how to spend heat. The answer is an amount of heat and one of floaters. */
  private static isHeat(input: PlayerInput): input is AndOptions & {title: Message} {
    return input instanceof AndOptions && titleOf(input) === 'Select how to spend ${0} heat';
  }

  /** The two choices of a trade: how to pay and with which tile. */
  private static trade(input: AndOptions): {fees: OrOptions, tiles: SelectColony} {
    return {fees: cast(input.options[0], OrOptions), tiles: cast(input.options[1], SelectColony)};
  }

  private static fee(option: PlayerInput): number {
    const fee = FEES.findIndex(({title}) => title === titleOf(option));
    return fee === -1 ? unknown(option) : fee;
  }

  private static milestone(game: IGame, option: PlayerInput): number {
    return game.milestones.findIndex((milestone) => milestone.name === titleOf(option));
  }

  private static award(game: IGame, option: PlayerInput): number {
    return game.awards.findIndex((award) => award.name === titleOf(option));
  }

  private menu(player: IPlayer, input: OrOptions): string {
    const {game} = player;
    return ['menu', ...input.options.flatMap((option) => {
      const entry = BotWords.entryOf(option);
      if (option instanceof OrOptions) {
        const place = entry === 'claim' ? BotWords.milestone : BotWords.award;
        const known = option.options.filter((one) => !BotRules.INSTANCE.hasChanged(titleOf(one)));
        return `${entry}=${known.map((one) => place(game, one)).join(',')}`;
      }
      if (option instanceof SelectSpace) {
        return `${entry}=${BotWords.spaces(option.spaces)}`;
      }
      if (option instanceof AndOptions) {
        const {fees, tiles} = BotWords.trade(option);
        const costs = fees.options.map((fee) => `${FEES[BotWords.fee(fee)].name}:${typeof fee.title === 'string' || fee.title.data[0].type === LogMessageDataType.CARD ? 1 : fee.title.data[0].value}`);
        return `${entry}=${[...costs, `tiles:${BotWords.tileSet(tiles.colonies)}`].join(',')}`;
      }
      if (option instanceof SelectStandardProjectToPlay || option instanceof SelectProjectCardToPlay) {
        return this.prices(player, option);
      }
      if (option instanceof SelectCard) {
        const known = option.cards.filter((card) => this.knows(card));
        return known.length === 0 ? [] : `${entry}=${entry === 'sell' ? known.length : this.sortedIds(known)}`;
      }
      return entry;
    })].join(' ');
  }

  /** Whether one of these cards has to be chosen and the Rust bot knows none of them. */
  public isAboutUnknownCards(input: PlayerInput): boolean {
    return input instanceof SelectCard && input.config.min > 0 && input.cards.length > 0 && !input.cards.some((card) => this.knows(card));
  }

  /** What the Rust bot has found to be different, and does without in this turn. */
  public difference(text: string): string {
    const [entry, number] = text.split(' ');
    const isCard = entry === 'play' || entry === 'action';
    if (entry === 'odd:') {
      return `in a game: ${text}. By the rules of the bot no game can be like this: the rules have changed, or BotWords tells something wrong`;
    }
    return `in a game: ${isCard ? `${entry} ${Array.from(this.numbers.keys())[Number(number)]}` : text}`;
  }

  /** Turns an answer in words into the response that the game expects to `input`. */
  public response(player: IPlayer, input: PlayerInput, answer: string): InputResponse {
    const {game} = player;
    const [kind, ...rest] = answer.split(' ');
    const numbers = rest.join(',').split(',').filter((text) => text !== '').map(Number);
    if (input instanceof SelectInitialCards) {
      const {corp, project, prelude} = BotWords.dealt(input);
      const [corporation, ...cards] = numbers;
      const isPrelude = (number: number) => prelude !== undefined && prelude.cards.some((card) => this.hasNumber(card, number));
      return {type: 'initialCards', responses: [
        this.chosen(corp, [corporation]),
        ...prelude === undefined ? [] : [this.chosen(prelude, cards.filter(isPrelude))],
        this.chosen(project, cards.filter((number) => !isPrelude(number))),
      ]};
    }
    if (BotWords.isMenu(input)) {
      const index = input.options.findIndex((option) => BotWords.entryOf(option) === kind);
      return {type: 'or', index, response: this.entryResponse(game, input.options[index], numbers)};
    }
    if (BotWords.isFirstAction(input)) {
      return {type: 'or', index: kind === 'first' ? numbers[0] : input.options.length - 1, response: {type: 'option'}};
    }
    if (BotWords.isFinalGreenery(input)) {
      return kind === 'space' ?
        {type: 'or', index: 0, response: BotWords.space(numbers[0])} :
        {type: 'or', index: 1, response: {type: 'option'}};
    }
    const removed = BotWords.removable(game, input)?.find((one) => one.party === numbers[0] && one.side === rest[1]);
    if (removed !== undefined) {
      const response = {type: 'delegate', player: removed.delegate === 'NEUTRAL' ? 'NEUTRAL' : removed.delegate.color} as const;
      return input instanceof OrOptions ? {type: 'or', index: removed.index, response} : response;
    }
    if (input instanceof OrOptions) {
      let which = numbers[0];
      for (const [index, option] of input.options.entries()) {
        const count = this.choices(player, option).length;
        if (which < count) {
          const response: InputResponse = option instanceof SelectPayment ?
            {type: 'payment', payment: BotWords.payment(numbers.slice(1))} : this.choice(game, option, which, numbers[1]);
          return {type: 'or', index, response};
        }
        which -= count;
      }
      return unknown(input);
    }
    if (BotWords.isHeat(input)) {
      return {type: 'and', responses: numbers.map((amount) => ({type: 'amount', amount}))};
    }
    if (input instanceof GainResources) {
      return {type: 'and', responses: numbers.map((amount) => ({type: 'amount', amount}))};
    }
    if (input instanceof SelectResource || input instanceof SelectParty || input instanceof AndOptions) {
      return this.choice(game, input, numbers[0], numbers[1]);
    }
    if (input instanceof SelectCard) {
      return this.chosen(input, numbers);
    }
    if (input instanceof SelectStandardProjectToPlay || input instanceof SelectProjectCardToPlay) {
      return this.entryResponse(game, input, numbers);
    }
    if (input instanceof SelectPayment) {
      return {type: 'payment', payment: BotWords.payment(numbers)};
    }
    if (input instanceof SelectResources) {
      return {type: 'resources', units: Units.of(Object.fromEntries(ALL_RESOURCES.map((unit, i) => [unit, numbers[i]])))};
    }
    return this.detail(game, input, numbers[0]);
  }

  private entryResponse(game: IGame, option: PlayerInput, numbers: ReadonlyArray<number>): InputResponse {
    if (option instanceof OrOptions) {
      const place = BotWords.entryOf(option) === 'claim' ? BotWords.milestone : BotWords.award;
      return {type: 'or', index: option.options.findIndex((one) => place(game, one) === numbers[0]), response: {type: 'option'}};
    }
    if (option instanceof AndOptions) {
      const {fees} = BotWords.trade(option);
      const index = fees.options.findIndex((fee) => BotWords.fee(fee) === numbers[0]);
      return {type: 'and', responses: [{type: 'or', index, response: {type: 'option'}}, {type: 'colony', colonyName: COLONIES[numbers[1]]}]};
    }
    if (option instanceof SelectStandardProjectToPlay) {
      return {type: 'projectCard', card: option.cards[numbers[0]].name, payment: BotWords.payment(numbers.slice(1))};
    }
    if (option instanceof SelectProjectCardToPlay) {
      const card = option.cards.find((one) => this.hasNumber(one, numbers[0]));
      return {type: 'projectCard', card: card?.name ?? unknown(option), payment: BotWords.payment(numbers.slice(1))};
    }
    if (option instanceof SelectParty) {
      return {type: 'party', partyName: PARTIES[numbers[0]]};
    }
    return option instanceof SelectCard ? this.chosen(option, numbers) : this.detail(game, option, numbers[0]);
  }

  /** The response to an option for which `choices` has several things to choose. */
  private choice(game: IGame, option: PlayerInput, which: number, detail: number): InputResponse {
    const both = BotWords.resourceAnd(option);
    if (both !== undefined) {
      const responses = [this.detail(game, both.resource, which), this.detail(game, both.other, detail)];
      return {type: 'and', responses: both.isFirst ? responses : responses.reverse()};
    }
    return this.detail(game, option, option instanceof SelectResource || option instanceof SelectParty ? which : detail);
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
    if (input instanceof SelectColony) {
      return {type: 'colony', colonyName: COLONIES[number]};
    }
    if (input instanceof SelectResource) {
      return {type: 'resource', resource: input.include[number]};
    }
    if (input instanceof SelectAmount) {
      return {type: 'amount', amount: number};
    }
    if (input instanceof SelectParty) {
      return {type: 'party', partyName: input.parties[number]};
    }
    return input instanceof SelectOption ? {type: 'option'} : unknown(input);
  }

  private chosen(input: SelectCard<ICard>, numbers: ReadonlyArray<number>): InputResponse {
    return {type: 'card', cards: numbers.map((number) => (input.cards.find((card) => this.hasNumber(card, number)) ?? unknown(input)).name)};
  }

  /** Turns a response to `input` into the words of the answer, as the Rust bot writes it. */
  public answer(player: IPlayer, input: PlayerInput, response: InputResponse): string {
    if (input instanceof SelectInitialCards && response.type === 'initialCards') {
      // The preludes, if there are any, come before the other cards
      const [corporation, ...cards] = response.responses.map(BotWords.named);
      return `start ${this.sortedIds(corporation)} ${this.sortedIds(cards.flat())}`;
    }
    const removed = response.type === 'or' ? response.response : response;
    if (removed.type === 'delegate') {
      const {game} = player;
      const color = removed.player === 'NEUTRAL' ? undefined : unmaskColor(removed.player, incognitoMask(game, player.id));
      const index = response.type === 'or' ? response.index : 0;
      const found = BotWords.removable(game, input)?.find((one) => one.index === index && (one.delegate === 'NEUTRAL' ? undefined : one.delegate.color) === color);
      return found === undefined ? unknown(input) : `remove ${found.party} ${found.side}`;
    }
    if (input instanceof OrOptions && response.type === 'or') {
      const {options} = input;
      const option = options[response.index];
      const inner = response.response;
      if (BotWords.isMenu(input)) {
        return this.entryAnswer(player, option, inner);
      }
      if (BotWords.isFirstAction(input)) {
        return response.index < player.pendingInitialActions.length ? `first ${response.index}` : 'pass';
      }
      if (BotWords.isFinalGreenery(input)) {
        return inner.type === 'space' ? `space ${BotWords.spaceNumber(inner.spaceId)}` : 'nogreenery';
      }
      const before = options.slice(0, response.index).flatMap((one) => this.choices(player, one)).length;
      if (inner.type === 'payment') {
        return ['payoption', before, ...BotWords.paid(inner.payment)].join(' ');
      }
      const [which, detail] = this.choiceOf(player, option, inner);
      return `option ${before + which} ${detail}`;
    }
    if (BotWords.isHeat(input) && response.type === 'and') {
      return `heats ${response.responses.map((one) => this.detailOf(player, one)).join(' ')}`;
    }
    if (input instanceof GainResources && response.type === 'and') {
      return `units ${response.responses.map((one) => one.type === 'amount' ? one.amount : 0).join(' ')}`;
    }
    if (input instanceof SelectResource || input instanceof AndOptions) {
      return `option ${this.choiceOf(player, input, response).join(' ')}`;
    }
    if (input instanceof SelectStandardProjectToPlay || input instanceof SelectProjectCardToPlay) {
      return this.projectAnswer(input instanceof SelectStandardProjectToPlay ? 'project' : 'play', input, response);
    }
    if (input instanceof SelectParty && response.type === 'party') {
      return `option ${input.parties.indexOf(response.partyName)} 0`;
    }
    switch (response.type) {
    case 'card': return `cards ${this.sortedIds(BotWords.named(response))}`;
    case 'payment': return ['pay', ...BotWords.paid(response.payment)].join(' ');
    case 'resources': return ['units', ...ALL_RESOURCES.map((unit) => response.units[unit])].join(' ');
    case 'option': return 'option 0 0';
    default: return `${response.type} ${this.detailOf(player, response)}`;
    }
  }

  private entryAnswer(player: IPlayer, option: PlayerInput, response: InputResponse): string {
    const entry = BotWords.entryOf(option);
    if (option instanceof OrOptions && response.type === 'or') {
      const place = entry === 'claim' ? BotWords.milestone : BotWords.award;
      return `${entry} ${place(player.game, option.options[response.index])}`;
    }
    if (option instanceof AndOptions && response.type === 'and') {
      const [fee, tile] = response.responses;
      const paid = fee.type === 'or' ? BotWords.fee(BotWords.trade(option).fees.options[fee.index]) : unknown(option);
      return `${entry} ${paid} ${this.detailOf(player, tile)}`;
    }
    if (response.type === 'projectCard') {
      return this.projectAnswer(entry, option, response);
    }
    return response.type === 'option' ? entry : `${entry} ${this.detailOf(player, response)}`;
  }

  /** A card or a standard project with what is paid for it. */
  private projectAnswer(entry: string, option: PlayerInput, response: InputResponse): string {
    if (response.type !== 'projectCard') {
      return unknown(option);
    }
    const card = option instanceof SelectStandardProjectToPlay ? option.cards.findIndex(({name}) => name === response.card) : this.id({name: response.card});
    return [entry, card, ...BotWords.paid(response.payment)].join(' ');
  }

  /** Which of the `choices` of an option the response takes, and what it names besides: what `choice` turns into the response again. */
  private choiceOf(player: IPlayer, option: PlayerInput, response: InputResponse): [number, string | number] {
    const both = BotWords.resourceAnd(option);
    if (both !== undefined && response.type === 'and') {
      const [resource, other] = both.isFirst ? response.responses : [...response.responses].reverse();
      return [this.choiceOf(player, both.resource, resource)[0], this.detailOf(player, other)];
    }
    if (option instanceof SelectResource && response.type === 'resource') {
      return [option.include.indexOf(response.resource), 0];
    }
    return [0, response.type === 'option' ? 0 : this.detailOf(player, response)];
  }

  /** The things that a response names, as numbers. */
  private detailOf(player: IPlayer, response: InputResponse): string | number {
    switch (response.type) {
    case 'card': return BotWords.sorted(response.cards.map((name) => this.id({name})).join(','));
    case 'space': return BotWords.spaceNumber(response.spaceId);
    case 'player': {
      // People in an incognito game answer with the color that they were shown
      const color = unmaskColor(response.player, incognitoMask(player.game, player.id));
      return player.game.players.findIndex((one) => one.color === color);
    }
    case 'amount': return response.amount;
    case 'colony': return BotWords.tileNumber(response.colonyName);
    case 'party': return PARTIES.indexOf(response.partyName);
    default: throw new Error(`the bot has no words for the answer ${response.type}`);
    }
  }

  private static named(response: InputResponse): ReadonlyArray<Named> {
    return response.type === 'card' ? response.cards.map((name) => ({name})) : [];
  }

  /** The amounts of a payment in the order of `SOURCES`, without the zeros at the end. */
  public static paid(payment: Payment): ReadonlyArray<number> {
    const amounts = SOURCES.map((source) => payment[source]);
    return amounts.slice(0, amounts.findLastIndex((amount) => amount !== 0) + 1);
  }

  private static space(number: number): InputResponse {
    return {type: 'space', spaceId: OFF_MARS[number - FIRST_OFF_MARS] ?? String(number + 1).padStart(2, '0') as SpaceId};
  }

  private static payment(amounts: ReadonlyArray<number>): Payment {
    return Payment.of(Object.fromEntries(amounts.map((amount, i) => [SOURCES[i], amount])));
  }
}
