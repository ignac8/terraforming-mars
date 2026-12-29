import {Resource} from '../../src/common/Resource';
import {BonusCardName} from '../../src/common/automa/BonusCardName';
import {expect} from 'chai';
import {ColonyName} from '@/common/colonies/ColonyName';
import {THARSIS_MARSBOT_BOARD} from '@/server/automa/boards/TharsisMarsBot';
import {MarsBotBonusCard} from '@/server/automa/bonusCards/MarsBotBonusCard';
import {MarsBotBonusCards} from '@/server/automa/bonusCards/MarsBotBonusCards';
import {Banker} from '@/server/awards/Banker';
import {Landlord} from '@/server/awards/Landlord';
import {Ganymede} from '@/server/colonies/Ganymede';
import {Luna} from '@/server/colonies/Luna';
import {TestGameOptions, testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {IGame} from '../../src/server/IGame';
import {MarsBot} from '../../src/server/automa/MarsBot';
import {BoardName} from '../../src/common/boards/BoardName';
import {TileType} from '../../src/common/TileType';
import {fakeCard, maxOutOceans, setOxygenLevel, setTemperature} from '../TestingUtils';
import {Difficulty} from '@/common/automa/AutomaTypes';
import {Briber} from '@/server/milestones/Briber';
import {Gardener} from '@/server/milestones/Gardener';
import {Mayor} from '@/server/milestones/Mayor';

function createAutomaGame(difficulty: Difficulty = Difficulty.NORMAL): {game: IGame, human: TestPlayer, marsBot: MarsBot} {
  const [game, human] = testGame(1, {
    automa: {enabled: true, difficulty: difficulty},
    boardName: BoardName.THARSIS,
  });

  expect(game.marsBot).to.not.be.undefined;

  return {game, human, marsBot: game.marsBot!};
}

describe('MarsBot', () => {
  function newMarsBot(options: Partial<TestGameOptions> = {}): MarsBot {
    const [game] = testGame(1, {...options, automa: {enabled: true, ...options.automa}});
    return new MarsBot(game, THARSIS_MARSBOT_BOARD);
  }

  describe('Setup', () => {
    it('creates MarsBot when automa is enabled', () => {
      const {marsBot} = createAutomaGame();
      expect(marsBot).to.not.be.undefined;
      expect(marsBot.player.name).to.eq('MarsBot');
    });

    it('MarsBot starts with TR 20', () => {
      const {marsBot} = createAutomaGame();
      expect(marsBot.player.terraformRating).to.eq(20);
    });

    it('human player starts with TR 20 (not 14 like normal solo)', () => {
      const {human} = createAutomaGame();
      expect(human.terraformRating).to.eq(20);
    });

    it('MarsBot has initial action deck of 4 cards', () => {
      const {marsBot} = createAutomaGame();
      expect(marsBot.actionDeck.cards.length).to.eq(4);
    });

    it('milestones are not disabled in automa games', () => {
      const {game} = createAutomaGame();
      expect(game.allMilestonesClaimed()).to.be.false;
    });

    it('awards are not disabled in automa games', () => {
      const {game} = createAutomaGame();
      expect(game.allAwardsFunded()).to.be.false;
    });

    it('no neutral player cities in automa mode', () => {
      const {game} = createAutomaGame();
      // The solo rules have the neutral player place 2 cities and 2 greeneries. Automa games skip that.
      const neutralTiles = game.board.spaces.filter((s) =>
        s.player !== undefined && s.player.name === 'neutral',
      );
      expect(neutralTiles.length).to.eq(0);
    });
  });

  describe('Action Deck', () => {
    it('builds research action deck with 4 cards (3 project + 1 bonus)', () => {
      const {marsBot} = createAutomaGame();
      marsBot.actionDeck.buildResearchDeck();
      expect(marsBot.actionDeck.cards.length).to.eq(4);
    });

    it('brutal mode builds with 5 cards (4 project + 1 bonus)', () => {
      const {marsBot} = createAutomaGame(Difficulty.BRUTAL);
      marsBot.actionDeck.buildResearchDeck();
      expect(marsBot.actionDeck.cards.length).to.eq(5);
    });
  });

  describe('Turn Resolution', () => {
    it('MarsBot passes when action deck is empty', () => {
      const {game, marsBot} = createAutomaGame();
      marsBot.actionDeck.cards = [];

      const passedBefore = game.hasPassedThisActionPhase(marsBot.player);
      expect(passedBefore).to.be.false;

      marsBot.takeTurn();

      const passedAfter = game.hasPassedThisActionPhase(marsBot.player);
      expect(passedAfter).to.be.true;
    });

    it('MarsBot action deck has cards after setup', () => {
      const {marsBot} = createAutomaGame();
      expect(marsBot.actionDeck.cards.length).to.eq(4);
    });
  });

  describe('Track Operations', () => {
    it('regressTrack reduces track position', () => {
      const {marsBot} = createAutomaGame();
      // Advance Track 1 to position 3
      const track = marsBot.marsBotBoard.tracks[0];
      track.advance(); // 1
      track.advance(); // 2
      track.advance(); // 3
      expect(track.position).to.eq(3);

      marsBot.player.production.add(Resource.STEEL, -1); // Steel maps to Track 1
      expect(track.position).to.eq(2);
    });

    it('regressTrack maps production types correctly', () => {
      const {marsBot} = createAutomaGame();
      // Advance all tracks to position 1
      for (let i = 0; i < 7; i++) {
        marsBot.marsBotBoard.tracks[i].advance();
      }

      marsBot.player.production.add(Resource.TITANIUM, -1); // → Track 2 (Space)
      expect(marsBot.marsBotBoard.tracks[1].position).to.eq(0);

      marsBot.player.production.add(Resource.MEGACREDITS, -1); // → Track 3 (Event)
      expect(marsBot.marsBotBoard.tracks[2].position).to.eq(0);

      marsBot.player.production.add(Resource.ENERGY, -1); // → Track 5 (Energy)
      expect(marsBot.marsBotBoard.tracks[4].position).to.eq(0);

      marsBot.player.production.add(Resource.HEAT, -1); // → Track 6 (Earth)
      expect(marsBot.marsBotBoard.tracks[5].position).to.eq(0);

      marsBot.player.production.add(Resource.PLANTS, -1); // → Track 7 (Plant)
      expect(marsBot.marsBotBoard.tracks[6].position).to.eq(0);
    });
  });

  describe('Scoring', () => {
    it('calculates TR-only VP', () => {
      const {marsBot} = createAutomaGame();
      const vp = marsBot.getVictoryPoints();
      expect(vp.terraformRating).to.eq(20);
      expect(vp.total).to.be.gte(20);
    });

    it('instant win at generation 20', () => {
      const {game, marsBot} = createAutomaGame();
      game.generation = 20;
      expect(marsBot.isInstantWin()).to.be.true;
    });

    it('no instant win before generation 20', () => {
      const {game, marsBot} = createAutomaGame();
      game.generation = 19;
      expect(marsBot.isInstantWin()).to.be.false;
    });
  });

  describe('Game End', () => {
    it('game is over at generation 20 in automa mode', () => {
      const {game} = createAutomaGame();
      game.generation = 20;
      expect(game.gameIsOver()).to.be.true;
    });

    it('game is over when Mars is terraformed', () => {
      const {game} = createAutomaGame();
      // Set all global params to max
      setOxygenLevel(game, 14);
      setTemperature(game, 8);
      const oceanSpaces = game.board.getAvailableSpacesForOcean(game.players[0]);
      for (let i = 0; i < 9 && i < oceanSpaces.length; i++) {
        game.simpleAddTile(game.players[0], oceanSpaces[i], {tileType: TileType.OCEAN});
      }
      expect(game.marsIsTerraformed()).to.be.true;
      expect(game.gameIsOver()).to.be.true;
    });
  });

  describe('Bonus card members', () => {
    it('maybeAdvanceTrack leaves a maxed track where it is, with no Failed Action', () => {
      const {marsBot} = createAutomaGame();
      const power = marsBot.marsBotBoard.tracks[4];
      const max = power.definition.layout.length - 1;
      power.position = max;

      marsBot.maybeAdvanceTrack(4);

      expect(power.position).to.eq(max);
      expect(marsBot.megacredits).to.eq(0);
    });

    for (const run of [
      {megacredits: 20, expected: {lost: 5, left: 15}},
      {megacredits: 2, expected: {lost: 2, left: 0}},
    ] as const) {
      it('loseMc takes up to the amount, stopping at zero: ' + JSON.stringify(run), () => {
        const {marsBot} = createAutomaGame();
        marsBot.megacredits = run.megacredits;

        const lost = marsBot.loseMc(5);

        expect(lost).to.eq(run.expected.lost);
        expect(marsBot.megacredits).to.eq(run.expected.left);
      });
    }

    for (const run of [
      {temperature: -30, oxygen: 0, oceans: 0, expected: {temperature: -28, oxygen: 0, oceans: 0}},
      {temperature: 0, oxygen: 0, oceans: 0, expected: {temperature: 0, oxygen: 1, oceans: 0}},
      {temperature: 0, oxygen: 9, oceans: 0, expected: {temperature: 0, oxygen: 9, oceans: 1}},
      // Oxygen and temperature both have 9 steps left, though temperature is further along
      {temperature: -10, oxygen: 5, oceans: 9, expected: {temperature: -10, oxygen: 6, oceans: 9}},
    ] as const) {
      it('advanceFurthestParameter raises the parameter with the most steps left: ' + JSON.stringify(run), () => {
        const {game, human, marsBot} = createAutomaGame();
        setTemperature(game, run.temperature);
        setOxygenLevel(game, run.oxygen);
        maxOutOceans(human, run.oceans);

        marsBot.advanceFurthestParameter(BonusCardName.LOBBYISTS);

        const parameters = {
          temperature: game.getTemperature(),
          oxygen: game.getOxygenLevel(),
          oceans: game.board.getOceanSpaces().length,
        };
        expect(parameters).deep.eq(run.expected);
      });
    }

    for (const run of [
      {allowCorpIntercept: true, expected: -30},
      {allowCorpIntercept: false, expected: -28},
    ] as const) {
      it('advanceFurthestParameter lets a corp cancel the raise only when allowed: ' + JSON.stringify(run), () => {
        const {game, marsBot} = createAutomaGame();
        marsBot.interceptsParameterRaise = () => true;

        marsBot.advanceFurthestParameter(BonusCardName.GOVERNMENT_INTERVENTION, run.allowCorpIntercept);

        expect(game.getTemperature()).to.eq(run.expected);
      });
    }

    for (const run of [
      {accepted: ['21'], expected: {placed: true, oxygen: 1}},
      {accepted: [], expected: {placed: false, oxygen: 0}},
    ] as const) {
      it('maybePlaceGreenery places a greenery only on a space the filter accepts, raising the oxygen: ' + JSON.stringify(run), () => {
        const {game, marsBot} = createAutomaGame();
        const accepted: ReadonlyArray<string> = run.accepted;

        const placed = marsBot.maybePlaceGreenery((space) => accepted.includes(space.id));

        const greeneryIds = game.board.getGreeneries(marsBot.player).map((space) => space.id);
        expect(greeneryIds).deep.eq(accepted);
        expect(game.getOxygenLevel()).to.eq(run.expected.oxygen);
        expect(placed).to.eq(run.expected.placed);
      });
    }

    it('withoutTRorMcGain takes back the TR and M€ the action gives', () => {
      const {marsBot} = createAutomaGame();
      const tr = marsBot.player.terraformRating;

      marsBot.withoutTRorMcGain(() => {
        marsBot.player.increaseTerraformRating(2);
        marsBot.gainMc(6);
      });

      expect(marsBot.player.terraformRating).to.eq(tr);
      expect(marsBot.megacredits).to.eq(0);
    });

    it('withoutMcGain leaves M€ the action spends spent', () => {
      const {marsBot} = createAutomaGame();
      marsBot.megacredits = 10;

      marsBot.withoutMcGain(() => marsBot.loseMc(4));

      expect(marsBot.megacredits).to.eq(6);
    });
  });

  it('breakTie picks at random with no project card left', () => {
    const marsBot = newMarsBot();
    marsBot.game.projectDeck.drawPile = [];
    marsBot.game.projectDeck.discardPile = [];

    expect(['a', 'b', 'c']).includes(marsBot.breakTie(['a', 'b', 'c']));
  });

  it('gains M€, and loses no more than it has', () => {
    const gained = 4;
    const marsBot = newMarsBot();

    marsBot.gainMc(gained);
    marsBot.gainMc(-1);

    expect(marsBot.megacredits).eq(gained);
    expect(marsBot.loseMc(gained + 3)).eq(gained);
    expect(marsBot.megacredits).eq(0);
  });

  it('raises and lowers its TR', () => {
    const marsBot = newMarsBot();
    const tr = marsBot.player.terraformRating;

    marsBot.raiseTR(3);
    marsBot.raiseTR(-1);

    expect(marsBot.player.terraformRating).eq(tr + 2);
  });

  for (const run of [
    {options: {expansions: {venus: true}}, floaters: 2, titan: 0},
    {options: {expansions: {colonies: true}}, floaters: 0, titan: 2},
    {options: {expansions: {venus: true, colonies: true}}, floaters: 2, titan: 0},
  ]) {
    it(`keeps floaters where the expansions put them, ${JSON.stringify(run)}`, () => {
      const marsBot = newMarsBot(run.options);

      marsBot.addFloaters(3);
      marsBot.spendFloaters(1);

      expect(marsBot.floaters).eq(run.floaters);
      expect(marsBot.shippingBoard.get(ColonyName.TITAN)).eq(run.titan);
    });
  }

  for (const options of [{expansions: {venus: true}}, {expansions: {colonies: true}}]) {
    it(`cannot spend more floaters than it has, ${JSON.stringify(options)}`, () => {
      const marsBot = newMarsBot(options);
      marsBot.addFloaters(1);

      expect(() => marsBot.spendFloaters(2)).to.throw(/spends 2 floaters but has 1/);
    });
  }

  for (const run of [
    {temperature: -30, steps: 2, raises: 2},
    {temperature: 6, steps: 2, raises: 1},
    {temperature: 8, steps: 1, raises: 0},
  ] as const) {
    it(`counts the temperature steps it raises, ${JSON.stringify(run)}`, () => {
      const marsBot = newMarsBot();
      setTemperature(marsBot.game, run.temperature);

      marsBot.raiseTemperature(run.steps);

      expect(marsBot.temperatureRaises).eq(run.raises);
    });
  }

  for (const run of [
    {temperature: -30, raisedTemperature: -28, raisedOxygen: 0}, // 19 temperature steps left, 14 oxygen
    {temperature: 0, raisedTemperature: 0, raisedOxygen: 1}, // 4 temperature steps left, 14 oxygen
  ]) {
    it(`raises the parameter furthest from completion, ${JSON.stringify(run)}`, () => {
      const marsBot = newMarsBot();
      setTemperature(marsBot.game, run.temperature);

      expect(marsBot.advanceFurthestParameter(BonusCardName.LOBBYISTS)).is.true;

      expect(marsBot.game.getTemperature()).eq(run.raisedTemperature);
      expect(marsBot.game.getOxygenLevel()).eq(run.raisedOxygen);
    });
  }

  it('places a greenery and raises the oxygen', () => {
    const marsBot = newMarsBot();

    expect(marsBot.maybePlaceGreenery()).is.true;

    expect(marsBot.game.board.getGreeneries(marsBot.player)).has.length(1);
    expect(marsBot.game.getOxygenLevel()).eq(1);
  });

  it('places a greenery only where the filter accepts', () => {
    const marsBot = newMarsBot();

    expect(marsBot.maybePlaceGreenery(() => false)).is.false;

    expect(marsBot.game.board.getGreeneries(marsBot.player)).is.empty;
  });

  it('scores an award by its MarsBot rule, else as a player would', () => {
    const marsBot = newMarsBot();
    marsBot.marsBotBoard.tracks[0].position = 3;
    marsBot.maybePlaceGreenery();

    expect(marsBot.awardValue(new Banker())).eq(3);
    expect(marsBot.awardValue(new Landlord())).eq(1);
  });

  it('gives back TR and M€ gained under Government Intervention, keeping what it may keep', () => {
    const megacredits = 4;
    const kept = 2;
    const marsBot = newMarsBot();
    marsBot.megacredits = megacredits;
    const tr = marsBot.player.terraformRating;

    marsBot.withoutTRorMcGain(() => {
      marsBot.raiseTR(1);
      marsBot.gainMc(5);
      marsBot.mcKeptThroughIntervention = kept;
    });

    expect(marsBot.player.terraformRating).eq(tr);
    expect(marsBot.megacredits).eq(megacredits + kept);
    expect(marsBot.mcKeptThroughIntervention).is.undefined;
  });

  it('resolves a bonus card by name', () => {
    const marsBot = newMarsBot();
    const tr = marsBot.player.terraformRating;

    marsBot.resolveBonusCard(BonusCardName.GOVERNMENT_SUBSIDY);

    expect(marsBot.player.terraformRating).eq(tr + 1);
  });

  for (const run of [
    {card: BonusCardName.GOVERNMENT_SUBSIDY, plants: 0, destroyed: 0, discardPile: [BonusCardName.GOVERNMENT_SUBSIDY]},
    // Meteor Shower is destroyed when the player loses 3 plants or more
    {card: BonusCardName.METEOR_SHOWER, plants: 5, destroyed: 1, discardPile: []},
  ]) {
    it(`discards the bonus card it draws, or counts it destroyed, ${JSON.stringify(run)}`, () => {
      const marsBot = newMarsBot();
      marsBot.bonusDeck.drawPile = [MarsBotBonusCards.create(run.card)];
      marsBot.humanPlayer.plants = run.plants;

      marsBot.maybeDrawAndResolveBonusCard();

      expect(marsBot.destroyedBonusCards).eq(run.destroyed);
      expect(marsBot.bonusDeck.serialize()).deep.eq({drawPile: [], discardPile: run.discardPile});
    });
  }

  it('puts a bonus card at the bottom of the bonus deck', () => {
    const marsBot = newMarsBot();
    marsBot.bonusDeck.drawPile = [MarsBotBonusCards.create(BonusCardName.METEOR_SHOWER)];

    marsBot.addBonusCardToBottomOfBonusDeck(BonusCardName.INVESTORS);

    expect(marsBot.bonusDeck.serialize().drawPile).deep.eq([BonusCardName.INVESTORS, BonusCardName.METEOR_SHOWER]);
  });

  for (const run of [
    {expansions: {turmoil: true}, expected: BonusCardName.PARTY_POLITICS},
    {expansions: {colonies: true}, expected: BonusCardName.SHIPPING_LINES},
  ]) {
    it("builds an action deck with no corp's cards, " + JSON.stringify(run), () => {
      const marsBot = newMarsBot({expansions: run.expansions});
      marsBot.game.generation = 2;
      marsBot.bonusDeck.drawPile = [];

      marsBot.actionDeck.buildResearchDeck();

      const bonusCards = marsBot.actionDeck.cards.filter((card) => card instanceof MarsBotBonusCard);
      expect(bonusCards).deep.eq([MarsBotBonusCards.create(run.expected)]);
    });
  }

  it('keeps corp state, 0 until set', () => {
    const marsBot = newMarsBot();

    expect(marsBot.getCorpState('plantResources')).eq(0);
    marsBot.setCorpState('plantResources', 2);
    expect(marsBot.getCorpState('plantResources')).eq(2);
  });

  it('leaves a track at its end where it is', () => {
    const marsBot = newMarsBot();
    const track = marsBot.marsBotBoard.tracks[0];
    const end = track.definition.layout.length - 1;
    track.position = end;

    marsBot.maybeAdvanceTrack(0);

    expect(track.position).eq(end);
  });

  /** Returns a bot in a game with only the Luna and Ganymede tiles, since a colony on Europa places an ocean. */
  function newMarsBotWithColonyTiles(botOnBothTiles: boolean): MarsBot {
    const marsBot = newMarsBot();
    const tiles = [new Luna(), new Ganymede()];
    if (botOnBothTiles) {
      for (const tile of tiles) {
        tile.colonies.push(marsBot.player.id);
      }
    }
    marsBot.game.colonies = tiles;
    return marsBot;
  }

  function botColonyCount(marsBot: MarsBot): number {
    return marsBot.game.colonies.filter((colony) => colony.colonies.includes(marsBot.player.id)).length;
  }

  for (const run of [
    {botOnBothTiles: false, expected: true},
    {botOnBothTiles: true, expected: false},
  ]) {
    it('knows whether a colony tile has room, ' + JSON.stringify(run), () => {
      const marsBot = newMarsBotWithColonyTiles(run.botOnBothTiles);

      expect(marsBot.canPlaceColony()).eq(run.expected);
    });
  }

  for (const run of [
    {botOnBothTiles: false, expected: {placed: true, coloniesAdded: 1}},
    {botOnBothTiles: true, expected: {placed: false, coloniesAdded: 0}},
  ]) {
    it('builds a colony only when a tile has room, ' + JSON.stringify(run), () => {
      const marsBot = newMarsBotWithColonyTiles(run.botOnBothTiles);
      const before = botColonyCount(marsBot);

      expect(marsBot.maybePlaceRandomColony()).eq(run.expected.placed);

      expect(botColonyCount(marsBot)).eq(before + run.expected.coloniesAdded);
    });
  }

  // The count starts at 1 on the first option and wraps around. A cost of 0 picks the last one.
  for (const run of [
    {cost: 1, expected: 'a'},
    {cost: 3, expected: 'c'},
    {cost: 4, expected: 'a'},
    {cost: 26, expected: 'b'},
    {cost: 0, expected: 'c'},
  ] as const) {
    it('breakTie ' + JSON.stringify(run), () => {
      const marsBot = newMarsBot();
      marsBot.game.projectDeck.drawPile.push(fakeCard({cost: run.cost}));

      expect(marsBot.breakTie(['a', 'b', 'c'])).eq(run.expected);
    });
  }

  it('breakTie picks an option when no project card is left', () => {
    const marsBot = newMarsBot();
    marsBot.game.projectDeck.drawPile = [];
    marsBot.game.projectDeck.discardPile = [];

    expect(marsBot.breakTie(['a', 'b', 'c'])).is.oneOf(['a', 'b', 'c']);
  });

  for (const run of [
    {difficulty: Difficulty.EASY, expected: 3},
    {difficulty: Difficulty.NORMAL, expected: 5},
    {difficulty: Difficulty.HARD, expected: 5},
    {difficulty: Difficulty.BRUTAL, expected: 5},
  ] as const) {
    it('pays the Failed Action M€ of its difficulty, ' + JSON.stringify(run), () => {
      const marsBot = newMarsBot({automa: {enabled: true, difficulty: run.difficulty}});

      expect(marsBot.failedActionMc).eq(run.expected);
    });
  }

  for (const run of [
    {difficulty: Difficulty.EASY, expected: -2},
    {difficulty: Difficulty.NORMAL, expected: 3},
    {difficulty: Difficulty.HARD, expected: 3},
    {difficulty: Difficulty.BRUTAL, expected: 3},
  ] as const) {
    it('lowers its award values on Easy, ' + JSON.stringify(run), () => {
      const marsBot = newMarsBot({automa: {enabled: true, difficulty: run.difficulty}});
      marsBot.marsBotBoard.tracks[0].position = 3;

      expect(marsBot.awardValue(new Banker())).eq(run.expected);
    });
  }

  for (const run of [
    {difficulty: Difficulty.EASY, claimed: 1, megacredits: 16, expected: {claimed: 1, megacredits: 16}},
    {difficulty: Difficulty.NORMAL, claimed: 1, megacredits: 16, expected: {claimed: 1, megacredits: 16}},
    {difficulty: Difficulty.HARD, claimed: 1, megacredits: 16, expected: {claimed: 3, megacredits: 0}},
    {difficulty: Difficulty.BRUTAL, claimed: 1, megacredits: 16, expected: {claimed: 3, megacredits: 0}},
    {difficulty: Difficulty.HARD, claimed: 1, megacredits: 7, expected: {claimed: 1, megacredits: 7}},
    {difficulty: Difficulty.HARD, claimed: 0, megacredits: 16, expected: {claimed: 0, megacredits: 16}},
  ] as const) {
    it("claims a milestone on each generation's first turn on Hard and Brutal, " + JSON.stringify(run), () => {
      const marsBot = newMarsBot({automa: {enabled: true, difficulty: run.difficulty}});
      if (run.claimed === 1) {
        marsBot.game.claimedMilestones.push({player: marsBot.humanPlayer, milestone: new Gardener()});
      }
      // MarsBot meets Terraformer and Mayor
      marsBot.raiseTR(35 - marsBot.player.terraformRating);
      marsBot.placeCity();
      marsBot.placeCity();
      marsBot.placeCity();
      marsBot.megacredits = run.megacredits;
      marsBot.game.playerIsFinishedTakingActions = () => {};

      marsBot.takeTurn();
      marsBot.game.generation++;
      marsBot.takeTurn();

      const actual = {claimed: marsBot.game.claimedMilestones.length, megacredits: marsBot.megacredits};
      expect(actual).deep.eq(run.expected);
    });
  }

  it('claims no second milestone on the first turn when reloaded in the middle of a generation', () => {
    const marsBot = newMarsBot({automa: {enabled: true, difficulty: Difficulty.HARD}});
    const game = marsBot.game;
    game.claimedMilestones.push({player: marsBot.humanPlayer, milestone: new Gardener()});
    // MarsBot meets Terraformer and Mayor
    marsBot.raiseTR(35 - marsBot.player.terraformRating);
    marsBot.placeCity();
    marsBot.placeCity();
    marsBot.placeCity();
    marsBot.megacredits = 16;
    game.playerIsFinishedTakingActions = () => {};
    marsBot.takeTurn();
    expect(game.claimedMilestones).has.length(2);
    const reloaded = new MarsBot(game, THARSIS_MARSBOT_BOARD);
    reloaded.restoreState(marsBot.serialize());

    reloaded.takeTurn();

    expect(game.claimedMilestones).has.length(2);
  });

  for (const run of [
    {megacredits: 19, expected: {claimed: 2, megacredits: 19}},
    {megacredits: 20, expected: {claimed: 3, megacredits: 0}},
  ]) {
    it("pays Briber's 12 M€ on top of the Hard mode 8 M€, " + JSON.stringify(run), () => {
      const marsBot = newMarsBot({automa: {enabled: true, difficulty: Difficulty.HARD}});
      marsBot.game.milestones = [new Briber()];
      marsBot.game.claimedMilestones.push(
        {player: marsBot.humanPlayer, milestone: new Gardener()},
        {player: marsBot.humanPlayer, milestone: new Mayor()});
      marsBot.megacredits = run.megacredits;
      marsBot.game.playerIsFinishedTakingActions = () => {};

      marsBot.takeTurn();

      const actual = {claimed: marsBot.game.claimedMilestones.length, megacredits: marsBot.megacredits};
      expect(actual).deep.eq(run.expected);
    });
  }
});
