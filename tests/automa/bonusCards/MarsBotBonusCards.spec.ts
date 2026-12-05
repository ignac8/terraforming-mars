import {expect} from 'chai';
import {BonusCardName} from '@/common/automa/BonusCardName';
import {MarsBotBonusCards} from '@/server/automa/bonusCards/MarsBotBonusCards';

describe('MarsBotBonusCards', () => {
  it('makes a new card each time', () => {
    expect(MarsBotBonusCards.create(BonusCardName.METEOR_SHOWER)).not.eq(MarsBotBonusCards.create(BonusCardName.METEOR_SHOWER));
  });
});
