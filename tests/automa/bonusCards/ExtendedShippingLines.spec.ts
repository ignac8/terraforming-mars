import {expect} from 'chai';
import {ExtendedShippingLines} from '@/server/automa/bonusCards/ExtendedShippingLines';
import {recordingMarsBot} from '../corps/RecordingMarsBot';
import {BonusCardName} from '@/common/automa/BonusCardName';
import {BoardName} from '@/common/boards/BoardName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {MarsBotBonusCard} from '@/server/automa/bonusCards/MarsBotBonusCard';
import {MarsBotBonusCards} from '@/server/automa/bonusCards/MarsBotBonusCards';
import {Luna} from '@/server/colonies/Luna';
import {testGame} from '../../TestGame';
import {getMarsBot} from '../corps/CorpGame';


function b20Card(): MarsBotBonusCard {
  return MarsBotBonusCards.create(BonusCardName.EXTENDED_SHIPPING_LINES);
}

describe('ExtendedShippingLines', () => {
  it('trades with a colony', () => {
    const traded: Array<BonusCardName> = [];
    const {marsBot} = recordingMarsBot({maybeTrade: (bonusCardName) => traded.push(bonusCardName)});

    expect(new ExtendedShippingLines().resolve(marsBot)).is.false;
    expect(traded).deep.eq([BonusCardName.EXTENDED_SHIPPING_LINES]);
  });

  it('same trade logic as B19', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBot(game);
    const luna = new Luna();
    luna.trackPosition = 3;
    game.colonies = [luna];
    marsBot.megacredits = 3;
    const card = b20Card();
    marsBot.bonusDeck.drawPile.push(card);
    marsBot.actionDeck.playCard(card);
    expect(marsBot.megacredits).to.eq(2);
    expect(marsBot.shippingBoard.get(ColonyName.LUNA)).to.eq(2);
  });

  it('no effect and no Failed Action if all colonies visited', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
    const marsBot = getMarsBot(game);
    const luna = new Luna();
    luna.visitors = ['psome-player']; // Already traded
    game.colonies = [luna];
    marsBot.megacredits = 3;
    const card = b20Card();
    marsBot.bonusDeck.drawPile.push(card);
    marsBot.actionDeck.playCard(card);
    expect(marsBot.megacredits).to.eq(3);
    expect(marsBot.shippingBoard.get(ColonyName.LUNA)).to.eq(0);
  });
});
