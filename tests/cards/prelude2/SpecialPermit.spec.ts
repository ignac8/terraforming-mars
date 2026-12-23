import {expect} from 'chai';
import {ColonyName} from '@/common/colonies/ColonyName';
import {runAllActions} from '../../TestingUtils';
import {TestPlayer} from '../../TestPlayer';
import {testGame} from '../../TestGame';
import {SpecialPermit} from '../../../src/server/cards/prelude2/SpecialPermit';
import {OrOptions} from '../../../src/server/inputs/OrOptions';
import {Message} from '../../../src/common/logs/Message';
import {IGame} from '../../../src/server/IGame';
import {cast} from '../../../src/common/utils/utils';

describe('SpecialPermit', () => {
  let card: SpecialPermit;
  let game: IGame;
  let player: TestPlayer;
  let player2: TestPlayer;
  let player3: TestPlayer;
  let player4: TestPlayer;

  beforeEach(() => {
    card = new SpecialPermit();
    [game, player, player2, player3, player4] = testGame(4);
  });

  it('canPlay: requires opponent has at least 4 plants', () => {
    player2.plants = 3;
    expect(card.bespokeCanPlay(player)).is.false;

    player2.plants = 4;
    expect(card.bespokeCanPlay(player)).is.true;
  });

  it('canPlay: false when opponent plants are protected', () => {
    player2.plants = 4;
    player2.plantsAreProtected = () => true;
    expect(card.bespokeCanPlay(player)).is.false;
  });

  it('Play', () => {
    player.plants = 0;
    player2.plants = 4;

    card.play(player);
    runAllActions(game);
    const orOptions = cast(player.popWaitingFor(), OrOptions);

    expect(orOptions.options).has.lengthOf(1);
    orOptions.options[0].cb();
    expect(player.plants).to.equal(4);
    expect(player2.plants).to.equal(0);
  });

  it('Play: solo mode', () => {
    const [game, player] = testGame(1);
    player.plants = 0;

    card.play(player);
    runAllActions(game);

    expect(player.popWaitingFor()).is.undefined;
    expect(player.plants).to.equal(4);
  });

  it('Play: only players with 4+ plants are presented as targets', () => {
    player.plants = 1;
    player2.plants = 2;
    player3.plants = 4;
    player4.plants = 4;

    card.play(player);
    runAllActions(game);
    const orOptions = cast(player.popWaitingFor(), OrOptions);

    expect(orOptions.options).has.length(2);
    expect((orOptions.options[0].title as Message).data[2].value).eq(player3.color);
    expect((orOptions.options[1].title as Message).data[2].value).eq(player4.color);

    orOptions.options[0].cb();

    expect(player.plants).to.equal(5);
    expect(player2.plants).to.equal(2);
    expect(player3.plants).to.equal(0);
    expect(player4.plants).to.equal(4);
  });

  for (const run of [
    {supply: 2, onCard: 2, stored: 0, source: undefined, expected: {playable: false, supply: 2, onCard: 2, stored: 0, plants: 0}},
    {supply: 2, onCard: 0, stored: 2, source: undefined, expected: {playable: false, supply: 2, onCard: 0, stored: 2, plants: 0}},
    {supply: 10, onCard: 2, stored: 0, source: undefined, expected: {playable: true, supply: 6, onCard: 2, stored: 0, plants: 4}},
    {supply: 1, onCard: 5, stored: 0, source: undefined, expected: {playable: true, supply: 1, onCard: 1, stored: 0, plants: 4}},
    {supply: 1, onCard: 0, stored: 4, source: undefined, expected: {playable: true, supply: 1, onCard: 0, stored: 0, plants: 4}},
    {supply: 10, onCard: 4, stored: 0, source: 0, expected: {playable: true, supply: 10, onCard: 0, stored: 0, plants: 4}},
    {supply: 10, onCard: 4, stored: 0, source: 1, expected: {playable: true, supply: 6, onCard: 4, stored: 0, plants: 4}},
  ] as const) {
    it('steals all of it from one of MarsBot\'s sources ' + JSON.stringify(run), () => {
      const [game, player] = testGame(1, {automa: true});
      const marsBot = game.automaHooks!.marsBot;
      marsBot.megacredits = run.supply;
      marsBot.setCorpState('plantResources', run.onCard);
      marsBot.shippingBoard.add(ColonyName.GANYMEDE, run.stored);
      const card = new SpecialPermit();

      expect(card.bespokeCanPlay(player)).eq(run.expected.playable);
      if (run.expected.playable) {
        card.play(player);
        runAllActions(game);
        cast(player.popWaitingFor(), OrOptions).options[0].cb();
        runAllActions(game);
        const source = player.popWaitingFor();
        expect(source !== undefined).eq(run.source !== undefined);
        if (run.source !== undefined) {
          cast(source, OrOptions).options[run.source].cb();
          runAllActions(game);
        }
      }

      expect(marsBot.megacredits).eq(run.expected.supply);
      expect(marsBot.getCorpState('plantResources')).eq(run.expected.onCard);
      expect(marsBot.shippingBoard.get(ColonyName.GANYMEDE)).eq(run.expected.stored);
      expect(player.plants).eq(run.expected.plants);
    });
  }
});
