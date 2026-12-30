import {flushPromises, mount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import BotsCreateGameForm from '@/client/components/create/BotsCreateGameForm.vue';
import {useFakeLocalStorage} from '../FakeLocalStorage';
import {BoardName} from '@/common/boards/BoardName';
import {HARDEST_BOT_LEVEL} from '@/common/bot/BotLevel';
import {NewGameConfig} from '@/common/game/NewGameConfig';
import {whyBotsCannotPlay} from '@/common/game/validateNewGameConfig';
import CardsFilter from '@/client/components/create/CardsFilter.vue';
import {PreferencesManager} from '@/client/utils/PreferencesManager';
import {CardName} from '@/common/cards/CardName';

describe('BotsCreateGameForm', () => {
  useFakeLocalStorage();

  const originalFetch = global.fetch;
  let sent: NewGameConfig | undefined;
  let savedGames: Array<object>;

  beforeEach(() => {
    PreferencesManager.resetForTest();
    sent = undefined;
    savedGames = [];
    global.fetch = ((url: string, init?: {body?: string}) => {
      if (init?.body === undefined) {
        const answer = url.startsWith('api/savedgames') ? savedGames : url.startsWith('api/cloneablegame') ? {playerCount: 3} : {};
        return Promise.resolve(new Response(JSON.stringify(answer)));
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

  async function create(wrapper: ReturnType<typeof mount>): Promise<NewGameConfig> {
    await wrapper.find('[data-test=create-game]').trigger('click');
    await flushPromises();
    return sent as NewGameConfig;
  }

  it('lets the first player be chosen when it is not random, also with tournament rules', async () => {
    const wrapper = mount(BotsCreateGameForm, {...globalConfig});
    expect(wrapper.findAll('input[name=firstIndex]')).has.length(0);

    await wrapper.find('#randomFirstPlayer-checkbox').setValue(false);
    await wrapper.findAll('input[name=firstIndex]')[1].setValue(true);
    const config = await create(wrapper);

    expect(config.expansions.tournament).is.true;
    expect(config.players.map((player) => [player.bot, player.first])).deep.eq([[false, false], [true, true]]);
  });

  it('sends TR Boost, the number of corporations and excluded cards without tournament rules', async () => {
    const wrapper = mount(BotsCreateGameForm, {...globalConfig});
    expect(wrapper.find('.player-handicap').exists()).is.false;
    expect(wrapper.find('#startingCorpNum-checkbox').exists()).is.false;
    expect(wrapper.find('#bannedCards-checkbox').exists()).is.false;

    await wrapper.find('#tournament-checkbox').setValue(false);
    await wrapper.findAll('.player-handicap')[1].setValue(3);
    await wrapper.find('#startingCorpNum-checkbox').setValue(4);
    await wrapper.find('#bannedCards-checkbox').setValue(true);
    wrapper.findComponent(CardsFilter).vm.$emit('cards-list-changed', [CardName.MINE]);
    const config = await create(wrapper);

    expect(config.players.filter((player) => player.bot)[0].handicap).eq(3);
    expect(config.startingCorporations).eq(4);
    expect(config.bannedCards).deep.eq([CardName.MINE]);
    expect(whyBotsCannotPlay(config)).eq('');
  });

  it('brings back the settings of the last game, and Reset forgets them', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    const first = mount(BotsCreateGameForm, {...globalConfig});
    await first.find('#bots-2-radio').setValue(true);
    await first.find('#color-green-radio').setValue(true);
    await first.find('#tournament-checkbox').setValue(false);
    await first.findAll('.player-handicap')[0].setValue(2);
    await first.find('#randomFirstPlayer-checkbox').setValue(false);
    await first.findAll('input[name=firstIndex]')[2].setValue(true);
    await first.findAll('select')[1].setValue(2);
    await create(first);
    first.unmount();

    const second = mount(BotsCreateGameForm, {...globalConfig});
    await flushPromises();
    const restored = await create(second);

    expect(restored.players.map((player) => player.bot)).deep.eq([false, true, true]);
    expect(restored.players.map((player) => player.first)).deep.eq([false, false, true]);
    expect(restored.players[0].color).eq('green');
    expect(restored.players[0].handicap).eq(2);
    expect(restored.players[2].botLevel).eq(2);
    expect(restored.expansions.tournament).is.false;

    await second.find('[data-test=reset]').trigger('click');
    await flushPromises();
    const reset = await create(second);

    expect(reset.players.map((player) => player.bot)).to.have.members([false, true]);
    expect(reset.players.map((player) => player.handicap)).deep.eq([0, 0]);
    expect(reset.expansions.tournament).is.true;
  });

  it('keeps only a typed name for the next game', async () => {
    PreferencesManager.INSTANCE.set('remember_create_game_settings', true);
    const first = mount(BotsCreateGameForm, {...globalConfig});
    await create(first);
    first.unmount();

    const second = mount(BotsCreateGameForm, {...globalConfig});
    await flushPromises();
    await second.find('#color-blue-radio').setValue(true);
    const restored = await create(second);

    expect(restored.players.find((player) => !player.bot)?.name).eq('Blue');
  });

  it('deals a saved game again, to as many seats as it had', async () => {
    savedGames = [{id: 'g123', board: BoardName.HELLAS, generation: 5, players: 3, seat: 1, createdTimeMs: 0}];
    const wrapper = mount(BotsCreateGameForm, {...globalConfig});
    await flushPromises();

    await wrapper.find('#seeded-checkbox').setValue(true);
    expect(wrapper.find('[data-test=saved-game]').text()).contains('Hellas, Generation 5, Computer players: 2');
    const config = await create(wrapper);

    expect(config.clonedGamedId).eq('g123');
    expect(config.players.map((player) => player.bot)).to.have.members([false, true, true]);
  });

  for (const seat of [0, 1, 2]) {
    it('gives the person their own hand when a saved game is dealt again, seat ' + seat, async () => {
      savedGames = [{id: 'g123', board: BoardName.HELLAS, generation: 5, players: 3, seat, createdTimeMs: 0}];
      const wrapper = mount(BotsCreateGameForm, {...globalConfig});
      await flushPromises();
      await wrapper.find('#seeded-checkbox').setValue(true);
      await wrapper.find('#randomFirstPlayer-checkbox').setValue(false);
      await wrapper.findAll('input[name=firstIndex]')[2].setValue(true);
      const config = await create(wrapper);

      expect(config.players.findIndex((player) => !player.bot)).eq(seat);
      expect(config.players.filter((player) => player.first).map((player) => player.bot)).deep.eq([true]);
    });
  }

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
