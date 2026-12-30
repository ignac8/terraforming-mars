import {expect} from 'chai';
import {Banker} from '../../src/server/awards/Banker';
import {IAward} from '../../src/server/awards/IAward';
import {IGame} from '../../src/server/IGame';
import {Mayor} from '../../src/server/milestones/Mayor';
import {Resource} from '../../src/common/Resource';
import {TestPlayer} from '../TestPlayer';
import {testGame} from '../TestGame';
import {Server} from '../../src/server/models/ServerModel';
import {GlobalParameter} from '../../src/common/GlobalParameter';
import {Phase} from '../../src/common/Phase';
import {HARDEST_BOT_LEVEL} from '@/common/bot/BotLevel';
import {CardName} from '../../src/common/cards/CardName';
import {toName, cast} from '../../src/common/utils/utils';
import {cardsFromJSON} from '../../src/server/createCard';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {SelectOption} from '../../src/server/inputs/SelectOption';
import {Game} from '../../src/server/Game';
import {GameOptions} from '../../src/server/game/GameOptions';
import {Timer} from '../../src/common/Timer';
import {FakeClock} from '../common/FakeClock';
import {ShowVP} from '../../src/common/game/ShowVP';
import {Difficulty} from '@/common/automa/AutomaTypes';
import {setTrack} from '../automa/FakeMarsBot';
import {Tag} from '@/common/cards/Tag';

describe('ServerModel', () => {
  let player: TestPlayer;
  let player2: TestPlayer;
  let game: IGame;

  function createTestGame(showVP: ShowVP) {
    [game, player, player2] = testGame(2, {showVP});
    // Claim milestone
    const milestone = new Mayor();

    game.claimedMilestones.push({
      player: player,
      milestone: milestone,
    });

    // Fund awards
    const award: IAward = new Banker();
    game.fundAward(player, award);

    // Set second player to win Banker award
    player2.production.add(Resource.MEGACREDITS, 10);

    // Our testing player will be 2nd Banker in the game
    player.production.add(Resource.MEGACREDITS, 7);
  }

  it('Should always return current player\'s VP', () => {
    createTestGame('yours');
    const response = Server.getPlayerModel(player);
    expect(response.thisPlayer.victoryPointsBreakdown.total).eq(25);
    expect(response.thisPlayer.victoryPointsBreakdown.milestones).eq(5);
    expect(response.players[0].victoryPointsBreakdown.total).eq(25);
    expect(response.players[1].victoryPointsBreakdown.total).eq(0);
  });

  it('Should return all players\' VP', () => {
    createTestGame('all');
    const response = Server.getPlayerModel(player);
    expect(response.thisPlayer.victoryPointsBreakdown.total).eq(25);
    expect(response.players[0].victoryPointsBreakdown.total).eq(25);
    expect(response.players[0].victoryPointsBreakdown.milestones).eq(5);
    expect(response.players[1].victoryPointsBreakdown.total).eq(25);
    expect(response.players[1].victoryPointsBreakdown.awards).eq(5);
  });

  it('Should hide VP for every player, including the current one, when showVP is none', () => {
    createTestGame('none');
    const response = Server.getPlayerModel(player);
    expect(response.thisPlayer.victoryPointsBreakdown.total).eq(0);
    expect(response.players[0].victoryPointsBreakdown.total).eq(0);
    expect(response.players[1].victoryPointsBreakdown.total).eq(0);
  });

  it('Should return VP for every player at game end when showVP is none', () => {
    createTestGame('none');
    game.phase = Phase.END;
    const response = Server.getPlayerModel(player);
    expect(response.thisPlayer.victoryPointsBreakdown.total).eq(25);
    expect(response.players[1].victoryPointsBreakdown.total).eq(25);
  });

  it('Should hide all players\' VP when spectator', () => {
    createTestGame('yours');
    const response = Server.getSpectatorModel(game);
    expect(response.players[0].victoryPointsBreakdown.total).eq(0);
    expect(response.players[1].victoryPointsBreakdown.total).eq(0);
  });

  it('Should show another player\'s Escape Velocity penalty while their VP is hidden', () => {
    [game, player, player2] = testGame(2, {
      showVP: 'yours',
      escapeVelocity: {thresholdMinutes: 3, bonusSectionsPerAction: 0, penaltyPeriodMinutes: 1, penaltyVPPerPeriod: 1},
    });
    Reflect.set(Timer, 'lastStoppedAt', 0);
    const clock = new FakeClock();
    player2.timer = Timer.newInstance(clock);
    player2.timer.enable();
    player2.timer.start();
    clock.millis = 5 * 60 * 1000;

    const other = Server.getPlayerModel(player).players[1];
    expect(other.victoryPointsBreakdown.escapeVelocity).eq(-2);
    expect(other.victoryPointsBreakdown.total).eq(0);
  });

  it('Should show a finished game\'s player ids to everyone, except those of a solo game to anyone but its player and the judge', () => {
    for (const [players, spectatorSeesId] of [[2, true], [1, false]] as const) {
      [game, player] = testGame(players, {judgeLink: true});
      game.phase = Phase.END;

      expect(Server.getPlayerModel(player).players.map((p) => p.id), String(players)).includes(player.id);
      expect(Server.getJudgeModel(game).players.map((p) => p.id), String(players)).includes(player.id);
      expect(Server.getSpectatorModel(game).players.map((p) => p.id).includes(player.id), String(players)).eq(spectatorSeesId);
    }
  });

  it('Should include globalParameterSteps at game end', () => {
    createTestGame('yours');
    // Simulate players contributing to global parameters
    player.globalParameterSteps[GlobalParameter.TEMPERATURE] = 5;
    player.globalParameterSteps[GlobalParameter.OXYGEN] = 3;
    player.globalParameterSteps[GlobalParameter.OCEANS] = 2;

    player2.globalParameterSteps[GlobalParameter.TEMPERATURE] = 2;
    player2.globalParameterSteps[GlobalParameter.OXYGEN] = 6;

    game.phase = Phase.END;

    const response = Server.getPlayerModel(player);

    // Current player should always see their globalParameterSteps
    expect(response.thisPlayer.globalParameterSteps[GlobalParameter.TEMPERATURE]).eq(5);
    expect(response.thisPlayer.globalParameterSteps[GlobalParameter.OXYGEN]).eq(3);
    expect(response.thisPlayer.globalParameterSteps[GlobalParameter.OCEANS]).eq(2);

    // Other players' globalParameterSteps should be visible at game end
    const otherPlayer = response.players.find((p) => p.id === player2.id);
    expect(otherPlayer).is.not.undefined;
    expect(otherPlayer!.globalParameterSteps[GlobalParameter.TEMPERATURE]).eq(2);
    expect(otherPlayer!.globalParameterSteps[GlobalParameter.OXYGEN]).eq(6);
  });

  it('Should not include globalParameterSteps during game', () => {
    createTestGame('yours');
    player.globalParameterSteps[GlobalParameter.TEMPERATURE] = 5;
    player2.globalParameterSteps[GlobalParameter.OXYGEN] = 3;

    game.phase = Phase.ACTION;

    const response = Server.getPlayerModel(player);

    // Current player should see their own steps
    expect(response.thisPlayer.globalParameterSteps[GlobalParameter.TEMPERATURE]).eq(5);

    // Other players' steps should be empty during game (player id is undefined during game)
    const otherPlayer = response.players.find((p) => p.color === player2.color && p.name === player2.name);
    expect(otherPlayer).is.not.undefined;
    expect(Object.keys(otherPlayer!.globalParameterSteps).length).eq(0);
  });

  it('Should include globalParameterSteps when showVP is all', () => {
    createTestGame('all');
    player.globalParameterSteps[GlobalParameter.TEMPERATURE] = 4;
    player2.globalParameterSteps[GlobalParameter.OXYGEN] = 7;

    game.phase = Phase.ACTION;

    const response = Server.getPlayerModel(player);

    // With showVP all, all players' steps should be visible
    expect(response.thisPlayer.globalParameterSteps[GlobalParameter.TEMPERATURE]).eq(4);

    const otherPlayer = response.players.find((p) => p.color === player2.color && p.name === player2.name);
    expect(otherPlayer).is.not.undefined;
    expect(otherPlayer!.globalParameterSteps[GlobalParameter.OXYGEN]).eq(7);
  });

  it('puts the judge id on the game page model, not on player or spectator models', () => {
    createTestGame('yours');
    game.judgeId = 'jtest';

    expect(Server.getSimpleGameModel(game).judgeId).eq('jtest');
    expect(Server.getSimpleGameModel(game, {real: true}).judgeId).eq('jtest');

    expect(JSON.stringify(Server.getGameModel(game))).does.not.contain('jtest');
    expect(JSON.stringify(Server.getSpectatorModel(game))).does.not.contain('jtest');
  });

  function newNamedGame(options: Partial<GameOptions>, ...names: Array<string>): IGame {
    const colors = [TestPlayer.RED, TestPlayer.BLUE, TestPlayer.GREEN];
    const players = names.map((name, idx) => colors[idx].newPlayer({name}));
    return Game.newInstance('game-id', players, players[0].id, 'spectator-id', options);
  }

  it('incognito simple model is alphabetical and colorless', () => {
    game = newNamedGame({incognito: true}, 'Zed', 'Amy', 'Kim');

    const model = Server.getSimpleGameModel(game);

    expect(model.players.map((p) => p.name)).deep.eq(['Amy', 'Kim', 'Zed']);
    expect(model.players.map((p) => p.color)).deep.eq(['neutral', 'neutral', 'neutral']);
    expect(model.activePlayer).eq('neutral');
    expect(model.players.map((p) => p.id)).deep.eq(['p-Amy-id', 'p-Kim-id', 'p-Zed-id']);
  });

  it('incognito simple model orders players with the same name by id, not by seat', () => {
    const amy1 = () => TestPlayer.RED.newPlayer({name: 'Amy', idSuffix: '1'});
    const amy2 = () => TestPlayer.BLUE.newPlayer({name: 'Amy', idSuffix: '2'});
    const seated = (players: Array<TestPlayer>) => Game.newInstance('game-id', players, players[0].id, 'spectator-id', {incognito: true});

    const first = Server.getSimpleGameModel(seated([amy1(), amy2()]));
    const second = Server.getSimpleGameModel(seated([amy2(), amy1()]));

    expect(first.players.map((p) => p.id)).deep.eq(['p-Amy-id1', 'p-Amy-id2']);
    expect(second.players.map((p) => p.id)).deep.eq(['p-Amy-id1', 'p-Amy-id2']);
  });

  it('simple model lists players by seat with their colors when incognito is off', () => {
    game = newNamedGame({incognito: false}, 'Zed', 'Amy', 'Kim');

    const model = Server.getSimpleGameModel(game);

    expect(model.players.map((p) => p.name)).deep.eq(['Zed', 'Amy', 'Kim']);
    expect(model.players.map((p) => p.color)).deep.eq(['red', 'blue', 'green']);
    expect(model.activePlayer).eq('red');
  });

  it('incognito simple model is real once the game has ended', () => {
    game = newNamedGame({incognito: true}, 'Zed', 'Amy', 'Kim');
    game.phase = Phase.END;

    const model = Server.getSimpleGameModel(game);

    expect(model.players.map((p) => p.name)).deep.eq(['Zed', 'Amy', 'Kim']);
    expect(model.players.map((p) => p.color)).deep.eq(['red', 'blue', 'green']);
    expect(model.activePlayer).eq('red');
  });

  it('incognito simple model is real when asked for real data', () => {
    game = newNamedGame({incognito: true}, 'Zed', 'Amy', 'Kim');

    const model = Server.getSimpleGameModel(game, {real: true});

    expect(model.players.map((p) => p.name)).deep.eq(['Zed', 'Amy', 'Kim']);
    expect(model.players.map((p) => p.color)).deep.eq(['red', 'blue', 'green']);
    expect(model.activePlayer).eq('red');
  });

  for (const run of [
    {description: 'one person', bots: [false], options: {}, expected: 'solo'},
    {description: 'one person and a computer player', bots: [false, true], options: {}, expected: 'multiplayer'},
    {description: 'two people in an incognito game', bots: [false, false], options: {incognito: true}, expected: 'multiplayer'},
    {description: 'one person and MarsBot', bots: [false], options: {automa: {enabled: true, difficulty: Difficulty.NORMAL}}, expected: 'automa'},
  ] as const) {
    it('sends the game mode, also of a loaded game: ' + run.description, () => {
      const players = run.bots.map((isBot, idx) => {
        const seat = [TestPlayer.RED, TestPlayer.BLUE][idx].newPlayer();
        seat.isBot = isBot;
        return seat;
      });
      game = Game.newInstance('game-id', players, players[0].id, 'spectator-id', run.options);

      for (const one of [game, Game.deserialize(JSON.parse(JSON.stringify(game.serialize())))]) {
        expect(Server.getSimpleGameModel(one).mode).eq(run.expected);
        expect(Server.getSpectatorModel(one).game.mode).eq(run.expected);
      }
    });
  }

  it('tells the level of each bot in an incognito game, but nothing about people or the order of seats', () => {
    const zed = TestPlayer.RED.newPlayer({name: 'Zed (computer)'});
    const kim = TestPlayer.BLUE.newPlayer({name: 'Kim'});
    const amy = TestPlayer.GREEN.newPlayer({name: 'Amy (computer)'});
    zed.isBot = true;
    zed.botLevel = 1;
    amy.isBot = true;
    game = Game.newInstance('game-id', [zed, kim, amy], zed.id, 'spectator-id', {incognito: true});

    const expected = [{name: 'Amy (computer)', level: HARDEST_BOT_LEVEL}, {name: 'Zed (computer)', level: 1}];
    expect(Server.getSimpleGameModel(game).gameOptions.botLevels).deep.eq(expected);
    expect(Server.getSpectatorModel(game).game.gameOptions.botLevels).deep.eq(expected);
  });

  it('reports the sizes of the decks in the game', () => {
    [game] = testGame(2, {expansions: {prelude: true, turmoil: true}});
    game.preludeDeck.discardPile.push(...game.preludeDeck.drawPile.splice(0, 1));

    const model = Server.getGameModel(game).otherDeckSizes;

    expect(model.corporations).deep.eq({drawPile: game.corporationDeck.drawPile.length, discardPile: 0});
    expect(model.preludes).deep.eq({drawPile: game.preludeDeck.drawPile.length, discardPile: 1});
    expect(model.ceos).is.undefined;
    expect(model.globalEvents).deep.eq({drawPile: 29, discardPile: 0});
  });

  it('judge model shows every player\'s hand and no player secrets', () => {
    [game, player, player2] = testGame(2, {judgeLink: true, playerPasswords: true});
    player.cardsInHand = cardsFromJSON([CardName.ANTS]);
    player2.cardsInHand = cardsFromJSON([CardName.FISH]);
    player.password = 'player-one-secret';
    player2.password = 'player-two-secret';
    game.judgePassword = 'judge-secret';

    const model = Server.getJudgeModel(game);

    expect(model.id).eq(game.judgeId);
    expect(model.password).eq('judge-secret');
    expect(model.thisPlayer).is.undefined;
    expect(model.privates.map((p) => p.cardsInHand.map(toName))).deep.eq([[CardName.ANTS], [CardName.FISH]]);
    expect(model.privates.map((p) => p.color)).deep.eq([player.color, player2.color]);
    const json = JSON.stringify(model);
    expect(json).does.not.include('player-one-secret');
    expect(json).does.not.include('player-two-secret');
    expect(json).does.not.include(player.id);
    expect(json).does.not.include(player2.id);
  });

  it('judge model shows every player\'s VP while the game runs', () => {
    [game, player, player2] = testGame(2, {judgeLink: true});
    player2.terraformRating = 25;

    const model = Server.getJudgeModel(game);

    expect(model.allVictoryPoints).is.true;
    expect(model.players.map((p) => p.victoryPointsBreakdown.total)).deep.eq([20, 25]);
    // Anyone else's view of another player shows no VP.
    expect(Server.getSpectatorModel(game).allVictoryPoints).is.undefined;
    expect(Server.getPlayerModel(player).players[1].victoryPointsBreakdown.total).eq(0);
  });

  it('hides a frozen player\'s prompt but not the judge\'s view of it', () => {
    [game, player] = testGame(2, {judgeLink: true});
    player.setWaitingFor(new SelectOption('Input'));
    game.frozen = true;

    expect(Server.getPlayerModel(player).waitingFor).is.undefined;
    const index = game.playersInGenerationOrder.indexOf(player);
    expect(Server.getJudgeModel(game).privates[index].waitingFor).is.not.undefined;
  });

  it('the judge model needs a judge id', () => {
    [game] = testGame(2);

    expect(() => Server.getJudgeModel(game)).to.throw('no judge id');
  });

  it('player and spectator models never carry the judge id', () => {
    [game, player] = testGame(2, {judgeLink: true});
    game.judgePassword = 'secret';
    expect(game.judgeId).is.a('string');

    for (const model of [Server.getPlayerModel(player), Server.getSpectatorModel(game)]) {
      const json = JSON.stringify(model);
      expect(json).does.not.include(game.judgeId!);
      expect(json).does.not.include('secret');
    }
  });

  it('a draft pick changes the judge signature', () => {
    [game, player, player2] = testGame(2, {draftVariant: true, judgeLink: true, skipInitialShuffling: true});
    game.projectDeck.drawPile.unshift(...cardsFromJSON([
      CardName.ACQUIRED_COMPANY,
      CardName.BIOFERTILIZER_FACILITY,
      CardName.CAPITAL,
      CardName.DECOMPOSERS,
      CardName.EARTH_OFFICE,
      CardName.FISH,
      CardName.GENE_REPAIR,
      CardName.HACKERS]));
    game.generation = 1;
    // Same as finishGeneration, but each player's action-phase input is cleared first so the
    // draft inputs do not overwrite it.
    for (const p of [player, player2]) {
      p.popWaitingFor();
      game.playerHasPassed(p);
      game.playerIsFinishedTakingActions();
    }
    expect(game.generation).eq(2);
    const before = Server.getJudgeSignature(game);

    const selectCard = cast(player.popWaitingFor(), SelectCard);
    selectCard.process({type: 'card', cards: [CardName.BIOFERTILIZER_FACILITY]});

    expect(Server.getJudgeSignature(game)).not.eq(before);
  });

  it('sends the Discord ids of seat owners', () => {
    [game, player, player2] = testGame(2, {experiment: {auth: true}});
    player.user = 'discord:111';

    const players = Server.getPlayerModel(player2).players;

    expect(players.find((p) => p.color === player.color)?.discordId).eq('111');
    expect(players.find((p) => p.color === player2.color)?.discordId).is.undefined;
  });

  it('hides Discord ids from opponents until an incognito game ends', () => {
    [game, player, player2] = testGame(2, {incognito: true, experiment: {auth: true}});
    player.user = 'discord:111';
    const discordId = () => Server.getPlayerModel(player2).players.find((p) => p.color === player.color)?.discordId;

    expect(discordId()).is.undefined;
    game.phase = Phase.END;
    expect(discordId()).eq('111');
  });

  it('hides Discord ids from spectators', () => {
    [game, player, player2] = testGame(2, {experiment: {auth: true}});
    player.user = 'discord:111';

    expect(Server.getSpectatorModel(game).players.find((p) => p.color === player.color)?.discordId).is.undefined;
  });

  it('sends MarsBot after the other players', () => {
    [game, player] = testGame(1, {automa: {enabled: true}, showVP: 'all'});
    const marsBot = game.marsBot!;
    marsBot.megacredits = 17;
    setTrack(marsBot, Tag.SPACE, 3);
    const spaceTrack = marsBot.marsBotBoard.tracks[marsBot.marsBotBoard.tagToTrack[Tag.SPACE]!];

    for (const model of [Server.getPlayerModel(player), Server.getSpectatorModel(game)]) {
      expect(model.players.map((p) => p.color)).deep.eq([player.color, 'bronze']);
      const marsBotPlayer = model.players[1];
      expect(marsBotPlayer.megacredits).eq(17);
      expect(marsBotPlayer.marsBot!.tracks).deep.includes({tags: spaceTrack.definition.tags, position: 3, layout: spaceTrack.definition.layout});
      expect(marsBotPlayer.marsBot!.actionDeckSize).eq(4);
      expect(marsBotPlayer.marsBot!.bonusDeckSize).eq(marsBot.bonusDeck.drawPile.length);
      // In generation 1 of 20, 8 M€ are worth 1 VP.
      expect(marsBotPlayer.marsBot!.mcPerVP).eq(8);
    }
  });

  for (const run of [
    {showVP: 'all', phase: Phase.ACTION, expected: {total: 22, vpByGeneration: [20]}},
    {showVP: 'yours', phase: Phase.ACTION, expected: {total: 22, vpByGeneration: [20]}},
    {showVP: 'none', phase: Phase.ACTION, expected: {total: 0, vpByGeneration: []}},
    {showVP: 'none', phase: Phase.END, expected: {total: 22, vpByGeneration: [20]}},
  ] as const) {
    it("sends MarsBot's VP " + JSON.stringify(run), () => {
      [game, player] = testGame(1, {automa: {enabled: true}, showVP: run.showVP});
      const marsBot = game.marsBot!;
      marsBot.megacredits = 17; // 2 VP
      marsBot.player.victoryPointsByGeneration = [20];
      game.phase = run.phase;

      for (const model of [Server.getPlayerModel(player), Server.getSpectatorModel(game)]) {
        const {victoryPointsBreakdown, victoryPointsByGeneration} = model.players[1];
        expect({total: victoryPointsBreakdown.total, vpByGeneration: victoryPointsByGeneration}).deep.eq(run.expected);
      }
    });
  }
});
