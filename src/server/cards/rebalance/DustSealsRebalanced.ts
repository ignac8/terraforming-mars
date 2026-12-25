import {IProjectCard} from '@/server/cards/IProjectCard';
import {Card} from '@/server/cards/Card';
import {CardType} from '@/common/cards/CardType';
import {CardName} from '@/common/cards/CardName';
import {max} from '@/server/cards/Options';

export class DustSealsRebalanced extends Card implements IProjectCard {
  constructor() {
    super({
      type: CardType.AUTOMATED,
      name: CardName.DUST_SEALS_REBALANCED,
      cost: 2,
      victoryPoints: 1,

      requirements: {oceans: 5, max},
      metadata: {
        description: 'Requires 5 or less ocean tiles.',
        cardNumber: '119',
      },
    });
  }
}
