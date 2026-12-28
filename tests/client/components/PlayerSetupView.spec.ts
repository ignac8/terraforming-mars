import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from './getLocalVue';
import PlayerSetupView from '@/client/components/PlayerSetupView.vue';
import {fakePlayerViewModel, fakePublicPlayerModel} from './testHelpers';
import {CardName} from '@/common/cards/CardName';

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
    {corpName: undefined, expected: {name: undefined, description: false}},
    {corpName: CardName.CREDICOR, expected: {name: CardName.CREDICOR, description: true}},
  ] as const) {
    it("shows MarsBot's corporation once it is known, " + JSON.stringify(run), () => {
      const marsBotPlayer = fakePublicPlayerModel({color: 'bronze', marsBot: {corpName: run.corpName}});
      const wrapper = shallowMount(PlayerSetupView, {
        ...globalConfig,
        props: {
          playerView: fakePlayerViewModel({players: [fakePublicPlayerModel(), marsBotPlayer]}),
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
