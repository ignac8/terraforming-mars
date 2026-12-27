import {flushPromises, mount} from '@vue/test-utils';
import {expect} from 'chai';
import {vi} from 'vitest';
import {globalConfig} from '../getLocalVue';
import {fakeGameModel, fakePublicPlayerModel, fakeViewModel} from '../testHelpers';
import MarkMove from '@/client/components/replay/MarkMove.vue';
import {BotThoughtWords} from '@/client/utils/BotThoughtWords';
import {MoveMarks} from '@/client/utils/MoveMarks';
import {BotThought} from '@/common/bot/BotThought';
import {VIEWER_KEY} from '@/common/replay/MoveMark';

const thought: BotThought = {ended: 'time', games: 340, tried: 7, moves: [{kind: 'pass'}, {kind: 'heat'}, {kind: 'end'}]};
const words = new BotThoughtWords(fakeViewModel({players: [fakePublicPlayerModel({color: 'red'})], game: fakeGameModel()}));

describe('MarkMove', () => {
  let bodies: Array<Record<string, unknown>>;
  let response: Response;

  beforeEach(() => {
    localStorage.clear();
    bodies = [];
    response = new Response('{}');
    vi.stubGlobal('fetch', async (_url: string, {body}: {body: string}) => {
      bodies.push(JSON.parse(body));
      return response.clone();
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // Like opening the page, which knows only what the browser remembers
  function mountMark() {
    return mount(MarkMove, {...globalConfig, props: {marks: new MoveMarks('p-viewer'), saveId: 5, index: 1, thought, words}});
  }

  async function markHeat() {
    const wrapper = mountMark();
    await wrapper.find('.mark-move-open').trigger('click');
    await wrapper.findAll('input[type=radio]')[0].setValue();
    await wrapper.find('.mark-move-input').setValue(' <b>too early</b> ');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    return wrapper;
  }

  it('offers the other moves that were considered, and something else', async () => {
    const wrapper = mountMark();
    await wrapper.find('.mark-move-open').trigger('click');
    expect(wrapper.findAll('.mark-move-option').map((option) => option.text())).deep.eq(['Heat into temperature', 'End Turn', 'Something else']);
    expect(wrapper.find('.mark-move-send').attributes('disabled')).is.not.undefined;
  });

  it('sends the mark, remembers it and takes it back', async () => {
    await markHeat();
    expect(bodies[0]).deep.include({action: 'mark', saveId: 5, thought: 1, answer: {better: 1, text: '<b>too early</b>'}});
    expect(bodies[0].viewer).matches(VIEWER_KEY);

    const again = mountMark();
    expect(again.text()).includes('Marked as a bad move. Better: Heat into temperature');
    expect(again.find('.mark-move-text').text()).eq('<b>too early</b>');
    await again.find('.mark-move-take-back').trigger('click');
    await flushPromises();
    expect(bodies[1]).deep.eq({action: 'unmark', viewer: bodies[0].viewer, saveId: 5, thought: 1});
    expect(again.text()).eq('Bad move?');
    expect(mountMark().text()).eq('Bad move?');
  });

  it('says why the server refused, and keeps what was written', async () => {
    response = new Response('Bad request: The game has not ended.', {status: 400});
    const wrapper = await markHeat();
    expect(wrapper.find('.replay-error').text()).eq('The game has not ended.');
    expect(wrapper.find<HTMLInputElement>('.mark-move-input').element.value).includes('too early');
    expect(mountMark().text()).eq('Bad move?');
  });
});
