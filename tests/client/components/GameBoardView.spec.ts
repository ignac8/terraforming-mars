import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from './getLocalVue';
import GameBoardView from '@/client/components/GameBoardView.vue';
import Awards from '@/client/components/Awards.vue';
import Milestones from '@/client/components/Milestones.vue';
import {BoardName} from '@/common/boards/BoardName';
import {fakeGameModel, fakePublicPlayerModel} from './testHelpers';
import {Difficulty} from '@/common/automa/AutomaTypes';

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

  it('tells the milestones and awards whose MarsBot rules apply', () => {
    const game = fakeGameModel({mode: 'automa'});
    game.gameOptions.automa = {enabled: true, difficulty: Difficulty.NORMAL};
    game.gameOptions.boardName = BoardName.HELLAS;
    const wrapper = shallowMount(GameBoardView, {
      ...globalConfig,
      props: {
        game,
        tileView: 'show',
        players: [fakePublicPlayerModel(), fakePublicPlayerModel()],
      },
    });

    for (const component of [Milestones, Awards]) {
      const passed = wrapper.findComponent(component).props();
      expect({isAutoma: passed.isAutoma, automaMapSet: passed.automaMapSet}).deep.eq({isAutoma: true, automaMapSet: BoardName.HELLAS});
    }
  });
});
