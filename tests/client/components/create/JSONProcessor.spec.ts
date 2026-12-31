import {expect} from 'chai';
import {JSONProcessor} from '@/client/components/create/JSONProcessor';
import {defaultCreateGameModel} from '@/client/components/create/defaultCreateGameModel';
import {BoardName} from '@/common/boards/BoardName';
import {HARDEST_BOT_LEVEL} from '@/common/bot/BotLevel';
import {JSONObject} from '@/common/Types';
import {CreateGameModel} from '@/client/components/create/CreateGameModel';
import {CardName} from '@/common/cards/CardName';

type Case = {
  description: string,
  input: JSONObject,
  expected: CreateGameModel,
  expectedWarnings?: Array<string>,
}

const TEMPLATE_INPUT = {
  players: [
    {
      name: 'You',
      color: 'red',
      beginner: false,
      handicap: 0,
      first: false,
    },
  ],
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
  draftVariant: true,
  showVP: 'yours',
  customCorporationsList: [],
  customColoniesList: [],
  customPreludes: [],
  bannedCards: [],
  includedCards: [],
  board: BoardName.THARSIS,
  seed: 0.40189423667985547,
  solarPhaseOption: false,
  aresExtremeVariant: false,
  politicalAgendasExtension: 'Standard',
  undoOption: false,
  showTimers: true,
  fastModeOption: false,
  removeNegativeGlobalEventsOption: false,
  includeFanMA: false,
  modularMA: false,
  startingCorporations: 2,
  soloTR: false,
  initialDraft: false,
  preludeDraftVariant: false,
  ceosDraftVariant: false,
  randomMA: 'No randomization',
  shuffleMapOption: false,
  randomFirstPlayer: true,
  requiresVenusTrackCompletion: false,
  requiresMoonTrackCompletion: false,
  moonStandardProjectVariant: false,
  moonStandardProjectVariant1: false,
  altVenusBoard: false,
  escapeVelocityMode: false,
  escapeVelocityBonusSeconds: 2,
  twoCorpsVariant: false,
  customCeos: [],
  startingCeos: 3,
  startingPreludes: 4,
};

const TEMPLATE_EXPECTED: CreateGameModel = {
  firstIndex: 1,
  playersCount: 1,
  players: [
    {name: 'You', color: 'red', beginner: false, handicap: 0, first: false, botLevel: HARDEST_BOT_LEVEL},
    {name: '', color: 'green', beginner: false, handicap: 0, first: false, botLevel: HARDEST_BOT_LEVEL},
    {name: '', color: 'yellow', beginner: false, handicap: 0, first: false, botLevel: HARDEST_BOT_LEVEL},
    {name: '', color: 'blue', beginner: false, handicap: 0, first: false, botLevel: HARDEST_BOT_LEVEL},
    {name: '', color: 'black', beginner: false, handicap: 0, first: false, botLevel: HARDEST_BOT_LEVEL},
    {name: '', color: 'purple', beginner: false, handicap: 0, first: false, botLevel: HARDEST_BOT_LEVEL},
    {name: '', color: 'orange', beginner: false, handicap: 0, first: false, botLevel: HARDEST_BOT_LEVEL},
    {name: '', color: 'pink', beginner: false, handicap: 0, first: false, botLevel: HARDEST_BOT_LEVEL},
  ],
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
  draftVariant: true,
  initialDraft: false,
  goals: {type: 'board', random: {pool: 'maps', randomness: 'limited'}, selected: {milestones: [], awards: []}},
  randomFirstPlayer: true,
  showVP: 'yours',
  playerPasswords: false,
  judgeLink: false,
  incognito: false,
  showColoniesList: false,
  showCorporationList: false,
  showPreludesList: false,
  showBannedCards: false,
  showCeosList: false,
  clonedGameId: undefined,
  showIncludedCards: false,
  customColonies: [],
  customCorporations: [],
  customPreludes: [],
  bannedCards: [],
  includedCards: [],
  boards: [BoardName.THARSIS],
  cardRebalance: 0,
  seed: 0.40189423667985547,
  seededGame: false,
  solarPhaseOption: false,
  shuffleMapOption: false,
  aresExtremeVariant: false,
  politicalAgendasExtension: 'Standard',
  undoOption: false,
  showTimers: true,
  fastModeOption: false,
  removeNegativeGlobalEventsOption: false,
  startingCorporations: 2,
  soloTR: false,
  allOfficialExpansions: false,
  requiresVenusTrackCompletion: false,
  requiresMoonTrackCompletion: false,
  moonStandardProjectVariant: false,
  moonStandardProjectVariant1: false,
  altVenusBoard: false,
  escapeVelocityMode: false,
  escapeVelocityThreshold: 45,
  escapeVelocityBonusSeconds: 2,
  escapeVelocityPeriod: 1,
  escapeVelocityPenalty: 1,
  experiment: {},
  twoCorpsVariant: false,
  customCeos: [],
  startingCeos: 3,
  startingPreludes: 4,
  preludeDraftVariant: false,
  ceosDraftVariant: false,
  automa: false,
};

const cases: Array<Case> = [
  {
    description: 'sanity',
    input: TEMPLATE_INPUT,
    expected: TEMPLATE_EXPECTED,
  },
  {
    description: 'outdated custom corporation list',
    input: {
      ...TEMPLATE_INPUT,
      customCorporationsList: [CardName.ECOLINE],
    }, expected: {
      ...TEMPLATE_EXPECTED,
      customCorporations: [CardName.ECOLINE],
    },
  },
  {
    description: 'warns on unrecognized card names in custom lists',
    input: {
      ...TEMPLATE_INPUT,
      // 'Thorgate' and 'EcoLine' are old names; CardName.ECOLINE is canonical and should not warn
      customCorporationsList: ['Thorgate', 'EcoLine', CardName.ECOLINE],
      customPreludes: ['Bad Prelude Name'],
    },
    expected: {
      ...TEMPLATE_EXPECTED,
      customCorporations: ['Thorgate', 'EcoLine', CardName.ECOLINE] as Array<CardName>,
      customPreludes: ['Bad Prelude Name'] as unknown as Array<CardName>,
    },
    expectedWarnings: [
      "Old card name 'Thorgate' in customCorporations; use 'ThorGate'",
      "Old card name 'EcoLine' in customCorporations; use 'Ecoline'",
      "Unknown card name 'Bad Prelude Name' in customPreludes",
    ],
  },
  {
    description: 'ignores the Judge undo of settings saved while it was a separate option',
    input: {...TEMPLATE_INPUT, judgeLink: true, judgeUndo: true},
    expected: {...TEMPLATE_EXPECTED, judgeLink: true},
  },
  {
    description: 'incognito loads without a warning',
    input: {...TEMPLATE_INPUT, incognito: true},
    expected: {...TEMPLATE_EXPECTED, incognito: true},
  },
  {
    description: 'new escape velocity values',
    input: {
      ...TEMPLATE_INPUT,
      escapeVelocity: {
        thresholdMinutes: '35',
        bonusSectionsPerAction: 2,
        penaltyPeriodMinutes: 2,
        penaltyVPPerPeriod: 1,
      },
    },
    expected: {
      ...TEMPLATE_EXPECTED,
      escapeVelocityBonusSeconds: 2,
      escapeVelocityMode: true,
      escapeVelocityPenalty: 1,
      escapeVelocityPeriod: 2,
      escapeVelocityThreshold: 35,
    },
  },
  {
    description: 'invalid escape velocity values use defaults',
    input: {
      ...TEMPLATE_INPUT,
      escapeVelocity: {
        thresholdMinutes: '35',
        penaltyPeriodMinutes: '',
        penaltyVPPerPeriod: 3,
      },
    },
    expected: {
      ...TEMPLATE_EXPECTED,
      escapeVelocityBonusSeconds: 2,
      escapeVelocityMode: true,
      escapeVelocityPenalty: 3,
      escapeVelocityPeriod: 1,
      escapeVelocityThreshold: 35,
    },
  },
  {
    description: 'showVP',
    input: {
      ...TEMPLATE_INPUT,
      showVP: 'none',
    },
    expected: {
      ...TEMPLATE_EXPECTED,
      showVP: 'none',
    },
  },
  {
    description: 'showVP wins over legacy showOtherPlayersVP',
    input: {
      ...TEMPLATE_INPUT,
      showVP: 'none',
      showOtherPlayersVP: true,
    },
    expected: {
      ...TEMPLATE_EXPECTED,
      showVP: 'none',
    },
  },
  {
    description: 'empty boards loads as Tharsis',
    input: {
      ...TEMPLATE_INPUT,
      boards: [],
    },
    expected: {
      ...TEMPLATE_EXPECTED,
      boards: [BoardName.THARSIS],
    },
  },
  {
    description: 'renamed boards load under their current names',
    input: {
      ...TEMPLATE_INPUT,
      boards: ['vastitas borealis nova', 't. cimmeria', 'tharsis'],
    },
    expected: {
      ...TEMPLATE_EXPECTED,
      boards: [BoardName.VASTITAS_BOREALIS, BoardName.TERRA_CIMMERIA_FAN, BoardName.THARSIS],
    },
    expectedWarnings: [
      "Old board name 'vastitas borealis nova' in boards; use 'Vastitas Borealis'",
      "Old board name 't. cimmeria' in boards; use 'Terra Cimmeria Fan'",
      "Old board name 'tharsis' in boards; use 'Tharsis'",
    ],
  },
  {
    description: 'warns on unknown board names',
    input: {
      ...TEMPLATE_INPUT,
      boards: ['Mystery Board', BoardName.HELLAS],
    },
    expected: {
      ...TEMPLATE_EXPECTED,
      boards: [BoardName.HELLAS],
    },
    expectedWarnings: [
      "Unknown board name 'Mystery Board' in boards",
    ],
  },
];


describe('JSONProcessor', () => {
  for (const testCase of cases) {
    it(testCase.description, () => {
      const model = defaultCreateGameModel();
      const processor = new JSONProcessor(model);
      processor.applyJSON(testCase.input);

      expect(processor.warnings).deep.eq(testCase.expectedWarnings ?? []);
      expect(model).deep.eq(testCase.expected);
    });
  }

  it('converts legacy showOtherPlayersVP', () => {
    // Settings saved before showVP replaced showOtherPlayersVP.
    const input: JSONObject = {...TEMPLATE_INPUT, showOtherPlayersVP: true};
    delete input.showVP;
    const model = defaultCreateGameModel();
    const processor = new JSONProcessor(model);
    processor.applyJSON(input);

    expect(processor.warnings).is.empty;
    expect(model).deep.eq({...TEMPLATE_EXPECTED, showVP: 'all'});
  });

  for (const run of [
    {botLevel: undefined, seats: [2, 5], expected: [2, 5], warnings: []},
    // Settings from before each computer player had a level
    {botLevel: 3, seats: [undefined, undefined], expected: [3, 3], warnings: []},
    {botLevel: undefined, seats: [undefined, undefined], expected: [HARDEST_BOT_LEVEL, HARDEST_BOT_LEVEL], warnings: []},
    {botLevel: 100, seats: [undefined, 2], expected: [HARDEST_BOT_LEVEL, 2], warnings: ['Unknown level of the computer players: 100']},
    {botLevel: 3, seats: [2, 100], expected: [2, 3], warnings: ['Unknown level of the computer players: 100']},
  ]) {
    it('levels of the computer players ' + JSON.stringify(run), () => {
      const model = defaultCreateGameModel();
      const processor = new JSONProcessor(model);
      const input: JSONObject = JSON.parse(JSON.stringify({
        ...TEMPLATE_INPUT,
        botLevel: run.botLevel,
        players: run.seats.map((botLevel, i) => ({name: '', color: ['red', 'blue'][i], beginner: false, handicap: 0, first: false, bot: true, botLevel})),
      }));
      processor.applyJSON(input);

      expect(processor.warnings).deep.eq(run.warnings);
      expect(model.players.slice(0, 2).map((player) => player.botLevel)).deep.eq(run.expected);
    });
  }

  it('rejects an unknown showVP', () => {
    const processor = new JSONProcessor(defaultCreateGameModel());
    expect(() => processor.applyJSON({...TEMPLATE_INPUT, showVP: 'some'})).to.throw('Unknown showVP value: some');
  });

  it('rejects a modularMA or includeFanMA that isn\'t a boolean', () => {
    for (const key of ['modularMA', 'includeFanMA']) {
      const processor = new JSONProcessor(defaultCreateGameModel());
      expect(() => processor.applyJSON({...TEMPLATE_INPUT, [key]: 'false'})).to.throw('false is not boolean');
    }
  });

  it('rejects a customMA without milestones and awards arrays of names', () => {
    const malformed = [
      'x',
      [],
      {},
      {milestones: 'x', awards: []},
      {milestones: [], awards: {}},
      {milestones: ['Gardener', 3], awards: []},
    ];
    for (const customMA of malformed) {
      const processor = new JSONProcessor(defaultCreateGameModel());
      expect(() => processor.applyJSON({...TEMPLATE_INPUT, randomMA: 'Manual', customMA}), JSON.stringify(customMA))
        .to.throw('customMA must have milestones and awards arrays of names');
    }
  });

  for (const run of [
    {automa: {enabled: true}, expected: true},
    {automa: {enabled: false}, expected: false},
    {automa: undefined, expected: false},
  ] as const) {
    it('loads whether MarsBot plays ' + JSON.stringify(run), () => {
      const model = {...defaultCreateGameModel(), automa: true};
      const processor = new JSONProcessor(model);
      processor.applyJSON({...TEMPLATE_INPUT, ...(run.automa && {automa: run.automa})});

      expect(processor.warnings).is.empty;
      expect(model.automa).eq(run.expected);
    });
  }
});
