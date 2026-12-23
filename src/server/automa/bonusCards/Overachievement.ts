import {IMarsBot} from '@/server/automa/IMarsBot';
import {BonusCardName} from '@/common/automa/BonusCardName';
import {marsBotMapRules} from '@/common/automa/MarsBotMapRules';
import {MarsBotBonusCard} from '@/server/automa/bonusCards/MarsBotBonusCard';

export class Overachievement extends MarsBotBonusCard {
  constructor() {
    super(BonusCardName.OVERACHIEVEMENT);
  }

  public override resolve(marsBot: IMarsBot): boolean {
    // a. Claim a milestone; b. from generation 6 on, one later on Amazonis Planitia, fund an award; c. otherwise gain 5 M€.
    const {generationShift} = marsBotMapRules(marsBot.game.gameOptions.boardName);
    if (marsBot.maybeClaimMilestone() || (marsBot.game.generation >= 6 + generationShift && marsBot.maybeFundAward())) {
      return this.logDestroyed(marsBot);
    }
    marsBot.gainMc(5);
    marsBot.game.log('MarsBot (${0}): +${1}:r:mc:', (b) => b.bonusCardName(this.name).number(5));
    return false;
  }
}
