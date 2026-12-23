import {expect} from 'chai';
import {BonusCardName} from '@/common/automa/BonusCardName';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {definedOrThrow} from '@/common/utils/utils';
import {SerializedGame} from '@/server/SerializedGame';
import {MarsBotCorps} from '@/server/automa/corps/MarsBotCorps';
import {CrediCor} from '@/server/cards/corporation/CrediCor';
import {HeadStart} from '@/server/cards/promo/HeadStart';
import {newProjectCard} from '@/server/createCard';
import {Phase} from '@/common/Phase';
import {Tag} from '@/common/cards/Tag';
import {toName} from '@/common/utils/utils';
import {Game} from '@/server/Game';
import {IGame} from '@/server/IGame';
import {MarsBot} from '@/server/automa/MarsBot';
import {TestPlayer} from '../TestPlayer';
import {TestGameOptions, testGame} from '../TestGame';
import {runAllActions} from '../TestingUtils';
import {setTrack} from './FakeMarsBot';

describe('AutomaGameHooks', () => {
  let game: IGame;
  let human: TestPlayer;
  let marsBot: MarsBot;

  beforeEach(() => {
    [game, human] = testGame(1, {automa: true});
    marsBot = game.automaHooks!.marsBot;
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
      excluded.push(humanCorp);
      return newCorp(corp);
    };
    [game, human] = testGame(1, {automa: true, ...options});
    marsBot = game.automaHooks!.marsBot;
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

  /** Buys no cards in the research phase. */
  function skipResearch(): void {
    human.popWaitingFor();
    game.playerIsFinishedWithResearchPhase(human);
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

  it('has MarsBot go first in generation 2 after a reload too', () => {
    let saved = game.serialize();
    game.save = () => saved = game.serialize();
    skipResearch();
    endTurn(/* pass= */ true);
    // MarsBot took the last turn of generation 1, so it is the active player of the save the research phase starts with.
    expect(saved.phase).eq(Phase.RESEARCH);
    expect(saved.activePlayer).eq(marsBot.player.id);

    const loadedHooks = Game.deserialize(saved).automaHooks!;

    expect(loadedHooks.marsBot.playedProjectCards.map(toName)).deep.eq(marsBot.playedProjectCards.map(toName));
    expect(loadedHooks.getFirstPlayerForActionPhase()).eq(loadedHooks.marsBot.player);
  });

  for (const run of [
    {automaCorpOption: false, expected: {corp: undefined, excluded: []}},
    {automaCorpOption: true, expected: {corp: CardName.ECOLINE, excluded: [CardName.CREDICOR]}},
  ]) {
    it('gives MarsBot a corporation other than the human\'s, only with the option, ' + JSON.stringify(run), () => {
      const excluded = newCorpGame(CardName.ECOLINE, {automaCorpOption: run.automaCorpOption});

      skipResearch();

      expect({corp: marsBot.corp?.name, excluded}).deep.eq(run.expected);
    });
  }

  it('resolves the corp\'s box before the action phase, across a reload and into the next generation', () => {
    newCorpGame(CardName.ECOLINE, {automaCorpOption: true});
    let saved: SerializedGame | undefined;
    game.save = () => saved ??= game.serialize();
    skipResearch();
    // The save the server has when the box has not resolved yet
    const pending = definedOrThrow(saved);
    expect(pending.automaState?.beforeActionPhasePending).is.true;

    const loaded = Game.deserialize(pending);
    const loadedMarsBot = loaded.automaHooks!.marsBot;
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

  for (const run of [
    {before: 'MarsBot\'s turn', expected: true},
    {before: 'Head Start\'s actions', expected: true},
  ] as const) {
    it('resolves a box that is still waiting before ' + run.before, () => {
      marsBot.corp = newCorp(CardName.ECOLINE);
      marsBot.beforeActionPhasePending = true;
      human.popWaitingFor();

      if (run.before === 'MarsBot\'s turn') {
        marsBot.takeTurn = () => {};
        game.automaHooks!.handleStartActions(marsBot.player);
      } else {
        const headStart = new HeadStart();
        headStart.data.actionsRemaining = 2;
        human.playedCards.push(headStart);
        human.megaCredits = 30; // enough for a standard project, so there is an action to offer
        human.takeAction();
        runAllActions(game);
      }

      expect(actionDeckNames().includes(BonusCardName.RAPID_SPROUTING)).eq(run.expected);
    });
  }

  it('tells the corp at the start of a generation', () => {
    marsBot.corp = newCorp(CardName.CELESTIC);

    game.automaHooks!.handleResearchPhase();

    expect(marsBot.floaters).eq(1);
  });

  it('tells the corp about the human\'s card', () => {
    marsBot.corp = newCorp(CardName.SATURN_SYSTEMS);

    human.playCard(definedOrThrow(newProjectCard(CardName.IO_MINING_INDUSTRIES)));

    expect(marsBot.marsBotBoard.trackPosition(Tag.EVENT)).eq(2); // the advance icon on space 1
  });

  // Poseidon advances once for a colony, whoever builds it
  for (const builder of ['human', 'MarsBot'] as const) {
    it('tells the corp once about a colony built by ' + builder, () => {
      [game, human] = testGame(1, {automa: true, expansions: {colonies: true}});
      marsBot = game.automaHooks!.marsBot;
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
    [game, human] = testGame(1, {automa: true, expansions: {venus: true}});
    marsBot = game.automaHooks!.marsBot;
    marsBot.corp = newCorp(CardName.APHRODITE);

    game.increaseVenusScaleLevel(human, 2);

    expect(marsBot.megacredits).eq(4);
  });
});
