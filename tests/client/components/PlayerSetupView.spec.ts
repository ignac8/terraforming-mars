import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from './getLocalVue';
import PlayerSetupView from '@/client/components/PlayerSetupView.vue';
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
    {automa: false, expected: true},
    {automa: true, expected: false},
  ] as const) {
    it('shows the turn order, but not against MarsBot, ' + JSON.stringify(run), () => {
      const wrapper = shallowMount(PlayerSetupView, {
        ...globalConfig,
        props: {
          playerView: fakePlayerViewModel({
            game: fakeGameModel({gameOptions: {automa: run.automa}}),
            players: [fakePublicPlayerModel(), fakePublicPlayerModel()],
          }),
          tileView: 'show',
        },
      });
      expect(wrapper.find('.player-home-block--turnorder').exists()).eq(run.expected);
    });
  }
});
