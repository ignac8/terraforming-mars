import {expect} from 'chai';
import {BoardName} from '../../src/common/boards/BoardName';
import {ApiCreateGame} from '../../src/server/routes/ApiCreateGame';
import {MockRequest, MockResponse} from './HttpMocks';
import {RouteTestScaffolding} from './RouteTestScaffolding';
import {statusCode} from '../../src/common/http/statusCode';
import {NewGameConfig} from '../../src/common/game/NewGameConfig';
import {RandomMAOptionType} from '../../src/common/ma/RandomMAOptionType';
import {SimpleGameModel} from '../../src/common/models/SimpleGameModel';
import {FakeClock} from '../common/FakeClock';
import {CardName} from '../../src/common/cards/CardName';
import {isJudgeId} from '../../src/common/Types';
import {IGame} from '../../src/server/IGame';
import {InMemoryDatabase} from '../testing/InMemoryDatabase';
import {restoreTestDatabase, setTestDatabase} from '../testing/setup';
import {testGame} from '../TestGame';
import {Phase} from '../../src/common/Phase';
import {BOT_LEVELS, HARDEST_BOT_LEVEL} from '@/common/bot/BotLevel';
import {definedOrThrow} from '@/common/utils/utils';

const TWO_PLAYERS = [
  {name: 'a', color: 'red', beginner: false, handicap: 0, first: true},
  {name: 'b', color: 'blue', beginner: false, handicap: 0, first: false},
];

// A complete create-game request for a one-player game.
function newGameConfigForTest(): NewGameConfig {
  return {
    players: [{
      name: 'a',
      color: 'blue',
      beginner: false,
      handicap: 0,
      first: true,
    }],
    expansions: {
      corpera: true,
      promo: false,
      venus: false,
      colonies: false,
      prelude: false,
      prelude2: false,
      turmoil: false,
      community: false,
      ares: false,
      moon: false,
      pathfinders: false,
      ceo: false,
      starwars: false,
      underworld: false,
      deltaProject: false,
      tournament: false,
      extras: false,
    },
    boards: [BoardName.THARSIS],
    seed: 0,
    randomFirstPlayer: false,
    clonedGamedId: undefined,
    undoOption: false,
    showTimers: false,
    fastModeOption: false,
    showVP: 'yours',
    playerPasswords: false,
    aresExtremeVariant: false,
    politicalAgendasExtension: 'Standard',
    solarPhaseOption: false,
    removeNegativeGlobalEventsOption: false,
    modularMA: false,
    draftVariant: false,
    initialDraft: false,
    preludeDraftVariant: false,
    ceosDraftVariant: false,
    startingCorporations: 2,
    shuffleMapOption: false,
    randomMA: RandomMAOptionType.NONE,
    includeFanMA: false,
    soloTR: false,
    customCorporationsList: [],
    bannedCards: [],
    includedCards: [],
    customColoniesList: [],
    customPreludes: [],
    requiresMoonTrackCompletion: false,
    requiresVenusTrackCompletion: false,
    moonStandardProjectVariant: false,
    moonStandardProjectVariant1: false,
    altVenusBoard: false,
    escapeVelocity: undefined,
    twoCorpsVariant: false,
    customCeos: [],
    startingCeos: 0,
    startingPreludes: 0,
  };
}

describe('ApiCreateGame', () => {
  let scaffolding: RouteTestScaffolding;
  let req: MockRequest;
  let res: MockResponse;
  let apiCreateGame: ApiCreateGame;

  beforeEach(() => {
    req = new MockRequest();
    res = new MockResponse();
    scaffolding = new RouteTestScaffolding(req);
    apiCreateGame = new ApiCreateGame([{limit: 99999, perMs: 1}]);
  });

  afterEach(() => {
    restoreTestDatabase();
  });

  it('no get', async () => {
    await scaffolding.get(apiCreateGame, res);
    expect(res.statusCode).eq(statusCode.notFound);
    expect(res.content).eq('Not found');
  });

  it('simple create', async () => {
    const post = scaffolding.post(apiCreateGame, res);
    const emit = Promise.resolve().then(() => {
      const newGameConfig = newGameConfigForTest();
      req.emitString(JSON.stringify(newGameConfig));
      req.emitter.emit('end');
    });
    await Promise.all(([emit, post]));
    expect(res.statusCode).eq(statusCode.ok);
    expect(res.headers.get('Content-Type')).eq('application/json');
    const model = JSON.parse(res.content) as SimpleGameModel;
    expect(model.id).is.not.undefined;
    expect(model.id.startsWith('g')).is.true;
    const game = await scaffolding.ctx.gameLoader.getGame(model.id);
    expect(game).is.not.undefined;
    expect(game!.players[0].name).eq('a');
  });

  it('red rover solo game', async () => {
    const post = scaffolding.post(apiCreateGame, res);
    const emit = Promise.resolve().then(() => {
      scaffolding.req.emitString(JSON.stringify({players: [{name: 'a player', color: 'red'}]}));
      scaffolding.req.emitter.emit('end');
    });
    await Promise.all(([emit, post]));

    expect(res.statusCode).eq(statusCode.internalServerError);
  });

  async function postConfig(config: object) {
    const post = scaffolding.post(apiCreateGame, res);
    const emit = Promise.resolve().then(() => {
      scaffolding.req.emitString(JSON.stringify(config));
      scaffolding.req.emitter.emit('end');
    });
    await Promise.all(([emit, post]));
  }

  /** Returns the game the last request created. */
  async function createdGame(): Promise<IGame> {
    expect(res.statusCode).eq(statusCode.ok);
    const model = JSON.parse(res.content) as SimpleGameModel;
    return definedOrThrow(await scaffolding.ctx.gameLoader.getGame(model.id));
  }

  // A complete create-game request for a two-player game.
  const twoPlayerConfig: NewGameConfig = {
    ...newGameConfigForTest(),
    players: [
      {name: 'a', color: 'blue', beginner: false, handicap: 0, first: true},
      {name: 'b', color: 'red', beginner: false, handicap: 0, first: false},
    ],
  };

  it('rejects a custom corporation list smaller than players × starting corporations', async () => {
    await postConfig({
      ...twoPlayerConfig,
      startingCorporations: 2,
      customCorporationsList: [CardName.CREDICOR, CardName.ECOLINE, CardName.HELION],
    });
    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).contains('at least 4 corporations');
  });

  it('accepts a custom corporation list of exactly players × starting corporations', async () => {
    await postConfig({
      ...twoPlayerConfig,
      startingCorporations: 2,
      customCorporationsList: [CardName.CREDICOR, CardName.ECOLINE, CardName.HELION, CardName.INVENTRIX],
    });
    expect(res.statusCode).eq(statusCode.ok);
  });

  it('rejects a custom prelude list smaller than players × starting preludes', async () => {
    await postConfig({
      ...twoPlayerConfig,
      startingPreludes: 4,
      customPreludes: [CardName.ALLIED_BANK, CardName.AQUIFER_TURBINES, CardName.BIOFUELS, CardName.BIOLAB, CardName.BIOSPHERE_SUPPORT, CardName.BUSINESS_EMPIRE, CardName.DOME_FARMING],
    });
    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).contains('at least 8 preludes');
  });

  it('rejects a custom CEO list smaller than players × CEOs dealt', async () => {
    await postConfig({
      ...twoPlayerConfig,
      startingCeos: 1,
      customCeos: [CardName.FLOYD, CardName.HAL9000, CardName.KAREN, CardName.GORDON, CardName.ULRICH],
    });
    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).contains('at least 6 CEOs');
  });

  it('forces tournament locks on a created tournament game', async () => {
    const config = {
      ...newGameConfigForTest(),
      players: [
        {name: 'a', color: 'red', beginner: false, handicap: 3, first: true},
        {name: 'b', color: 'blue', beginner: false, handicap: 5, first: false},
      ],
      expansions: {...newGameConfigForTest().expansions, tournament: true},
      undoOption: true,
      fastModeOption: true,
      showVP: 'all',
      playerPasswords: false,
      startingCorporations: 5,
      // Too short for 2 players × 5: must not be rejected, since it is discarded.
      customCorporationsList: [CardName.TERACTOR_TOURNAMENT],
      bannedCards: [CardName.MINE],
      includedCards: [CardName.MINE],
      customPreludes: [CardName.DONATION],
      customCeos: [CardName.FLOYD],
    };
    await postConfig(config);

    expect(res.statusCode).eq(statusCode.ok);
    const model = JSON.parse(res.content) as SimpleGameModel;
    const game = await scaffolding.ctx.gameLoader.getGame(model.id);
    expect(game).is.not.undefined;
    const options = game!.gameOptions;
    expect(options.fastModeOption).is.false;
    expect(options.showVP).eq('yours');
    expect(options.playerPasswords).is.true;
    expect(options.customCorporationsList).is.empty;
    expect(options.bannedCards).is.empty;
    expect(options.includedCards).is.empty;
    expect(options.customPreludes).is.empty;
    expect(options.customCeos).is.empty;
    expect(game!.players.map((p) => p.handicap)).deep.eq([0, 0]);
  });

  it('makes a multiplayer game with Player undo use player passwords whatever was sent', async () => {
    const two = [
      {name: 'a', color: 'red', beginner: false, handicap: 0, first: true},
      {name: 'b', color: 'blue', beginner: false, handicap: 0, first: false},
    ];
    for (const [label, players, undoOption, playerPasswords, expected] of [
      ['multiplayer undo', two, true, false, true],
      ['multiplayer undo, passwords sent', two, true, true, true],
      ['multiplayer undo, passwords left out', two, true, undefined, true],
      ['multiplayer, no undo', two, false, false, false],
      ['solo undo', two.slice(0, 1), true, false, false],
    ] as const) {
      req = new MockRequest();
      res = new MockResponse();
      scaffolding = new RouteTestScaffolding(req);
      await postConfig({...newGameConfigForTest(), players: [...players], undoOption, playerPasswords: playerPasswords as boolean});

      expect(res.statusCode, label).eq(statusCode.ok);
      const model = JSON.parse(res.content) as SimpleGameModel;
      const game = await scaffolding.ctx.gameLoader.getGame(model.id);
      expect(game!.gameOptions.playerPasswords, label).eq(expected);
    }
  });

  for (const run of [
    {label: 'with Player undo', undoOption: true, tournament: false},
    {label: 'with tournament rules', undoOption: false, tournament: true},
  ]) {
    it('gives no seat a password on a server that nothing but its own device can reach, ' + run.label, async () => {
      process.env.ONLY_THIS_DEVICE = '1';
      try {
        const config = newGameConfigForTest();
        const game = await createGame({...config, players: TWO_PLAYERS, undoOption: run.undoOption, expansions: {...config.expansions, tournament: run.tournament}});

        expect(game.gameOptions.playerPasswords).is.false;
      } finally {
        delete process.env.ONLY_THIS_DEVICE;
      }
    });
  }

  const FOUR_PLAYERS = [
    {name: 'a', color: 'red', beginner: false, handicap: 0, first: false},
    {name: 'b', color: 'blue', beginner: false, handicap: 0, first: false},
    {name: 'c', color: 'yellow', beginner: false, handicap: 0, first: true},
    {name: 'd', color: 'green', beginner: false, handicap: 0, first: false},
  ];

  // `live` is a game for the loader to serve, such as the live game of a clone source.
  async function createGame(config: object, live?: IGame) {
    req = new MockRequest();
    res = new MockResponse();
    scaffolding = new RouteTestScaffolding(req);
    if (live !== undefined) {
      await scaffolding.ctx.gameLoader.add(live);
    }
    await postConfig(config);

    expect(res.statusCode).eq(statusCode.ok);
    const model = JSON.parse(res.content) as SimpleGameModel;
    return (await scaffolding.ctx.gameLoader.getGame(model.id))!;
  }

  const PERSON_AND_BOT = [
    {name: 'a', color: 'red', beginner: false, handicap: 0, first: true},
    {name: 'b', color: 'blue', beginner: true, handicap: 0, first: false, bot: true},
  ];

  const FIFTH_BOT = {...PERSON_AND_BOT[1], color: 'black', first: false};
  const BEGINNER_AND_BOT = PERSON_AND_BOT.map((player) => ({...player, beginner: true}));

  const NINE_CORPORATIONS = [
    CardName.CREDICOR, CardName.ECOLINE, CardName.HELION, CardName.INTERPLANETARY_CINEMATICS, CardName.INVENTRIX, CardName.MINING_GUILD,
    CardName.PHOBOLOG, CardName.THARSIS_REPUBLIC, CardName.THORGATE,
  ];

  it('creates a game with a bot, whose name says so and whose link stays secret', async () => {
    const game = await createGame({...newGameConfigForTest(), players: PERSON_AND_BOT});

    expect(game.players.map(({name, isBot, beginner}) => ({name, isBot, beginner}))).deep.eq([
      {name: 'a', isBot: false, beginner: false},
      {name: 'b (computer)', isBot: true, beginner: false},
    ]);
    expect(res.content).contains(game.players[0].id);
    expect(res.content).does.not.contain(game.players[1].id);
  });

  const EXPANSIONS = newGameConfigForTest().expansions;
  for (const run of [
    {change: {}, expected: undefined},
    {change: {boards: [BoardName.HELLAS, BoardName.ELYSIUM]}, expected: undefined},
    {change: {boards: [BoardName.UTOPIA_PLANITIA, BoardName.VASTITAS_BOREALIS, BoardName.TERRA_CIMMERIA]}, expected: undefined},
    {change: {cardRebalance: 3, bannedCards: [CardName.ANTS]}, expected: undefined},
    // Tournament rules replace the settings that bots can't play with
    {change: {expansions: {...EXPANSIONS, tournament: true, venus: true}, solarPhaseOption: true}, expected: undefined},
    {change: {expansions: {...EXPANSIONS, tournament: true}, startingCorporations: 5, shuffleMapOption: true, fastModeOption: true, players: BEGINNER_AND_BOT}, expected: undefined},
    {change: {initialDraft: true, players: BEGINNER_AND_BOT}, expected: undefined},
    {change: {players: PERSON_AND_BOT.slice(1)}, expected: 'At least one player must be a person.'},
    {change: {players: PERSON_AND_BOT.map((player) => ({...player, bot: true}))}, expected: 'At least one player must be a person.'},
    {change: {players: [...FOUR_PLAYERS, FIFTH_BOT]}, expected: undefined},
    {change: {players: [...FOUR_PLAYERS, FIFTH_BOT, {...FIFTH_BOT, color: 'purple'}]}, expected: 'Computer players can only join games of 2 to 5 players.'},
    {change: {boards: [BoardName.THARSIS, BoardName.AMAZONIS_PLANITIA]}, expected: 'Computer players can only play on Tharsis, Hellas, Elysium, Utopia Planitia, Vastitas Borealis and Terra Cimmeria.'},
    {change: {expansions: {...EXPANSIONS, prelude: true}}, expected: 'Computer players can only play the base game with Corporate Era, without other expansions.'},
    {change: {expansions: {...EXPANSIONS, corpera: false}}, expected: 'Computer players can only play the base game with Corporate Era, without other expansions.'},
    {change: {expansions: undefined}, expected: 'Computer players can only play the base game with Corporate Era, without other expansions.'},
    {change: {solarPhaseOption: true}, expected: 'Computer players cannot play with World Government Terraforming.'},
    {change: {twoCorpsVariant: true}, expected: 'Computer players cannot play with two corporations.'},
    {change: {startingCorporations: 1}, expected: undefined},
    {change: {startingCorporations: 6}, expected: undefined},
    {change: {startingCorporations: 7}, expected: 'With computer players, the number of starting corporations in this game can only be from 1 to 6.'},
    {change: {startingCorporations: 0}, expected: 'can only be from 1 to 6.'},
    {change: {startingCorporations: 1.5}, expected: 'can only be from 1 to 6.'},
    {change: {startingCorporations: 2, players: [...FOUR_PLAYERS, FIFTH_BOT]}, expected: undefined},
    {change: {startingCorporations: 3, players: [...FOUR_PLAYERS, FIFTH_BOT]}, expected: 'can only be from 1 to 2.'},
    {change: {startingCorporations: 5, bannedCards: [CardName.HELION, CardName.TERACTOR, CardName.PETS]}, expected: undefined},
    {change: {startingCorporations: 6, bannedCards: [CardName.HELION, CardName.TERACTOR, CardName.PETS]}, expected: 'can only be from 1 to 5.'},
    {change: {players: BEGINNER_AND_BOT}, expected: 'Computer players cannot play when somebody has the beginner corporation.'},
    {change: {fastModeOption: true}, expected: 'Computer players cannot play in fast mode.'},
    {change: {shuffleMapOption: true}, expected: 'Computer players cannot play with randomized board tiles.'},
    {change: {randomMA: RandomMAOptionType.LIMITED}, expected: 'Computer players can only play with the milestones and awards of the board.'},
    {change: {includedCards: [CardName.VENUS_ALLIES]}, expected: 'Computer players cannot play with a custom list of corporations or with added cards.'},
    {change: {bannedCards: [CardName.HELION, CardName.TERACTOR, CardName.PETS]}, expected: undefined},
    {change: {bannedCards: NINE_CORPORATIONS}, expected: 'can only be from 1 to 1.'},
    {change: {bannedCards: [...NINE_CORPORATIONS, CardName.TERACTOR, CardName.SATURN_SYSTEMS]}, expected: 'Computer players cannot play when so many corporations are banned that not everybody gets one.'},
  ]) {
    it('decides whether bots can play ' + JSON.stringify(run), async () => {
      await postConfig({...newGameConfigForTest(), players: PERSON_AND_BOT, ...run.change});

      expect(res.statusCode).eq(run.expected === undefined ? statusCode.ok : statusCode.badRequest);
      if (run.expected !== undefined) {
        expect(res.content).contains(run.expected);
      }
    });
  }

  it('incognito forces player passwords', async () => {
    const game = await createGame({...newGameConfigForTest(), players: TWO_PLAYERS, incognito: true, playerPasswords: false});

    expect(game.gameOptions.incognito).is.true;
    expect(game.gameOptions.playerPasswords).is.true;
  });

  it('incognito is off for solo', async () => {
    const game = await createGame({...newGameConfigForTest(), incognito: true});

    expect(game.gameOptions.incognito).is.false;
  });

  it('incognito is off unless asked for', async () => {
    const game = await createGame({...newGameConfigForTest(), players: TWO_PLAYERS});

    expect(game.gameOptions.incognito).is.false;
    expect(game.gameOptions.playerPasswords).is.false;
  });

  it('incognito ignores the form\'s first player', async () => {
    for (let i = 0; i < 20; i++) {
      const game = await createGame({...newGameConfigForTest(), players: FOUR_PLAYERS, incognito: true});

      expect(game.first).eq(game.playersInGenerationOrder[0]);
      expect(game.first).eq(game.players[0]);
    }
  });

  it('incognito shuffles seats', async () => {
    const orders = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const game = await createGame({...newGameConfigForTest(), players: FOUR_PLAYERS, incognito: true});
      orders.add(game.players.map((p) => p.name).join());
    }

    expect(orders.size).is.greaterThan(1);
  });

  // Stores a copy of `source` as the game to clone, since cloning rewrites the stored game.
  function storeCloneSource(source: IGame) {
    const database = new InMemoryDatabase();
    database.games.set(source.id, [source.serialize()]);
    setTestDatabase(database);
  }

  it('incognito clone of an incognito game shuffles seats and ignores the form\'s first player', async () => {
    const orders = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const [source] = testGame(4, {incognito: true});
      storeCloneSource(source);
      source.phase = Phase.END;
      const game = await createGame({...newGameConfigForTest(), players: FOUR_PLAYERS, incognito: false, clonedGamedId: source.id}, source);

      expect(game.gameOptions.incognito).is.true;
      expect(game.first).eq(game.players[0]);
      orders.add(game.players.map((p) => p.name).join());
    }

    expect(orders.size).is.greaterThan(1);
  });

  it('clone keeps the card rebalance of its source', async () => {
    const [source] = testGame(4, {cardRebalance: 1});
    storeCloneSource(source);
    const game = await createGame({...newGameConfigForTest(), players: FOUR_PLAYERS, cardRebalance: 3, clonedGamedId: source.id}, source);

    expect(game.gameOptions.cardRebalance).eq(1);
  });

  it('seats the bots of the clone, not those of its source', async () => {
    const [source, , player2] = testGame(2);
    player2.isBot = true;
    player2.botLevel = 3;
    storeCloneSource(source);

    const game = await createGame({...newGameConfigForTest(), players: [{...PERSON_AND_BOT[1], botLevel: 1}, PERSON_AND_BOT[0]], clonedGamedId: source.id}, source);

    expect(game.players.map((player) => player.isBot)).deep.eq([true, false]);
    expect(game.players.map((player) => player.botLevel)).deep.eq([1, undefined]);
  });

  for (const run of [
    {source: 'other expansions', options: {expansions: {venus: true}}, beginner: false, expected: 'Computer players can only play the base game'},
    {source: 'fast mode', options: {fastModeOption: true}, beginner: false, expected: 'fast mode'},
    {source: 'beginner corporation', options: {}, beginner: true, expected: 'the beginner corporation'},
    {source: 'beginner with an initial draft', options: {initialDraftVariant: true}, beginner: true, expected: undefined},
  ] as const) {
    it('decides whether bots can play a clone ' + JSON.stringify(run), async () => {
      const [source, player] = testGame(2, run.options);
      player.beginner = run.beginner;
      storeCloneSource(source);

      await postConfig({...newGameConfigForTest(), players: PERSON_AND_BOT, clonedGamedId: source.id});

      expect(res.statusCode).eq(run.expected === undefined ? statusCode.ok : statusCode.badRequest);
      if (run.expected !== undefined) {
        expect(res.content).contains(run.expected);
      }
    });
  }

  it('refuses to clone an incognito game that is still running', async () => {
    const [source] = testGame(2, {incognito: true});
    storeCloneSource(source);
    source.phase = Phase.ACTION;
    await scaffolding.ctx.gameLoader.add(source);
    await postConfig({...newGameConfigForTest(), players: TWO_PLAYERS, clonedGamedId: source.id});

    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).contains('An incognito game can be cloned only after it ends');
  });

  it('refuses to clone an incognito game that the loader does not serve, by its first save', async () => {
    const [source] = testGame(2, {incognito: true});
    storeCloneSource(source);
    await postConfig({...newGameConfigForTest(), players: TWO_PLAYERS, clonedGamedId: source.id});

    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).contains('An incognito game can be cloned only after it ends');
  });

  it('clone of a normal game ignores the request\'s incognito flag', async () => {
    for (let i = 0; i < 10; i++) {
      const [source] = testGame(4);
      storeCloneSource(source);
      const game = await createGame({...newGameConfigForTest(), players: FOUR_PLAYERS, incognito: true, clonedGamedId: source.id});

      expect(game.gameOptions.incognito).is.false;
      expect(game.players.map((p) => p.name)).deep.eq(['a', 'b', 'c', 'd']);
      expect(game.first.name).eq('c');
    }
  });

  it('creator response is the masked model', async () => {
    let seatOrderDiffered = false;
    for (let i = 0; i < 20; i++) {
      req = new MockRequest();
      res = new MockResponse();
      scaffolding = new RouteTestScaffolding(req);
      await postConfig({...newGameConfigForTest(), players: FOUR_PLAYERS, incognito: true});
      const model = JSON.parse(res.content) as SimpleGameModel;
      const game = (await scaffolding.ctx.gameLoader.getGame(model.id))!;

      expect(model.players.map((p) => p.name)).deep.eq(['a', 'b', 'c', 'd']);
      expect(model.players.map((p) => p.color)).deep.eq(['neutral', 'neutral', 'neutral', 'neutral']);
      expect(model.activePlayer).eq('neutral');
      expect(model.players.map((p) => p.id)).members(game.players.map((p) => p.id));
      seatOrderDiffered ||= game.players.map((p) => p.name).join() !== 'a,b,c,d';
    }

    expect(seatOrderDiffered).is.true;
  });

  it('creator response lists the seats with their colors without incognito', async () => {
    req = new MockRequest();
    res = new MockResponse();
    scaffolding = new RouteTestScaffolding(req);
    await postConfig({...newGameConfigForTest(), players: FOUR_PLAYERS});
    const model = JSON.parse(res.content) as SimpleGameModel;

    expect(model.players.map((p) => p.name)).deep.eq(['c', 'd', 'a', 'b']);
    expect(model.players.map((p) => p.color)).deep.eq(['yellow', 'green', 'red', 'blue']);
    expect(model.activePlayer).eq('yellow');
  });

  it('rejects an incognito game whose players share a name', async () => {
    for (const [label, second] of [['same', 'a'], ['other case', 'A'], ['padded', ' a ']]) {
      req = new MockRequest();
      res = new MockResponse();
      scaffolding = new RouteTestScaffolding(req);
      const players = [TWO_PLAYERS[0], {...TWO_PLAYERS[1], name: second}];
      await postConfig({...newGameConfigForTest(), players, incognito: true});

      expect(res.statusCode, label).eq(statusCode.badRequest);
      expect(res.content, label).contains('Player names must be different in an incognito game');
    }
  });

  it('rejects an incognito game in which a person has the name of a bot', async () => {
    const players = [{...PERSON_AND_BOT[0], name: 'b (computer)'}, PERSON_AND_BOT[1]];
    await postConfig({...newGameConfigForTest(), players, incognito: true});

    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).contains('Player names must be different in an incognito game');
  });

  it('rejects a clone of an incognito game whose players share a name', async () => {
    const [source] = testGame(2, {incognito: true});
    storeCloneSource(source);
    source.phase = Phase.END;
    await scaffolding.ctx.gameLoader.add(source);
    const players = [TWO_PLAYERS[0], {...TWO_PLAYERS[1], name: 'a'}];
    await postConfig({...newGameConfigForTest(), players, incognito: false, clonedGamedId: source.id});

    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).contains('Player names must be different in an incognito game');
  });

  it('reads no player name without incognito', async () => {
    const players = [TWO_PLAYERS[0], {...TWO_PLAYERS[1], name: undefined}];
    await postConfig({...newGameConfigForTest(), players});

    expect(res.statusCode, res.content).eq(statusCode.ok);
  });

  it('allows players to share a name without incognito', async () => {
    const players = [TWO_PLAYERS[0], {...TWO_PLAYERS[1], name: 'a'}];
    const game = await createGame({...newGameConfigForTest(), players});

    expect(game.players.map((p) => p.name)).deep.eq(['a', 'a']);
  });

  it('keeps the seats and the first player in order without incognito', async () => {
    const game = await createGame({...newGameConfigForTest(), players: FOUR_PLAYERS});

    expect(game.players.map((p) => p.name)).deep.eq(['a', 'b', 'c', 'd']);
    expect(game.first.name).eq('c');
  });

  it('treats a truthy non-boolean tournament flag as a tournament game', async () => {
    const config = {
      ...newGameConfigForTest(),
      players: [
        {name: 'a', color: 'red', beginner: false, handicap: 3, first: true},
        {name: 'b', color: 'blue', beginner: false, handicap: 0, first: false},
      ],
      expansions: {...newGameConfigForTest().expansions, tournament: 1 as unknown as boolean},
      undoOption: true,
    };
    await postConfig(config);

    expect(res.statusCode).eq(statusCode.ok);
    const model = JSON.parse(res.content) as SimpleGameModel;
    const game = await scaffolding.ctx.gameLoader.getGame(model.id);
    expect(game!.gameOptions.expansions.tournament).is.true;
    expect(game!.players.map((p) => p.handicap)).deep.eq([0, 0]);
  });

  it('gives a tournament game of several players a judge id only when asked', async () => {
    const base = {...newGameConfigForTest(), players: TWO_PLAYERS};
    const tournamentExpansions = {...base.expansions, tournament: true};
    const configs = [
      {...base, expansions: tournamentExpansions, judgeLink: true},
      {...base, expansions: tournamentExpansions},
      {...base, judgeLink: true},
      {...base, players: base.players.slice(0, 1), expansions: tournamentExpansions, judgeLink: true},
    ];
    const judgeIds: Array<string | undefined> = [];
    const responseJudgeIds: Array<string | undefined> = [];
    for (const config of configs) {
      req = new MockRequest();
      res = new MockResponse();
      scaffolding = new RouteTestScaffolding(req);
      await postConfig(config);
      expect(res.statusCode).eq(statusCode.ok);
      const model = JSON.parse(res.content) as SimpleGameModel;
      const game = await scaffolding.ctx.gameLoader.getGame(model.id);
      judgeIds.push(game!.judgeId);
      responseJudgeIds.push(model.judgeId);
    }
    expect(isJudgeId(judgeIds[0]!)).is.true;
    expect(judgeIds[1]).is.undefined;
    expect(judgeIds[2]).is.undefined;
    expect(judgeIds[3]).is.undefined;
    // The organizer's create-game response carries the judge link.
    expect(responseJudgeIds[0]).eq(judgeIds[0]);
  });

  it('keeps Player undo in a tournament game, with or without a judge link', async () => {
    const base = newGameConfigForTest();
    const two = [
      {name: 'a', color: 'red', beginner: false, handicap: 0, first: true},
      {name: 'b', color: 'blue', beginner: false, handicap: 0, first: false},
    ];
    const expansions = {...base.expansions, tournament: true};
    for (const players of [two, two.slice(0, 1)]) {
      for (const judgeLink of [true, false]) {
        req = new MockRequest();
        res = new MockResponse();
        scaffolding = new RouteTestScaffolding(req);
        const label = `${players.length} players, judge link ${judgeLink}`;
        await postConfig({...base, expansions, players: [...players], undoOption: true, judgeLink});

        expect(res.statusCode, label).eq(statusCode.ok);
        const model = JSON.parse(res.content) as SimpleGameModel;
        const game = await scaffolding.ctx.gameLoader.getGame(model.id);
        const options = game!.gameOptions;
        expect(options.undoOption, label).is.true;
        expect(options.judgeUndo, label).eq(judgeLink && players.length > 1);
        expect(options.playerPasswords, label).is.true;
      }
    }
  });

  it('gives a game judge undo with the tournament preset and a judge link, whatever judge undo says', async () => {
    const base = {...newGameConfigForTest(), players: TWO_PLAYERS};
    const tournamentExpansions = {...base.expansions, tournament: true};
    for (const tournament of [true, false]) {
      for (const judgeLink of [true, false]) {
        for (const judgeUndo of [true, false, undefined]) {
          req = new MockRequest();
          res = new MockResponse();
          scaffolding = new RouteTestScaffolding(req);
          await postConfig({...base, expansions: tournament ? tournamentExpansions : base.expansions, judgeLink, judgeUndo} as NewGameConfig);
          expect(res.statusCode).eq(statusCode.ok);
          const model = JSON.parse(res.content) as SimpleGameModel;
          const game = await scaffolding.ctx.gameLoader.getGame(model.id);
          expect(game!.gameOptions.judgeUndo, `${tournament} ${judgeLink} ${judgeUndo}`).eq(tournament && judgeLink);
        }
      }
    }
  });

  it('keeps handicap in non-tournament games', async () => {
    const config = {
      ...newGameConfigForTest(),
      players: [{name: 'a', color: 'red', beginner: false, handicap: 3, first: true}],
    };
    await postConfig(config);

    expect(res.statusCode).eq(statusCode.ok);
    const model = JSON.parse(res.content) as SimpleGameModel;
    const game = await scaffolding.ctx.gameLoader.getGame(model.id);
    expect(game!.players[0].handicap).eq(3);
  });

  const customMA = {
    milestones: ['Terraformer', 'Gardener', 'Builder', 'Mayor', 'Planner'],
    awards: ['Banker', 'Scientist', 'Thermalist', 'Miner', 'Celebrity'],
  };

  it('uses custom milestones and awards', async () => {
    await postConfig({...twoPlayerConfig, randomMA: RandomMAOptionType.MANUAL, customMA});
    expect(res.statusCode).eq(statusCode.ok);
    const model = JSON.parse(res.content) as SimpleGameModel;
    const game = await scaffolding.ctx.gameLoader.getGame(model.id);
    expect(game!.milestones.map((m) => m.name)).deep.eq(customMA.milestones);
    expect(game!.awards.map((a) => a.name)).deep.eq(customMA.awards);
  });

  it('rejects custom milestones and awards of the wrong size', async () => {
    await postConfig({...twoPlayerConfig, randomMA: RandomMAOptionType.MANUAL, customMA: {...customMA, awards: ['Banker']}});
    expect(res.statusCode).eq(statusCode.internalServerError);
    expect(res.content).contains('You must have between 3 and 8 custom awards');
  });

  it('rejects custom milestones and awards from missing expansions', async () => {
    await postConfig({
      ...twoPlayerConfig,
      expansions: {...twoPlayerConfig.expansions, turmoil: false},
      randomMA: RandomMAOptionType.MANUAL,
      customMA: {...customMA, awards: ['Banker', 'Scientist', 'Thermalist', 'Miner', 'Politician']},
    });
    expect(res.statusCode).eq(statusCode.internalServerError);
    expect(res.content).contains('Politician needs the Turmoil expansion');
  });

  it('discards manual milestones and awards in a tournament game', async () => {
    const expansions = {...newGameConfigForTest().expansions, tournament: true};
    await postConfig({...newGameConfigForTest(), players: TWO_PLAYERS, expansions, randomMA: RandomMAOptionType.MANUAL, customMA});
    expect(res.statusCode).eq(statusCode.ok);
    const model = JSON.parse(res.content) as SimpleGameModel;
    const game = await scaffolding.ctx.gameLoader.getGame(model.id);
    expect(game!.gameOptions.randomMA).eq(RandomMAOptionType.NONE);
    expect(game!.gameOptions.customMA).is.undefined;
    expect(game!.awards.map((a) => a.name)).does.not.include('Celebrity');
  });

  async function createdEscapeVelocity(escapeVelocity: object) {
    await postConfig({...newGameConfigForTest(), escapeVelocity});
    expect(res.statusCode).eq(statusCode.ok);
    const model = JSON.parse(res.content) as SimpleGameModel;
    const game = await scaffolding.ctx.gameLoader.getGame(model.id);
    return game?.gameOptions.escapeVelocity;
  }

  it('keeps valid escape velocity options', async () => {
    const options = {
      thresholdMinutes: 35,
      bonusSectionsPerAction: 2,
      penaltyPeriodMinutes: 3,
      penaltyVPPerPeriod: 1,
    };
    expect(await createdEscapeVelocity(options)).deep.eq(options);
  });

  const ESCAPE_VELOCITY = {thresholdMinutes: 35, bonusSectionsPerAction: 2, penaltyPeriodMinutes: 3, penaltyVPPerPeriod: 1};
  for (const run of [
    {players: 'people', tournament: true, clone: false, expected: ESCAPE_VELOCITY},
    {players: 'people', tournament: false, clone: true, expected: ESCAPE_VELOCITY},
    {players: 'bot', tournament: false, clone: false, expected: undefined},
    {players: 'bot', tournament: true, clone: false, expected: undefined},
    {players: 'bot', tournament: false, clone: true, expected: undefined},
  ] as const) {
    it('has no escape velocity with a bot at the table ' + JSON.stringify(run), async () => {
      const [source] = testGame(2, {escapeVelocity: ESCAPE_VELOCITY});
      storeCloneSource(source);
      const config = newGameConfigForTest();

      const game = await createGame({
        ...config,
        players: run.players === 'bot' ? PERSON_AND_BOT : TWO_PLAYERS,
        expansions: {...config.expansions, tournament: run.tournament},
        escapeVelocity: ESCAPE_VELOCITY,
        clonedGamedId: run.clone ? source.id : undefined,
      }, source);

      expect(game.gameOptions.escapeVelocity).deep.eq(run.expected);
    });
  }

  it('replaces invalid escape velocity options with defaults', async () => {
    expect(await createdEscapeVelocity({
      thresholdMinutes: '35',
      bonusSectionsPerAction: 'x',
      penaltyPeriodMinutes: '',
      penaltyVPPerPeriod: 1,
    })).deep.eq({
      thresholdMinutes: 35,
      bonusSectionsPerAction: 2,
      penaltyPeriodMinutes: 1,
      penaltyVPPerPeriod: 1,
    });
  });

  it('rejects negative escape velocity options', async () => {
    await postConfig({
      ...newGameConfigForTest(),
      escapeVelocity: {
        thresholdMinutes: -5,
        bonusSectionsPerAction: 2,
        penaltyPeriodMinutes: 2,
        penaltyVPPerPeriod: 1,
      },
    });
    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).contains('Escape Velocity values cannot be negative');
  });

  // Issues one create-game POST against `handler`, using fresh request/response objects,
  // reusing `scaffolding.ctx` (and therefore its ip and clock) across calls.
  function postGame(handler: ApiCreateGame, request: MockRequest, response: MockResponse, config: object = newGameConfigForTest()) {
    request.method = 'POST';
    const post = handler.processRequest(request, response, scaffolding.ctx);
    const emit = Promise.resolve().then(() => {
      request.emitString(JSON.stringify(config));
      request.emitter.emit('end');
    });
    return Promise.all([emit, post]);
  }

  it('a quota handler does not block while under its limit', async () => {
    const apiCreateGame = new ApiCreateGame([{limit: 1, perMs: 120_000}]);

    const req1 = new MockRequest();
    const res1 = new MockResponse();
    await postGame(apiCreateGame, req1, res1);
    expect(res1.statusCode).not.eq(statusCode.tooManyRequests);
  });

  it('a quota handler blocks once its limit is exceeded', async () => {
    const apiCreateGame = new ApiCreateGame([{limit: 1, perMs: 120_000}]);

    const req1 = new MockRequest();
    const res1 = new MockResponse();
    await postGame(apiCreateGame, req1, res1);
    expect(res1.statusCode).not.eq(statusCode.tooManyRequests);

    const req2 = new MockRequest();
    const res2 = new MockResponse();
    await postGame(apiCreateGame, req2, res2);
    expect(res2.statusCode).eq(statusCode.tooManyRequests);
    expect(res2.content).eq('Quota exceeded');
  });

  it('a rejected game does not count against the quota', async () => {
    const apiCreateGame = new ApiCreateGame([{limit: 1, perMs: 120_000}]);

    const req1 = new MockRequest();
    const res1 = new MockResponse();
    await postGame(apiCreateGame, req1, res1, {...newGameConfigForTest(), boards: []});
    expect(res1.statusCode).eq(statusCode.badRequest);

    const req2 = new MockRequest();
    const res2 = new MockResponse();
    await postGame(apiCreateGame, req2, res2);
    expect(res2.statusCode).eq(statusCode.ok);
  });

  it('two quota handlers do not block while both are under their limits', async () => {
    const apiCreateGame = new ApiCreateGame([{limit: 99999, perMs: 1}, {limit: 99999, perMs: 1}]);

    const req1 = new MockRequest();
    const res1 = new MockResponse();
    await postGame(apiCreateGame, req1, res1);
    expect(res1.statusCode).not.eq(statusCode.tooManyRequests);
  });

  it('two quota handlers block when the first exceeds its limit and the second does not', async () => {
    const apiCreateGame = new ApiCreateGame([{limit: 1, perMs: 120_000}, {limit: 99999, perMs: 1}]);

    const req1 = new MockRequest();
    const res1 = new MockResponse();
    await postGame(apiCreateGame, req1, res1);
    expect(res1.statusCode).not.eq(statusCode.tooManyRequests);

    const req2 = new MockRequest();
    const res2 = new MockResponse();
    await postGame(apiCreateGame, req2, res2);
    expect(res2.statusCode).eq(statusCode.tooManyRequests);
    expect(res2.content).eq('Quota exceeded');
  });

  it('two quota handlers block when the first does not exceed its limit but the second does', async () => {
    const apiCreateGame = new ApiCreateGame([{limit: 99999, perMs: 1}, {limit: 1, perMs: 120_000}]);

    const req1 = new MockRequest();
    const res1 = new MockResponse();
    await postGame(apiCreateGame, req1, res1);
    expect(res1.statusCode).not.eq(statusCode.tooManyRequests);

    const req2 = new MockRequest();
    const res2 = new MockResponse();
    await postGame(apiCreateGame, req2, res2);
    expect(res2.statusCode).eq(statusCode.tooManyRequests);
    expect(res2.content).eq('Quota exceeded');
  });

  it('elapsed time restores a blocked quota', async () => {
    const apiCreateGame = new ApiCreateGame([{limit: 1, perMs: 120_000}]);
    const clock = scaffolding.ctx.clock as FakeClock;

    const req1 = new MockRequest();
    const res1 = new MockResponse();
    await postGame(apiCreateGame, req1, res1);
    expect(res1.statusCode).not.eq(statusCode.tooManyRequests);

    const req2 = new MockRequest();
    const res2 = new MockResponse();
    await postGame(apiCreateGame, req2, res2);
    expect(res2.statusCode).eq(statusCode.tooManyRequests);

    clock.millis += 120_001;

    const req3 = new MockRequest();
    const res3 = new MockResponse();
    await postGame(apiCreateGame, req3, res3);
    expect(res3.statusCode).not.eq(statusCode.tooManyRequests);
  });

  it('creates a MarsBot game', async () => {
    await postConfig({...newGameConfigForTest(), automa: {enabled: true}});

    const game = await createdGame();
    expect(game.marsBot).is.not.undefined;
  });

  for (const run of [
    {automa: false, expected: statusCode.ok},
    {automa: true, expected: statusCode.badRequest},
  ] as const) {
    it('leaves Mons Insurance out of the custom corporations it counts in a MarsBot game, ' + JSON.stringify(run), async () => {
      await postConfig({
        ...newGameConfigForTest(),
        automa: {enabled: run.automa},
        customCorporationsList: [CardName.MONS_INSURANCE],
        startingCorporations: 1,
      });

      expect(res.statusCode).eq(run.expected);
    });
  }

  it('rejects MarsBot with more than one player', async () => {
    await postConfig({...twoPlayerConfig, automa: {enabled: true}});

    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).contains('MarsBot plays against one player only');
  });

  it('ignores an automa that is not a boolean', async () => {
    await postConfig({...twoPlayerConfig, automa: {enabled: 'yes'}});

    const game = await createdGame();
    expect(game.gameOptions.automa.enabled).is.false;
    expect(game.marsBotPlayer).is.undefined;
  });

  it('rejects what MarsBot cannot play', async () => {
    await postConfig({...newGameConfigForTest(), boards: [BoardName.HELLAS], draftVariant: true, automa: {enabled: true}});

    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).contains('MarsBot cannot play with: Hellas, Draft variant');
  });

  it('rejects an empty board list', async () => {
    await postConfig({...newGameConfigForTest(), boards: []});
    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).contains('Must select at least one board');
  });

  for (const run of [
    {cardRebalance: undefined, tournament: false, expected: 0},
    {cardRebalance: 2, tournament: false, expected: 2},
    {cardRebalance: 3, tournament: true, expected: 3},
  ] as const) {
    it('card rebalance ' + JSON.stringify(run), async () => {
      const base = newGameConfigForTest();
      await postConfig({...base, expansions: {...base.expansions, tournament: run.tournament}, cardRebalance: run.cardRebalance});
      const model = JSON.parse(res.content) as SimpleGameModel;
      const game = await scaffolding.ctx.gameLoader.getGame(model.id);
      expect(game?.gameOptions.cardRebalance).eq(run.expected);
    });
  }

  for (const cardRebalance of [4, '3', null]) {
    it('rejects card rebalance ' + JSON.stringify(cardRebalance), async () => {
      await postConfig({...newGameConfigForTest(), cardRebalance});
      expect(res.statusCode).eq(statusCode.badRequest);
      expect(res.content).contains('Card rebalance must be 0, 1, 2 or 3');
    });
  }

  for (const run of [
    {seats: [2, 5], botLevel: undefined, expected: [2, 5]},
    {seats: [undefined, undefined], botLevel: undefined, expected: [HARDEST_BOT_LEVEL, HARDEST_BOT_LEVEL]},
    // An older page sends one level for all
    {seats: [undefined, undefined], botLevel: 3, expected: [3, 3]},
    {seats: [undefined, 5], botLevel: 3, expected: [3, 5]},
  ]) {
    it('levels of the bots ' + JSON.stringify(run), async () => {
      const players = [
        {...PERSON_AND_BOT[0], botLevel: 1},
        {...PERSON_AND_BOT[1], botLevel: run.seats[0]},
        {...FIFTH_BOT, name: 'c', botLevel: run.seats[1]},
      ];
      const game = await createGame({...newGameConfigForTest(), players, botLevel: run.botLevel});

      expect(game.players.map((player) => player.botLevel)).deep.eq([undefined, ...run.expected]);
      const lines = game.gameLog.filter(({message}) => message === 'Level of ${0}: ${1}. ${2}').map(({data}) => data.map(({value}) => value));
      expect(lines).deep.eq(run.expected.map((level, i) => [['blue', 'black'][i], String(level), BOT_LEVELS[level - 1].name]));
    });
  }

  for (const botLevel of [0, BOT_LEVELS.length + 1, 1.5, '3', null]) {
    for (const seat of ['one bot', 'all bots']) {
      it(`rejects the level of ${seat} ${JSON.stringify(botLevel)}`, async () => {
        const [person, bot] = PERSON_AND_BOT;
        await postConfig({...newGameConfigForTest(), ...(seat === 'one bot' ? {players: [person, {...bot, botLevel}]} : {players: PERSON_AND_BOT, botLevel})});
        expect(res.statusCode).eq(statusCode.badRequest);
        expect(res.content).contains('The level of computer players must be from 1 to');
      });
    }
  }

  it('login required, refuses a creator who is not logged in', async () => {
    scaffolding.ctx.requireLoginEnabled = true;
    await postConfig({...newGameConfigForTest(), experiment: {auth: true}});
    expect(res.statusCode).eq(statusCode.forbidden);
  });

  it('login required, creates the game for a logged-in creator', async () => {
    scaffolding.ctx.requireLoginEnabled = true;
    scaffolding.ctx.user = {id: 'discord:111', provider: 'discord', name: 'alice'};
    await postConfig({...newGameConfigForTest(), experiment: {auth: true}});
    expect(res.statusCode).eq(statusCode.ok);
    const model = JSON.parse(res.content) as SimpleGameModel;
    const game = await scaffolding.ctx.gameLoader.getGame(model.id);
    expect(game!.gameOptions.experiment).deep.eq({auth: true});
    expect(game!.players[0].user).is.undefined;
  });

  it('login required, turned off for the server, creates a normal game', async () => {
    await postConfig({...newGameConfigForTest(), experiment: {auth: true}});
    expect(res.statusCode).eq(statusCode.ok);
    const model = JSON.parse(res.content) as SimpleGameModel;
    const game = await scaffolding.ctx.gameLoader.getGame(model.id);
    expect(game!.gameOptions.experiment).is.undefined;
  });

  it('login required, ignores player names and handicaps', async () => {
    scaffolding.ctx.requireLoginEnabled = true;
    scaffolding.ctx.user = {id: 'discord:111', provider: 'discord', name: 'alice'};
    const config = newGameConfigForTest();
    config.players[0].handicap = 5;
    await postConfig({...config, experiment: {auth: true}});
    expect(res.statusCode).eq(statusCode.ok);
    const model = JSON.parse(res.content) as SimpleGameModel;
    const game = await scaffolding.ctx.gameLoader.getGame(model.id);
    expect(game!.players[0].name).eq('Blue');
    expect(game!.players[0].handicap).eq(0);
  });
});
