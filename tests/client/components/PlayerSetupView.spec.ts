import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from './getLocalVue';
import PlayerSetupView from '@/client/components/PlayerSetupView.vue';
import Awards from '@/client/components/Awards.vue';
import Milestones from '@/client/components/Milestones.vue';
import {range} from '@/common/utils/utils';
import {fakeGameModel, fakePlayerViewModel, fakePublicPlayerModel} from './testHelpers';

describe('PlayerSetupView', () => {
  it('mounts without errors', () => {
    const wrapper = shallowMount(PlayerSetupView, {
      ...globalConfig,
      props: {
        playerView: fakePlayerViewModel(),
        tileView: 'show',
      },
    });
    expect(wrapper.exists()).to.be.true;
  });

  for (const run of [
    {players: 1, marsBot: false, expected: false},
    {players: 1, marsBot: true, expected: true},
    {players: 2, marsBot: false, expected: true},
  ] as const) {
    it('shows the milestones and awards with an opponent, ' + JSON.stringify(run), () => {
      const players = range(run.players).map(() => fakePublicPlayerModel());
      const game = fakeGameModel({marsBot: run.marsBot ? {name: 'MarsBot'} : undefined});
      const wrapper = shallowMount(PlayerSetupView, {
        ...globalConfig,
        props: {
          playerView: fakePlayerViewModel({game, players}),
          tileView: 'show',
        },
      });
      expect(wrapper.findComponent(Milestones).exists()).eq(run.expected);
      expect(wrapper.findComponent(Awards).exists()).eq(run.expected);
    });
  }
});
