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
        gameOptions: fakeGameOptionsModel({automa: true}),
        lastSoloGeneration: 14,
      },
    });
    expect(wrapper.text()).to.include('MarsBot (Automa)');
  });

  const lines = ['No generation limit', 'Leftover resources 1/2 VP', 'Final greeneries skip corp'];
  const options = {automaNoGenerationLimit: true, automaColonyVP: true, automaFinalGreeneryNoCorpEffects: true};

  for (const run of [
    {options: {automa: true, ...options}, expected: lines},
    {options: {automa: true}, expected: []},
    {options: {automa: false, automaColonyVP: true, automaFinalGreeneryNoCorpEffects: true}, expected: []},
  ] as const) {
    it('lists the MarsBot options a game has, ' + JSON.stringify(run.options), () => {
      const wrapper = shallowMount(GameSetupDetail, {
        ...globalConfig,
        props: {gameMode: run.options.automa ? 'automa' : 'solo', gameOptions: fakeGameOptionsModel(run.options), lastSoloGeneration: 14},
      });

      expect(lines.filter((line) => wrapper.text().includes(line))).deep.eq(run.expected);
    });
  }
});
