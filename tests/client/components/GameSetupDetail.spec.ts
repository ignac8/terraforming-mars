import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from './getLocalVue';
import GameSetupDetail from '@/client/components/GameSetupDetail.vue';
import {fakeGameOptionsModel} from './testHelpers';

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

  for (const run of [
    {cardRebalance: 0, expected: false},
    {cardRebalance: 2, expected: true},
  ] as const) {
    it('shows the card rebalance ' + JSON.stringify(run), () => {
      const wrapper = shallowMount(GameSetupDetail, {
        ...globalConfig,
        props: {
          gameMode: 'multiplayer',
          gameOptions: fakeGameOptionsModel({cardRebalance: run.cardRebalance}),
          lastSoloGeneration: 14,
        },
      });
      expect(wrapper.text().includes('Card rebalance:')).eq(run.expected);
      expect(wrapper.text().includes('Level 2')).eq(run.expected);
    });
  }
});
