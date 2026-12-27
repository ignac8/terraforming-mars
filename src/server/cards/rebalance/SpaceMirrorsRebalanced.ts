import {IProjectCard} from '@/server/cards/IProjectCard';
import {Tag} from '@/common/cards/Tag';
import {ActionCard} from '@/server/cards/ActionCard';
import {CardType} from '@/common/cards/CardType';
import {CardName} from '@/common/cards/CardName';
import {CardRenderer} from '@/server/cards/render/CardRenderer';

export class SpaceMirrorsRebalanced extends ActionCard implements IProjectCard {
  constructor() {
    super({
      type: CardType.ACTIVE,
      name: CardName.SPACE_MIRRORS_REBALANCED,
      tags: [Tag.POWER, Tag.SPACE],
      cost: 3,

      action: {
        spend: {megacredits: 4},
        production: {energy: 1},
      },

      metadata: {
        cardNumber: '076',
        renderData: CardRenderer.builder((b) => {
          b.action('Spend 4 M€ to increase your energy production 1 step.', (eb) => {
            eb.megacredits(4).startAction.production((pb) => pb.energy(1));
          });
        }),
      },
    });
  }
}
