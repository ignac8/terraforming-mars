import {expect} from 'chai';
import {BonusCardName} from '@/common/automa/BonusCardName';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {definedOrThrow, asArray} from '@/common/utils/utils';
import {SerializedGame} from '@/server/SerializedGame';
import {MarsBotCorps} from '@/server/automa/corps/MarsBotCorps';
import {CrediCor} from '@/server/cards/corporation/CrediCor';
import {HeadStart} from '@/server/cards/promo/HeadStart';
import {newProjectCard} from '@/server/createCard';
import {Phase} from '@/common/Phase';
import {MAX_OXYGEN_LEVEL, MAX_TEMPERATURE, MIN_TEMPERATURE} from '@/common/constants';
import {BoardName} from '@/common/boards/BoardName';
import {SpaceBonus} from '@/common/boards/SpaceBonus';
import {Tag} from '@/common/cards/Tag';
import {ColonyDeserializer} from '@/server/colonies/ColonyDeserializer';
import {TileType} from '@/common/TileType';
import {Payment} from '@/common/inputs/Payment';
import {Units} from '@/common/Units';
import {cast, toName} from '@/common/utils/utils';
import {Game} from '@/server/Game';
import {IGame} from '@/server/IGame';
import {MarsBot} from '@/server/automa/MarsBot';
import {newPrelude} from '@/server/createCard';
import {SelectCard} from '@/server/inputs/SelectCard';
import {Hoverlord} from '@/server/milestones/Hoverlord';
import {Builder} from '@/server/milestones/Builder';
import {Gardener} from '@/server/milestones/Gardener';
import {Mayor} from '@/server/milestones/Mayor';
import {Thermalist} from '@/server/awards/Thermalist';
import {Board} from '@/server/boards/Board';
import {Space} from '@/server/boards/Space';
import {Philares} from '@/server/cards/promo/Philares';
import {OrOptions} from '@/server/inputs/OrOptions';
import {SelectResources} from '@/server/inputs/SelectResources';
import {SelectSpace} from '@/server/inputs/SelectSpace';
import {TestPlayer} from '../TestPlayer';
import {TestGameOptions, testGame} from '../TestGame';
import {maxOutOceans, runAllActions, setOxygenLevel, setTemperature, setVenusScaleLevel} from '../TestingUtils';
import {setTrack} from './FakeMarsBot';

describe('AutomaGameHooks', () => {
  let game: IGame;
  let human: TestPlayer;
  let marsBot: MarsBot;

  beforeEach(() => {
    [game, human] = testGame(1, {automa: {enabled: true}});
    marsBot = game.marsBot!;
  });

  const chooseCorp = MarsBotCorps.choose;

  afterEach(() => {
    MarsBotCorps.choose = chooseCorp;
  });

  function newCorp(name: CardName) {
    return definedOrThrow(MarsBotCorps.get(name));
  }

  /** Starts a game with `options` in which MarsBot's random corporation is `corp`, and returns the cards it can't be. */
  function newCorpGame(corp: CardName, options: Partial<TestGameOptions>): Array<CardName> {
    const excluded: Array<CardName> = [];
    MarsBotCorps.choose = (humanCorp) => {
      excluded.push(...asArray(humanCorp));
      return newCorp(corp);
    };
    [game, human] = testGame(1, {automa: {enabled: true}, ...options});
    marsBot = game.marsBot!;
    human.pickedCorporationCard = new CrediCor();
    // A loaded game goes back to the first research phase unless the corporation is in play
    human.playedCards.push(human.pickedCorporationCard);
    return excluded;
  }

  function actionDeckNames() {
    return marsBot.actionDeck.cards.map((card) => card.name);
  }

  /** Ends the human's turn, passing for the generation with `pass`. */
  function endTurn(pass: boolean): void {
    human.popWaitingFor();
    if (pass) {
      human.pass();
    }
    game.playerIsFinishedTakingActions();
  }

  function spaceWithBonus(board: Board, bonus: SpaceBonus): Space {
    return board.spaces.find((space) => space.bonus.includes(bonus))!;
  }

  /** Buys no cards in the research phase. */
  function skipResearch(): void {
    human.popWaitingFor();
    game.playerIsFinishedWithResearchPhase(human);
  }

  for (const run of [
    {preludes: [CardName.ALLIED_BANK, CardName.SUPPLIER], headStartActions: 0},
    {preludes: [CardName.ALLIED_BANK, CardName.HEAD_START], headStartActions: 2},
  ] as const) {
    it('gives the human the first action after the preludes, ' + JSON.stringify(run), () => {
      human.popWaitingFor();
      human.preludeCardsInHand.push(...run.preludes.map((name) => newPrelude(name)!));
      human.megaCredits = 30;
      game.playerIsFinishedWithResearchPhase(human);
      for (const name of run.preludes) {
        cast(human.getWaitingFor(), SelectCard);
        human.process({type: 'card', cards: [name]});
        runAllActions(game);
      }
      for (let i = 0; i < run.headStartActions; i++) {
        // The second option is the standard projects.
        human.process({type: 'or', index: 1, response: {
          type: 'projectCard', card: CardName.POWER_PLANT_STANDARD_PROJECT, payment: Payment.of({megacredits: 11}),
        }});
        runAllActions(game);
      }

      expect(game.phase).eq(Phase.ACTION);
      expect(game.activePlayer).eq(human);
      expect(marsBot.actionDeck.cards).has.length(4);
    });
  }

  it('sets up both sides as in a two player game', () => {
    expect(human.terraformRating).eq(20);
    expect(marsBot.player.terraformRating).eq(20);
    expect(marsBot.actionDeck.cards).has.length(4);
    setTrack(marsBot, Tag.SPACE, 3);
    expect(marsBot.player.tags.count(Tag.SPACE, 'raw')).eq(3);
  });

  it('alternates turns until both pass', () => {
    skipResearch();
    expect(game.activePlayer).eq(human);

    endTurn(/* pass= */ false);
    expect(marsBot.actionDeck.cards).has.length(3);
    expect(game.activePlayer).eq(human);

    // MarsBot plays its last 3 cards and passes, then production leads into the next generation.
    endTurn(/* pass= */ true);
    expect(game.generation).eq(2);
    expect(game.phase).eq(Phase.RESEARCH);
    expect(marsBot.actionDeck.cards).has.length(4);
  });

  it('lets the human take actions one after another once MarsBot has passed', () => {
    skipResearch();
    marsBot.actionDeck.cards = [];
    endTurn(/* pass= */ false);
    human.popWaitingFor();
    human.actionsTakenThisRound = 2;

    human.takeAction();

    expect(human.getWaitingFor()).is.not.undefined;
    expect(human.actionsTakenThisRound).eq(2);
  });

  it('has MarsBot go first every other generation', () => {
    const cardsPlayedFirst: Array<number> = [];
    for (let generation = 1; generation <= 3; generation++) {
      skipResearch();
      cardsPlayedFirst.push(4 - marsBot.actionDeck.cards.length);
      endTurn(/* pass= */ true);
    }

    expect(cardsPlayedFirst).deep.eq([0, 1, 0]);
  });

  for (const run of [
    {floaters: 5, milestones: ['Builder'], claimed: [], expected: {floaters: 0, cards: 6}},
    {floaters: 4, milestones: ['Builder'], claimed: [], expected: {floaters: 4, cards: 5}},
    {floaters: 5, milestones: ['Hoverlord'], claimed: [], expected: {floaters: 5, cards: 5}},
    {floaters: 5, milestones: ['Hoverlord'], claimed: ['Hoverlord'], expected: {floaters: 0, cards: 6}},
    {floaters: 5, milestones: ['Hoverlord'], claimed: ['Builder', 'Gardener', 'Mayor'], expected: {floaters: 0, cards: 6}},
  ] as const) {
    it('spends 5 floaters on an extra card once Hoverlord is out of reach: ' + JSON.stringify(run), () => {
      [game] = testGame(1, {automa: {enabled: true}, expansions: {venus: true}});
      marsBot = game.marsBot!;
      const all = [new Hoverlord(), new Builder(), new Gardener(), new Mayor()];
      game.milestones = all.filter((milestone) => run.milestones.some((name) => name === milestone.name));
      for (const name of run.claimed) {
        game.claimedMilestones.push({milestone: all.find((milestone) => milestone.name === name)!, player: game.players[0]});
      }
      marsBot.addFloaters(run.floaters);

      game.marsBot!.hooks.handleResearchPhase();

      const actual = {floaters: marsBot.floaters, cards: marsBot.actionDeck.cards.length};
      expect(actual).deep.eq(run.expected);
    });
  }

  for (const run of [
    {raiser: 'marsBot', intervention: false, expected: {mc: 2, marsBotCards: 0, humanCards: 0}},
    {raiser: 'marsBot', intervention: true, expected: {mc: 0, marsBotCards: 0, humanCards: 0}},
    {raiser: 'human', intervention: false, expected: {mc: 0, marsBotCards: 0, humanCards: 1}},
  ] as const) {
    it('pays MarsBot M€ instead of the card on the Venus track: ' + JSON.stringify(run), () => {
      [game, human] = testGame(1, {automa: {enabled: true}, expansions: {venus: true}});
      marsBot = game.marsBot!;
      marsBot.bonusMcBlocked = run.intervention;
      setVenusScaleLevel(game, 6);

      game.increaseVenusScaleLevel(run.raiser === 'human' ? human : marsBot.player, 1);
      runAllActions(game);

      const actual = {mc: marsBot.megacredits, marsBotCards: marsBot.player.cardsInHand.length, humanCards: human.cardsInHand.length};
      expect(actual).deep.eq(run.expected);
    });
  }

  for (const run of [
    {automa: true, expected: true},
    {automa: false, expected: false},
  ] as const) {
    it('needs no Venus to terraform Mars with MarsBot, unlike solo: ' + JSON.stringify(run), () => {
      [game, human] = testGame(1, {automa: {enabled: run.automa}, expansions: {venus: true}});
      setTemperature(game, 8);
      setOxygenLevel(game, 14);
      maxOutOceans(human);

      expect(game.marsIsTerraformed()).eq(run.expected);
    });
  }

  it('has MarsBot go first in generation 2 after a reload too', () => {
    let saved = game.serialize();
    game.save = () => saved = game.serialize();
    skipResearch();
    endTurn(/* pass= */ true);
    // MarsBot took the last turn of generation 1, so it is the active player of the save the research phase starts with.
    expect(saved.phase).eq(Phase.RESEARCH);
    expect(saved.activePlayer).eq(marsBot.player.id);
    expect(marsBot.hooks.getFirstPlayerForActionPhase()).eq(marsBot.player);

    const loaded = Game.deserialize(saved).marsBot!;

    expect(loaded.playedProjectCards.map(toName)).deep.eq(marsBot.playedProjectCards.map(toName));
    expect(loaded.hooks.getFirstPlayerForActionPhase()).eq(loaded.player);
  });

  for (const run of [
    {corporation: false, expected: {corp: undefined, excluded: []}},
    {corporation: true, expected: {corp: CardName.ECOLINE, excluded: [CardName.CREDICOR]}},
  ]) {
    it("gives MarsBot a corporation other than the human's, only with the option, " + JSON.stringify(run), () => {
      const excluded = newCorpGame(CardName.ECOLINE, {automa: {enabled: true, corporation: run.corporation}});

      skipResearch();

      expect({corp: marsBot.corp?.name, excluded}).deep.eq(run.expected);
    });
  }

  it("resolves the corp's box before the action phase, across a reload and into the next generation", () => {
    newCorpGame(CardName.ECOLINE, {automa: {enabled: true, corporation: true}});
    let saved: SerializedGame | undefined;
    game.save = () => saved ??= game.serialize();
    skipResearch();
    // The save the server has when the box has not resolved yet
    const pending = definedOrThrow(saved);
    expect(pending.automaState?.beforeActionPhasePending).is.true;

    const loaded = Game.deserialize(pending);
    const loadedMarsBot = loaded.marsBot!;
    const loadedHuman = loaded.players[0] as TestPlayer;
    expect(loadedMarsBot.actionDeck.cards.map((card) => card.name).filter((name) => name === BonusCardName.RAPID_SPROUTING)).has.length(1);
    expect(loadedMarsBot.actionDeck.cards).has.length(5);

    // The loaded player is a Player, which can take TestPlayer's way of dropping its input
    TestPlayer.prototype.popWaitingFor.call(loadedHuman);
    loadedHuman.pass();
    loaded.playerIsFinishedTakingActions();
    TestPlayer.prototype.popWaitingFor.call(loadedHuman);
    loaded.playerIsFinishedWithResearchPhase(loadedHuman);

    // MarsBot goes first in generation 2, so one of its 5 cards is already played
    expect(loaded.generation).eq(2);
    expect(loadedMarsBot.actionDeck.cards).has.length(4);
  });

  it("resolves a box that is still waiting before MarsBot's turn", () => {
    marsBot.corp = newCorp(CardName.ECOLINE);
    marsBot.beforeActionPhasePending = true;
    marsBot.takeTurn = () => {};

    game.marsBot!.hooks.handleStartActions(marsBot.player);

    expect(actionDeckNames()).includes(BonusCardName.RAPID_SPROUTING);
  });

  it("resolves a box that is still waiting before Head Start's actions", () => {
    marsBot.corp = newCorp(CardName.ECOLINE);
    marsBot.beforeActionPhasePending = true;
    human.popWaitingFor();
    const headStart = new HeadStart();
    headStart.data.actionsRemaining = 2;
    human.playedCards.push(headStart);
    human.megaCredits = 30; // enough for a standard project, so there is an action to offer

    human.takeAction();
    runAllActions(game);

    expect(actionDeckNames()).includes(BonusCardName.RAPID_SPROUTING);
  });

  it('tells the corp at the start of a generation', () => {
    marsBot.corp = newCorp(CardName.CELESTIC);

    game.marsBot!.hooks.handleResearchPhase();

    expect(marsBot.floaters).eq(1);
  });

  it("tells the corp about the human's card", () => {
    marsBot.corp = newCorp(CardName.SATURN_SYSTEMS);

    human.playCard(definedOrThrow(newProjectCard(CardName.IO_MINING_INDUSTRIES)));

    expect(marsBot.marsBotBoard.trackPosition(Tag.EVENT)).eq(2); // the advance icon on space 1
  });

  // Poseidon advances once for a colony, whoever builds it
  for (const builder of ['human', 'MarsBot'] as const) {
    it('tells the corp once about a colony built by ' + builder, () => {
      [game, human] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}});
      marsBot = game.marsBot!;
      marsBot.corp = newCorp(CardName.POSEIDON);

      if (builder === 'human') {
        definedOrThrow(game.colonies.find((colony) => colony.name !== ColonyName.TITAN && colony.isActive)).addColony(human);
      } else {
        marsBot.maybePlaceRandomColony();
      }

      expect(marsBot.marsBotBoard.tracks.reduce((total, track) => total + track.position, 0)).eq(1);
    });
  }

  it('tells the corp about a Venus raise', () => {
    [game, human] = testGame(1, {automa: {enabled: true}, expansions: {venus: true}});
    marsBot = game.marsBot!;
    marsBot.corp = newCorp(CardName.APHRODITE);

    game.increaseVenusScaleLevel(human, 2);

    expect(marsBot.megacredits).eq(4);
  });

  // MarsBot counts its Energy track plus 5, and starts on space 0.
  for (const run of [
    {heat: 4, expected: {human: 0, marsBot: 5}},
    {heat: 5, expected: {human: 5, marsBot: 5}},
    {heat: 6, expected: {human: 5, marsBot: 0}},
  ] as const) {
    it('scores an award between the human and MarsBot, ' + JSON.stringify(run), () => {
      human.heat = run.heat;
      game.fundAward(human, new Thermalist());

      expect(human.getVictoryPoints().awards).eq(run.expected.human);
      expect(marsBot.getVictoryPoints().awards).eq(run.expected.marsBot);
    });
  }

  for (const run of [
    {prelude: false, expected: 20},
    {prelude: true, expected: 18},
  ] as const) {
    it('ends when the last generation starts, ' + JSON.stringify(run), () => {
      [game, human] = testGame(1, {automa: {enabled: true}, expansions: {prelude: run.prelude}});
      game.generation = run.expected - 1;
      skipResearch();

      endTurn(/* pass= */ true);

      expect(game.lastSoloGeneration()).eq(run.expected);
      expect(game.generation).eq(run.expected);
      expect(game.phase).eq(Phase.END);
      expect(game.gameIsOver()).is.true;
    });
  }

  it("records MarsBot's VP for each generation", () => {
    marsBot.actionDeck.cards = [];
    skipResearch();
    endTurn(/* pass= */ true);

    expect(marsBot.player.victoryPointsByGeneration).deep.eq([20]);
  });

  /** Terraforms Mars, with MarsBot out of cards and about to reach a greenery. */
  function finishTerraforming(): void {
    setTemperature(game, MAX_TEMPERATURE);
    setOxygenLevel(game, MAX_OXYGEN_LEVEL);
    maxOutOceans(human);
    marsBot.actionDeck.cards = [];
    setTrack(marsBot, Tag.PLANT, 4);
  }

  for (const run of [
    {generation: 1, expected: {whenAsked: 0, atTheEnd: 1}},
    {generation: 2, expected: {whenAsked: 1, atTheEnd: 1}},
  ] as const) {
    it('places the final greeneries in turn order, once, ' + JSON.stringify(run), () => {
      finishTerraforming();
      game.generation = run.generation;
      human.plants = human.plantsNeededForGreenery;
      skipResearch();

      endTurn(/* pass= */ true);
      const greeneries = () => game.board.getGreeneries(marsBot.player).length;
      const whenAsked = greeneries();
      cast(human.popWaitingFor(), OrOptions);
      game.playerIsDoneWithGame(human);

      expect({whenAsked, atTheEnd: greeneries()}).deep.eq(run.expected);
      expect(game.phase).eq(Phase.END);
      expect(game.generation).eq(run.generation);
    });
  }

  for (const run of [
    {generation: 1, expected: {phase: Phase.END, canPlaceGreenery: false}},
    {generation: 2, expected: {phase: Phase.PRODUCTION, canPlaceGreenery: true}},
  ] as const) {
    it("gives the human what MarsBot's final greenery earns them, " + JSON.stringify(run), () => {
      finishTerraforming();
      game.generation = run.generation;
      human.playedCards.push(new Philares());
      const [space] = game.board.getAvailableSpacesOnLand(human);
      game.simpleAddTile(human, space, {tileType: TileType.CITY});
      const [neighbor] = game.board.getAvailableSpacesOnLand(human).filter((s) => game.board.getAdjacentSpaces(s).includes(space));
      game.board.getAvailableSpacesForGreenery = (player) => player.isMarsBot ? [neighbor] : game.board.getAvailableSpacesOnLand(player);
      human.plants = human.plantsNeededForGreenery - 1;
      skipResearch();

      endTurn(/* pass= */ true);
      cast(human.getWaitingFor(), SelectResources);
      human.process({type: 'resources', units: {...Units.EMPTY, plants: 1}});

      expect(game.phase).eq(run.expected.phase);
      expect(human.getWaitingFor() instanceof OrOptions).eq(run.expected.canPlaceGreenery);
    });
  }

  for (const run of [
    {boardName: BoardName.THARSIS, bonus: SpaceBonus.PLANT},
    {boardName: BoardName.HELLAS, bonus: SpaceBonus.OCEAN}, // Costs 6 M€
    {boardName: BoardName.VASTITAS_BOREALIS, bonus: SpaceBonus.DELEGATE}, // Asks for a party
  ] as const) {
    it("gives MarsBot's player no placement bonus, " + JSON.stringify(run), () => {
      [game] = testGame(1, {automa: {enabled: true}, boardName: run.boardName, expansions: {turmoil: true}});
      const botPlayer = game.marsBotPlayer!;

      game.addGreenery(botPlayer, spaceWithBonus(game.board, run.bonus));
      runAllActions(game);

      expect(botPlayer.getWaitingFor()).is.undefined;
      expect(botPlayer.stock.asUnits()).deep.eq(Units.EMPTY);
    });
  }

  it('lets MarsBot pay for the ocean of the South Pole on Hellas', () => {
    [game] = testGame(1, {automa: {enabled: true}, boardName: BoardName.HELLAS});
    marsBot = game.marsBot!;
    marsBot.megacredits = 6;

    game.addGreenery(marsBot.player, spaceWithBonus(game.board, SpaceBonus.OCEAN));

    expect(game.board.getOceanSpaces()).has.length(1);
  });

  for (const run of [
    {temperature: -26, oceans: 0, expected: {megacredits: 2, oceans: 0}}, // Heat production at -24
    {temperature: -2, oceans: 0, expected: {megacredits: 0, oceans: 1}}, // An ocean at 0
    {temperature: -2, oceans: 9, expected: {megacredits: 5, oceans: 9}}, // A Failed Action without an ocean left
  ] as const) {
    it('resolves the temperature bonus for MarsBot, ' + JSON.stringify(run), () => {
      setTemperature(game, run.temperature);
      maxOutOceans(human, run.oceans);
      // Oceans pay 1 M€ for each icon they cover, so leave them out.
      for (const space of game.board.spaces) {
        space.bonus = [];
      }

      marsBot.raiseTemperature(1);
      runAllActions(game);

      expect(marsBot.megacredits).eq(run.expected.megacredits);
      expect(game.board.getOceanSpaces()).has.length(run.expected.oceans);
      expect(marsBot.player.production.heat).eq(0);
      expect(marsBot.player.getWaitingFor()).is.undefined;
    });
  }

  for (const run of [
    {temperature: MIN_TEMPERATURE, expected: {temperature: -28, megacredits: 0}},
    {temperature: MAX_TEMPERATURE, expected: {temperature: MAX_TEMPERATURE, megacredits: 5}},
  ] as const) {
    it('resolves the oxygen bonus for MarsBot, a Failed Action at the maximum temperature, ' + JSON.stringify(run), () => {
      setTemperature(game, run.temperature);
      setOxygenLevel(game, 7);

      game.increaseOxygenLevel(marsBot.player, 1);

      expect(game.getTemperature()).eq(run.expected.temperature);
      expect(marsBot.megacredits).eq(run.expected.megacredits);
    });
  }

  for (const run of [
    {temperature: -26, expected: {heatProduction: 1, asksForOcean: false}},
    {temperature: -2, expected: {heatProduction: 0, asksForOcean: true}},
  ] as const) {
    it('leaves the temperature bonus of the human to them, ' + JSON.stringify(run), () => {
      setTemperature(game, run.temperature);
      human.popWaitingFor();

      game.increaseTemperature(human, 1);
      runAllActions(game);

      expect(human.production.heat).eq(run.expected.heatProduction);
      expect(human.getWaitingFor() instanceof SelectSpace).eq(run.expected.asksForOcean);
      expect(marsBot.megacredits).eq(0);
    });
  }

  it('takes no Failed Action when it is the human who cannot raise the temperature', () => {
    setTemperature(game, MAX_TEMPERATURE);
    setOxygenLevel(game, 7);

    game.increaseOxygenLevel(human, 1);

    expect(marsBot.megacredits).eq(0);
  });

  it('charges MarsBot nothing when the human covers the South Pole on Hellas', () => {
    [game, human] = testGame(1, {automa: {enabled: true}, boardName: BoardName.HELLAS});
    marsBot = game.marsBot!;
    marsBot.megacredits = 6;
    human.megaCredits = 6;

    game.addGreenery(human, spaceWithBonus(game.board, SpaceBonus.OCEAN));

    expect(marsBot.megacredits).eq(6);
  });

  for (const run of [
    {placer: 'human', expected: {megacredits: 2, eventTrack: 0}},
    {placer: 'MarsBot', expected: {megacredits: 0, eventTrack: 2}}, // the advance icon on space 1
  ] as const) {
    it('tells the corp about a tile, ' + JSON.stringify(run), () => {
      marsBot.corp = newCorp(CardName.THARSIS_REPUBLIC);
      const player = run.placer === 'human' ? human : marsBot.player;

      game.addCity(player, game.board.getAvailableSpacesOnLand(player)[0]);

      expect({megacredits: marsBot.megacredits, eventTrack: marsBot.marsBotBoard.trackPosition(Tag.EVENT)}).deep.eq(run.expected);
    });
  }

  it('tells the corp about the Neural Instance tile', () => {
    marsBot.corp = newCorp(CardName.PHILARES);
    const [space] = game.board.getAvailableSpacesOnLand(human);
    game.simpleAddTile(human, space, {tileType: TileType.CITY});
    const [neighbor] = game.board.getAvailableSpacesOnLand(human).filter((s) => game.board.getAdjacentSpaces(s).includes(space));

    marsBot.placeNeuralInstance(neighbor);

    expect(marsBot.getCorpState('scienceResources')).eq(1);
  });

  for (const run of [
    {colonyName: ColonyName.LUNA, expected: {stored: 1, megacredits: 0}},
    {colonyName: ColonyName.EUROPA, expected: {stored: 0, megacredits: 1}},
    {colonyName: ColonyName.TITAN, expected: {stored: 1, megacredits: 0}},
  ] as const) {
    it('pays MarsBot its own colony bonus when you trade, ' + JSON.stringify(run), () => {
      [game, human] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}});
      marsBot = game.marsBot!;
      const colony = ColonyDeserializer.deserialize(run.colonyName)!;
      colony.colonies = [marsBot.player.id];
      colony.trackPosition = 3;
      game.colonies = [colony];

      colony.trade(human, {giveTradeIncome: false});
      runAllActions(game);

      const actual = {stored: marsBot.shippingBoard.get(colony.name), megacredits: marsBot.megacredits};
      expect(actual).deep.eq(run.expected);
      expect(marsBot.player.getWaitingFor()).is.undefined;
      expect(colony.trackPosition).eq(1);
    });
  }

  it('puts the Titan colony bonus in the floater pool, not Titan storage, with Venus Next and Colonies', () => {
    [game, human] = testGame(1, {automa: {enabled: true}, expansions: {venus: true, colonies: true}});
    marsBot = game.marsBot!;
    const colony = ColonyDeserializer.deserialize(ColonyName.TITAN)!;
    colony.colonies = [marsBot.player.id];
    colony.trackPosition = 3;
    game.colonies = [colony];

    colony.trade(human, {giveTradeIncome: false});
    runAllActions(game);

    const actual = {floaters: marsBot.floaters, titan: marsBot.shippingBoard.get(ColonyName.TITAN)};
    expect(actual).deep.eq({floaters: 1, titan: 0});
  });

  it('spends 5 floaters from the pool on an extra card with Venus Next and Colonies', () => {
    [game] = testGame(1, {automa: {enabled: true}, expansions: {venus: true, colonies: true}});
    marsBot = game.marsBot!;
    game.milestones = [new Builder()];
    marsBot.addFloaters(5);

    game.marsBot!.hooks.handleResearchPhase();

    const actual = {floaters: marsBot.floaters, cards: marsBot.actionDeck.cards.length};
    expect(actual).deep.eq({floaters: 0, cards: 6});
  });

  for (const run of [
    // Stormcraft's round start adds a floater before MarsBot looks for 5.
    {floaters: 4, expected: -28},
    {floaters: 3, expected: -30},
  ] as const) {
    it('has Stormcraft raise the temperature when MarsBot spends floaters for a card, ' + JSON.stringify(run), () => {
      [game] = testGame(1, {automa: {enabled: true}, expansions: {venus: true}});
      marsBot = game.marsBot!;
      marsBot.corp = newCorp(CardName.STORMCRAFT_INCORPORATED);
      game.milestones = [new Builder()];
      marsBot.addFloaters(run.floaters);

      game.marsBot!.hooks.handleResearchPhase();

      expect(game.getTemperature()).eq(run.expected);
    });
  }

  for (const run of [
    {titan: 7, expected: {titan: 2, cards: 5}},
    {titan: 4, expected: {titan: 4, cards: 4}},
  ] as const) {
    it('spends 5 Titan floaters on an extra card after research, ' + JSON.stringify(run), () => {
      [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}});
      marsBot = game.marsBot!;
      marsBot.shippingBoard.add(ColonyName.TITAN, run.titan);

      game.marsBot!.hooks.handleResearchPhase();

      const actual = {titan: marsBot.shippingBoard.get(ColonyName.TITAN), cards: marsBot.actionDeck.cards.length};
      expect(actual).deep.eq(run.expected);
    });
  }
});
