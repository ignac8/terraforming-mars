import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from './getLocalVue';
import PlayerSetupView from '@/client/components/PlayerSetupView.vue';
import Milestones from '@/client/components/Milestones.vue';
import Awards from '@/client/components/Awards.vue';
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

  it('shows milestones and awards but no turn order in a MarsBot game', () => {
    const wrapper = shallowMount(PlayerSetupView, {
      ...globalConfig,
      props: {
        playerView: fakePlayerViewModel({game: fakeGameModel({mode: 'automa'}), players: [fakePublicPlayerModel(), fakePublicPlayerModel({color: 'bronze', marsBot: {}})]}),
        tileView: 'show',
      },
    });
    expect(wrapper.findComponent(Milestones).props('isAutoma')).to.be.true;
    expect(wrapper.findComponent(Awards).props('isAutoma')).to.be.true;
    expect(wrapper.find('.player-home-block--turnorder').exists()).is.false;
  });

  it("shows MarsBot's corporation during the initial draft", () => {
    const marsBot = {corpName: CardName.ECOTEC, corpDescription: 'Draft: Plant > Microbe > Animal.'};
    const wrapper = shallowMount(PlayerSetupView, {
      ...globalConfig,
      props: {
        playerView: fakePlayerViewModel({players: [fakePublicPlayerModel(), fakePublicPlayerModel({color: 'bronze', marsBot})]}),
        tileView: 'show',
      },
    });
    expect(wrapper.text()).contains(CardName.ECOTEC).and.contains('Draft: Plant > Microbe > Animal.');
  });
});
