import {mount, shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '@tests/client/components/getLocalVue';
import PlayerInputTitle from '@/client/components/PlayerInputTitle.vue';
import {fakeGameModel, fakePlayerViewModel} from '@tests/client/components/testHelpers';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {MarsBotModel} from '@/common/models/MarsBotModel';

describe('PlayerInputTitle', () => {
  it('mounts without errors', () => {
    const wrapper = shallowMount(PlayerInputTitle, {
      ...globalConfig,
      props: {
        title: 'foo',
        playerView: fakePlayerViewModel(),
      },
    });
    expect(wrapper.exists()).to.be.true;
  });

  it('names MarsBot, which is not in the player list', () => {
    const wrapper = mount(PlayerInputTitle, {
      ...globalConfig,
      props: {
        title: {message: 'Steal from ${0}', data: [{type: LogMessageDataType.PLAYER, value: 'bronze'}]},
        playerView: fakePlayerViewModel({game: fakeGameModel({marsBot: {name: 'MarsBot', color: 'bronze'} as MarsBotModel})}),
      },
    });
    expect(wrapper.text()).eq('Steal from MarsBot');
    expect(wrapper.find('.log-player').classes()).contains('player-bg-color-bronze');
  });
});
