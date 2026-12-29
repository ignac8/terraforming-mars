import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from './getLocalVue';
import GameBoardView from '@/client/components/GameBoardView.vue';
import MarsBotPanel from '@/client/components/automa/MarsBotPanel.vue';
import Milestones from '@/client/components/Milestones.vue';
import Awards from '@/client/components/Awards.vue';
import {fakeGameModel, fakePublicPlayerModel} from './testHelpers';

describe('GameBoardView', () => {
  it('mounts without errors', () => {
    const wrapper = shallowMount(GameBoardView, {
      ...globalConfig,
      props: {
        game: fakeGameModel(),
        tileView: 'show',
        players: [],
      },
    });
    expect(wrapper.exists()).to.be.true;
  });

  it('does not flag isAutoma without MarsBot', () => {
    const wrapper = shallowMount(GameBoardView, {
      ...globalConfig,
      props: {
        game: fakeGameModel({mode: 'multiplayer'}),
        tileView: 'show',
        players: [fakePublicPlayerModel(), fakePublicPlayerModel()],
      },
    });
    expect(wrapper.findComponent(Milestones).props('isAutoma')).to.be.false;
    expect(wrapper.findComponent(Awards).props('isAutoma')).to.be.false;
  });

  it('flags isAutoma but leaves MarsBot\'s tracks to the player rows in a MarsBot game', () => {
    const wrapper = shallowMount(GameBoardView, {
      ...globalConfig,
      props: {
        game: fakeGameModel({mode: 'automa'}),
        tileView: 'show',
        players: [fakePublicPlayerModel(), fakePublicPlayerModel({color: 'bronze', marsBot: {}})],
      },
    });
    expect(wrapper.findComponent(MarsBotPanel).exists()).to.be.false;
    expect(wrapper.findComponent(Milestones).props('isAutoma')).to.be.true;
    expect(wrapper.findComponent(Awards).props('isAutoma')).to.be.true;
  });
});
