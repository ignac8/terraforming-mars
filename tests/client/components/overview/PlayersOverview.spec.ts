import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import PlayerInfo from '@/client/components/overview/PlayerInfo.vue';
import PlayersOverview from '@/client/components/overview/PlayersOverview.vue';
import {fakeGameModel, fakePublicPlayerModel, fakeViewModel} from '../testHelpers';
import {Phase} from '@/common/Phase';
import MarsBotRow from '@/client/components/automa/MarsBotRow.vue';
import MarsBotPanel from '@/client/components/automa/MarsBotPanel.vue';
import {MarsBotModel} from '@/common/models/MarsBotModel';

describe('PlayersOverview', () => {
  it('mounts without errors', () => {
    const wrapper = shallowMount(PlayersOverview, {
      ...globalConfig,
      parentComponent: {
        methods: {
          getVisibilityState: () => true,
          setVisibilityState: () => {},
        },
      },
      props: {
        playerView: fakeViewModel(),
      },
    });
    expect(wrapper.exists()).to.be.true;
  });

  it('labels the player deciding World Government Terraforming as active', () => {
    // #5187: the stale active player is not the one being waited on.
    const blue = fakePublicPlayerModel({color: 'blue', isActive: true});
    const red = fakePublicPlayerModel({color: 'red'});
    red.timer.running = true;
    const wrapper = shallowMount(PlayersOverview, {
      ...globalConfig,
      parentComponent: {
        methods: {
          getVisibilityState: () => true,
          setVisibilityState: () => {},
        },
      },
      props: {
        playerView: fakeViewModel({
          game: fakeGameModel({phase: Phase.SOLAR}),
          players: [blue, red],
          thisPlayer: blue,
        }),
      },
    });
    const vm = wrapper.vm;
    expect(vm.getActionLabel(blue)).eq('none');
    expect(vm.getActionLabel(red)).eq('active');
  });

  it('keeps normal labels during a temporary Solar phase', () => {
    // World Government Advisor and Terra switch to the Solar phase during the active player's turn.
    const blue = fakePublicPlayerModel({color: 'blue', isActive: true});
    blue.timer.running = true;
    const red = fakePublicPlayerModel({color: 'red'});
    const wrapper = shallowMount(PlayersOverview, {
      ...globalConfig,
      parentComponent: {
        methods: {
          getVisibilityState: () => true,
          setVisibilityState: () => {},
        },
      },
      props: {
        playerView: fakeViewModel({
          game: fakeGameModel({phase: Phase.SOLAR, passedPlayers: ['red']}),
          players: [blue, red],
          thisPlayer: blue,
        }),
      },
    });
    const vm = wrapper.vm;
    expect(vm.getActionLabel(blue)).eq('active');
    expect(vm.getActionLabel(red)).eq('passed');
  });

  it('shows the new first player on top when the generation changes', async () => {
    // A spectator's players start with the first player, so they rotate every generation.
    const blue = fakePublicPlayerModel({color: 'blue'});
    const red = fakePublicPlayerModel({color: 'red'});
    const wrapper = shallowMount(PlayersOverview, {
      ...globalConfig,
      props: {playerView: fakeViewModel({players: [blue, red], thisPlayer: undefined})},
    });

    await wrapper.setProps({playerView: fakeViewModel({players: [red, blue], thisPlayer: undefined})});

    expect(wrapper.findAllComponents(PlayerInfo).map((info) => info.props('player').color)).deep.eq(['red', 'blue']);
  });

  // The tag names of the last three children, e.g. ['player-info-stub', 'mars-bot-row-stub', 'mars-bot-panel-stub'].
  function lastChildren(wrapper: ReturnType<typeof shallowMount>): Array<string> {
    return Array.from((wrapper.element as Element).children).slice(-3).map((child) => child.tagName.toLowerCase());
  }

  it('puts MarsBot\'s row and tracks after the player\'s row', () => {
    const wrapper = shallowMount(PlayersOverview, {
      ...globalConfig,
      props: {playerView: fakeViewModel({game: fakeGameModel({marsBot: {} as MarsBotModel})})},
    });
    expect(wrapper.findComponent(MarsBotRow).exists()).to.be.true;
    expect(lastChildren(wrapper)).deep.eq(['player-info-stub', 'mars-bot-row-stub', 'mars-bot-panel-stub']);
    expect(wrapper.classes()).to.include('players-overview--marsbot');
  });

  it('shows MarsBot to spectators too', () => {
    const blue = fakePublicPlayerModel({color: 'blue'});
    const wrapper = shallowMount(PlayersOverview, {
      ...globalConfig,
      props: {playerView: fakeViewModel({game: fakeGameModel({marsBot: {} as MarsBotModel}), players: [blue], thisPlayer: undefined})},
    });
    expect(lastChildren(wrapper)).deep.eq(['player-info-stub', 'mars-bot-row-stub', 'mars-bot-panel-stub']);
  });

  it('leaves player rows alone without MarsBot', () => {
    const wrapper = shallowMount(PlayersOverview, {
      ...globalConfig,
      props: {playerView: fakeViewModel()},
    });
    expect(wrapper.findComponent(MarsBotRow).exists()).to.be.false;
    expect(wrapper.findComponent(MarsBotPanel).exists()).to.be.false;
    expect(wrapper.classes()).not.to.include('players-overview--marsbot');
  });

  for (const run of [
    {showVP: 'all', phase: Phase.ACTION, spectator: false, instantWin: false, expected: true},
    {showVP: 'all', phase: Phase.ACTION, spectator: true, instantWin: false, expected: true},
    {showVP: 'yours', phase: Phase.ACTION, spectator: false, instantWin: false, expected: true},
    {showVP: 'yours', phase: Phase.ACTION, spectator: true, instantWin: false, expected: true},
    {showVP: 'none', phase: Phase.ACTION, spectator: false, instantWin: false, expected: false},
    {showVP: 'none', phase: Phase.ACTION, spectator: true, instantWin: false, expected: false},
    {showVP: 'none', phase: Phase.END, spectator: false, instantWin: false, expected: true},
    {showVP: 'none', phase: Phase.END, spectator: true, instantWin: false, expected: true},
    {showVP: 'all', phase: Phase.END, spectator: false, instantWin: true, expected: false},
  ] as const) {
    it('shows MarsBot\'s VP ' + JSON.stringify(run), () => {
      const blue = fakePublicPlayerModel({color: 'blue'});
      const game = fakeGameModel({marsBot: {instantWin: run.instantWin} as MarsBotModel, phase: run.phase, gameOptions: {showVP: run.showVP}});
      const wrapper = shallowMount(PlayersOverview, {
        ...globalConfig,
        props: {playerView: fakeViewModel({game, players: [blue], thisPlayer: run.spectator ? undefined : blue})},
      });

      expect(wrapper.findComponent(MarsBotRow).props('showVp')).eq(run.expected);
    });
  }
});
