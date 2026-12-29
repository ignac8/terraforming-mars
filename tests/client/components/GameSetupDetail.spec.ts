import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from './getLocalVue';
import GameSetupDetail from '@/client/components/GameSetupDetail.vue';
import {fakeGameOptionsModel} from './testHelpers';
import {Difficulty} from '@/common/automa/AutomaTypes';

describe('GameSetupDetail', () => {
  it('mounts without errors', () => {
    const wrapper = shallowMount(GameSetupDetail, {
      ...globalConfig,
      props: {
        gameMode: 'multiplayer',
        gameOptions: fakeGameOptionsModel(),
        lastSoloGeneration: 14,
      },
    });
    expect(wrapper.exists()).to.be.true;
  });

  it('says that MarsBot plays', () => {
    const wrapper = shallowMount(GameSetupDetail, {
      ...globalConfig,
      props: {
        gameMode: 'automa',
        gameOptions: {...fakeGameOptionsModel(), automa: {enabled: true, difficulty: Difficulty.NORMAL, corporation: false}},
        lastSoloGeneration: 20,
      },
    });
    expect(wrapper.text()).to.include('MarsBot (Automa)');
  });
});
