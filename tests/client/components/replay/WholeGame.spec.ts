import {flushPromises, mount, VueWrapper} from '@vue/test-utils';
import {expect} from 'chai';
import {vi} from 'vitest';
import {globalConfig} from '../getLocalVue';
import {fakeGameModel, fakePublicPlayerModel, fakeViewModel} from '../testHelpers';
import WholeGame from '@/client/components/replay/WholeGame.vue';
import {MoveAnalyses} from '@/client/utils/MoveAnalyses';
import {MoveAnalysis, WholeGameReply, WholeGameSummary} from '@/common/bot/MoveAnalysis';
import {Color} from '@/common/Color';

const better: MoveAnalysis = {verdict: 'better', played: 1, thought: {
  ended: 'sure', games: 900, tried: 12, bot: 2, moves: [{kind: 'heat', odds: [50, 71.3, 1.6, 400, 0, 0]}, {kind: 'pass', odds: [45, 69, 1.71, 400, 5, 1]}],
}};
const summary: WholeGameSummary = {
  moves: 9, seen: 4, grades: {beats: 1, best: 2, good: 3, inaccuracy: 4, mistake: 5, blunder: 6}, marked: [{saveId: 7, grade: 'mistake'}],
  average: {chance: -1.26, points: -0.44}, unread: 0, differences: [{saveId: 7, analyses: [{...better, verdict: 'equal'}, better], clearest: 1, more: 2}],
};

describe('WholeGame', () => {
  let bodies: Array<unknown>;
  let replies: Array<WholeGameReply>;

  beforeEach(() => {
    vi.useFakeTimers();
    bodies = [];
    replies = [];
    vi.stubGlobal('fetch', async (_url: string, {body}: {body: string}) => {
      bodies.push(JSON.parse(body));
      const reply = replies.shift();
      return reply === undefined ? new Response('Bad request: broken', {status: 400}) : new Response(JSON.stringify(reply));
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function mountWhole(colors: ReadonlyArray<Color> = ['red', 'blue'], analyses = new MoveAnalyses('p-viewer')) {
    const viewModel = fakeViewModel({players: colors.map((color) => fakePublicPlayerModel({color, name: 'Player ' + color})), game: fakeGameModel()});
    return mount(WholeGame, {...globalConfig, props: {analyses, viewModel, color: 'red', moves: [{saveId: 5, messages: []}, {saveId: 7, messages: []}]}});
  }

  async function press(wrapper: VueWrapper) {
    await wrapper.find('button').trigger('click');
    await flushPromises();
  }

  it('shows how far it has come, then the largest differences, which lead to their moves', async () => {
    replies = [{status: 'thinking', summary: {...summary, differences: []}}, {status: 'done', summary: {...summary, seen: 9, unread: 1}}];
    const analyses = new MoveAnalyses('p-viewer');
    const wrapper = mountWhole(undefined, analyses);
    await press(wrapper);
    expect(wrapper.text()).includes('Looked at 4 of 9 moves.').and.includes('On average per move compared with the computer player: -0.44 points.');
    expect(wrapper.findAll('.whole-game-grades li').map((li) => li.text())).deep.eq([
      '++ Better than the computer player: 1', '+ Best move: 2', '= Good move: 3', '− Inaccuracy: 4', '−− Mistake: 5', '−−− Blunder: 6',
    ]);
    await vi.advanceTimersByTimeAsync(10_000);
    await flushPromises();
    expect(bodies).deep.eq(Array(2).fill({whole: true, color: 'red'}));
    expect(wrapper.text()).does.not.include('Looked at');
    expect(wrapper.text()).includes('Moves that it cannot judge: 1.');
    const row = wrapper.find('li button');
    expect(row.text()).matches(/^−− Mistake Move 2: Heat into temperature instead of Pass for this generation\. Lead: [\d.]+ ± [\d.]+ percentage points\. Also at other moves of this generation: 2\.$/);
    await row.trigger('click');
    expect(wrapper.emitted('select')).deep.eq([[7]]);
    // The move shows it without asking
    expect(analyses.get(7, 'red')).deep.eq({status: 'done', analyses: summary.differences[0].analyses});
  });

  it('shows what is known when the page is opened, and asks for nothing until somebody wants the rest', async () => {
    const offer = {status: 'ready', movers: ['red', 'blue'], known: [{color: 'red', reply: {status: 'partial', summary}}]};
    vi.stubGlobal('fetch', async (_url: string, init?: {body: string}) => {
      bodies.push(init?.body);
      return new Response(JSON.stringify(offer));
    });
    const analyses = new MoveAnalyses('p-viewer');
    await analyses.offer();
    expect(analyses.knowsWholeGame).is.true;
    const wrapper = mountWhole(undefined, analyses);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(bodies).deep.eq([undefined]);
    expect(wrapper.text()).includes('Looked at 4 of 9 moves.').and.does.not.include('takes many minutes');
    expect(wrapper.find('li button').text()).includes('Move 2');
    expect(wrapper.find('.move-analysis-ask').text()).includes('Go on with the other moves');
  });

  it('keeps showing what is done when the computer player had to stop', async () => {
    replies = [{status: 'thinking', summary}, {status: 'busy', reason: 'It is kept.', summary}];
    const wrapper = mountWhole();
    await press(wrapper);
    await vi.advanceTimersByTimeAsync(10_000);
    await flushPromises();
    expect(wrapper.text()).includes('It is kept.').and.includes('Move 2');
    expect(wrapper.find('.move-analysis-ask').text()).includes('Go on with the other moves');
  });

  it('tells no percentage points where nobody has measured what they mean', async () => {
    replies = [{status: 'done', summary}];
    const wrapper = mountWhole(['red', 'blue', 'green']);
    await press(wrapper);
    expect(wrapper.find('li button').text()).eq('− Inaccuracy Move 2: Heat into temperature instead of Pass for this generation. Also at other moves of this generation: 2.');
  });

  it('goes on when the viewer comes back, and asks no more after they have left', async () => {
    replies = [{status: 'thinking', summary}, {status: 'done', summary}];
    const analyses = new MoveAnalyses('p-viewer');
    const wrapper = mountWhole(undefined, analyses);
    await press(wrapper);
    wrapper.unmount();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(bodies).has.length(1);
    const again = mountWhole(undefined, analyses);
    await flushPromises();
    expect(bodies).has.length(2);
    expect(again.text()).does.not.include('Looked at');
  });

  it('can be asked again when the computer player was busy, and after an error', async () => {
    replies = [{status: 'busy', reason: 'Try again later.', summary: {...summary, seen: 0}}];
    const wrapper = mountWhole();
    await press(wrapper);
    expect(wrapper.text()).includes('Try again later.');
    await press(wrapper);
    expect(wrapper.find('.replay-error').text()).eq('broken');
    expect(wrapper.find('button').exists()).is.true;
  });
});
