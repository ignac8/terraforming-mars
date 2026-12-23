import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from './getLocalVue';
import PlayerSetupView from '@/client/components/PlayerSetupView.vue';
import Awards from '@/client/components/Awards.vue';
import Milestones from '@/client/components/Milestones.vue';
import {range} from '@/common/utils/utils';
import {CardName} from '@/common/cards/CardName';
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

  for (const run of [
    {corpName: undefined, expected: {name: undefined, description: false}},
    {corpName: CardName.CREDICOR, expected: {name: CardName.CREDICOR, description: true}},
  ] as const) {
    it("shows MarsBot's corporation once it is known, " + JSON.stringify(run), () => {
      const game = fakeGameModel({marsBot: {name: 'MarsBot', color: 'bronze', corpName: run.corpName}});
      const wrapper = shallowMount(PlayerSetupView, {
        ...globalConfig,
        props: {
          playerView: fakePlayerViewModel({game}),
          tileView: 'show',
        },
      });
      const name = wrapper.find('.player-home-block > b');
      expect({
        name: name.exists() ? name.text() : undefined,
        description: wrapper.find('.marsbot-corp-desc').exists(),
      }).deep.eq(run.expected);
    });
  }
});
