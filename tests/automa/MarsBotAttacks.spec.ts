import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {Tag} from '@/common/cards/Tag';
import {SeededRandom} from '@/common/utils/Random';
import {cast} from '@/common/utils/utils';
import {IGame} from '@/server/IGame';
import {MarsBot} from '@/server/automa/MarsBot';
import {THARSIS_MARSBOT_BOARD} from '@/server/automa/boards/TharsisMarsBot';
import {newProjectCard} from '@/server/createCard';
import {OrOptions} from '@/server/inputs/OrOptions';
import {SelectAmount} from '@/server/inputs/SelectAmount';
import {SelectPlayer} from '@/server/inputs/SelectPlayer';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {runAllActions} from '../TestingUtils';
import {setTrack} from './FakeMarsBot';

describe('Cards that attack MarsBot', () => {
  let game: IGame;
  let player: TestPlayer;
  let marsBot: MarsBot;

  beforeEach(() => {
    [game, player] = testGame(1, {automa: true});
    marsBot = new MarsBot(game, THARSIS_MARSBOT_BOARD, new SeededRandom(0));
    marsBot.megacredits = 10;
  });

  function play(cardName: CardName) {
    const card = newProjectCard(cardName)!;
    player.playCard(card);
    runAllActions(game);
    return card;
  }

  for (const run of [
    {cardName: CardName.SABOTAGE, option: 0, expected: 7},
    {cardName: CardName.SABOTAGE, option: 1, expected: 6},
    {cardName: CardName.SABOTAGE, option: 2, expected: 3},
    {cardName: CardName.VIRUS, option: 0, expected: 5},
  ] as const) {
    it('removes M€ for any resource ' + JSON.stringify(run), () => {
      play(run.cardName);

      cast(player.popWaitingFor(), OrOptions).options[run.option].cb();
      runAllActions(game);

      expect(marsBot.megacredits).eq(run.expected);
    });
  }

  for (const run of [
    {cardName: CardName.HIRED_RAIDERS, option: 0, expected: {steel: 2, megacredits: 0, supply: 8}},
    {cardName: CardName.HIRED_RAIDERS, option: 1, expected: {steel: 0, megacredits: 3, supply: 7}},
  ] as const) {
    it('steals from the M€ supply ' + JSON.stringify(run), () => {
      play(run.cardName);

      cast(player.popWaitingFor(), OrOptions).options[run.option].cb();
      runAllActions(game);

      expect(player.steel).eq(run.expected.steel);
      expect(player.megaCredits).eq(run.expected.megacredits);
      expect(marsBot.megacredits).eq(run.expected.supply);
    });
  }

  for (const run of [
    {cardName: CardName.SABOTAGE, expected: 2},
    {cardName: CardName.HIRED_RAIDERS, expected: 1},
  ] as const) {
    it('preselects taking M€ ' + JSON.stringify(run), () => {
      play(run.cardName);

      const options = cast(player.popWaitingFor(), OrOptions);

      expect(options.toModel(player).initialIdx).eq(run.expected);
    });
  }

  for (const run of [
    {cardName: CardName.ASTEROID_MINING_CONSORTIUM, tag: Tag.SPACE, expected: {asked: true, position: 2, production: {titanium: 2}}},
    {cardName: CardName.ENERGY_TAPPING, tag: Tag.POWER, expected: {asked: false, position: 2, production: {energy: 1}}},
    {cardName: CardName.POWER_SUPPLY_CONSORTIUM, tag: Tag.POWER, expected: {asked: false, position: 2, production: {energy: 1}}},
    {cardName: CardName.HEAT_TRAPPERS, tag: Tag.EARTH, expected: {asked: false, position: 1, production: {energy: 1}}},
  ] as const) {
    it('decreases production by moving a track back ' + JSON.stringify(run), () => {
      setTrack(marsBot, run.tag, 3);
      // The requirements of Power Supply Consortium and Asteroid Mining Consortium.
      player.tagsForTest = {power: 2};
      player.production.override(run.cardName === CardName.ASTEROID_MINING_CONSORTIUM ? {titanium: 1} : {});
      const card = newProjectCard(run.cardName)!;
      expect(card.canPlay(player)).is.not.false;

      play(run.cardName);
      // The player is asked for a target only when they are one too.
      const select = player.popWaitingFor();
      expect(select !== undefined).eq(run.expected.asked);
      if (select !== undefined) {
        cast(select, SelectPlayer).cb(marsBot.player);
        runAllActions(game);
      }

      expect(marsBot.marsBotBoard.trackPosition(run.tag)).eq(run.expected.position);
      expect(player.production.asUnits()).deep.include(run.expected.production);
    });
  }

  for (const run of [
    {cardName: CardName.HIRED_RAIDERS, option: 0, colony: ColonyName.CERES, supply: 10, stored: 3, chosen: 2, expected: {supply: 10, stored: 1, steel: 2}},
    {cardName: CardName.HIRED_RAIDERS, option: 0, colony: ColonyName.CERES, supply: 10, stored: 3, chosen: 0, expected: {supply: 8, stored: 3, steel: 2}},
    {cardName: CardName.HIRED_RAIDERS, option: 0, colony: ColonyName.CERES, supply: 0, stored: 1, chosen: undefined, expected: {supply: 0, stored: 0, steel: 1}},
    {cardName: CardName.SABOTAGE, option: 0, colony: ColonyName.TRITON, supply: 1, stored: 4, chosen: 3, expected: {supply: 1, stored: 1, steel: 0}},
    {cardName: CardName.SABOTAGE, option: 0, colony: ColonyName.LUNA, supply: 0, stored: 4, chosen: undefined, expected: {supply: 0, stored: 0, steel: 0}},
  ] as const) {
    it('takes from the colony storage too ' + JSON.stringify(run), () => {
      marsBot.megacredits = run.supply;
      marsBot.shippingBoard.add(run.colony, run.stored);
      play(run.cardName);

      cast(player.popWaitingFor(), OrOptions).options[run.option].cb();
      runAllActions(game);
      const amount = player.popWaitingFor();
      expect(amount !== undefined).eq(run.chosen !== undefined);
      if (run.chosen !== undefined) {
        cast(amount, SelectAmount).cb(run.chosen);
        runAllActions(game);
      }

      expect(marsBot.megacredits).eq(run.expected.supply);
      expect(marsBot.shippingBoard.get(run.colony)).eq(run.expected.stored);
      expect(player.steel).eq(run.expected.steel);
    });
  }

  for (const run of [
    {cardName: CardName.VIRUS, supply: 10, source: 0, expected: {supply: 10, onCard: 0, plants: 0}},
    {cardName: CardName.VIRUS, supply: 10, source: 1, expected: {supply: 5, onCard: 2, plants: 0}},
    {cardName: CardName.VIRUS, supply: 0, source: undefined, expected: {supply: 0, onCard: 0, plants: 0}},
    {cardName: CardName.SPECIAL_PERMIT, supply: 10, source: 0, expected: {supply: 10, onCard: 0, plants: 2}},
    {cardName: CardName.SPECIAL_PERMIT, supply: 10, source: 1, expected: {supply: 6, onCard: 2, plants: 4}},
  ] as const) {
    it("takes the plants on MarsBot's corporation card or its M€ " + JSON.stringify(run), () => {
      marsBot.megacredits = run.supply;
      marsBot.setCorpState('plantResources', 2);
      play(run.cardName);

      cast(player.popWaitingFor(), OrOptions).options[0].cb();
      runAllActions(game);
      const source = player.popWaitingFor();
      expect(source !== undefined).eq(run.source !== undefined);
      if (run.source !== undefined) {
        cast(source, OrOptions).options[run.source].cb();
        runAllActions(game);
      }

      expect(marsBot.megacredits).eq(run.expected.supply);
      expect(marsBot.getCorpState('plantResources')).eq(run.expected.onCard);
      expect(player.plants).eq(run.expected.plants);
    });
  }

  it('warns when only the player has titanium production', () => {
    player.production.override({titanium: 1});
    const card = newProjectCard(CardName.ASTEROID_MINING_CONSORTIUM)!;

    card.canPlay(player);

    expect(card.warnings).contains('selfTarget');
  });
});
