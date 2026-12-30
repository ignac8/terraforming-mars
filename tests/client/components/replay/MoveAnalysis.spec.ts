import {flushPromises, mount, VueWrapper} from '@vue/test-utils';
import {expect} from 'chai';
import {vi} from 'vitest';
import {globalConfig} from '../getLocalVue';
import {fakeGameModel, fakePublicPlayerModel, fakeViewModel} from '../testHelpers';
import MoveAnalysis from '@/client/components/replay/MoveAnalysis.vue';
import {MoveAnalyses} from '@/client/utils/MoveAnalyses';
import {MoveAnalysis as Analysis, MoveAnalysisReply} from '@/common/bot/MoveAnalysis';
import {BotThought} from '@/common/bot/BotThought';
import {CardName} from '@/common/cards/CardName';
import {Color} from '@/common/Color';

const thought: BotThought = {
  ended: 'sure', games: 900, tried: 12, bot: 2, apart: {greeneries: 2.4},
  moves: [
    {kind: 'play', cards: [CardName.MOHOLE_AREA], paid: {megacredits: 20}, odds: [50, 71.3, 1.6, 400, 0, 0]},
    {kind: 'pass', odds: [45, 69, 1.71, 400, 5, 1]},
  ],
};
const better: Analysis = {verdict: 'better', played: 1, thought};

describe('MoveAnalysis', () => {
  let bodies: Array<unknown>;
  let replies: Array<MoveAnalysisReply>;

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

  function mountAnalysis(colors: ReadonlyArray<Color> = ['red', 'blue'], analyses = new MoveAnalyses('p-viewer')) {
    const viewModel = fakeViewModel({players: colors.map((color) => fakePublicPlayerModel({color, name: 'Player ' + color})), game: fakeGameModel()});
    return mount(MoveAnalysis, {...globalConfig, props: {analyses, viewModel, saveId: 5, color: 'red'}});
  }

  async function press(wrapper: VueWrapper) {
    await wrapper.find('button').trigger('click');
    await flushPromises();
  }

  it('asks once, waits for the answer and shows it', async () => {
    replies = [{status: 'thinking'}, {status: 'thinking'}, {status: 'done', analyses: [better]}];
    const wrapper = mountAnalysis();
    expect(bodies).is.empty;
    await press(wrapper);
    expect(wrapper.text()).includes('is thinking');
    await vi.advanceTimersByTimeAsync(5000);
    await flushPromises();
    expect(bodies).deep.eq(Array(3).fill({saveId: 5, color: 'red'}));
    for (const words of [
      'Player red', '−− Mistake (-1.6 points of lead)', 'The computer player would have chosen this instead: Play Mohole Area for 20 M€.', 'points from greeneries: +2.4',
      'Pass for this generation (played)', 'corrected by how often computer players won', 'a plan of several moves can look worse than it was',
    ]) {
      expect(wrapper.text()).includes(words);
    }
  });

  it('asks no more when the viewer has left the move, and goes on when they come back', async () => {
    replies = [{status: 'thinking'}, {status: 'done', analyses: [better]}];
    const analyses = new MoveAnalyses('p-viewer');
    const wrapper = mountAnalysis(undefined, analyses);
    await press(wrapper);
    wrapper.unmount();
    await vi.advanceTimersByTimeAsync(9000);
    expect(bodies).has.length(1);

    const again = mountAnalysis(undefined, analyses);
    await flushPromises();
    expect(again.find('table').exists()).is.true;
  });

  /** As close as two moves can be. */
  const close: BotThought = {...thought, moves: [thought.moves[0], {kind: 'pass', odds: [49.5, 71, 1.6, 400, 0.5, 1]}]};

  for (const run of [
    {what: 'the same move', analysis: {verdict: 'same', played: 0, thought}, mark: '+ Best move', expected: 'would have done the same: Play Mohole Area for 20 M€.'},
    {what: 'another one that is about equal', analysis: {verdict: 'equal', played: 1, thought}, mark: '= Good move', expected: 'cannot tell which move is better: Play Mohole Area for 20 M€.'},
    {what: 'one that is hardly behind the played one', analysis: {verdict: 'equal', played: 0, thought: close}, mark: '= Good move', expected: 'cannot tell which move is better: Pass for this generation.'},
    {
      what: 'one that is clearly behind the played one', analysis: {verdict: 'equal', played: 0, thought}, mark: '++ Better than the computer player (+1.6 points of lead)',
      expected: 'clearly better than what the computer player would have chosen: Pass for this generation.',
    },
  ] as const) {
    it('marks and names ' + run.what, async () => {
      replies = [{status: 'done', analyses: [run.analysis]}];
      const wrapper = mountAnalysis();
      await press(wrapper);
      expect(wrapper.find('.move-grade').text()).eq(run.mark);
      expect(wrapper.find('p.bot-thought-made').text()).includes(run.expected);
    });
  }

  for (const colors of [['red', 'blue'], ['red', 'blue', 'green', 'yellow', 'black']] as const) {
    it(`counts the lead in the same way with ${colors.length} players`, async () => {
      replies = [{status: 'done', analyses: [better]}];
      const wrapper = mountAnalysis(colors);
      await press(wrapper);
      // 5 points of percent behind
      expect(wrapper.find('.move-grade').text()).eq('−− Mistake (-1.6 points of lead)');
      expect(wrapper.text()).includes('counted as in a close game');
    });
  }

  it('says that only the order differs where the other move was made later', async () => {
    replies = [{status: 'done', analyses: [{...better, later: true}]}];
    const wrapper = mountAnalysis();
    await press(wrapper);
    expect(wrapper.find('.move-grade').text()).eq('− Inaccuracy');
    expect(wrapper.text()).includes('so only the order differs');
  });

  it('tells no lead from few games', async () => {
    const few: BotThought = {...thought, moves: [thought.moves[0], {kind: 'pass', odds: [45, 69, 1.71, 8, 5, 1]}]};
    replies = [{status: 'done', analyses: [{verdict: 'equal', played: 1, thought: few}]}];
    const wrapper = mountAnalysis();
    await press(wrapper);
    expect(wrapper.text()).includes('Chance to win').and.does.not.include('percentage points');
  });

  it('tells no chance to win where nobody has measured how far it is off', async () => {
    replies = [{status: 'done', analyses: [better]}, {status: 'done', analyses: [better]}];
    const [two, three] = [mountAnalysis(), mountAnalysis(['red', 'blue', 'green'])];
    await press(two);
    await press(three);
    expect(two.text()).includes('percentage points').and.includes('Chance to win');
    expect(three.text()).does.not.include('percentage points').and.does.not.include('hance to win');
    expect(three.text()).includes('71.3');
  });

  it('says why there is no answer', async () => {
    replies = [{status: 'cannot', reason: 'The computer player cannot judge this move.'}];
    const wrapper = mountAnalysis();
    await press(wrapper);
    expect(wrapper.text()).eq('The computer player cannot judge this move.');
  });

  it('can be asked again when the computer player was busy', async () => {
    replies = [{status: 'busy', reason: 'Try again later.'}, {status: 'done', analyses: [better]}];
    const wrapper = mountAnalysis();
    await press(wrapper);
    expect(wrapper.find('p').text()).eq('Try again later.');
    await press(wrapper);
    expect(wrapper.find('table').exists()).is.true;
    expect(wrapper.text()).does.not.include('Try again later.');
  });

  it('can be asked again after an error', async () => {
    const wrapper = mountAnalysis();
    await press(wrapper);
    expect(wrapper.find('.replay-error').text()).eq('broken');
    expect(wrapper.find('button').attributes('disabled')).is.undefined;
  });
});
