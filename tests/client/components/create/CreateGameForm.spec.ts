import {mount, shallowMount} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {expect} from 'chai';
import CreateGameForm from '@/client/components/create/CreateGameForm.vue';
import {createGameSettingsStorage} from '@/client/components/create/createGameSettingsStorage';
import {useFakeLocalStorage} from '../FakeLocalStorage';
import {BoardName} from '@/common/boards/BoardName';
import {HARDEST_BOT_LEVEL} from '@/common/bot/BotLevel';
import BotLevelSelect from '@/client/components/create/BotLevelSelect.vue';
import {DEFAULT_EXPANSIONS} from '@/common/cards/GameModule';
import {JSONObject} from '@/common/Types';
import {defineComponent} from 'vue';
import {NewGameConfig} from '@/common/game/NewGameConfig';
import {CardName} from '@/common/cards/CardName';
import {CreateGameModel} from '@/client/components/create/CreateGameModel';
import {ValidationErrors} from '@/common/game/validateNewGameConfig';
import {ColonyName} from '@/common/colonies/ColonyName';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {PreferencesManager} from '@/client/utils/PreferencesManager';

const TOURNAMENT_BOARDS = [BoardName.THARSIS, BoardName.HELLAS, BoardName.ELYSIUM];

// Minimal serialized Create Game payload used by settings restore tests.
function createNewGameConfig(overrides: JSONObject = {}): NewGameConfig & JSONObject {
  // Not ideal but is fine for the tests.
  const config: Partial<NewGameConfig> = {
    players: [
      {name: 'Alice', color: 'red', beginner: false, handicap: 0, first: false},
      {name: 'Bob', color: 'blue', beginner: false, handicap: 0, first: true},
    ],
    expansions: DEFAULT_EXPANSIONS,
    boards: [BoardName.HELLAS],
    draftVariant: false,
    solarPhaseOption: true,
    ...overrides,
  };
  return config as NewGameConfig & JSONObject;
}

/*
 * Returns `count` distinct card names of any type.
 *
 * Suitable only for checks that count a list's cards.
 */
function cardNames(count: number): Array<CardName> {
  return Object.values(CardName).slice(0, count);
}

/*
 * Returns the validation errors for a two-player game after `setup` adjusts the form.
 */
function validateTwoPlayerGame(setup: (model: CreateGameModel) => void): ValidationErrors {
  const wrapper = shallowMount(CreateGameForm, {
    ...globalConfig,
  });
  const model = wrapper.vm as unknown as CreateGameModel;
  model.playersCount = 2;
  setup(model);
  return wrapper.vm.validationErrors;
}

describe('CreateGameForm', () => {
  useFakeLocalStorage();
  beforeEach(() => {
    PreferencesManager.resetForTest();
  });

  it('mounts without errors', () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    expect(wrapper.exists()).to.be.true;
  });

  type CreateGameVm = InstanceType<typeof CreateGameForm>;

  function expectTournamentLocks(vm: CreateGameVm) {
    expect(vm.fastModeOption).eq(false);
    expect(vm.showVP).eq('yours');
    expect(vm.playerPasswords).eq(true);
    for (const player of vm.players) {
      expect(player.handicap).eq(0);
    }
    for (const flag of ['showCorporationList', 'showPreludesList', 'showColoniesList',
      'showCeosList', 'showBannedCards', 'showIncludedCards'] as const) {
      expect(vm[flag], flag).eq(false);
    }
    for (const list of ['customCorporations', 'customPreludes', 'customColonies',
      'customCeos', 'bannedCards', 'includedCards'] as const) {
      expect(vm[list], list).is.empty;
    }
    expect(vm.expansions.prelude).eq(false);
    expect(vm.expansions.extras).eq(false);
    expect(vm.goals.type).eq('board');
  }

  function seedLockedFields(vm: CreateGameVm) {
    vm.undoOption = true;
    vm.fastModeOption = true;
    vm.showVP = 'all';
    vm.playerPasswords = false;
    vm.players[0].handicap = 4;
    vm.showCorporationList = true;
    vm.showBannedCards = true;
    vm.showIncludedCards = true;
    vm.customCorporations = [CardName.TERACTOR];
    vm.customPreludes = [CardName.DONATION];
    vm.customColonies = [ColonyName.EUROPA];
    vm.customCeos = [CardName.FLOYD];
    vm.bannedCards = [CardName.MINE];
    vm.includedCards = [CardName.MINE];
    vm.goals = {...vm.goals, type: 'manual', selected: {milestones: ['Terraformer'], awards: ['Banker']}};
  }

  it('applies tournament locks on first load', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();

    expectTournamentLocks(wrapper.vm);
    for (const id of ['#extras-checkbox', '#customCorps-checkbox', '#bannedCards-checkbox',
      '#includedCards-checkbox', '#showVP-none-radio', '#showVP-yours-radio', '#showVP-all-radio', '#fastMode-checkbox',
      '#playerPasswords-checkbox']) {
      expect(wrapper.find(id).attributes('disabled'), id).is.not.undefined;
    }
  });

  it('starts with every tournament board selected and Escape Velocity on', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const config: NewGameConfig | undefined = await wrapper.vm.serializeSettings();

    expect(config?.boards).deep.eq(TOURNAMENT_BOARDS);
    expect(config?.escapeVelocity).deep.eq({
      thresholdMinutes: 45,
      bonusSectionsPerAction: 2,
      penaltyPeriodMinutes: 1,
      penaltyVPPerPeriod: 1,
    });
  });

  it('starts without rebalanced cards and bots and sends the chosen level, with or without tournament rules', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const settings = await wrapper.vm.serializeSettings();
    expect(settings?.cardRebalance).eq(0);
    expect(settings?.players.some((player) => player.bot)).is.false;

    for (const [tournament, cardRebalance] of [[true, 1], [false, 2], [true, 3], [false, 0]] as const) {
      wrapper.vm.expansions.tournament = tournament;
      await wrapper.vm.$nextTick();
      await wrapper.find(`#cardRebalance-${cardRebalance}-radio`).setValue();
      expect((await wrapper.vm.serializeSettings())?.cardRebalance, String(cardRebalance)).eq(cardRebalance);
    }
  });

  it('restores the card rebalance of the last game', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    createGameSettingsStorage.save(createNewGameConfig({cardRebalance: 2}));

    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    expect(wrapper.vm.cardRebalance).eq(2);
  });

  it('locks the milestones and awards button in a tournament game', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig, global: {...globalConfig.global, stubs: {GoalButton: false}}});
    await wrapper.vm.$nextTick();

    const button = wrapper.find('#maSelector-checkbox');
    expect(button.attributes('disabled')).is.not.undefined;

    wrapper.vm.expansions.tournament = false;
    await wrapper.vm.$nextTick();

    expect(button.attributes('disabled')).is.undefined;
  });

  it('applies tournament locks when tournament is switched back on', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const vm = wrapper.vm;

    vm.expansions.tournament = false;
    await wrapper.vm.$nextTick();
    vm.expansions.prelude = true;
    vm.expansions.extras = true;
    seedLockedFields(vm);
    await wrapper.vm.$nextTick();

    vm.expansions.tournament = true;
    await wrapper.vm.$nextTick();

    expectTournamentLocks(vm);
  });

  it('ticks Player undo by default and leaves it to the creator in tournament mode', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const vm = wrapper.vm;
    expect(vm.expansions.tournament).eq(true);
    expect(wrapper.find('#undo-checkbox').attributes('disabled')).is.undefined;
    expect(vm.undoOption).eq(true);

    await wrapper.find('#undo-checkbox').setValue(false);
    expect(vm.undoOption).eq(false);

    vm.expansions.tournament = false;
    await wrapper.vm.$nextTick();
    vm.expansions.tournament = true;
    await wrapper.vm.$nextTick();

    expect(vm.undoOption).eq(false);
  });

  // The class is what keeps the note from widening the column (see create_game_form.less).
  it('shows the Player undo note as a note inside the options column while Player undo is ticked', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const column = wrapper.find('#undo-checkbox').element.closest('.create-game-page-column');

    expect(column?.querySelectorAll('.create-game-option-note')).has.length(1);

    await wrapper.find('#undo-checkbox').setValue(false);

    expect(wrapper.find('.create-game-option-note').exists()).eq(false);
  });

  it('does not keep tournament player passwords when tournament is switched off', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const vm = wrapper.vm;
    expect(vm.playerPasswords).eq(true);

    vm.expansions.tournament = false;
    await wrapper.vm.$nextTick();

    expect(vm.playerPasswords).eq(false);
  });

  it('restores player passwords from a saved non-tournament config', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    createGameSettingsStorage.save(createNewGameConfig({
      expansions: {...DEFAULT_EXPANSIONS, tournament: false},
      playerPasswords: true,
    }));

    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    const vm = wrapper.vm;
    expect(vm.expansions.tournament).eq(false);
    expect(vm.playerPasswords).eq(true);
  });

  it('defaults player passwords off when restoring a saved non-tournament config without the key', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    createGameSettingsStorage.save(createNewGameConfig({
      expansions: {...DEFAULT_EXPANSIONS, tournament: false},
    }));

    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    const vm = wrapper.vm;
    expect(vm.expansions.tournament).eq(false);
    expect(vm.playerPasswords).eq(false);
  });

  it('ticks and locks player passwords for a multiplayer game with Player undo', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const vm = wrapper.vm;
    vm.expansions.tournament = false;
    await wrapper.vm.$nextTick();
    vm.playerPasswords = false;

    for (const [label, playersCount, undoOption, forced] of [
      ['two players, undo', 2, true, true],
      ['two players, no undo', 2, false, false],
      ['solo, undo', 1, true, false],
    ] as const) {
      vm.playersCount = playersCount;
      vm.undoOption = undoOption;
      await wrapper.vm.$nextTick();
      const box = wrapper.find('#playerPasswords-checkbox');
      if (playersCount === 1) {
        // The checkbox is only offered to a multiplayer game.
        expect(box.exists(), label).eq(false);
        expect(vm.newGameConfig.playerPasswords, label).eq(false);
        continue;
      }
      expect((box.element as HTMLInputElement).checked, label).eq(forced);
      expect(box.attributes('disabled') !== undefined, label).eq(forced);
      expect(vm.newGameConfig.playerPasswords, label).eq(forced);
      expect(wrapper.find('label[for="playerPasswords-checkbox"]').attributes('title')?.includes('Player undo'), label).eq(forced);
      // What the player chose stays what they chose.
      expect(vm.playerPasswords, label).eq(false);
    }
  });

  it('ticks and locks player passwords for a multiplayer incognito game', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const vm = wrapper.vm;
    vm.expansions.tournament = false;
    await wrapper.vm.$nextTick();
    vm.undoOption = false;
    vm.playerPasswords = false;
    vm.playersCount = 2;
    await wrapper.vm.$nextTick();

    expect(vm.newGameConfig).deep.include({incognito: false, playerPasswords: false});
    expect(wrapper.find('#playerPasswords-checkbox').attributes('disabled')).is.undefined;

    await wrapper.find('#incognito-checkbox').setValue(true);

    expect(vm.newGameConfig).deep.include({incognito: true, playerPasswords: true});
    expect(wrapper.find('.create-game-option-note').text()).includes('Hide opponents');
    const box = wrapper.find('#playerPasswords-checkbox');
    expect((box.element as HTMLInputElement).checked).eq(true);
    expect(box.attributes('disabled')).is.not.undefined;
    expect(wrapper.find('label[for="playerPasswords-checkbox"]').attributes('title')).includes('Incognito');
    // What the player chose stays what they chose.
    expect(vm.playerPasswords).eq(false);

    await wrapper.find('#incognito-checkbox').setValue(false);

    expect(vm.newGameConfig).deep.include({incognito: false, playerPasswords: false});
    expect(wrapper.find('#playerPasswords-checkbox').attributes('disabled')).is.undefined;
  });

  it('offers incognito to a multiplayer game only, and never sends it for a solo game', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const vm = wrapper.vm;
    vm.expansions.tournament = false;
    vm.undoOption = false;
    vm.playersCount = 2;
    await wrapper.vm.$nextTick();
    await wrapper.find('#incognito-checkbox').setValue(true);

    vm.playersCount = 1;
    await wrapper.vm.$nextTick();

    expect(wrapper.find('#incognito-checkbox').exists()).eq(false);
    expect(vm.incognito).eq(true);
    expect(vm.newGameConfig).deep.include({incognito: false, playerPasswords: false});
  });

  it('restores incognito from a saved config', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    createGameSettingsStorage.save(createNewGameConfig({
      expansions: {...DEFAULT_EXPANSIONS, tournament: false},
      undoOption: false,
      incognito: true,
    }));

    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    const vm = wrapper.vm;
    expect(vm.incognito).eq(true);
    expect(vm.newGameConfig).deep.include({incognito: true, playerPasswords: true});
  });

  it('sends the tournament preset with passwords on and the Player undo that was ticked', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const vm = wrapper.vm;
    vm.playersCount = 2;
    await wrapper.vm.$nextTick();

    expect(vm.expansions.tournament).eq(true);
    expect(vm.newGameConfig).deep.include({undoOption: true, playerPasswords: true});

    await wrapper.find('#undo-checkbox').setValue(false);
    expect(vm.newGameConfig).deep.include({undoOption: false, playerPasswords: true});

    await wrapper.find('#undo-checkbox').setValue(true);
    expect(vm.newGameConfig).deep.include({undoOption: true, playerPasswords: true});

    await wrapper.find('#judgeLink-checkbox').setValue(true);
    expect(vm.newGameConfig).deep.include({undoOption: true, judgeLink: true});
  });

  it('sends the judge option only for tournament games', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const vm = wrapper.vm;

    expect(vm.expansions.tournament).eq(true);
    expect(vm.newGameConfig.judgeLink).eq(false);
    await wrapper.find('#judgeLink-checkbox').setValue(true);
    expect(vm.newGameConfig.judgeLink).eq(true);

    vm.expansions.tournament = false;
    await wrapper.vm.$nextTick();

    expect(vm.newGameConfig.judgeLink).eq(false);
    expect(wrapper.find('#judgeLink-checkbox').exists()).eq(false);
  });

  it('does not send a judge link that was ticked at several players once only one is left', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const vm = wrapper.vm;
    vm.playersCount = 2;
    await wrapper.vm.$nextTick();
    await wrapper.find('#judgeLink-checkbox').setValue(true);
    expect(vm.newGameConfig.judgeLink).eq(true);

    vm.playersCount = 1;
    await wrapper.vm.$nextTick();

    expect(wrapper.find('#judgeLink-checkbox').exists()).eq(false);
    expect(vm.newGameConfig.judgeLink).eq(false);
  });

  it('has no separate Judge undo option: a judge link brings it', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const vm = wrapper.vm;
    vm.playersCount = 2;
    await wrapper.vm.$nextTick();

    await wrapper.find('#judgeLink-checkbox').setValue(true);

    expect(wrapper.find('#judgeUndo-checkbox').exists()).eq(false);
    expect(vm.newGameConfig).not.have.property('judgeUndo');
  });

  it('applies tournament locks when restoring saved tournament settings', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    createGameSettingsStorage.save(createNewGameConfig({
      players: [
        {name: 'Alice', color: 'red', beginner: false, handicap: 3, first: false},
        {name: 'Bob', color: 'blue', beginner: false, handicap: 0, first: true},
      ],
      expansions: {...DEFAULT_EXPANSIONS, tournament: true, prelude: true},
      undoOption: true,
      fastModeOption: true,
      showVP: 'all',
      playerPasswords: false,
      customCorporationsList: ['Teractor'],
      customPreludes: ['Donation'],
      bannedCards: ['Mine'],
      includedCards: ['Mine'],
    }));

    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    expectTournamentLocks(wrapper.vm);
    expect(wrapper.vm.undoOption).eq(true);
  });

  it('applies tournament locks when restoring the legacy flat tournament key', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    createGameSettingsStorage.save({
      players: [
        {name: 'Alice', color: 'red', beginner: false, handicap: 3, first: true},
        {name: 'Bob', color: 'blue', beginner: false, handicap: 0, first: false},
      ],
      tournamentExpansion: true,
      solarPhaseOption: false,
      undoOption: true,
      customCorporationsList: ['Teractor'],
    } as unknown as NewGameConfig);

    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    const vm = wrapper.vm;
    // The defaults have empty names, so this proves the saved settings were applied.
    expect(vm.players[0].name).eq('Alice');
    expect(vm.expansions.tournament).eq(true);
    expectTournamentLocks(vm);
  });

  for (const run of [
    {boards: [BoardName.UTOPIA_PLANITIA, BoardName.HELLAS, BoardName.ARABIA_TERRA], expected: [BoardName.HELLAS]},
    {boards: [BoardName.UTOPIA_PLANITIA, BoardName.AMAZONIS_PLANITIA], expected: TOURNAMENT_BOARDS},
  ] as const) {
    it(`switching tournament on keeps only the selected tournament boards ${JSON.stringify(run)}`, async () => {
      const wrapper = shallowMount(CreateGameForm, {...globalConfig});
      await wrapper.vm.$nextTick();
      const vm = wrapper.vm;
      vm.expansions.tournament = false;
      await wrapper.vm.$nextTick();
      vm.boards = [...run.boards];
      vm.expansions.tournament = true;
      await wrapper.vm.$nextTick();
      expect(vm.boards).deep.eq(run.expected);
    });
  }

  it('locks the board selector to the tournament boards while tournament is on', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const vm = wrapper.vm;
    const selector = () => wrapper.findComponent({name: 'BoardSelector'});
    const isBoardDisabled = selector().props('isBoardDisabled');

    expect(isBoardDisabled(BoardName.HELLAS)).is.false;
    expect(isBoardDisabled(BoardName.UTOPIA_PLANITIA)).is.true;
    expect(selector().props('shuffleMapDisabled')).is.true;

    vm.expansions.tournament = false;
    await wrapper.vm.$nextTick();
    expect(isBoardDisabled(BoardName.UTOPIA_PLANITIA)).is.false;
    expect(selector().props('shuffleMapDisabled')).is.false;
  });

  it('applies tournament locks after Reset', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const vm = wrapper.vm;
    seedLockedFields(vm);

    vm.resetSettings();
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    expectTournamentLocks(vm);
  });

  it('sends the selected player as first player', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });

    wrapper.vm.playersCount = 3;
    wrapper.vm.randomFirstPlayer = false;
    wrapper.vm.firstIndex = 2;

    const config = await wrapper.vm.serializeSettings();

    expect(config?.players.map((player) => player.first)).deep.eq([false, true, false]);
  });

  it('restores the last saved game settings on load', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    createGameSettingsStorage.save(createNewGameConfig({
      expansions: {...DEFAULT_EXPANSIONS, venus: true},
    }));

    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    await wrapper.vm.$nextTick();

    expect(wrapper.vm.playersCount).eq(2);
    expect(wrapper.vm.players[0].name).eq('Alice');
    expect(wrapper.vm.players[1].name).eq('Bob');
    expect(wrapper.vm.boards).deep.eq([BoardName.HELLAS]);
    expect(wrapper.vm.draftVariant).eq(false);
    expect(wrapper.vm.expansions.venus).eq(true);
    expect(wrapper.vm.solarPhaseOption).eq(true);
  });

  it('shows warnings when restoring saved settings', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    const alerts: Array<{title: string, message: string}> = [];
    const Root = defineComponent({
      components: {
        CreateGameForm,
      },
      template: '<CreateGameForm ref="form" />',
    });
    const wrapper = mount(Root, {
      ...globalConfig,
      global: {
        ...globalConfig.global,
        mocks: {
          showAlert(title: string, message: string) {
            alerts.push({title, message});
          },
        },
      },
    });
    const form = wrapper.findComponent(CreateGameForm);

    createGameSettingsStorage.save(createNewGameConfig({
      customPreludes: ['Bad Prelude Name'],
    }));

    form.vm.restoreLastSettings();
    await form.vm.$nextTick();

    expect(alerts).deep.eq([{
      title: 'Restore settings',
      message: "Settings loaded with these warnings: \nUnknown card name 'Bad Prelude Name' in customPreludes",
    }]);
  });

  it('resets the form and clears saved settings', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    createGameSettingsStorage.save(createNewGameConfig());

    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    await wrapper.vm.$nextTick();

    expect(wrapper.vm.boards).deep.eq([BoardName.HELLAS]);

    wrapper.vm.resetSettings();
    await wrapper.vm.$nextTick();

    expect(wrapper.vm.boards).deep.eq(TOURNAMENT_BOARDS);
    expect(wrapper.vm.draftVariant).eq(true);
    expect(createGameSettingsStorage.load()).eq(undefined);
    expect(wrapper.findAllComponents({name: 'AppButton'}).map((button) => button.props('title'))).includes('Reset');
  });

  it('clears uploading when applying settings throws', () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });

    expect(() => wrapper.vm.applySettings(createNewGameConfig({
      players: [
        {name: 'Alice', color: 'red', beginner: false, handicap: 0},
        {name: 'Bob', color: 'red', beginner: false, handicap: 0},
      ],
    }))).throws('Colors are duplicated');
    expect(wrapper.vm.uploading).eq(false);
    // The failed restore must not leave the tournament password lock cleared.
    expect(wrapper.vm.playerPasswords).eq(true);
  });

  it('saves current settings before creating a game', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    const originalFetch = global.fetch;
    const originalAlert = global.alert;
    global.fetch = (() => Promise.reject(new Error('stop after saving'))) as typeof fetch;
    global.alert = (() => {}) as typeof alert;

    try {
      const wrapper = shallowMount(CreateGameForm, {
        ...globalConfig,
      });
      wrapper.vm.playersCount = 2;
      wrapper.vm.randomFirstPlayer = false;
      wrapper.vm.players[0].name = 'Alice';
      wrapper.vm.players[1].name = 'Bob';
      wrapper.vm.boards = [BoardName.ELYSIUM];

      await wrapper.vm.createGame();

      const savedSettings = createGameSettingsStorage.load();
      expect(savedSettings?.boards).deep.eq([BoardName.ELYSIUM]);
      expect((savedSettings?.players as Array<{name: string}>).map((player) => player.name)).deep.eq(['Alice', 'Bob']);
    } finally {
      global.fetch = originalFetch;
      global.alert = originalAlert;
    }
  });
  it('does not restore saved settings when remember is off', async () => {
    createGameSettingsStorage.save(createNewGameConfig());

    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    await wrapper.vm.$nextTick();

    expect(wrapper.vm.boards).deep.eq(TOURNAMENT_BOARDS);
  });

  it('keeps Escape Velocity off when the saved settings had it off', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    createGameSettingsStorage.save(createNewGameConfig());

    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    await wrapper.vm.$nextTick();

    expect(wrapper.vm.escapeVelocityMode).eq(false);
  });

  it('solo games ignore the milestone and award settings', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    const model = wrapper.vm as unknown as CreateGameModel;
    model.playersCount = 1;
    model.goals = {...model.goals, type: 'manual', selected: {milestones: ['Terraformer'], awards: []}};
    expect(wrapper.vm.hasBlockingValidationErrors).is.false;
    const config: NewGameConfig | undefined = await wrapper.vm.serializeSettings();
    expect(config?.randomMA).eq(RandomMAOptionType.NONE);
    expect(config?.customMA).is.undefined;
  });

  it('validates the form settings', () => {
    // Tournament rules are on by default, and they deal 5 corporations to each player.
    expect(validateTwoPlayerGame((model) => model.customCorporations = cardNames(9)).notEnoughCorporations).eq(10);
    expect(validateTwoPlayerGame((model) => model.customCorporations = cardNames(10)).notEnoughCorporations).eq(0);
  });

  it('ignores unknown colony names when validating', () => {
    const errors = validateTwoPlayerGame((model) => model.customColonies = ['Unknown Colony' as ColonyName]);
    expect(errors.coloniesMissingExpansions).deep.eq([]);
  });

  it('validates hand-picked milestones and awards against the expansions', () => {
    const errors = validateTwoPlayerGame((model) => {
      model.expansions.turmoil = false;
      model.goals = {...model.goals, type: 'manual', selected: {milestones: ['Terraformer'], awards: ['Banker', 'Politician']}};
    });
    expect(errors.milestonesMissingExpansions).is.false;
    expect(errors.awardsMissingExpansions).is.true;
  });

  it('disables Create game when there is a blocking error', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    const createGameButton = () => wrapper.findAllComponents({name: 'AppButton'}).find((button) => button.props('title') === 'Create game');
    expect(createGameButton()?.props('disabled')).is.false;
    expect(wrapper.find('.create-game-custom-preludes-warning').exists()).is.false;

    wrapper.vm.playersCount = 2;
    wrapper.vm.customCorporations = cardNames(3);
    await wrapper.vm.$nextTick();

    expect(createGameButton()?.props('disabled')).is.true;
    expect(wrapper.find('.create-game-custom-preludes-warning').exists()).is.true;
  });

  for (const run of [
    {expansion: 'deltaProject', expected: false},
    {expansion: 'prelude2', expected: true},
  ]) {
    it('updates the Prelude checkbox when enabling an expansion ' + JSON.stringify(run), async () => {
      const wrapper = shallowMount(CreateGameForm, {
        ...globalConfig,
      });
      wrapper.vm.expansions.tournament = false;
      await wrapper.vm.$nextTick();
      const prelude = wrapper.get<HTMLInputElement>('#prelude-checkbox');
      expect(prelude.element.checked).eq(false);

      const expansion = wrapper.get<HTMLInputElement>(`#${run.expansion}-checkbox`);
      await expansion.setValue(true);

      expect(expansion.element.checked).eq(true);
      expect(prelude.element.checked).eq(run.expected);
    });
  }

  it('replaces a cleared escape velocity field with its default', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    const model = wrapper.vm as unknown as CreateGameModel;
    model.playersCount = 2;
    model.escapeVelocityMode = true;
    model.escapeVelocityThreshold = 35;
    // A cleared number input binds as an empty string.
    model.escapeVelocityPeriod = '' as unknown as number;
    const config: NewGameConfig | undefined = await wrapper.vm.serializeSettings();
    expect(config?.escapeVelocity).deep.eq({
      thresholdMinutes: 35,
      bonusSectionsPerAction: 2,
      penaltyPeriodMinutes: 1,
      penaltyVPPerPeriod: 1,
    });
  });

  it('disables Create game for a game that requires login until Test finds a login', async () => {
    const originalFetch = global.fetch;
    let profile: object = {success: true, requireLoginEnabled: true};
    global.fetch = (() => Promise.resolve(new Response(JSON.stringify(profile)))) as typeof fetch;

    try {
      const wrapper = shallowMount(CreateGameForm, {
        ...globalConfig,
      });
      const createGameButton = () => wrapper.findAllComponents({name: 'AppButton'}).find((button) => button.props('title') === 'Create game');

      wrapper.vm.experiment.auth = true;
      await wrapper.vm.testLogin();
      await wrapper.vm.$nextTick();
      expect(createGameButton()?.props('disabled')).is.true;

      profile = {success: true, requireLoginEnabled: true, user: {name: 'alice'}};
      await wrapper.vm.testLogin();
      await wrapper.vm.$nextTick();
      expect(wrapper.vm.loggedInUser).deep.eq({name: 'alice'});
      expect(createGameButton()?.props('disabled')).is.false;
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('hides player names and handicaps for a game that requires login', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    expect(wrapper.find('.create-game-player-name').exists()).is.true;
    expect(wrapper.find('.player-handicap').exists()).is.true;

    wrapper.vm.requireLoginEnabled = true;
    wrapper.vm.experiment.auth = true;
    await wrapper.vm.$nextTick();

    expect(wrapper.find('.create-game-player-name').exists()).is.false;
    expect(wrapper.find('.player-handicap').exists()).is.false;
  });

  for (const run of [
    {expansion: 'prelude', option: 'twoCorpsVariant'},
    {expansion: 'venus', option: 'altVenusBoard'},
  ] as const) {
    it('turns an option off with its expansion ' + JSON.stringify(run), async () => {
      const wrapper = shallowMount(CreateGameForm, {
        ...globalConfig,
      });
      wrapper.vm.expansions[run.expansion] = true;
      wrapper.vm[run.option] = true;
      await wrapper.vm.$nextTick();
      expect(wrapper.vm.newGameConfig[run.option]).is.true;

      wrapper.vm.expansions[run.expansion] = false;
      await wrapper.vm.$nextTick();
      expect(wrapper.vm.newGameConfig[run.option]).is.false;
    });
  }

  it('creates a MarsBot game', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    wrapper.vm.expansions.tournament = false;
    wrapper.vm.boards = [BoardName.THARSIS];
    await wrapper.vm.$nextTick();
    await wrapper.find('#automa-radio').setValue(true);
    expect(wrapper.vm.validationErrors.notPlayableByMarsBot).deep.eq(['Draft variant', 'Initial Draft variant']);

    await wrapper.find('#draft-checkbox').setValue(false);
    await wrapper.find('#initialDraft-checkbox').setValue(false);
    expect(wrapper.vm.validationErrors.notPlayableByMarsBot).is.empty;
    const config = await wrapper.vm.serializeSettings();
    expect(config?.automa?.enabled).is.true;
  });

  for (const run of [
    {choice: '1', expected: {players: 1, automa: false}},
    {choice: 'automa', expected: {players: 1, automa: true}},
    {choice: '2', expected: {players: 2, automa: false}},
  ] as const) {
    it('picks the number of players ' + JSON.stringify(run), async () => {
      const wrapper = shallowMount(CreateGameForm, {
        ...globalConfig,
      });
      // Starts from the other kind of game, so that MarsBot has to come or go.
      wrapper.vm.automa = !run.expected.automa;
      await wrapper.vm.$nextTick();

      await wrapper.find(`[id="${run.choice}-radio"]`).setValue(true);

      expect(wrapper.vm.newGameConfig.players).has.length(run.expected.players);
      expect(wrapper.vm.newGameConfig.automa?.enabled).eq(run.expected.automa);
    });
  }

  it('sends which players are bots, and restores it with the last settings', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    expect((await wrapper.vm.serializeSettings())?.players.some((player) => player.bot)).is.false;

    await wrapper.findAll('[data-test=bot]')[1].setValue(true);
    const config = await wrapper.vm.serializeSettings();
    expect(config?.players.filter((player) => player.bot).map((player) => player.color)).deep.eq(['green']);

    createGameSettingsStorage.save(config!);
    const restored = shallowMount(CreateGameForm, {...globalConfig});
    await restored.vm.$nextTick();
    expect(restored.vm.getPlayers.filter((player) => player.bot).map((player) => player.color)).deep.eq(['green']);
  });

  it('has a level for each bot, the hardest at first, and restores them with the last settings', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const levels = () => wrapper.findAllComponents(BotLevelSelect).map((select) => select.props('modelValue'));
    expect(levels()).deep.eq([]);

    await wrapper.findAll('[data-test=bot]')[1].setValue(true);
    wrapper.findComponent(BotLevelSelect).vm.$emit('update:modelValue', 2);
    await wrapper.findAll('[data-test=bot]')[2].setValue(true);
    expect(levels()).deep.eq([2, HARDEST_BOT_LEVEL]);

    const config = await wrapper.vm.serializeSettings();
    const sent = config?.players.filter((player) => player.bot).map(({color, botLevel}) => ({color, botLevel}));
    expect(sent).has.deep.members([{color: 'green', botLevel: 2}, {color: 'yellow', botLevel: HARDEST_BOT_LEVEL}]);

    createGameSettingsStorage.save(config!);
    const restored = shallowMount(CreateGameForm, {...globalConfig});
    await restored.vm.$nextTick();
    expect(restored.findAllComponents(BotLevelSelect).map((select) => select.props('modelValue'))).has.members([2, HARDEST_BOT_LEVEL]);

    wrapper.findComponent(BotLevelSelect).vm.$emit('set-all', 4);
    await wrapper.vm.$nextTick();
    expect(levels()).deep.eq([4, 4]);
  });

  it('has no Escape Velocity with bots, and brings the choice back when the last one goes', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    wrapper.vm.escapeVelocityThreshold = 35;
    const box = wrapper.find<HTMLInputElement>('#escapevelocity-checkbox');
    const note = '[data-test=escape-velocity-note]';
    expect(box.element.checked).is.true;
    expect(wrapper.find(note).exists()).is.false;

    await wrapper.findAll('[data-test=bot]')[1].setValue(true);
    expect(box.element.checked).is.false;
    expect(box.element.disabled).is.true;
    expect(wrapper.find(note).exists()).is.true;
    const config = await wrapper.vm.serializeSettings();
    expect(config?.escapeVelocity).is.undefined;

    // The next form remembers the choice too
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    createGameSettingsStorage.save(wrapper.vm.toSettings(config!));
    const restored = shallowMount(CreateGameForm, {...globalConfig});
    await restored.vm.$nextTick();
    for (const form of [wrapper, restored]) {
      // The seats have been shuffled
      await form.findAll<HTMLInputElement>('[data-test=bot]').find((box) => box.element.checked)?.setValue(false);
      expect(form.find<HTMLInputElement>('#escapevelocity-checkbox').element.checked).is.true;
      expect((await form.vm.serializeSettings())?.escapeVelocity?.thresholdMinutes).eq(35);
    }
  });

  for (const run of [
    {bot: true, startingCorporations: 5, expected: 2},
    {bot: true, startingCorporations: 3, expected: 3},
    {bot: false, startingCorporations: 5, expected: 5},
  ] as const) {
    it('deals as many corporations as bots can play with when tournament rules are switched off ' + JSON.stringify(run), async () => {
      const wrapper = shallowMount(CreateGameForm, {...globalConfig});
      await wrapper.vm.$nextTick();
      await wrapper.findAll('[data-test=bot]')[1].setValue(run.bot);
      wrapper.vm.expansions.tournament = false;
      wrapper.vm.startingCorporations = run.startingCorporations;
      await wrapper.vm.$nextTick();
      expect(wrapper.vm.startingCorporations).eq(run.expected);
    });
  }

  it('leaves the number of corporations as somebody has set it, and says how many bots can play with', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    wrapper.vm.expansions.tournament = false;
    wrapper.vm.playersCount = 2;
    await wrapper.findAll('[data-test=bot]')[1].setValue(true);
    await wrapper.find('#startingCorpNum-checkbox').setValue(5);
    expect(wrapper.vm.startingCorporations).eq(5);
    expect(wrapper.find('[data-test=bots-problem]').exists()).is.false;

    wrapper.vm.playersCount = 3;
    await wrapper.vm.$nextTick();
    expect(wrapper.vm.startingCorporations).eq(5);
    expect(wrapper.find('[data-test=bots-problem]').text()).eq('With computer players, the number of starting corporations in this game can only be from 1 to 4.');

    wrapper.vm.playersCount = 2;
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    createGameSettingsStorage.save((await wrapper.vm.serializeSettings())!);
    const restored = shallowMount(CreateGameForm, {...globalConfig});
    await restored.vm.$nextTick();
    await restored.vm.$nextTick();
    expect(restored.vm.startingCorporations).eq(5);
  });

  it('warns that bots may play badly after an update of the game, and still creates it', async () => {
    const originalFetch = global.fetch;
    global.fetch = (() => Promise.resolve(new Response(JSON.stringify({success: true, botsHaveToLearn: true})))) as typeof fetch;
    try {
      const wrapper = shallowMount(CreateGameForm, {...globalConfig});
      await wrapper.vm.testLogin();
      await wrapper.vm.$nextTick();
      expect(wrapper.find('[data-test=bots-have-to-learn]').exists()).is.false;

      await wrapper.findAll('[data-test=bot]')[1].setValue(true);
      expect(wrapper.find('[data-test=bots-have-to-learn]').text()).contains('may play badly in places');
      wrapper.vm.expansions.tournament = false;
      await wrapper.vm.$nextTick();
      expect(wrapper.vm.hasBlockingValidationErrors).is.false;
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('says why bots cannot play, and has no bots in a solo game', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    wrapper.vm.playersCount = 6;
    await wrapper.findAll('[data-test=bot]')[0].setValue(true);
    expect(wrapper.find('[data-test=bots-problem]').text()).eq('Computer players can only join games of 2 to 5 players.');
    expect(wrapper.vm.hasBlockingValidationErrors).is.true;

    wrapper.vm.playersCount = 1;
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-test=bot]').exists()).is.false;
    expect(wrapper.vm.hasBlockingValidationErrors).is.false;
  });
});
