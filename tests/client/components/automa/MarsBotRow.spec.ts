import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import {fakePublicPlayerModel} from '../testHelpers';
import MarsBotRow from '@/client/components/automa/MarsBotRow.vue';
import {MarsBotModel} from '@/common/models/MarsBotModel';
import {Tag} from '@/common/cards/Tag';
import TagCount from '@/client/components/TagCount.vue';

describe('MarsBotRow', () => {
  it('shows the name, colour, M€, deck sizes, VP, TR and the track positions', () => {
    const model = {
      name: 'MarsBot',
      color: 'bronze',
      tracks: [{tags: [Tag.POWER, Tag.JOVIAN], position: 7}],
      megacredits: 31,
      actionDeckSize: 9,
      bonusDeckSize: 6,
      vpBreakdown: {...fakePublicPlayerModel().victoryPointsBreakdown, terraformRating: 29, total: 32},
    } as Partial<MarsBotModel> as MarsBotModel;
    const wrapper = shallowMount(MarsBotRow, {...globalConfig, props: {model}});

    expect(wrapper.classes()).includes('player-translucent-bg-color-bronze');
    expect(wrapper.find('.player-info-name').text()).eq('MarsBot');
    expect(wrapper.find('.resource-item--megacredits .resource-item-stock-count').text()).eq('31');
    expect(wrapper.findAll('.marsbot-deck .resource-item-stock-count').map((deck) => deck.text())).deep.eq(['9', '6']);
    expect(wrapper.findAllComponents(TagCount).map((count) => [count.props('tag'), count.props('count')])).deep.eq([['vp', 32], ['tr', 29]]);
    const track = wrapper.find('.marsbot-track-box');
    expect(track.findAll('.tag-count')).has.length(2);
    expect(track.text()).eq('7');
    expect(track.attributes('data-tooltip')).eq('power, jovian track');
  });
});
