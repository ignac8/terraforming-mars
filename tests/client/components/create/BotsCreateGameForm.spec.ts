import {flushPromises, mount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import BotsCreateGameForm from '@/client/components/create/BotsCreateGameForm.vue';
import {useFakeLocalStorage} from '../FakeLocalStorage';
import {BoardName} from '@/common/boards/BoardName';
import {HARDEST_BOT_LEVEL} from '@/common/bot/BotLevel';
import {NewGameConfig} from '@/common/game/NewGameConfig';
import {whyBotsCannotPlay} from '@/common/game/validateNewGameConfig';

describe('BotsCreateGameForm', () => {
  useFakeLocalStorage();

  const originalFetch = global.fetch;
  let sent: NewGameConfig | undefined;

  beforeEach(() => {
    sent = undefined;
    global.fetch = ((_url: string, init?: {body?: string}) => {
      if (init?.body === undefined) {
        return Promise.resolve(new Response(JSON.stringify({})));
      }
      sent = JSON.parse(init.body);
      return Promise.resolve(new Response(JSON.stringify({players: [{id: 'p1'}]})));
    }) as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('creates a game of one person against computer players that they can play', async () => {
    const wrapper = mount(BotsCreateGameForm, {...globalConfig});
    await wrapper.find('#bots-2-radio').setValue(true);
    // The color of the first computer player
    await wrapper.find('#color-green-radio').setValue(true);
    await wrapper.find('[data-test=create-game]').trigger('click');
    await flushPromises();

    const config = sent as NewGameConfig;
    expect(config.players.map((player) => player.bot)).to.have.members([false, true, true]);
    expect(config.players.filter((player) => player.bot).map((player) => player.botLevel)).deep.eq([HARDEST_BOT_LEVEL, HARDEST_BOT_LEVEL]);
    expect(config.players.find((player) => !player.bot)?.color).eq('green');
    expect(new Set(config.players.map((player) => player.color)).size).eq(3);
    expect(config.expansions.tournament).is.true;
    expect(config.cardRebalance).eq(0);
    expect(config.judgeLink).is.false;
    expect(config.incognito).is.false;
    expect(config.escapeVelocity).is.undefined;
    expect(whyBotsCannotPlay(config)).eq('');
  });

  it('shows only what computer players can play and nothing for other people', async () => {
    const wrapper = mount(BotsCreateGameForm, {...globalConfig});
    await wrapper.find('#tournament-checkbox').setValue(false);

    expect(wrapper.find(`[id="${BoardName.THARSIS}-checkbox"]`).exists()).is.true;
    expect(wrapper.find(`[id="${BoardName.HOLLANDIA}-checkbox"]`).exists()).is.false;
    for (const id of ['moon', 'playerPasswords', 'incognito', 'judgeLink', 'fastMode', 'WGT']) {
      expect(wrapper.find(`[id="${id}-checkbox"]`).exists(), id).is.false;
    }
    expect(wrapper.find('[data-test=bots-problem]').exists()).is.false;
  });
});
