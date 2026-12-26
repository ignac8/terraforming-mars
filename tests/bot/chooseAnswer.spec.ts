import {expect} from 'chai';
import mindJson from '@/server/bot/mind.json';
import {gain, potential} from '@/server/bot/cardWorth';
import {chooseAnswer} from '@/server/bot/chooseAnswer';
import {DEFAULT_WEIGHTS, MIND} from '@/server/bot/Mind';
import {payFor} from '@/server/bot/payment';
import {View} from '@/server/bot/View';
import {FundedAward} from '@/server/awards/FundedAward';
import {Miner} from '@/server/awards/Miner';
import {ICorporationCard} from '@/server/cards/corporation/ICorporationCard';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {newCard} from '@/server/createCard';
import {OrOptions} from '@/server/inputs/OrOptions';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {Phase} from '@/common/Phase';
import {cast} from '@/common/utils/utils';
import {TileType} from '@/common/TileType';
import {Units} from '@/common/Units';
import {testGame} from '../TestGame';

describe('chooseAnswer', () => {
  it('mind.json names cards of this version', () => {
    const names = new Set<string>(Object.values(CardName));
    expect([...Object.keys(mindJson.taste), ...Object.keys(mindJson.corps)].filter((name) => !names.has(name))).is.empty;
  });

  it('mind.json has the weights of this code, no more and no less', () => {
    expect(Object.keys(mindJson.weights)).has.members(Object.keys(DEFAULT_WEIGHTS));
  });

  for (const boardName of [BoardName.THARSIS, BoardName.HELLAS, BoardName.ELYSIUM]) {
    it('changes nothing in the game while it chooses on ' + boardName, () => {
      const [game, ...players] = testGame(2, {boardName, skipInitialCardSelection: false, cardRebalance: 3});
      while (game.phase !== Phase.END) {
        const player = players.find((one) => one.getWaitingFor() !== undefined);
        if (player === undefined) {
          throw new Error('nobody is asked anything');
        }
        const before = JSON.stringify(game.serialize());
        const answer = chooseAnswer(player.getWaitingFor()!, player, MIND);
        expect(JSON.stringify(game.serialize())).eq(before);
        player.process(answer);
      }
    }).timeout(20000);
  }

  it('claims the milestone that it meets, not another one that tournament games list', () => {
    const [/* game */, player] = testGame(3, {expansions: {tournament: true}});
    player.megaCredits = 20;
    player.tagsForTest = {building: 8};
    player.takeAction();
    const menu = cast(player.getWaitingFor(), OrOptions);

    const answer = chooseAnswer(menu, player, MIND);
    player.process(answer);

    expect(player.game.claimedMilestones.map((claimed) => claimed.milestone.name)).deep.eq(['Builder']);
  });

  it('judges a rebalanced card by the learned number of the printed one and by its own cost', () => {
    const [/* game */, player] = testGame(3);
    const printed = newCard(CardName.OPTIMAL_AEROBRAKING) as IProjectCard;
    const rebalanced = newCard(CardName.OPTIMAL_AEROBRAKING_REBALANCED) as IProjectCard;
    const without = new View(player, {...MIND, taste: {}});
    const view = new View(player, MIND);

    expect(potential(view, rebalanced)).not.eq(potential(without, rebalanced));
    expect(gain(view, printed) - gain(without, printed)).closeTo(gain(view, rebalanced) - gain(without, rebalanced), 0.001);
    // It pays 2 M€ instead of 3
    expect(gain(view, printed)).greaterThan(gain(view, rebalanced));
  });

  for (const cardName of Object.values(CardName).filter((name) => name.endsWith(':tournament'))) {
    it('puts a finite worth on ' + cardName, () => {
      const [/* game */, player] = testGame(2, {expansions: {tournament: true}});
      expect(gain(new View(player, MIND), newCard(cardName) as ICorporationCard)).is.finite;
    });
  }

  it('keeps the metal that leads an award at the end of the game', () => {
    const [game, player, player2] = testGame(2);
    player.stock.override({...Units.EMPTY, megacredits: 10, titanium: 4});
    player2.stock.override({...Units.EMPTY, titanium: 1});
    const pay = () => payFor(new View(player, MIND), 6, {titanium: true}).titanium;
    expect(pay()).eq(2);

    game.fundedAwards.push({award: new Miner(), player} as FundedAward);
    expect(pay()).eq(2);

    (game as unknown as {temperature: number}).temperature = 8;
    (game as unknown as {oxygenLevel: number}).oxygenLevel = 14;
    while (game.canAddOcean()) {
      game.simpleAddTile(player, game.board.getAvailableSpacesForOcean(player)[0], {tileType: TileType.OCEAN});
    }
    expect(pay()).eq(2);
    player2.titanium = 3;
    expect(pay()).eq(0);
  });
});
