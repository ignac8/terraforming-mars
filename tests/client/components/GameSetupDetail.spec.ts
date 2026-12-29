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

  it('shows a MarsBot game', () => {
    const wrapper = shallowMount(GameSetupDetail, {
      ...globalConfig,
      props: {
        gameMode: 'automa',
        gameOptions: fakeGameOptionsModel({automa: {enabled: true}}),
        lastSoloGeneration: 14,
      },
    });
    expect(wrapper.text()).to.include('MarsBot (Automa)');
  });

  const lines = ['No generation limit', 'Leftover resources 1/2 VP', 'Final greeneries skip corp'];
  const options = {noGenerationLimit: true, colonyVP: true, finalGreeneryNoCorpEffects: true};

  for (const run of [
    {options: {enabled: true, ...options}, expected: lines},
    {options: {enabled: true}, expected: []},
    {options: {enabled: false, colonyVP: true, finalGreeneryNoCorpEffects: true}, expected: []},
  ] as const) {
    it('lists the MarsBot options a game has, ' + JSON.stringify(run.options), () => {
      const wrapper = shallowMount(GameSetupDetail, {
        ...globalConfig,
        props: {gameMode: run.options.enabled ? 'automa' : 'solo', gameOptions: fakeGameOptionsModel({automa: run.options}), lastSoloGeneration: 14},
      });

      expect(lines.filter((line) => wrapper.text().includes(line))).deep.eq(run.expected);
    });
  }
});
