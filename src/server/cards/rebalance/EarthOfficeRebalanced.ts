import {IProjectCard} from '@/server/cards/IProjectCard';
import {Tag} from '@/common/cards/Tag';
import {Card} from '@/server/cards/Card';
import {CardType} from '@/common/cards/CardType';
import {CardName} from '@/common/cards/CardName';
import {CardRenderer} from '@/server/cards/render/CardRenderer';

export class EarthOfficeRebalanced extends Card implements IProjectCard {
  constructor() {
    super({
      type: CardType.ACTIVE,
      name: CardName.EARTH_OFFICE_REBALANCED,
      tags: [Tag.EARTH],
      cost: 1,

      cardDiscount: {tag: Tag.EARTH, amount: 2},
      metadata: {
        cardNumber: '105',
        renderData: CardRenderer.builder((b) => {
          b.effect('When you play an Earth tag, you pay 2 M€ less for it.', (eb) => {
            eb.tag(Tag.EARTH).startEffect.megacredits(-2);
          });
        }),
      },
    });
  }
}
