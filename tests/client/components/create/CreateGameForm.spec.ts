import {mount, shallowMount} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {expect} from 'chai';
import CreateGameForm from '@/client/components/create/CreateGameForm.vue';
import BoardSelector from '@/client/components/create/BoardSelector.vue';
import {createGameSettingsStorage} from '@/client/components/create/createGameSettingsStorage';
import {useFakeLocalStorage} from '../FakeLocalStorage';
import {BoardName} from '@/common/boards/BoardName';
import {MARSBOT_BOARD_CHOICES, MARSBOT_EXPANSIONS} from '@/common/automa/MarsBotLimits';
import {DEFAULT_EXPANSIONS, Expansion} from '@/common/cards/GameModule';
import {JSONObject} from '@/common/Types';
import {defineComponent} from 'vue';
import {NewGameConfig} from '@/common/game/NewGameConfig';
import {CardName} from '@/common/cards/CardName';
import {CreateGameModel} from '@/client/components/create/CreateGameModel';
import {ValidationErrors} from '@/common/game/validateNewGameConfig';
import {ColonyName} from '@/common/colonies/ColonyName';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {PreferencesManager} from '@/client/utils/PreferencesManager';
import GoalButton from '@/client/components/create/goals/GoalButton.vue';
import {CustomMA} from '@/common/ma/CustomMA';
import {Difficulty} from '@/common/automa/AutomaTypes';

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

  it('sends a MarsBot game with what MarsBot cannot play turned off', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    const model = wrapper.vm as unknown as CreateGameModel;
    model.playersCount = 1;
    model.expansions.ares = true;
    model.boards = [BoardName.ARABIA_TERRA];
    model.solarPhaseOption = true;
    model.escapeVelocityMode = true;
    model.soloTR = true;
    model.fastModeOption = true;
    model.twoCorpsVariant = true;
    model.altVenusBoard = true;
    model.requiresVenusTrackCompletion = true;
    model.draftVariant = true;
    model.initialDraft = true;
    model.preludeDraftVariant = true;
    model.randomFirstPlayer = true;
    model.goals = {type: 'random', random: {pool: 'maps-fan', randomness: 'limited'}, selected: {milestones: [], awards: []}};
    await wrapper.find('#automa-checkbox').setValue(true);
    expect(wrapper.find('#soloTR-checkbox').exists()).is.false;
    const config: NewGameConfig | undefined = await wrapper.vm.serializeSettings();
    expect(config?.automa?.enabled).is.true;
    expect(config).deep.include({
      expansions: DEFAULT_EXPANSIONS,
      boards: [BoardName.THARSIS],
      solarPhaseOption: false,
      escapeVelocity: {thresholdMinutes: 30, bonusSectionsPerAction: 2, penaltyPeriodMinutes: 2, penaltyVPPerPeriod: 1},
      soloTR: false,
      fastModeOption: false,
      twoCorpsVariant: false,
      altVenusBoard: false,
      requiresVenusTrackCompletion: false,
      draftVariant: false,
      initialDraft: false,
      preludeDraftVariant: false,
      randomFirstPlayer: false,
      includeFanMA: false,
    });
  });

  it('locks what MarsBot holds', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    const model = wrapper.vm as unknown as CreateGameModel;
    model.playersCount = 1;
    await wrapper.find('#automa-checkbox').setValue(true);
    // Shows the Venus Next options.
    model.expansions.venus = true;
    await wrapper.vm.$nextTick();
    for (const id of [
      'ares', 'themoon', 'WGT',
      'draft', 'initialDraft', 'randomFirstPlayer', 'fastMode', 'requiresVenusTrackCompletion',
    ]) {
      expect(wrapper.get<HTMLInputElement>(`#${id}-checkbox`).element.disabled, id).is.true;
    }
    expect(wrapper.get<HTMLInputElement>('#escapevelocity-checkbox').element.disabled).is.false;
    const isBoardDisabled = wrapper.findComponent(BoardSelector).props('isBoardDisabled');
    expect(isBoardDisabled?.(BoardName.ARABIA_TERRA)).is.true;
    expect(isBoardDisabled?.(BoardName.THARSIS)).is.false;
  });

  it('leaves Corporate Era and Extras to the player', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const model = wrapper.vm as unknown as CreateGameModel;
    model.playersCount = 1;
    await wrapper.find('#automa-checkbox').setValue(true);
    expect(wrapper.get<HTMLInputElement>('#extras-checkbox').element.disabled).is.false;
    await wrapper.find('#corporateEra-checkbox').setValue(false);
    await wrapper.find('#extras-checkbox').setValue(true);
    const expected = {...DEFAULT_EXPANSIONS, corpera: false, extras: true};
    expect(wrapper.vm.newGameConfig.expansions).deep.eq(expected);

    wrapper.vm.applySettings(createNewGameConfig({
      players: [{name: 'Alice', color: 'red', beginner: false, handicap: 0, first: false}],
      expansions: expected,
      solarPhaseOption: false,
      automa: {enabled: true, difficulty: Difficulty.NORMAL},
    }));
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();
    expect(wrapper.vm.newGameConfig.expansions).deep.eq(expected);
  });

  for (const run of [
    {title: 'off', automa: false},
    {title: 'on', automa: true},
  ] as const) {
    it(`applies the MarsBot limits to loaded settings with MarsBot ${run.title} before`, async () => {
      const wrapper = shallowMount(CreateGameForm, {
        ...globalConfig,
      });
      const model = wrapper.vm as unknown as CreateGameModel;
      model.playersCount = 1;
      model.automa = run.automa;
      await wrapper.vm.$nextTick();

      wrapper.vm.applySettings(createNewGameConfig({
        players: [{name: 'Alice', color: 'red', beginner: false, handicap: 0, first: false}],
        expansions: {...DEFAULT_EXPANSIONS, ares: true},
        boards: [BoardName.ARABIA_TERRA],
        solarPhaseOption: true,
        automa: {enabled: true, difficulty: Difficulty.NORMAL},
      }));
      await wrapper.vm.$nextTick();
      await wrapper.vm.$nextTick();

      expect(model.automa).is.true;
      expect(model.expansions).deep.eq(DEFAULT_EXPANSIONS);
      expect(model.boards).deep.eq([BoardName.THARSIS]);
      expect(model.solarPhaseOption).is.false;
    });
  }

  it('sends the hand-picked milestones and awards of a MarsBot game', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    const model = wrapper.vm as unknown as CreateGameModel;
    model.playersCount = 1;
    await wrapper.find('#automa-checkbox').setValue(true);
    const selected: CustomMA = {
      milestones: ['Terraformer', 'Gardener', 'Builder', 'Legend4', 'Mayor'],
      awards: ['Banker', 'Scientist', 'Thermalist', 'Founder', 'Miner'],
    };
    wrapper.findComponent(GoalButton).vm.$emit('update:modelValue', {type: 'manual', random: {pool: 'maps', randomness: 'limited'}, selected});

    const config: NewGameConfig | undefined = await wrapper.vm.serializeSettings();

    expect(config).deep.include({randomMA: RandomMAOptionType.MANUAL, customMA: selected});
  });

  for (const run of [
    {name: 'Mayor', automa: true, expected: false},
    {name: 'Lobbyist', automa: true, expected: true},
    {name: 'Lobbyist', automa: false, expected: false},
  ] as const) {
    it('tells the goal settings which names MarsBot cannot play ' + JSON.stringify(run), async () => {
      const wrapper = shallowMount(CreateGameForm, {
        ...globalConfig,
      });
      const model = wrapper.vm as unknown as CreateGameModel;
      model.playersCount = run.automa ? 1 : 2;
      await wrapper.vm.$nextTick();
      model.automa = run.automa;
      await wrapper.vm.$nextTick();

      const isGoalDisabled = wrapper.findComponent(GoalButton).props('isGoalDisabled');

      expect(isGoalDisabled?.(run.name)).eq(run.expected);
    });
  }

  for (const run of [
    {boards: [BoardName.THARSIS], expected: true},
    {boards: [BoardName.AMAZONIS_PLANITIA], expected: false},
  ] as const) {
    it('offers MarsBot Merchant3 only with Amazonis Planitia picked ' + JSON.stringify(run), async () => {
      const wrapper = shallowMount(CreateGameForm, {
        ...globalConfig,
      });
      const model = wrapper.vm as unknown as CreateGameModel;
      model.playersCount = 1;
      await wrapper.vm.$nextTick();
      model.automa = true;
      model.boards = [...run.boards];
      await wrapper.vm.$nextTick();

      const isGoalDisabled = wrapper.findComponent(GoalButton).props('isGoalDisabled');

      expect(isGoalDisabled?.('Merchant3')).eq(run.expected);
    });
  }

  for (const run of [
    {title: 'unticking MarsBot', leave: (model: CreateGameModel) => model.automa = false},
    {title: 'switching to two players', leave: (model: CreateGameModel) => model.playersCount = 2},
  ] as const) {
    it(`${run.title} brings back what ticking it cleared`, async () => {
      const wrapper = shallowMount(CreateGameForm, {
        ...globalConfig,
      });
      const model = wrapper.vm as unknown as CreateGameModel;
      model.playersCount = 1;
      Object.assign(model.expansions, {venus: true, turmoil: true, prelude2: true});
      await wrapper.vm.$nextTick();
      model.expansions.prelude = false;
      model.boards = [BoardName.ARABIA_TERRA, BoardName.ELYSIUM];
      model.solarPhaseOption = false;
      model.politicalAgendasExtension = 'Random';
      model.soloTR = true;
      model.fastModeOption = true;
      model.twoCorpsVariant = true;
      model.altVenusBoard = true;
      model.requiresVenusTrackCompletion = true;
      model.draftVariant = true;
      model.initialDraft = true;
      model.preludeDraftVariant = true;
      model.randomFirstPlayer = true;
      model.goals = {type: 'random', random: {pool: 'maps-fan', randomness: 'limited'}, selected: {milestones: [], awards: []}};
      await wrapper.vm.$nextTick();
      const before = JSON.parse(JSON.stringify(wrapper.vm.newGameConfig));

      model.automa = true;
      await wrapper.vm.$nextTick();
      model.startingCorporations = 4;
      run.leave(model);
      await wrapper.vm.$nextTick();
      await wrapper.vm.$nextTick();

      expect(JSON.parse(JSON.stringify(wrapper.vm.newGameConfig))).deep.include({
        ...before,
        startingCorporations: 4,
        players: wrapper.vm.newGameConfig.players,
      });
    });
  }

  for (const run of [
    {title: 'loading settings into a ticked form', ticked: true, reset: false},
    {title: 'loading settings into an unticked form', ticked: false, reset: false},
    {title: 'resetting the form', ticked: true, reset: true},
  ] as const) {
    it(`has nothing to bring back after ${run.title}`, async () => {
      const wrapper = shallowMount(CreateGameForm, {
        ...globalConfig,
      });
      const model = wrapper.vm as unknown as CreateGameModel;
      model.playersCount = 1;
      model.expansions.ares = true;
      await wrapper.vm.$nextTick();
      model.automa = run.ticked;
      await wrapper.vm.$nextTick();

      if (run.reset) {
        wrapper.vm.resetSettings();
      } else {
        wrapper.vm.applySettings(createNewGameConfig({
          players: [{name: 'Alice', color: 'red', beginner: false, handicap: 0, first: false}],
          expansions: {...DEFAULT_EXPANSIONS, ares: true},
          solarPhaseOption: false,
          automa: {enabled: true, difficulty: Difficulty.NORMAL},
        }));
      }
      await wrapper.vm.$nextTick();
      await wrapper.vm.$nextTick();
      model.automa = false;
      await wrapper.vm.$nextTick();

      expect(model.expansions.ares).is.false;
    });
  }

  it('brings back loaded expansions as they were', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    const model = wrapper.vm as unknown as CreateGameModel;
    wrapper.vm.applySettings(createNewGameConfig({
      players: [{name: 'Alice', color: 'red', beginner: false, handicap: 0, first: false}],
      expansions: {...DEFAULT_EXPANSIONS, prelude2: true},
    }));
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    model.automa = true;
    await wrapper.vm.$nextTick();
    model.automa = false;
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    expect(model.expansions.prelude2).is.true;
    expect(model.expansions.prelude).is.false;
  });

  for (const run of [
    {expansion: 'venus', id: 'venusNext', expected: ['WGT', 'altVenusBoard']},
    {expansion: 'colonies', id: 'colonies', expected: ['customColonies']},
    {expansion: 'turmoil', id: 'turmoil', expected: ['politicalAgendas']},
    {expansion: 'prelude', id: 'prelude', expected: []},
    {expansion: 'prelude2', id: 'prelude2', expected: []},
  ] as const) {
    it(`leaves ${run.expansion} to the player once MarsBot plays with it`, async () => {
      const playable = MARSBOT_EXPANSIONS as Array<Expansion>;
      const original = [...playable];
      if (!playable.includes(run.expansion)) {
        playable.push(run.expansion);
      }
      try {
        const wrapper = shallowMount(CreateGameForm, {
          ...globalConfig,
        });
        const model = wrapper.vm as unknown as CreateGameModel;
        model.playersCount = 1;
        await wrapper.find('#automa-checkbox').setValue(true);
        const checkbox = wrapper.get<HTMLInputElement>(`#${run.id}-checkbox`);
        expect(checkbox.element.disabled).is.false;
        expect(checkbox.element.checked).is.false;

        await checkbox.setValue(true);
        const expected = {
          ...DEFAULT_EXPANSIONS,
          [run.expansion]: true,
          // Prelude 2 ticks Prelude, unless MarsBot holds it off.
          prelude: run.expansion === 'prelude' || (run.expansion === 'prelude2' && playable.includes('prelude')),
        };
        expect(wrapper.vm.newGameConfig.expansions).deep.eq(expected);
        expect(wrapper.vm.newGameConfig.solarPhaseOption).is.false;
        for (const id of run.expected) {
          expect(wrapper.get<HTMLInputElement>(`#${id}-checkbox`).element.disabled, id).is.true;
        }

        wrapper.vm.applySettings(createNewGameConfig({
          players: [{name: 'Alice', color: 'red', beginner: false, handicap: 0, first: false}],
          expansions: {...expected, ares: true},
          solarPhaseOption: true,
          politicalAgendasExtension: 'Random',
          twoCorpsVariant: true,
          altVenusBoard: true,
          customColoniesList: [ColonyName.CERES],
          automa: {enabled: true, difficulty: Difficulty.NORMAL},
        }));
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.newGameConfig).deep.include({
          expansions: expected,
          solarPhaseOption: false,
          politicalAgendasExtension: 'Standard',
          // Merger comes with Prelude.
          twoCorpsVariant: expected.prelude,
          altVenusBoard: false,
          customColoniesList: [],
        });

        // Ticked before MarsBot, then unticked while it was on.
        model.automa = false;
        await wrapper.vm.$nextTick();
        model.automa = true;
        await wrapper.vm.$nextTick();
        expect(model.expansions[run.expansion]).is.true;
        if (run.expansion === 'prelude') {
          await wrapper.find('#twoCorps-checkbox').setValue(false);
        }
        await checkbox.setValue(false);
        model.automa = false;
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        expect(model.expansions[run.expansion]).is.false;
        if (run.expansion === 'prelude') {
          expect(model.twoCorpsVariant).is.false;
        }
      } finally {
        playable.splice(0, playable.length, ...original);
      }
    });
  }

  for (const run of [
    {title: 'locks All while MarsBot holds an official expansion off', blocked: true},
    {title: 'leaves All to the player once MarsBot plays with every official expansion', blocked: false},
  ] as const) {
    it(run.title, async () => {
      const playable = MARSBOT_EXPANSIONS as Array<Expansion>;
      const original = [...playable];
      const official: ReadonlyArray<Expansion> = ['corpera', 'promo', 'venus', 'colonies', 'prelude', 'prelude2', 'turmoil'];
      playable.splice(0, playable.length, ...official.filter((expansion) => expansion !== 'turmoil' || !run.blocked));
      try {
        const wrapper = shallowMount(CreateGameForm, {...globalConfig});
        const model = wrapper.vm as unknown as CreateGameModel;
        model.playersCount = 1;
        model.expansions.venus = true;
        await wrapper.vm.$nextTick();
        await wrapper.find('#automa-checkbox').setValue(true);
        const all = wrapper.get<HTMLInputElement>('#allOfficialExpansions-checkbox');
        expect(all.element.disabled).eq(run.blocked);
        if (!run.blocked) {
          await all.setValue(true);
          expect(official.filter((expansion) => !model.expansions[expansion])).deep.eq([]);
          expect(wrapper.vm.newGameConfig.solarPhaseOption).is.false;
        }
      } finally {
        playable.splice(0, playable.length, ...original);
      }
    });
  }

  it('keeps a board picked while MarsBot was ticked', async () => {
    const playable = MARSBOT_BOARD_CHOICES as Array<BoardName>;
    const original = [...playable];
    playable.splice(0, playable.length, BoardName.THARSIS, BoardName.HELLAS);
    try {
      const wrapper = shallowMount(CreateGameForm, {
        ...globalConfig,
      });
      const model = wrapper.vm as unknown as CreateGameModel;
      model.playersCount = 1;
      model.boards = [BoardName.ELYSIUM];
      await wrapper.find('#automa-checkbox').setValue(true);
      model.boards = [BoardName.HELLAS];
      await wrapper.find('#automa-checkbox').setValue(false);
      expect(model.boards).deep.eq([BoardName.HELLAS]);
    } finally {
      playable.splice(0, playable.length, ...original);
    }
  });

  it('sends the chosen MarsBot difficulty', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    const model = wrapper.vm as unknown as CreateGameModel;
    model.playersCount = 1;
    await wrapper.find('#automa-checkbox').setValue(true);
    await wrapper.find('#automa-difficulty').setValue(Difficulty.HARD);
    const config: NewGameConfig | undefined = await wrapper.vm.serializeSettings();
    expect(config?.automa?.difficulty).eq(Difficulty.HARD);
  });

  it('sends the MarsBot options, and loads them back from saved settings', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const model = wrapper.vm as unknown as CreateGameModel;
    model.playersCount = 1;
    Object.assign(model.expansions, {colonies: true, turmoil: true});
    await wrapper.find('#automa-checkbox').setValue(true);
    for (const id of ['automa-corp', 'automa-no-generation-limit', 'automa-final-greenery-no-corp', 'automa-colony-vp']) {
      await wrapper.find(`#${id}-checkbox`).setValue(true);
    }
    await wrapper.find('#automa-turmoil-tr').setValue('7');
    await wrapper.find('#automa-turmoil-delegates').setValue('2');
    const expected = {
      corporation: true,
      noGenerationLimit: true,
      finalGreeneryNoCorpEffects: true,
      colonyVP: true,
      turmoilTRReduction: 7,
      turmoilSetupDelegates: 2,
    } as const;
    const config = await wrapper.vm.serializeSettings();
    expect(config?.automa).deep.include(expected);

    const loaded = shallowMount(CreateGameForm, {...globalConfig});
    loaded.vm.applySettings(JSON.parse(JSON.stringify(config)));
    await loaded.vm.$nextTick();
    await loaded.vm.$nextTick();
    expect(loaded.vm.newGameConfig.automa).deep.include(expected);
  });

  for (const run of [
    {expansion: 'colonies', ids: ['automa-colony-vp-checkbox']},
    {expansion: 'turmoil', ids: ['automa-turmoil-tr', 'automa-turmoil-delegates']},
  ] as const) {
    it(`offers the MarsBot ${run.expansion} options only with that expansion`, async () => {
      const wrapper = shallowMount(CreateGameForm, {...globalConfig});
      const model = wrapper.vm as unknown as CreateGameModel;
      model.playersCount = 1;
      await wrapper.find('#automa-checkbox').setValue(true);
      const offered = () => run.ids.map((id) => wrapper.find(`#${id}`).exists());
      expect(offered()).deep.eq(run.ids.map(() => false));

      model.expansions[run.expansion] = true;
      await wrapper.vm.$nextTick();

      expect(offered()).deep.eq(run.ids.map(() => true));
    });
  }

  it('sends the MarsBot leftover resources option only with Colonies', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const model = wrapper.vm as unknown as CreateGameModel;
    model.playersCount = 1;
    model.expansions.colonies = true;
    await wrapper.find('#automa-checkbox').setValue(true);
    await wrapper.find('#automa-colony-vp-checkbox').setValue(true);

    model.expansions.colonies = false;

    expect(wrapper.vm.newGameConfig.automa?.colonyVP).is.false;
  });

  for (const run of [
    {preset: 'easiest', plain: Difficulty.EASY, expected: {
      difficulty: Difficulty.EASY, corporation: false, noGenerationLimit: true, finalGreeneryNoCorpEffects: true,
      colonyVP: false, turmoilTRReduction: 10, turmoilSetupDelegates: 0,
    }},
    {preset: 'hardest', plain: Difficulty.BRUTAL, expected: {
      difficulty: Difficulty.BRUTAL, corporation: true, noGenerationLimit: false, finalGreeneryNoCorpEffects: false,
      colonyVP: true, turmoilTRReduction: 7, turmoilSetupDelegates: 2,
    }},
  ] as const) {
    it(`sets every MarsBot option with ${run.preset}`, async () => {
      const wrapper = shallowMount(CreateGameForm, {...globalConfig});
      const model = wrapper.vm as unknown as CreateGameModel;
      model.playersCount = 1;
      model.expansions.colonies = true;
      await wrapper.find('#automa-checkbox').setValue(true);
      const difficulty = wrapper.get<HTMLSelectElement>('#automa-difficulty');

      await difficulty.setValue(run.preset);

      expect(wrapper.vm.newGameConfig.automa).deep.include(run.expected);
      expect(difficulty.element.value).eq(run.preset);
      // Changing one option leaves the preset.
      await wrapper.find('#automa-corp-checkbox').setValue(!run.expected.corporation);
      expect(difficulty.element.value).eq(String(run.plain));
    });
  }

  it('turns MarsBot off with more than one player', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    const model = wrapper.vm as unknown as CreateGameModel;
    model.playersCount = 1;
    await wrapper.find('#automa-checkbox').setValue(true);
    model.playersCount = 2;
    await wrapper.vm.$nextTick();
    expect(model.automa).is.false;
    expect(wrapper.find('#automa-checkbox').exists()).is.false;
  });

  it('keeps the Agendas box in step with the setting with MarsBot', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const model = wrapper.vm as unknown as CreateGameModel;
    model.automa = false;
    model.expansions.turmoil = true;
    await wrapper.vm.$nextTick();
    const checkbox = () => wrapper.get<HTMLInputElement>('#politicalAgendas-checkbox').element;
    await wrapper.find('#politicalAgendas-checkbox').setValue(true);

    model.automa = true;
    await wrapper.vm.$nextTick();
    model.automa = false;
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    expect(model.politicalAgendasExtension).eq('Random');
    expect(checkbox().checked).is.true;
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

    expect(wrapper.vm.boards).deep.eq([BoardName.THARSIS]);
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

    expect(wrapper.vm.boards).deep.eq([BoardName.THARSIS]);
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
    expect(validateTwoPlayerGame((model) => model.customCorporations = cardNames(3)).notEnoughCorporations).eq(4);
    expect(validateTwoPlayerGame((model) => model.customCorporations = cardNames(4)).notEnoughCorporations).eq(0);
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
      penaltyPeriodMinutes: 2,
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
});

