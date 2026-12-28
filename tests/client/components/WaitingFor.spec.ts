import {flushPromises, mount, shallowMount} from '@vue/test-utils';
import {defineComponent} from 'vue';
import {globalConfig} from './getLocalVue';
import {expect} from 'chai';
import {afterEach, vi} from 'vitest';
import {SoundManager} from '@/client/utils/SoundManager';
import WaitingFor from '@/client/components/WaitingFor.vue';
import {vueRoot} from '@/client/components/vueRoot';
import {RecursivePartial} from '@/common/utils/utils';
import {PlayerViewModel, PublicPlayerModel} from '@/common/models/PlayerModel';
import {WaitingForModel} from '@/common/models/WaitingForModel';
import {PlayerInputModel} from '@/common/models/PlayerInputModel';
import {Phase} from '@/common/Phase';
import {INVALID_REQUEST_ID} from '@/common/app/AppErrorId';
import {PreferencesManager} from '@/client/utils/PreferencesManager';
import {setTranslationsForTest} from '@/client/directives/i18n';

describe('WaitingFor', () => {
  const thisPlayer: Partial<PublicPlayerModel> = {
    color: 'red',
  };

  const playerView: RecursivePartial<PlayerViewModel> = {
    id: 'p-player-id',
    thisPlayer: thisPlayer as PublicPlayerModel,
    players: [thisPlayer as PublicPlayerModel],
    game: {
      mode: 'solo',
      phase: Phase.ACTION,
      gameAge: 1,
      undoCount: 0,
      gameOptions: {judgeUndo: false},
    },
  };

  it('renders player-input-factory when waitingfor is provided', () => {
    const wrapper = shallowMount(WaitingFor, {
      ...globalConfig,
      global: {
        ...globalConfig.global,
        stubs: {
          'PlayerInputFactory': {template: '<div class="stub-pif"></div>'},
        },
      },
      props: {
        playerView: playerView as PlayerViewModel,
        players: [thisPlayer as PublicPlayerModel],
        waitingfor: {
          type: 'option',
          title: 'test',
          buttonLabel: 'save',
        },
      },
    });
    expect(wrapper.find('.stub-pif').exists()).to.be.true;
    expect(wrapper.text()).to.not.include('Not your turn');
  });

  it('shows "not your turn" when waitingfor is undefined', () => {
    const wrapper = shallowMount(WaitingFor, {
      ...globalConfig,
      global: {
        ...globalConfig.global,
        stubs: {
          'PlayerInputFactory': true,
        },
      },
      props: {
        playerView: playerView as PlayerViewModel,
        players: [thisPlayer as PublicPlayerModel],
        waitingfor: undefined,
      },
    });
    expect(wrapper.text()).to.include('Not your turn');
  });

  const draftingView = (): PlayerViewModel => ({
    id: 'p-player-id',
    thisPlayer: {color: 'red'},
    players: [{color: 'red', needsToDraft: true}, {color: 'blue', needsToDraft: true}],
    game: {mode: 'multiplayer', phase: Phase.DRAFTING, gameAge: 1, undoCount: 0, gameOptions: {judgeUndo: false}},
  }) as unknown as PlayerViewModel;

  function mountDrafting(playerView: PlayerViewModel) {
    return mount(WaitingFor, {
      ...globalConfig,
      global: {
        ...globalConfig.global,
        stubs: {'PlayerInputFactory': {template: '<div class="stub-pif"></div>'}},
      },
      props: {
        playerView,
        waitingfor: {type: 'card', title: 'Select a card', buttonLabel: 'Select'} as PlayerInputModel,
      },
    });
  }

  // The answer to a poll: the players, and the game that tells whether their names are fake.
  function playersResponse(players: Array<unknown>, incognito: boolean) {
    const game = {phase: Phase.DRAFTING, gameOptions: {incognito}};
    return {ok: true, json: async () => ({players, game})} as unknown as Response;
  }

  function stubServer(players: Array<unknown>, incognito: boolean = false) {
    const fetchStub = vi.fn(async () => playersResponse(players, incognito));
    vi.stubGlobal('fetch', fetchStub);
    return fetchStub;
  }

  afterEach(() => {
    PreferencesManager.INSTANCE.set('lang', 'en');
    setTranslationsForTest(undefined);
    window.history.replaceState({}, '', '/');
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('updates other players while drafting', async () => {
    vi.useFakeTimers();
    const updatedPlayers = [{color: 'red', needsToDraft: true}, {color: 'blue', needsToDraft: false}];
    stubServer(updatedPlayers);
    const playerView = draftingView();
    const wrapper = mountDrafting(playerView);

    await vi.advanceTimersByTimeAsync(3500);

    expect(playerView.players).deep.eq(updatedPlayers);
    expect(wrapper.find('.stub-pif').exists()).to.be.true;
  });

  it('translates the fake names of other players while drafting', async () => {
    vi.useFakeTimers();
    PreferencesManager.INSTANCE.set('lang', 'pl');
    setTranslationsForTest({Blue: 'Niebieski'});
    stubServer([{color: 'red', name: 'Alice'}, {color: 'blue', name: 'Blue'}], true);
    const playerView = draftingView();
    mountDrafting(playerView);

    await vi.advanceTimersByTimeAsync(3500);

    expect(playerView.players.map((p) => p.name)).deep.eq(['Alice', 'Niebieski']);
  });

  it('waits for a slow poll before polling again', async () => {
    vi.useFakeTimers();
    let respond = () => {};
    const fetchStub = vi.fn(() => new Promise<Response>((resolve) => {
      respond = () => resolve(playersResponse([], false));
    }));
    vi.stubGlobal('fetch', fetchStub);
    mountDrafting(draftingView());

    await vi.advanceTimersByTimeAsync(10000);
    expect(fetchStub.mock.calls).has.length(1);

    respond();
    await vi.advanceTimersByTimeAsync(3500);
    expect(fetchStub.mock.calls).has.length(2);
  });

  it('stops polling after a client error', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchStub = vi.fn(async () => ({ok: false, status: 404, statusText: 'Not Found'}) as Response);
    vi.stubGlobal('fetch', fetchStub);
    mountDrafting(draftingView());

    await vi.advanceTimersByTimeAsync(10000);

    expect(fetchStub.mock.calls).has.length(1);
  });

  it('keeps polling after a server error', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchStub = vi.fn(async () => ({ok: false, status: 503, statusText: 'Service Unavailable'}) as Response);
    vi.stubGlobal('fetch', fetchStub);
    mountDrafting(draftingView());

    await vi.advanceTimersByTimeAsync(10000);

    expect(fetchStub.mock.calls).has.length(3);
  });

  it('does not watch other players during the action phase', async () => {
    vi.useFakeTimers();
    const fetchStub = stubServer([]);
    const playerView = draftingView();
    playerView.game.phase = Phase.ACTION;
    mountDrafting(playerView);

    await vi.advanceTimersByTimeAsync(3500);

    expect(fetchStub.mock.calls).is.empty;
  });

  const PlayerInputFactoryStub = defineComponent({name: 'PlayerInputFactory', template: '<div class="stub-pif"></div>'});

  function stubXhr() {
    const urls: Array<string> = [];
    vi.stubGlobal('XMLHttpRequest', class {
      open(_method: string, url: string) {
        urls.push(url);
      }
      send() {}
    });
    return urls;
  }

  function mountWithInput(playerView: PlayerViewModel) {
    return mount(WaitingFor, {
      ...globalConfig,
      global: {
        ...globalConfig.global,
        stubs: {'PlayerInputFactory': PlayerInputFactoryStub},
      },
      props: {
        playerView,
        waitingfor: {type: 'option', title: 'test', buttonLabel: 'save'},
      },
    });
  }

  it('remounts the input when the player view changes', async () => {
    const playerView = draftingView();
    playerView.game.phase = Phase.ACTION;
    const wrapper = mountWithInput(playerView);
    const input = wrapper.findComponent(PlayerInputFactoryStub).vm;

    await wrapper.setProps({playerView: {...playerView}});

    expect(wrapper.findComponent(PlayerInputFactoryStub).vm).to.not.eq(input);
  });

  it('starts polling when a new player view has nothing to do', async () => {
    vi.useFakeTimers();
    const urls = stubXhr();
    const playerView = draftingView();
    playerView.game.phase = Phase.ACTION;
    const wrapper = mountWithInput(playerView);

    await wrapper.setProps({playerView: {...playerView}, waitingfor: undefined});
    await vi.advanceTimersByTimeAsync(5000);

    expect(urls).has.length(1);
    expect(urls[0]).includes('api/waitingfor');
  });

  // Submits a response from a page showing an input with request id `request-1`, and the server
  // answers with `answer`. Alerts are dismissed at once, as if the player clicked OK.
  async function submit(answer: Partial<Response>) {
    const fetchStub = vi.fn(async (_url: string, _options: {body: string}) => answer as Response);
    vi.stubGlobal('fetch', fetchStub);
    const wrapper = shallowMount(WaitingFor, {
      ...globalConfig,
      global: {...globalConfig.global, stubs: {'PlayerInputFactory': true}},
      props: {
        playerView: playerView as PlayerViewModel,
        waitingfor: {type: 'option', title: 'test', buttonLabel: 'save'},
        requestId: 'request-1',
      },
    });
    const root = vueRoot(wrapper.vm);
    root.showAlert = (_title: string, _message: string, cb: () => void = () => {}) => cb();
    wrapper.vm.onsave({type: 'option'});
    await flushPromises();
    return fetchStub;
  }

  function inputError(id: string | undefined): Partial<Response> {
    return {ok: false, status: 400, json: async () => ({id, message: 'error'})};
  }

  it('sends the request id with the response', async () => {
    const fetchStub = await submit(inputError(undefined));

    expect(JSON.parse(fetchStub.mock.calls[0][1].body)).deep.eq({type: 'option', requestId: 'request-1'});
  });

  it('reloads the page when the response was for an earlier input', async () => {
    vi.useFakeTimers({toFake: ['setTimeout']});
    await submit(inputError(INVALID_REQUEST_ID));

    expect(vi.getTimerCount()).eq(1);
  });

  it('keeps the page on an ordinary input error', async () => {
    vi.useFakeTimers({toFake: ['setTimeout']});
    await submit(inputError(undefined));

    expect(vi.getTimerCount()).eq(0);
  });

  it('translates the fake names of the view that the server answers a response with', async () => {
    PreferencesManager.INSTANCE.set('lang', 'pl');
    setTranslationsForTest({Blue: 'Niebieski'});
    const players = [{color: 'red', name: 'Alice'}, {color: 'blue', name: 'Blue'}];
    const view = {
      id: 'p-player-id', color: 'red', thisPlayer: players[0], players,
      game: {phase: Phase.ACTION, gameAge: 2, undoCount: 0, gameOptions: {incognito: true}},
    };
    vi.stubGlobal('fetch', vi.fn(async () => ({ok: true, json: async () => view}) as Response));
    const wrapper = shallowMount(WaitingFor, {
      ...globalConfig,
      global: {...globalConfig.global, stubs: {'PlayerInputFactory': true}},
      props: {playerView: playerView as PlayerViewModel, waitingfor: {type: 'option', title: 'test', buttonLabel: 'save'}},
    });
    wrapper.vm.onsave({type: 'option'});
    await flushPromises();

    expect(vueRoot(wrapper.vm).playerView?.players.map((p: PublicPlayerModel) => p.name)).deep.eq(['Alice', 'Niebieski']);
  });

  // Answers every poll the same way and counts them.
  function stubPolls(pollStatus: number, pollResponse?: WaitingForModel) {
    const polls = {count: 0};
    vi.stubGlobal('XMLHttpRequest', class {
      status = pollStatus;
      response = pollResponse;
      onload = () => {};
      open() {}
      send() {
        polls.count++;
        this.onload();
      }
    });
    return polls;
  }

  // Holds each poll on the wire until the test answers it, so the page can change while a poll is in flight.
  function holdPolls() {
    const inFlight: Array<(answer: WaitingForModel) => void> = [];
    vi.stubGlobal('XMLHttpRequest', class {
      status = 200;
      response: WaitingForModel | undefined = undefined;
      onload = () => {};
      open() {}
      send() {
        inFlight.push((answer) => {
          this.response = answer;
          this.onload();
        });
      }
    });
    return inFlight;
  }

  const spectatorView = {id: 's-spectator-id', players: [], game: {mode: 'multiplayer', phase: Phase.ACTION, gameAge: 1, undoCount: 0}};

  // `rootMethods` stand in for the App methods WaitingFor calls through vueRoot.
  function mountSpectator(rootMethods: Record<string, unknown>, view: object = spectatorView) {
    return mount(WaitingFor, {
      ...globalConfig,
      global: {...globalConfig.global, stubs: {'PlayerInputFactory': true}, mocks: rootMethods},
      props: {playerView: view as unknown as PlayerViewModel},
    });
  }

  it('keeps polling after a failed refresh', async () => {
    vi.useFakeTimers();
    const polls = stubPolls(200, {result: 'REFRESH', waitingFor: []});
    // The spectator fetch fails, so the view never changes.
    mountSpectator({updateSpectator: async () => false});

    await vi.advanceTimersByTimeAsync(2500);

    expect(polls.count).eq(2);
  });

  it('retries failed polls quietly before alerting', async () => {
    vi.useFakeTimers();
    const polls = stubPolls(502);
    const showAlert = vi.fn();
    mountSpectator({showAlert});

    await vi.advanceTimersByTimeAsync(5500);
    expect(polls.count).eq(5);
    expect(showAlert.mock.calls).is.empty;

    await vi.advanceTimersByTimeAsync(30000);
    expect(showAlert.mock.calls).has.length(1);
  });

  describe('when polls are refused with 401', () => {
    const judge = {...spectatorView, id: 'j-judge-id', signature: 'sig:1'};

    async function alertAfterRefusedPolls(view: object): Promise<string> {
      vi.useFakeTimers();
      stubPolls(401);
      const showAlert = vi.fn();
      mountSpectator({showAlert}, view);

      await vi.advanceTimersByTimeAsync(35000);

      expect(showAlert.mock.calls).has.length(1);
      return showAlert.mock.calls[0][1];
    }

    it('tells a judge the password is incorrect', async () => {
      expect(await alertAfterRefusedPolls(judge)).includes('Incorrect judge password.');
    });

    it('keeps the generic message for a spectator', async () => {
      expect(await alertAfterRefusedPolls(spectatorView)).includes('Received unexpected response from server (401).');
    });
  });

  it('polls a judge page with its signature and refreshes it', async () => {
    vi.useFakeTimers();
    const urls: Array<string> = [];
    vi.stubGlobal('XMLHttpRequest', class {
      status = 200;
      response = {result: 'REFRESH', waitingFor: []};
      onload = () => {};
      open(_method: string, url: string) {
        urls.push(url);
      }
      send() {
        this.onload();
      }
    });
    const updateJudge = vi.fn(async () => true);
    const judge = {...spectatorView, id: 'j-judge-id', signature: 'sig:1'};
    window.history.replaceState({}, '', '/judge?id=j-judge-id&password=secret');
    mountSpectator({updateJudge}, judge);

    await vi.advanceTimersByTimeAsync(1500);

    expect(urls).has.length(1);
    expect(urls[0]).includes('signature=sig%3A1');
    expect(urls[0]).includes('password=secret');
    expect(urls[0]).does.not.include('gameAge');
    expect(updateJudge.mock.calls).has.length(1);
  });

  describe('at a required prompt', () => {
    const requiredPrompt: PlayerInputModel = {type: 'option', title: 'test', buttonLabel: 'save'};

    function viewWith(game: object): PlayerViewModel {
      return {
        id: 'p-player-id',
        thisPlayer: {color: 'red'},
        players: [{color: 'red'}, {color: 'blue'}],
        game: {mode: 'multiplayer', phase: Phase.ACTION, gameAge: 1, undoCount: 0, gameOptions: {judgeUndo: false}, ...game},
      } as unknown as PlayerViewModel;
    }

    function mountAt(view: PlayerViewModel, waitingfor: PlayerInputModel | undefined, rootMethods: Record<string, unknown> = {}) {
      return mount(WaitingFor, {
        ...globalConfig,
        global: {...globalConfig.global, stubs: {'PlayerInputFactory': PlayerInputFactoryStub}, mocks: rootMethods},
        props: {playerView: view, waitingfor},
      });
    }

    // Counts the turn cues. Each one plays the sound and shows a notification.
    function stubTurnCue() {
      vi.spyOn(SoundManager, 'playActivePlayerSound').mockImplementation(() => {});
      let notifications = 0;
      vi.stubGlobal('Notification', class {
        static permission = 'granted';
        constructor() {
          notifications++;
        }
      });
      return {cues: () => notifications};
    }

    it('keeps polling in a judge undo game, and leaves the page alone on GO', async () => {
      vi.useFakeTimers();
      const polls = stubPolls(200, {result: 'GO', waitingFor: []});
      const updatePlayer = vi.fn(async () => true);
      const turn = stubTurnCue();
      mountAt(viewWith({gameOptions: {judgeUndo: true}}), requiredPrompt, {updatePlayer});

      await vi.advanceTimersByTimeAsync(2500);

      expect(polls.count).eq(2);
      expect(updatePlayer.mock.calls).is.empty;
      expect(turn.cues()).eq(0);
    });

    it('refreshes the page on REFRESH in a judge undo game', async () => {
      vi.useFakeTimers();
      stubPolls(200, {result: 'REFRESH', waitingFor: []});
      const updatePlayer = vi.fn(async () => true);
      mountAt(viewWith({gameOptions: {judgeUndo: true}}), requiredPrompt, {updatePlayer});

      await vi.advanceTimersByTimeAsync(1500);

      expect(updatePlayer.mock.calls).has.length(1);
    });

    it('takes the next turn after a poll from the answered prompt comes back late', async () => {
      vi.useFakeTimers();
      const inFlight = holdPolls();
      const updatePlayer = vi.fn(async () => true);
      const turn = stubTurnCue();
      const view = viewWith({gameOptions: {judgeUndo: true}});
      const wrapper = mountAt(view, requiredPrompt, {updatePlayer});

      // A watch-mode poll is on the wire when the player's answer comes back with the next view.
      await vi.advanceTimersByTimeAsync(1000);
      await wrapper.setProps({playerView: {...view}, waitingfor: {...requiredPrompt, optional: true}});
      inFlight[0]({result: 'WAIT', waitingFor: []});

      // The next poll finds the player's next turn.
      await vi.advanceTimersByTimeAsync(1000);
      expect(inFlight).has.length(2);
      inFlight[1]({result: 'GO', waitingFor: []});
      await flushPromises();

      expect(updatePlayer.mock.calls).has.length(1);
      expect(turn.cues()).eq(1);
    });

    it('stops polling when the page closes with a poll in flight', async () => {
      vi.useFakeTimers();
      const inFlight = holdPolls();
      const wrapper = mountAt(viewWith({gameOptions: {judgeUndo: true}}), requiredPrompt, {updatePlayer: async () => true});

      await vi.advanceTimersByTimeAsync(1000);
      wrapper.unmount();
      inFlight[0]({result: 'WAIT', waitingFor: []});
      await vi.advanceTimersByTimeAsync(5000);

      expect(inFlight).has.length(1);
    });

    it('does not poll without judge undo', async () => {
      vi.useFakeTimers();
      const polls = stubPolls(200, {result: 'REFRESH', waitingFor: []});
      mountAt(viewWith({}), requiredPrompt, {updatePlayer: async () => true});

      await vi.advanceTimersByTimeAsync(5000);

      expect(polls.count).eq(0);
    });

    it('plays no turn cue when a refresh finds the player already at a prompt', async () => {
      vi.useFakeTimers();
      stubPolls(200, {result: 'REFRESH', waitingFor: []});
      const turn = stubTurnCue();
      const view = viewWith({gameOptions: {judgeUndo: true}});
      const updatePlayer = vi.fn(async () => {
        // What App does with a fetched view.
        vueRoot(wrapper.vm).playerView = {...view, waitingFor: requiredPrompt};
        return true;
      });
      const wrapper = mountAt(view, requiredPrompt, {updatePlayer});

      await vi.advanceTimersByTimeAsync(1500);

      expect(updatePlayer.mock.calls).has.length(1);
      expect(turn.cues()).eq(0);
    });

    it('plays the turn cue when a refresh brings back a turn, in every game', async () => {
      for (const judgeUndo of [true, false]) {
        vi.useFakeTimers();
        stubPolls(200, {result: 'REFRESH', waitingFor: []});
        const turn = stubTurnCue();
        const frozen = viewWith({frozen: true, gameOptions: {judgeUndo}});
        const resumed = {...viewWith({gameOptions: {judgeUndo}}), waitingFor: requiredPrompt};
        let swapped = false;
        const wrapper = mountAt(frozen, undefined, {
          updatePlayer: async () => {
            if (swapped) {
              return false;
            }
            swapped = true;
            // What App does with a fetched view.
            vueRoot(wrapper.vm).playerView = resumed;
            await wrapper.setProps({playerView: resumed, waitingfor: requiredPrompt});
            return true;
          },
        });

        await vi.advanceTimersByTimeAsync(5000);

        expect(turn.cues(), `judgeUndo ${judgeUndo}`).eq(1);
        wrapper.unmount();
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
      }
    });

    it('does not say it is not your turn while the game is frozen', () => {
      const wrapper = mountAt(viewWith({frozen: true}), undefined);

      expect(wrapper.text()).does.not.include('Not your turn');
    });
  });

  it('fetches the player once when a poll is forbidden', async () => {
    vi.useFakeTimers();
    const polls = stubPolls(403);
    const updatePlayer = vi.fn(async () => false);
    const playerView = draftingView();
    playerView.game.phase = Phase.ACTION;
    mount(WaitingFor, {
      ...globalConfig,
      global: {...globalConfig.global, stubs: {'PlayerInputFactory': true}, mocks: {updatePlayer}},
      props: {playerView},
    });

    await vi.advanceTimersByTimeAsync(5500);

    expect(updatePlayer.mock.calls).has.length(1);
    expect(polls.count).eq(1);
  });

  it('fetches the player instead of alerting when an input is forbidden', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ok: false, status: 403, statusText: 'Forbidden'}) as Response));
    const updatePlayer = vi.fn(async () => false);
    const showAlert = vi.fn();
    const playerView = draftingView();
    playerView.game.phase = Phase.ACTION;
    const wrapper = mount(WaitingFor, {
      ...globalConfig,
      global: {
        ...globalConfig.global,
        stubs: {'PlayerInputFactory': PlayerInputFactoryStub},
        mocks: {updatePlayer, showAlert, isServerSideRequestInProgress: false},
      },
      props: {playerView, waitingfor: {type: 'option', title: 'test', buttonLabel: 'save'}},
    });

    wrapper.vm.onsave({type: 'option'});
    await flushPromises();

    expect(updatePlayer.mock.calls).has.length(1);
    expect(showAlert.mock.calls).is.empty;
  });
});
