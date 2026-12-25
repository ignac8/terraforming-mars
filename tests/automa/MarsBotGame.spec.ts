import {expect} from 'chai';
import {MARSBOT_BOARD_CHOICES} from '@/common/automa/MarsBotLimits';
import {BoardName} from '@/common/boards/BoardName';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {Phase} from '@/common/Phase';
import {Game} from '@/server/Game';
import {IGame} from '@/server/IGame';
import {OrOptions} from '@/server/inputs/OrOptions';
import {testGame, TestGameOptions} from '../TestGame';
import {setTemperature} from '../TestingUtils';

/**
 * Plays a game to its end with a human who buys no cards and always passes.
 *
 * Generation `reloadAt` starts from its save, as after a server restart.
 */
function playToTheEnd(boardName: BoardName, reloadAt?: number, options: Partial<TestGameOptions> = {}): IGame {
  let [game] = testGame(1, {...options, automa: true, boardName, skipInitialCardSelection: false});
  let saved = '';
  game.save = () => saved = JSON.stringify(game.serialize());
  // Warm enough for MarsBot to reach the ocean bonus at 0 °C on its own, with oceans left to place.
  setTemperature(game, -10);

  const [human] = game.players;
  human.process({type: 'initialCards', responses: [
    {type: 'card', cards: [human.dealtCorporationCards[0].name]},
    {type: 'card', cards: []},
  ]});
  while (game.phase !== Phase.END) {
    if (game.generation === reloadAt) {
      game = Game.deserialize(JSON.parse(saved));
      reloadAt = undefined;
    }
    const player = game.players[0];
    const input = player.getWaitingFor();
    if (input instanceof OrOptions) {
      const index = input.options.findIndex((option) => option.title === 'Pass for this generation');
      player.process({type: 'or', index, response: {type: 'option'}});
    } else {
      player.process({type: 'card', cards: []});
    }
  }
  return game;
}

describe('MarsBotGame', () => {
  for (const boardName of MARSBOT_BOARD_CHOICES) {
    it('plays to the end, the same with a reload on the way, on ' + boardName, () => {
      const game = playToTheEnd(boardName);
      const reloaded = playToTheEnd(boardName, 10);

      expect(game.getTemperature()).is.greaterThan(0);
      expect(reloaded.automaHooks!.serialize()).deep.eq(game.automaHooks!.serialize());
      expect(reloaded.players[0].getVictoryPoints()).deep.eq(game.players[0].getVictoryPoints());
    });
  }

  it('plays to the end with hand-picked goals on Amazonis Planitia, the same with a reload on the way', () => {
    const options: Partial<TestGameOptions> = {randomMA: RandomMAOptionType.MANUAL, customMA: {
      milestones: ['Merchant3', 'Terran', 'Landshaper', 'Sponsor', 'Minimalist'],
      awards: ['Innovator', 'Physicist', 'Manufacturer', 'Collector', 'Founder'],
    }};
    const game = playToTheEnd(BoardName.AMAZONIS_PLANITIA, undefined, options);
    const reloaded = playToTheEnd(BoardName.AMAZONIS_PLANITIA, 10, options);

    expect(reloaded.automaHooks!.serialize()).deep.eq(game.automaHooks!.serialize());
    expect(reloaded.players[0].getVictoryPoints()).deep.eq(game.players[0].getVictoryPoints());
  });
});
