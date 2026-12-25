import {mount, shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import Card from '@/client/components/card/Card.vue';
import {CardName} from '@/common/cards/CardName';
import {useFakeLocalStorage} from '../FakeLocalStorage';

describe('Card', () => {
  useFakeLocalStorage();

  it('mounts without errors', () => {
    const wrapper = shallowMount(Card, {
      ...globalConfig,
      props: {
        card: {name: CardName.ECOLINE},
      },
    });
    expect(wrapper.exists()).to.be.true;
  });

  it('updates when the card changes', async () => {
    const wrapper = shallowMount(Card, {
      ...globalConfig,
      props: {
        card: {name: CardName.ECOLINE},
      },
    });
    await wrapper.setProps({card: {name: CardName.ANTS}});
    expect(wrapper.vm.cardInstance.name).to.eq(CardName.ANTS);
  });

  for (const run of [
    {name: CardName.MICRO_MILLS, expected: {cost: undefined, text: undefined}},
    {name: CardName.MICRO_MILLS_REBALANCED, expected: {cost: 'Printed cost: 3 M€', text: undefined}},
    {name: CardName.SPACE_MIRRORS_REBALANCED, expected: {
      cost: undefined,
      text: 'Printed text: Action: Spend 7 M€ to increase your energy production 1 step.'}},
    {name: CardName.DUST_SEALS_REBALANCED, expected: {cost: undefined, text: 'Printed text: Requires 3 or less ocean tiles.'}},
  ] as const) {
    it('marks what the rebalance changes on ' + run.name, () => {
      const wrapper = mount(Card, {...globalConfig, props: {card: {name: run.name}}});

      expect(wrapper.find('.card-cost').attributes('title')).eq(run.expected.cost);
      expect(wrapper.find('.card-cost--rebalanced').exists()).eq(run.expected.cost !== undefined);
      expect(wrapper.find('.card-content').attributes('title')).eq(run.expected.text);
      expect(wrapper.find('.card-content--rebalanced').exists()).eq(run.expected.text !== undefined);
      expect(wrapper.find('.card-title').text()).does.not.contain(':');
    });
  }
});
