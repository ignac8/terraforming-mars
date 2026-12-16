import {expect} from 'chai';
import {testGame} from '../TestGame';
import {maxOutOceans, setOxygenLevel, setTemperature} from '../TestingUtils';
import {IGame} from '../../src/server/IGame';
import {MarsBot} from '../../src/server/automa/MarsBot';
import {BoardName} from '../../src/common/boards/BoardName';
import {MARSBOT_MAX_GENERATION} from '../../src/common/automa/AutomaTypes';
import {MAX_OXYGEN_LEVEL, MAX_TEMPERATURE} from '../../src/common/constants';
import {vpLine} from './vpLine';

function createAutomaGame(automaNoGenerationLimit: boolean): {game: IGame, marsBot: MarsBot} {
  const [game] = testGame(1, {automa: true, automaNoGenerationLimit, boardName: BoardName.THARSIS});
  return {game, marsBot: game.automaHooks!.marsBot};
}

describe('MarsBot without a generation limit', () => {
  it('does not end the game at the last generation', () => {
    const {game} = createAutomaGame(true);
    game.generation = MARSBOT_MAX_GENERATION;
    expect(game.gameIsOver()).is.false;
  });

  it('still ends the game once Mars is terraformed', () => {
    const {game, marsBot} = createAutomaGame(true);
    game.generation = MARSBOT_MAX_GENERATION + 5;
    setTemperature(game, MAX_TEMPERATURE);
    setOxygenLevel(game, MAX_OXYGEN_LEVEL);
    maxOutOceans(marsBot.player);
    expect(game.gameIsOver()).is.true;
  });

  it('never lets MarsBot win on the generation count', () => {
    const {game, marsBot} = createAutomaGame(true);
    game.generation = MARSBOT_MAX_GENERATION;
    expect(marsBot.isInstantWin()).is.false;
    expect(marsBot.toModel().instantWin).is.false;
  });

  it('converts megacredits at 1 per VP from the last table row onward', () => {
    const {game, marsBot} = createAutomaGame(true);
    marsBot.megacredits = 7;

    game.generation = MARSBOT_MAX_GENERATION - 1;
    expect(vpLine(marsBot.getVictoryPoints(), 'MC to VP')).to.eq(7);
    game.generation = MARSBOT_MAX_GENERATION;
    expect(vpLine(marsBot.getVictoryPoints(), 'MC to VP')).to.eq(7);
    game.generation = MARSBOT_MAX_GENERATION + 4;
    expect(vpLine(marsBot.getVictoryPoints(), 'MC to VP')).to.eq(7);
  });

  it('keeps the limit when the option is off', () => {
    const {game, marsBot} = createAutomaGame(false);
    game.generation = MARSBOT_MAX_GENERATION;
    expect(game.gameIsOver()).is.true;
    expect(marsBot.isInstantWin()).is.true;
  });
});
