import {flushPromises, mount, shallowMount} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {expect} from 'chai';
import CreateGameForm from '@/client/components/create/CreateGameForm.vue';
import GoalButton from '@/client/components/create/goals/GoalButton.vue';
import {createGameSettingsStorage} from '@/client/components/create/createGameSettingsStorage';
import {useFakeLocalStorage} from '../FakeLocalStorage';
import {BoardName} from '@/common/boards/BoardName';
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

  it('tells the milestones and awards popup what MarsBot cannot play', () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    const vm = wrapper.vm as unknown as CreateGameModel;
    const isGoalDisabled = wrapper.findComponent(GoalButton).props('isGoalDisabled');
    if (isGoalDisabled === undefined) {
      throw new Error('The form gives the popup no check');
    }

    vm.automa = true;
    vm.expansions.venus = false;
    vm.boards = [BoardName.THARSIS];
    expect(isGoalDisabled('Mayor')).is.false;
    expect(isGoalDisabled('Networker')).is.true;
    expect(isGoalDisabled('Venuphile')).is.true;
    expect(isGoalDisabled('Merchant3')).is.true;

    vm.expansions.venus = true;
    vm.boards = [BoardName.THARSIS, BoardName.AMAZONIS_PLANITIA];
    expect(isGoalDisabled('Venuphile')).is.false;
    expect(isGoalDisabled('Merchant3')).is.false;

    vm.automa = false;
    expect(isGoalDisabled('Networker')).is.false;
  });

  it('offers the initial draft in a MarsBot game', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    const vm = wrapper.vm as unknown as CreateGameModel & {newGameConfig: NewGameConfig};
    vm.automa = false;
    vm.initialDraft = true;
    await wrapper.vm.$nextTick();

    vm.automa = true;
    await wrapper.vm.$nextTick();

    expect(wrapper.find('#initialDraft-checkbox').attributes('disabled')).is.undefined;
    expect(vm.newGameConfig.initialDraft).is.true;
  });

  it('mounts without errors', () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    expect(wrapper.exists()).to.be.true;
  });

  it('default (automa-on) state has all official expansions, MarsBot corp, and draft on', () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;

    expect(vm.automa).to.be.true;
    expect(vm.automaCorpOption).to.be.true;
    expect(vm.automaNoGenerationLimit).to.be.false;
    expect(wrapper.find('#automa-no-generation-limit-checkbox').exists()).to.be.true;
    expect(vm.automaDifficulty).to.eq(Difficulty.NORMAL);
    expect(vm.draftVariant).to.be.true;
    expect(vm.allOfficialExpansions).to.be.true;

    for (const e of ['corpera', 'prelude', 'prelude2', 'promo', 'venus', 'colonies', 'turmoil'] as const) {
      expect(vm.expansions[e], e).to.be.true;
    }
    // CEO is a fan-made expansion and stays off by default.
    expect(vm.expansions.ceo).to.be.false;
  });

  it('turns Player undo on by default', () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;

    expect((wrapper.find('#undo-checkbox').element as HTMLInputElement).checked).to.be.true;
    expect(vm.newGameConfig.undoOption).to.be.true;
    vm.undoOption = false;
    expect(vm.newGameConfig.undoOption).to.be.false;
  });

  // The class is what keeps the note from widening the column (see create_game_form.less).
  it('shows the Player undo note as a note inside the options column while Player undo is ticked', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.vm.$nextTick();
    const column = wrapper.find('#undo-checkbox').element.closest('.create-game-page-column');

    expect(column?.querySelectorAll('.create-game-option-note')).has.length(1);

    await wrapper.find('#undo-checkbox').setValue(false);

    expect(column?.querySelectorAll('.create-game-option-note')).has.length(0);
  });

  it('offers skipping MarsBot\'s corporation at final greeneries, off by default', () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;

    expect(wrapper.find('#automa-final-greenery-no-corp-checkbox').exists()).to.be.true;
    expect(vm.newGameConfig.automa?.finalGreeneryNoCorpEffects).to.be.false;
    vm.automaFinalGreeneryNoCorpEffects = true;
    expect(vm.newGameConfig.automa?.finalGreeneryNoCorpEffects).to.be.true;
  });

  it('offers keeping the original cards only with Promos, off by default', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;

    expect(wrapper.find('#keepReplacedCards-checkbox').exists()).to.be.true;
    expect(vm.newGameConfig.keepReplacedCards).to.be.false;
    vm.keepReplacedCards = true;
    expect(vm.newGameConfig.keepReplacedCards).to.be.true;

    vm.expansions.promo = false;
    await vm.$nextTick();
    expect(wrapper.find('#keepReplacedCards-checkbox').exists()).to.be.false;
  });

  it('offers MarsBot colony VP only with Colonies, off by default', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;

    expect(vm.automaColonyVP).to.be.false;
    expect(wrapper.find('#automa-colony-vp-checkbox').exists()).to.be.true;

    vm.expansions.colonies = false;
    await vm.$nextTick();
    expect(wrapper.find('#automa-colony-vp-checkbox').exists()).to.be.false;
  });

  it('sends MarsBot colony VP only when it is on and Colonies are in the game', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;

    expect(vm.newGameConfig.automa?.colonyVP).to.be.false;
    vm.automaColonyVP = true;
    expect(vm.newGameConfig.automa?.colonyVP).to.be.true;
    vm.expansions.colonies = false;
    expect(vm.newGameConfig.automa?.colonyVP).to.be.false;
  });

  it('groups the MarsBot options under Multiplayer Options, against MarsBot only', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;
    const stackHeadings = () => wrapper.findAll('.create-game-page-column-stack > .create-game-page-column > h4').map((h) => h.text());

    expect(stackHeadings()).to.deep.eq(['Multiplayer Options', 'MarsBot Options']);
    const column = wrapper.findAll('.create-game-page-column').find((c) => c.find('h4').text() === 'MarsBot Options');
    for (const id of ['automa-difficulty', 'automa-corp-checkbox', 'automa-no-generation-limit-checkbox',
      'automa-final-greenery-no-corp-checkbox', 'automa-colony-vp-checkbox', 'automa-turmoil-tr', 'automa-turmoil-delegates']) {
      expect(column?.find('#' + id).exists(), id).to.be.true;
    }

    vm.automa = false;
    await vm.$nextTick();
    expect(stackHeadings()).is.empty;

    vm.playersCount = 2;
    await vm.$nextTick();
    expect(stackHeadings()).to.deep.eq(['Multiplayer Options']);
  });

  it('Easiest sets every MarsBot option to its easiest value', () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;

    expect(vm.automaDifficultyChoice).to.eq(Difficulty.NORMAL);
    vm.automaDifficultyChoice = 'easiest';
    expect(vm.automaDifficulty).to.eq(Difficulty.EASY);
    expect(vm.automaCorpOption).to.be.false;
    expect(vm.automaNoGenerationLimit).to.be.true;
    expect(vm.automaFinalGreeneryNoCorpEffects).to.be.true;
    expect(vm.automaColonyVP).to.be.false;
    expect(vm.automaTurmoilTRReduction).to.eq(10);
    expect(vm.automaTurmoilSetupDelegates).to.eq(0);
    expect(vm.automaDifficultyChoice).to.eq('easiest');

    // Changing any one option leaves the preset, and the dropdown shows the plain difficulty again.
    vm.automaCorpOption = true;
    expect(vm.automaDifficultyChoice).to.eq(Difficulty.EASY);
  });

  it('Hardest sets every MarsBot option to its hardest value', () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;

    vm.automaDifficultyChoice = 'hardest';
    expect(vm.automaDifficulty).to.eq(Difficulty.BRUTAL);
    expect(vm.automaCorpOption).to.be.true;
    expect(vm.automaNoGenerationLimit).to.be.false;
    expect(vm.automaFinalGreeneryNoCorpEffects).to.be.false;
    expect(vm.automaColonyVP).to.be.true;
    expect(vm.automaTurmoilTRReduction).to.eq(7);
    expect(vm.automaTurmoilSetupDelegates).to.eq(2);
    expect(vm.automaDifficultyChoice).to.eq('hardest');

    // A plain difficulty changes only the difficulty.
    vm.automaDifficultyChoice = Difficulty.HARD;
    expect(vm.automaDifficulty).to.eq(Difficulty.HARD);
    expect(vm.automaTurmoilSetupDelegates).to.eq(2);
    expect(vm.automaDifficultyChoice).to.eq(Difficulty.HARD);
  });

  it('default (automa-on) state disables options incompatible with automa', () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;

    expect(vm.altVenusBoard).to.be.false;
    expect(vm.requiresVenusTrackCompletion).to.be.false;
    expect(vm.fastModeOption).to.be.false;
    expect(vm.expansions.deltaProject).to.be.false;
    expect(vm.randomFirstPlayer).to.be.false;
    expect(vm.showColoniesList).to.be.false;
    expect(vm.customColonies).to.deep.equal([]);
    expect(vm.solarPhaseOption).to.be.false;
  });

  it('lets the board selector offer only MarsBot boards while automa is on', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;
    const isBoardDisabled = wrapper.findComponent({name: 'BoardSelector'}).props('isBoardDisabled');

    expect(isBoardDisabled(BoardName.HELLAS)).is.false;
    expect(isBoardDisabled(BoardName.AMAZONIS_PLANITIA)).is.false;
    expect(isBoardDisabled(BoardName.ARABIA_TERRA)).is.true;

    vm.automa = false;
    await vm.$nextTick();
    expect(isBoardDisabled(BoardName.ARABIA_TERRA)).is.false;
  });

  for (const run of [
    {boards: [BoardName.VASTITAS_BOREALIS_FAN, BoardName.HELLAS, BoardName.ARABIA_TERRA], expected: [BoardName.HELLAS]},
    {boards: [BoardName.AMAZONIS_PLANITIA, BoardName.ARABIA_TERRA], expected: [BoardName.AMAZONIS_PLANITIA]},
    {boards: [BoardName.VASTITAS_BOREALIS_FAN, BoardName.ARABIA_TERRA], expected: [BoardName.THARSIS]},
  ] as const) {
    it(`enabling automa keeps only the selected MarsBot boards ${JSON.stringify(run)}`, async () => {
      const wrapper = shallowMount(CreateGameForm, {...globalConfig});
      const vm = wrapper.vm;
      vm.automa = false;
      await vm.$nextTick();
      vm.boards = [...run.boards];
      vm.automa = true;
      await vm.$nextTick();
      expect(vm.boards).deep.eq(run.expected);
    });
  }

  it('enabling automa disables fan-made expansions and force-offs incompatible options', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;

    vm.automa = false;
    await vm.$nextTick();
    // User turns on fan-made expansions and incompatible options while automa is off.
    vm.altVenusBoard = true;
    vm.requiresVenusTrackCompletion = true;
    vm.fastModeOption = true;
    vm.escapeVelocityMode = true;
    vm.expansions.deltaProject = true;
    vm.expansions.moon = true;
    vm.expansions.ceo = true;
    vm.randomFirstPlayer = true;
    vm.showColoniesList = true;
    vm.customColonies = [ColonyName.CERES];
    vm.solarPhaseOption = true;

    vm.automa = true;
    await vm.$nextTick();

    // Incompatible options and fan-made expansions are forced off.
    expect(vm.altVenusBoard).to.be.false;
    expect(vm.requiresVenusTrackCompletion).to.be.false;
    expect(vm.fastModeOption).to.be.false;
    expect(vm.escapeVelocityMode).to.be.true;
    expect(vm.randomFirstPlayer).to.be.false;
    expect(vm.showColoniesList).to.be.false;
    expect(vm.customColonies).to.deep.equal([]);
    expect(vm.solarPhaseOption).to.be.false;
    expect(vm.expansions.deltaProject).to.be.false;
    expect(vm.expansions.moon).to.be.false;
    expect(vm.expansions.ceo).to.be.false;
    // Automa does not force-enable official expansions; user's prior off-state is kept.
    vm.automa = false;
    await vm.$nextTick();
    vm.expansions.venus = false;
    vm.automa = true;
    await vm.$nextTick();
    expect(vm.expansions.venus).to.be.false;
  });

  // Generic guard for the whole bug class: any control that is greyed/disabled
  // under automa AND force-set by the automa watcher must have a matching
  // default in defaultCreateGameModel. Since the form defaults to automa-on and
  // watchers do not fire on mount, the default state must already equal the
  // state the watcher enforces. Toggling automa off->on re-runs the watcher; if
  // any default disagrees the snapshots differ and the diff names the field.
  it('default automa-on state already matches what the automa watcher enforces', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const vm = wrapper.vm;
    expect(vm.automa).to.be.true;

    // What MarsBot remembers is not a setting.
    const snapshot = () => JSON.parse(JSON.stringify(vm.$data, (key, value) => key === 'beforeMarsBot' ? undefined : value));
    const defaultState = snapshot();

    vm.automa = false;
    await vm.$nextTick();
    vm.automa = true;
    await vm.$nextTick();

    expect(snapshot()).to.deep.equal(defaultState);
  });

  it('leaves Escape Velocity to the player in a MarsBot game', () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    expect(wrapper.get<HTMLInputElement>('#escapevelocity-checkbox').element.disabled).is.false;
  });

  for (const run of [
    {title: 'unticking MarsBot', leave: (model: CreateGameModel) => model.automa = false},
    {title: 'switching to two players', leave: (model: CreateGameModel) => model.playersCount = 2},
  ] as const) {
    it(`${run.title} brings back what ticking it cleared`, async () => {
      const wrapper = shallowMount(CreateGameForm, {...globalConfig});
      const model = wrapper.vm as unknown as CreateGameModel;
      model.automa = false;
      await wrapper.vm.$nextTick();
      Object.assign(model.expansions, {moon: true, ares: true});
      model.boards = [BoardName.HELLAS, BoardName.ARABIA_TERRA];
      model.solarPhaseOption = true;
      model.politicalAgendasExtension = 'Random';
      model.randomFirstPlayer = true;
      model.fastModeOption = true;
      model.altVenusBoard = true;
      model.requiresVenusTrackCompletion = true;
      model.customColonies = [ColonyName.CERES];
      model.showColoniesList = true;
      model.goals = {...model.goals, type: 'random', random: {...model.goals.random, pool: 'maps-fan'}};
      await wrapper.vm.$nextTick();
      const before = JSON.parse(JSON.stringify(wrapper.vm.newGameConfig));

      model.automa = true;
      await wrapper.vm.$nextTick();
      model.startingCorporations = 4;
      run.leave(model);
      await wrapper.vm.$nextTick();
      await wrapper.vm.$nextTick();

      const after = JSON.parse(JSON.stringify(wrapper.vm.newGameConfig));
      expect(model.showColoniesList).is.true;
      expect(after).deep.include({
        ...before,
        startingCorporations: 4,
        players: after.players,
        draftVariant: after.draftVariant,
      });
    });
  }

  it('keeps boards and Venus Next changed while MarsBot was ticked', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const model = wrapper.vm as unknown as CreateGameModel;
    model.automa = false;
    await wrapper.vm.$nextTick();
    model.boards = [BoardName.HELLAS, BoardName.ARABIA_TERRA];
    model.requiresVenusTrackCompletion = true;
    model.altVenusBoard = true;
    model.solarPhaseOption = true;
    model.automa = true;
    await wrapper.vm.$nextTick();

    model.boards = [BoardName.ELYSIUM];
    model.expansions.venus = false;
    await wrapper.vm.$nextTick();
    model.automa = false;
    await wrapper.vm.$nextTick();

    expect(model.boards).deep.eq([BoardName.ELYSIUM]);
    expect(model.solarPhaseOption).is.false;
    expect(model.requiresVenusTrackCompletion).is.false;
    expect(model.altVenusBoard).is.false;
  });

  for (const run of [
    {title: 'loading settings into a ticked form', ticked: true, reset: false, loadedFastMode: false},
    {title: 'loading settings into an unticked form', ticked: false, reset: false, loadedFastMode: true},
    {title: 'resetting the form', ticked: true, reset: true, loadedFastMode: false},
  ] as const) {
    it(`has nothing to bring back after ${run.title}`, async () => {
      const wrapper = shallowMount(CreateGameForm, {...globalConfig});
      const model = wrapper.vm as unknown as CreateGameModel;
      model.automa = false;
      await wrapper.vm.$nextTick();
      model.fastModeOption = true;
      model.automa = run.ticked;
      await wrapper.vm.$nextTick();

      if (run.reset) {
        wrapper.vm.resetSettings();
      } else {
        wrapper.vm.applySettings(createNewGameConfig({
          players: [{name: 'Alice', color: 'red', beginner: false, handicap: 0, first: false}],
          fastModeOption: run.loadedFastMode,
          automa: {enabled: true, difficulty: Difficulty.NORMAL, corporation: false},
        }));
      }
      await wrapper.vm.$nextTick();
      await wrapper.vm.$nextTick();
      model.automa = false;
      await wrapper.vm.$nextTick();

      expect(model.fastModeOption).is.false;
    });
  }

  it('keeps the Agendas box in step with the setting after MarsBot', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const model = wrapper.vm as unknown as CreateGameModel;
    model.automa = false;
    model.expansions.turmoil = true;
    await wrapper.vm.$nextTick();
    await wrapper.find('#politicalAgendas-checkbox').setValue(true);

    model.automa = true;
    await wrapper.vm.$nextTick();
    model.expansions.turmoil = false;
    await wrapper.vm.$nextTick();
    model.expansions.turmoil = true;
    await wrapper.vm.$nextTick();
    model.automa = false;
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    expect(wrapper.get<HTMLInputElement>('#politicalAgendas-checkbox').element.checked).eq(model.politicalAgendasExtension !== 'Standard');
    expect(model.politicalAgendasExtension).eq('Random');
  });

  it('leaves MarsBot unticked when loading a solo game without it over two players', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const model = wrapper.vm as unknown as CreateGameModel;
    model.playersCount = 2;
    await wrapper.vm.$nextTick();

    wrapper.vm.applySettings(createNewGameConfig({
      players: [{name: 'Alice', color: 'red', beginner: false, handicap: 0, first: false}],
      expansions: {...DEFAULT_EXPANSIONS, ares: true},
      fastModeOption: true,
      automa: {enabled: false, difficulty: Difficulty.NORMAL, corporation: false},
    }));
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    expect(model.automa).is.false;
    expect(model.expansions.ares).is.true;
    expect(model.fastModeOption).is.true;
    expect(model.boards).deep.eq([BoardName.HELLAS]);
  });

  it('corrects loaded settings MarsBot cannot play while it stays ticked', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const model = wrapper.vm as unknown as CreateGameModel;

    wrapper.vm.applySettings(createNewGameConfig({
      players: [{name: 'Alice', color: 'red', beginner: false, handicap: 0, first: false}],
      expansions: {...DEFAULT_EXPANSIONS, turmoil: true, ares: true},
      boards: [BoardName.ARABIA_TERRA],
      politicalAgendasExtension: 'Random',
      fastModeOption: true,
      automa: {enabled: true, difficulty: Difficulty.NORMAL, corporation: false},
    }));
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    expect({
      ares: model.expansions.ares,
      boards: model.boards,
      solarPhaseOption: model.solarPhaseOption,
      politicalAgendasExtension: model.politicalAgendasExtension,
      fastModeOption: model.fastModeOption,
    }).deep.eq({
      ares: false,
      boards: [BoardName.THARSIS],
      solarPhaseOption: false,
      politicalAgendasExtension: 'Standard',
      fastModeOption: false,
    });
  });

  for (const run of [
    {title: 'turning Venus back on', change: async (vm: {expansions: CreateGameModel['expansions'], $nextTick: () => Promise<void>}) => {
      vm.expansions.venus = true;
      await vm.$nextTick();
    }},
    {title: 'resetting', change: async (vm: {resetSettings: () => void, $nextTick: () => Promise<void>}) => {
      vm.resetSettings();
      await vm.$nextTick();
    }},
  ] as const) {
    it(`keeps World Government off in a MarsBot game after ${run.title}`, async () => {
      const wrapper = shallowMount(CreateGameForm, {...globalConfig});
      wrapper.vm.expansions.venus = false;
      await wrapper.vm.$nextTick();

      await run.change(wrapper.vm);

      expect(wrapper.vm.automa).is.true;
      expect(wrapper.vm.solarPhaseOption).is.false;
    });
  }

  it('keeps World Government off in a MarsBot game when all official expansions are ticked', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    wrapper.vm.allOfficialExpansions = false;
    await wrapper.vm.$nextTick();
    wrapper.vm.expansions.venus = true;
    await wrapper.vm.$nextTick();

    wrapper.vm.allOfficialExpansions = true;
    await wrapper.vm.$nextTick();

    expect(wrapper.vm.solarPhaseOption).is.false;
  });

  it('sends no 63 TR solo mode in a MarsBot game, and brings it back after', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    const model = wrapper.vm as unknown as CreateGameModel;
    model.automa = false;
    await wrapper.vm.$nextTick();
    model.soloTR = true;

    model.automa = true;
    await wrapper.vm.$nextTick();
    expect(wrapper.vm.newGameConfig.soloTR).is.false;

    model.automa = false;
    await wrapper.vm.$nextTick();
    expect(model.soloTR).is.true;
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

  it('leaves out no option that MarsBot can play with when built with TM_MARSBOT_ONLY', async () => {
    const marsBotOnly = process.env.TM_MARSBOT_ONLY;
    const optionIds = async () => {
      const wrapper = mount(CreateGameForm, {...globalConfig});
      wrapper.vm.initialDraft = true;
      wrapper.vm.escapeVelocityMode = true;
      wrapper.vm.savedGames = [{id: 'g123', board: BoardName.HELLAS, generation: 7, players: 1, createdTimeMs: 0}];
      await wrapper.vm.$nextTick();
      return wrapper.findAll<HTMLInputElement>('input, select').filter((input) => !input.element.disabled).map((input) => input.element.id || input.element.name || input.element.placeholder);
    };
    try {
      const onTheSite = await optionIds();
      process.env.TM_MARSBOT_ONLY = '1';
      const inTheApp = await optionIds();

      const left = onTheSite.filter((id) => !inTheApp.includes(id));
      expect(left).to.have.members([
        ...[1, 'automa', 2, 3, 4, 5, 6].map((count) => `${count}-radio`), 'firstIndex', // Always one person against MarsBot
        'settings-file', // The app has no file picker
        'Player 1 name', // 'Your name' in the app
      ]);
    } finally {
      if (marsBotOnly === undefined) {
        delete process.env.TM_MARSBOT_ONLY;
      } else {
        process.env.TM_MARSBOT_ONLY = marsBotOnly;
      }
    }
  });

  it('offers MarsBot games only when built with TM_MARSBOT_ONLY (the Android app)', async () => {
    const marsBotOnly = process.env.TM_MARSBOT_ONLY;
    process.env.TM_MARSBOT_ONLY = '1';
    try {
      // Two players, MarsBot off: the saved settings must not win over the switch.
      createGameSettingsStorage.save(createNewGameConfig({automa: false}));

      const wrapper = shallowMount(CreateGameForm, {...globalConfig});
      await wrapper.vm.$nextTick();
      const vm = wrapper.vm;

      expect(vm.playersCount).eq(1);
      expect(vm.automa).eq(true);
      expect(wrapper.find('.create-game').classes()).to.include('create-game--marsbot-only');
      // Nothing to choose from: no player count, no first player.
      expect(wrapper.findAll('input[name="playersCount"]')).has.length(0);
      expect(wrapper.findAll('input[name="firstIndex"]')).has.length(0);
      expect(wrapper.find('.discord-invite').exists()).eq(false);
      // What MarsBot itself allows stays: its difficulty, the board (MarsBot plays several maps), draft, undo.
      expect(wrapper.find('#automa-difficulty').exists()).eq(true);
      expect(wrapper.findComponent({name: 'BoardSelector'}).exists()).eq(true);
      expect(wrapper.find('#draft-checkbox').exists()).eq(true);
      expect(wrapper.find('#undo-checkbox').exists()).eq(true);

      // Turning MarsBot off (a loaded settings file could) is undone.
      vm.automa = false;
      await vm.$nextTick();
      expect(vm.automa).eq(true);
    } finally {
      if (marsBotOnly === undefined) {
        delete process.env.TM_MARSBOT_ONLY;
      } else {
        process.env.TM_MARSBOT_ONLY = marsBotOnly;
      }
    }
  });

  it('offers the saved games to deal again when built with TM_MARSBOT_ONLY', async () => {
    const marsBotOnly = process.env.TM_MARSBOT_ONLY;
    const originalFetch = global.fetch;
    process.env.TM_MARSBOT_ONLY = '1';
    const game = {id: 'g123', board: BoardName.HELLAS, generation: 7, players: 1, createdTimeMs: 0};
    global.fetch = ((url: string) => Promise.resolve(new Response(JSON.stringify(
      url.startsWith('api/savedgames') ? [game] : url.startsWith('api/cloneablegame') ? {playerCount: 1} : {})))) as typeof fetch;
    try {
      const wrapper = mount(CreateGameForm, {...globalConfig});
      await flushPromises();
      await wrapper.find('#seeded-checkbox').setValue(true);
      await wrapper.vm.$nextTick();

      expect(wrapper.find('[data-test=saved-game]').text()).contains('Hellas, Generation 7');
      expect((await wrapper.vm.serializeSettings())?.clonedGamedId).eq('g123');
    } finally {
      global.fetch = originalFetch;
      if (marsBotOnly === undefined) {
        delete process.env.TM_MARSBOT_ONLY;
      } else {
        process.env.TM_MARSBOT_ONLY = marsBotOnly;
      }
    }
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
    model.automa = false;
    model.goals = {...model.goals, type: 'manual', selected: {milestones: ['Terraformer'], awards: []}};
    expect(wrapper.vm.hasBlockingValidationErrors).is.false;
    const config: NewGameConfig | undefined = await wrapper.vm.serializeSettings();
    expect(config?.randomMA).eq(RandomMAOptionType.NONE);
    expect(config?.customMA).is.undefined;
  });

  it('MarsBot games keep the milestone and award settings', async () => {
    const wrapper = shallowMount(CreateGameForm, {
      ...globalConfig,
    });
    const model = wrapper.vm as unknown as CreateGameModel;
    const customMA = {
      milestones: ['Terraformer', 'Gardener', 'Builder', 'Mayor', 'Planner'],
      awards: ['Banker', 'Scientist', 'Thermalist', 'Miner', 'Landlord'],
    } as const;
    model.playersCount = 1;
    model.automa = true;
    model.goals = {...model.goals, type: 'manual', selected: customMA};
    const config: NewGameConfig | undefined = await wrapper.vm.serializeSettings();
    expect(config?.randomMA).eq(RandomMAOptionType.MANUAL);
    expect(config?.customMA).deep.eq(customMA);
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
      await wrapper.get<HTMLInputElement>('#allOfficialExpansions-checkbox').setValue(false);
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

  it('leaves MarsBot out of a solo game picked after two players', async () => {
    const wrapper = shallowMount(CreateGameForm, {...globalConfig});
    await wrapper.find('[id="2-radio"]').setValue(true);
    await wrapper.find('[id="1-radio"]').setValue(true);

    expect(wrapper.vm.newGameConfig.automa?.enabled).is.false;
  });
});

