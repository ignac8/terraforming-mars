import {expect} from 'chai';
import {SpaceType} from '@/common/boards/SpaceType';
import {ColonyName} from '@/common/colonies/ColonyName';
import {Phase} from '@/common/Phase';
import {BeamFromAThoriumAsteroid} from '@/server/cards/base/BeamFromAThoriumAsteroid';
import {TileType} from '@/common/TileType';
import {Difficulty} from '@/common/automa/AutomaTypes';
import {IMarsBot} from '@/server/automa/IMarsBot';
import {MarsBotScoring} from '@/server/automa/MarsBotScoring';
import {Banker} from '@/server/awards/Banker';
import {Thermalist} from '@/server/awards/Thermalist';
import {Space} from '@/server/boards/Space';
import {Birds} from '@/server/cards/base/Birds';
import {DustSeals} from '@/server/cards/base/DustSeals';
import {Mine} from '@/server/cards/base/Mine';
import {NuclearZone} from '@/server/cards/base/NuclearZone';
import {calculateVictoryPoints} from '@/server/game/calculateVictoryPoints';
import {Terraformer} from '@/server/milestones/Terraformer';
import {Turmoil} from '@/server/turmoil/Turmoil';
import {testGame} from '../TestGame';
import {VictoryPointsBreakdown} from '@/common/game/VictoryPointsBreakdown';
import {fakeMarsBot} from './FakeMarsBot';
import {Difficulty} from '@/common/automa/AutomaTypes';

/** Builds a fake MarsBot on a 2-player game, scoring each award from `awardValues`. */
function setup(fields: Partial<IMarsBot> = {}, awardValues: Record<string, number> = {}) {
  const [game, human, botPlayer] = testGame(2, {expansions: {turmoil: true}});
  const marsBot = fakeMarsBot({
    game,
    player: botPlayer,
    humanPlayer: human,
    megacredits: 0,
    neuralInstanceSpace: undefined,
    awardValue: (award) => awardValues[award.name] ?? 0,
    difficulty: Difficulty.NORMAL,
    ...fields,
  });
  return {game, human, botPlayer, marsBot};
}

/** Finds an empty land space whose six neighbours are all empty land. */
function inlandSpace(marsBot: IMarsBot): Space {
  return marsBot.game.board.getAvailableSpacesOnLand(marsBot.player).find((space) => {
    const adjacent = marsBot.game.board.getAdjacentSpaces(space);
    return adjacent.length === 6 && adjacent.every((s) => s.spaceType === SpaceType.LAND && s.tile === undefined);
  })!;
}

/** Returns the VP on the line named `name`, or undefined when there is no such line. */
function lineVP(marsBot: IMarsBot, name: string): number | undefined {
  return calculateVictoryPoints(marsBot.player, marsBot).detailsCards.find((line) => line.cardName === name)?.victoryPoint;
}

describe('MarsBotScoring', () => {
  for (const run of [
    {awardValue: 2, expected: 0},
    {awardValue: 3, expected: 5},
    {awardValue: 4, expected: 5},
  ]) {
    it('scores 5 VP for each funded award MarsBot ties or leads: ' + JSON.stringify(run), () => {
      const {game, human, marsBot} = setup({}, {Thermalist: run.awardValue});
      human.heat = 3;
      game.fundedAwards.push({player: human, award: new Thermalist()});

      expect(calculateVictoryPoints(marsBot.player, marsBot).awards).eq(run.expected);
    });
  }

  it('lists the awards MarsBot scores', () => {
    const {game, human, marsBot} = setup({}, {Banker: 1});
    game.fundedAwards.push({player: human, award: new Banker()});

    const vp = calculateVictoryPoints(marsBot.player, marsBot);

    const expectedDetails = [{
      message: '${0} place for ${1} award (funded by ${2})',
      messageArgs: ['1st', 'Banker', human.name],
      victoryPoint: 5,
    }];
    expect(vp.detailsAwards).deep.eq(expectedDetails);
  });

  it("scores 1 VP for each space next to the Neural Instance that the player doesn't hold", () => {
    const {game, human, botPlayer, marsBot: withoutTile} = setup();
    const space = inlandSpace(withoutTile);
    const marsBot = fakeMarsBot({...withoutTile, neuralInstanceSpace: space});
    const [first, second] = game.board.getAdjacentSpaces(space);
    game.simpleAddTile(human, first, {tileType: TileType.GREENERY});
    game.simpleAddTile(botPlayer, second, {tileType: TileType.GREENERY});

    expect(lineVP(marsBot, 'Neural Instance')).eq(5);
  });

  it('scores no Neural Instance VP before MarsBot places it', () => {
    const {marsBot} = setup();

    expect(lineVP(marsBot, 'Neural Instance')).is.undefined;
  });

  for (const run of [
    {generation: 1, expected: 2},
    {generation: 19, expected: 17},
    {generation: 20, expected: undefined},
  ]) {
    it("turns MarsBot's M€ into VP at the generation's rate: " + JSON.stringify(run), () => {
      const {game, marsBot} = setup({megacredits: 17});
      game.generation = run.generation;

      expect(lineVP(marsBot, 'M€ to VP')).eq(run.expected);
    });
  }

  for (const run of [
    {generation: 12, prelude: false, expected: 8},
    {generation: 13, prelude: false, expected: 7},
    {generation: 19, prelude: false, expected: 1},
    {generation: 20, prelude: false, expected: undefined},
    {generation: 10, prelude: true, expected: 8},
    {generation: 11, prelude: true, expected: 7},
    {generation: 17, prelude: true, expected: 1},
    {generation: 18, prelude: true, expected: undefined},
  ]) {
    it('reads the M€ per VP table: ' + JSON.stringify(run), () => {
      const [game] = testGame(2, {expansions: {prelude: run.prelude}});
      game.generation = run.generation;

      expect(MarsBotScoring.currentMcPerVP(game)).eq(run.expected);
    });
  }

  for (const run of [
    {difficulty: Difficulty.EASY, expected: undefined},
    {difficulty: Difficulty.NORMAL, expected: undefined},
    {difficulty: Difficulty.HARD, expected: 2},
    {difficulty: Difficulty.BRUTAL, expected: 2},
  ] as const) {
    it('scores the played cards with a VP icon that is not negative on Hard and Brutal: ' + JSON.stringify(run), () => {
      // No icon, a negative one, a fixed one and a per-resource one
      const playedProjectCards = [new Mine(), new NuclearZone(), new DustSeals(), new Birds()];
      const {marsBot} = setup({difficulty: run.difficulty, playedProjectCards});

      expect(lineVP(marsBot, 'Card VP (hard mode)')).eq(run.expected);
    });
  }

  for (const run of [
    {colonyVP: true, colonies: true, venus: true, expected: 3},
    {colonyVP: true, colonies: true, venus: false, expected: 3},
    {colonyVP: false, colonies: true, venus: true, expected: undefined},
    {colonyVP: true, colonies: false, venus: true, expected: undefined},
  ] as const) {
    it("scores 1 VP for each 2 of MarsBot's leftover resources and floaters with the house rule: " + JSON.stringify(run), () => {
      const {colonyVP, colonies, venus} = run;
      const [game] = testGame(1, {automa: {enabled: true, colonyVP}, expansions: {colonies, venus}});
      const marsBot = game.marsBot!;
      marsBot.shippingBoard.add(ColonyName.CERES, 3);
      marsBot.addFloaters(4);

      expect(lineVP(marsBot, 'Leftover resources')).eq(run.expected);
    });
  }

  for (const run of [
    {generation: 12, expected: 2},
    {generation: 20, expected: 17},
    {generation: 25, expected: 17},
  ] as const) {
    it('keeps turning M€ into VP without a generation limit: ' + JSON.stringify(run), () => {
      const [game] = testGame(1, {automa: {enabled: true, noGenerationLimit: true}});
      const marsBot = game.marsBot!;
      marsBot.megacredits = 17;
      game.generation = run.generation;

      expect(lineVP(marsBot, 'M€ to VP')).eq(run.expected);
    });
  }

  it('adds its own VP to what every player scores', () => {
    const {game, human, botPlayer, marsBot} = setup({megacredits: 16, corpVictoryPoints: () => 4});
    game.claimedMilestones.push({player: botPlayer, milestone: new Terraformer()});
    Turmoil.getTurmoil(game).chairman = botPlayer;
    game.phase = Phase.END;
    game.fundedAwards.push({player: human, award: new Banker()});

    const vp = calculateVictoryPoints(marsBot.player, marsBot);

    expect(vp.victoryPoints).eq(2 + 1 + 4);
    expect(vp.total).eq(20 + 5 + 5 + 2 + 1 + 4);
  });

  for (const run of [
    {difficulty: Difficulty.EASY, expected: undefined},
    {difficulty: Difficulty.NORMAL, expected: undefined},
    {difficulty: Difficulty.HARD, expected: 2},
    {difficulty: Difficulty.BRUTAL, expected: 2},
  ] as const) {
    it('scores the played cards with a VP icon that is not negative on Hard and Brutal: ' + JSON.stringify(run), () => {
      // No icon, a negative one, a fixed one and a per-resource one
      const playedProjectCards = [new Mine(), new NuclearZone(), new DustSeals(), new Birds()];
      const {marsBot} = setup({difficulty: run.difficulty, playedProjectCards});

      expect(lineVP(marsBot, 'Card VP (hard mode)')).eq(run.expected);
    });
  }

  for (const run of [
    {automa: true, expected: {human: ['Turmoil Points', 'Beam From A Thorium Asteroid'], other: ['Turmoil Points', 'M€ to VP']}},
    {automa: false, expected: {human: ['Beam From A Thorium Asteroid', 'Turmoil Points'], other: ['Turmoil Points']}},
  ] as const) {
    it('lists Turmoil points first only in a MarsBot game ' + JSON.stringify(run), () => {
      const [game, human] = testGame(run.automa ? 1 : 2, {automa: {enabled: run.automa}, expansions: {turmoil: true}});
      const other = game.playersPlusMarsBot[1];
      human.playedCards.push(new BeamFromAThoriumAsteroid());
      const turmoil = Turmoil.getTurmoil(game);
      turmoil.chairman = human;
      turmoil.parties[0].partyLeader = other;
      if (game.marsBot !== undefined) {
        game.marsBot.megacredits = 100;
      }
      game.phase = Phase.END;

      // MarsBot's own list comes from MarsBot, not from its player
      const otherVP = (game.marsBot ?? other).getVictoryPoints();
      const names = (vp: VictoryPointsBreakdown) => vp.detailsCards.map((detail) => detail.cardName);

      expect(names(human.getVictoryPoints())).deep.eq(run.expected.human);
      expect(names(otherVP)).deep.eq(run.expected.other);
    });
  }
});
