import {mount, shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '@tests/client/components/getLocalVue';
import PlayerInputTitle from '@/client/components/PlayerInputTitle.vue';
import {fakePlayerViewModel, fakePublicPlayerModel} from '@tests/client/components/testHelpers';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';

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

  it('names MarsBot', () => {
    const wrapper = mount(PlayerInputTitle, {
      ...globalConfig,
      props: {
        title: {message: 'Steal from ${0}', data: [{type: LogMessageDataType.PLAYER, value: 'bronze'}]},
        playerView: fakePlayerViewModel({players: [fakePublicPlayerModel({name: 'MarsBot', color: 'bronze', marsBot: {}})]}),
      },
    });
    expect(wrapper.text()).eq('Steal from MarsBot');
    expect(wrapper.find('.log-player').classes()).contains('player-bg-color-bronze');
  });
});
