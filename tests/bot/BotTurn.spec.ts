import {expect} from 'chai';
import {BotTurn} from '@/server/bot/BotTurn';
import {BotWords} from '@/server/bot/BotWords';
import {AICentral} from '@/server/cards/base/AICentral';
import {Ants} from '@/server/cards/base/Ants';
import {ArtificialLake} from '@/server/cards/base/ArtificialLake';
import {BusinessContacts} from '@/server/cards/base/BusinessContacts';
import {Comet} from '@/server/cards/base/Comet';
import {Helion} from '@/server/cards/corporation/Helion';
import {IGame} from '@/server/IGame';
import {CardName} from '@/common/cards/CardName';
import {Phase} from '@/common/Phase';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';

const NAMES = [CardName.AI_CENTRAL, CardName.ANTS, CardName.ARTIFICIAL_LAKE, CardName.BUSINESS_CONTACTS, CardName.COMET, CardName.HELION];

describe('BotTurn', () => {
  const words = new BotWords(NAMES);
  let game: IGame;
  let player: TestPlayer;
  let player2: TestPlayer;
  let turn: BotTurn;

  beforeEach(() => {
    [game, player, player2] = testGame(2);
    game.phase = Phase.ACTION;
    player.playedCards.push(new Helion());
    player2.playedCards.push(new Helion());
    player.megaCredits = 7;
    player.cardsInHand = [new BusinessContacts()];
    player2.cardsInHand = [new Ants()];
    game.projectDeck.drawPile = [new Ants(), new ArtificialLake(), new Comet(), new AICentral()];
    game.projectDeck.discardPile = [];
    turn = new BotTurn(words, player);
    player.popWaitingFor();
    player.takeAction();
  });

  function ask(): string {
    const input = player.getWaitingFor();
    if (input === undefined) {
      throw new Error('nothing is asked');
    }
    return turn.ask(input);
  }

  function answer(text: string) {
    const input = player.getWaitingFor();
    if (input === undefined) {
      throw new Error('nothing is asked');
    }
    player.process(words.response(player, input, text));
    turn.answered(text);
  }

  it('tells a seat its own cards and only the number of all others', () => {
    const text = ask();
    expect(text).to.contain(' 0.hand=3 ').and.to.contain(' 1.hand=#1 ').and.to.contain(' deck=4 ');

    player2.cardsInHand = [new Comet()];
    game.projectDeck.drawPile.reverse();
    expect(ask()).to.eq(text);
  });

  it('tells a question in the middle of an effect with the way there', () => {
    const before = ask();
    answer('play 3 7 0 0 0 0');

    const lines = ask().split('\n');
    expect(lines.slice(0, 3).join('\n')).to.eq(before);
    expect(lines[3]).to.eq('answer play 3 7 0 0 0 0');
    expect(lines[4]).to.eq('drawn 0,4,2,1');
    expect(lines[6]).to.match(/^ask cards\[2,2\]0,1,2,4 offer /);
  });

  it('starts again with the next turn', () => {
    ask();
    answer('play 3 7 0 0 0 0');
    ask();
    answer('cards 0,4');

    const lines = ask().split('\n');
    expect(lines.map((line) => line.split(' ')[0])).to.deep.eq(['setup', 'state', 'ask']);
    expect(player.cardsInHand.map((card) => card.name)).to.deep.eq([CardName.AI_CENTRAL, CardName.COMET]);
  });
});
