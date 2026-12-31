import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from './getLocalVue';
import GameSetupDetail from '@/client/components/GameSetupDetail.vue';
import {fakeGameOptionsModel} from './testHelpers';
import {BOT_LEVELS} from '@/common/bot/BotLevel';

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

  it('shows how well each computer player plays', () => {
    const wrapper = shallowMount(GameSetupDetail, {
      ...globalConfig,
      props: {gameMode: 'multiplayer', gameOptions: fakeGameOptionsModel({bots: 2, botLevels: [{name: 'Blue (computer)', level: 4}, {name: 'Red (computer)', level: 1}]}), lastSoloGeneration: 14},
    });
    expect(wrapper.findAll('[data-test=bot-level]').map((one) => one.text())).deep.eq([
      'Blue (computer): 4. ' + BOT_LEVELS[3].name,
      'Red (computer): 1. ' + BOT_LEVELS[0].name,
    ]);
  });

  it('shows a MarsBot game', () => {
    const wrapper = shallowMount(GameSetupDetail, {
      ...globalConfig,
      props: {
        gameMode: 'automa',
        gameOptions: fakeGameOptionsModel({automa: {enabled: true}}),
        lastSoloGeneration: 20,
      },
    });
    expect(wrapper.text()).to.include('MarsBot (Automa)');
  });
});
