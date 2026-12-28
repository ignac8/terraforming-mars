import {mount} from '@vue/test-utils';
import {expect} from 'chai';
import BotLevelSelect from '@/client/components/create/BotLevelSelect.vue';
import {BOT_LEVELS} from '@/common/bot/BotLevel';
import {globalConfig} from '../getLocalVue';

describe('BotLevelSelect', () => {
  it('offers all levels and describes the chosen one', async () => {
    const wrapper = mount(BotLevelSelect, {...globalConfig, props: {modelValue: 7, levels: [7]}});
    expect(wrapper.findAll('option').map((option) => option.text())).deep.eq(BOT_LEVELS.map(({name}, i) => `${i + 1}. ${name}`));

    await wrapper.find('[data-test=bot-level]').setValue(2);

    expect(wrapper.emitted('update:modelValue')).deep.eq([[2]]);
    await wrapper.setProps({modelValue: 2});
    expect(wrapper.find('[data-test=bot-level-description]').text()).eq(BOT_LEVELS[1].description);
  });

  it('gives its level to all, only while another one has a different one', async () => {
    const wrapper = mount(BotLevelSelect, {...globalConfig, props: {modelValue: 2, levels: [2, 2]}});
    expect(wrapper.find('[data-test=same-bot-level]').exists()).is.false;

    await wrapper.setProps({levels: [2, 7]});
    await wrapper.find('[data-test=same-bot-level]').trigger('click');

    expect(wrapper.emitted('set-all')).deep.eq([[2]]);
  });
});
