import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import {fakeVictoryPointsBreakdown} from '../testHelpers';
import MarsBotRow from '@/client/components/automa/MarsBotRow.vue';
import {MarsBotModel} from '@/common/models/MarsBotModel';
import {CardName} from '@/common/cards/CardName';
import TagCount from '@/client/components/TagCount.vue';

function fakeMarsBot(overrides: Partial<MarsBotModel> = {}): MarsBotModel {
  return {
    name: 'MarsBot',
    color: 'bronze',
    difficulty: 'normal',
    tracks: [
      {tags: ['power', 'jovian'], productions: ['energy'], position: 7},
      {tags: ['venus'], productions: [], position: 8},
    ],
    terraformRating: 29,
    megacredits: 31,
    mcPerVP: 8,
    actionDeckSize: 9,
    bonusDeckSize: 7,
    instantWin: false,
    corpName: CardName.SAGITTA_FRONTIER_SERVICES,
    vpBreakdown: fakeVictoryPointsBreakdown({terraformRating: 29, total: 32}),
    vpByGeneration: [],
    ...overrides,
  } as Partial<MarsBotModel> as MarsBotModel;
}

function mount(model: MarsBotModel) {
  return shallowMount(MarsBotRow, {...globalConfig, props: {model, showVp: true}});
}

describe('MarsBotRow', () => {
  it('uses MarsBot\'s player colour', () => {
    const classes = mount(fakeMarsBot()).classes();
    expect(classes).to.include('player-info');
    expect(classes).to.include('player-translucent-bg-color-bronze');
  });

  it('shows every tag of a track over one position', () => {
    const boxes = mount(fakeMarsBot()).findAll('.marsbot-track-box');
    expect(boxes).to.have.length(2);
    expect(boxes[0].findAll('.tag-count')).to.have.length(2);
    expect(boxes[0].find('.tag-power').exists()).to.be.true;
    expect(boxes[0].find('.tag-jovian').exists()).to.be.true;
    expect(boxes[0].find('.tag-count-display').text()).eq('7');
    expect(boxes[1].findAll('.tag-count')).to.have.length(1);
    expect(boxes[1].find('.tag-venus').exists()).to.be.true;
    expect(boxes[1].find('.tag-count-display').text()).eq('8');
  });

  it('shows M€, M€ per VP, decks, VP and TR', () => {
    const wrapper = mount(fakeMarsBot());
    const mc = wrapper.find('.resource-item--megacredits');
    expect(mc.find('.resource-item-stock-count').text()).eq('31');
    expect(mc.find('.resource-item-prod-count').text()).eq('8/VP');
    expect(wrapper.findAll('.marsbot-deck .resource-item-stock-count').map((d) => d.text())).deep.eq(['9', '7']);
    expect(wrapper.findAllComponents(TagCount).map((count) => [count.props('tag'), count.props('count')])).deep.eq([['vp', 32], ['tr', 29]]);
  });

  it('has no corporation line before MarsBot picks one', () => {
    const wrapper = mount(fakeMarsBot({corpName: undefined}));
    expect(wrapper.find('.player-info-name').text()).eq('MarsBot');
    expect(wrapper.find('.player-info-corp').exists()).to.be.false;
  });

  it('names a track\'s tags and productions in its tooltip', () => {
    const boxes = mount(fakeMarsBot()).findAll('.marsbot-track-box');
    expect(boxes.map((box) => box.attributes('data-tooltip'))).deep.eq(['power, jovian, energy track', 'venus track']);
  });

  it('shows MarsBot\'s difficulty', () => {
    expect(mount(fakeMarsBot({difficulty: 'hard'})).find('.player-action-status').text()).eq('hard');
  });

  it('leaves the production slot empty without M€ per VP', () => {
    const wrapper = mount(fakeMarsBot({mcPerVP: undefined}));
    expect(wrapper.find('.resource-item--megacredits .resource-item-prod-count').text()).eq('');
  });

  it('shows a question mark for hidden VP, and still the TR', () => {
    const wrapper = shallowMount(MarsBotRow, {...globalConfig, props: {model: fakeMarsBot(), showVp: false}});

    expect(wrapper.findAllComponents(TagCount).map((count) => [count.props('tag'), count.props('count')])).deep.eq([['vp', '?'], ['tr', 29]]);
  });
});
