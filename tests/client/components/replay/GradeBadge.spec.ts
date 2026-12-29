import {mount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import GradeBadge from '@/client/components/replay/GradeBadge.vue';
import {MoveGrade} from '@/common/bot/MoveGrader';

describe('GradeBadge', () => {
  const expected: Record<MoveGrade, string> = {
    beats: '++ Better than the computer player',
    best: '+ Best move',
    good: '= Good move',
    inaccuracy: '− Inaccuracy',
    mistake: '−− Mistake',
    blunder: '−−− Blunder',
  };
  it('tells what the move cost', () => {
    const badge = mount(GradeBadge, {...globalConfig, props: {grade: 'mistake', value: '-2 points of lead'}});
    expect(badge.text()).eq('−− Mistake (-2 points of lead)');
  });

  for (const [grade, text] of Object.entries(expected)) {
    it('tells the mark ' + grade + ' with a sign and a word', () => {
      expect(mount(GradeBadge, {...globalConfig, props: {grade: grade as MoveGrade}}).text()).eq(text);
    });
  }
});
