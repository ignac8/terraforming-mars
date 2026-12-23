import {expect} from 'chai';
import {Phase} from '@/common/Phase';
import {Tag} from '@/common/cards/Tag';
import {TileType} from '@/common/TileType';
import {cast, sum, toName} from '@/common/utils/utils';
import {Game} from '@/server/Game';
import {IGame} from '@/server/IGame';
import {MarsBot} from '@/server/automa/MarsBot';
import {GalileanWaystation} from '@/server/cards/colonies/GalileanWaystation';
import {StJosephOfCupertinoMission} from '@/server/cards/promo/StJosephOfCupertinoMission';
import {SponsoredAcademies} from '@/server/cards/venusNext/SponsoredAcademies';
import {SelectSpace} from '@/server/inputs/SelectSpace';
import {TestPlayer} from '../TestPlayer';
import {testGame} from '../TestGame';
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
    {megacredits: 2, expected: {megacredits: 0, advances: 1}},
    {megacredits: 1, expected: {megacredits: 1, advances: 0}},
  ] as const) {
    it('has MarsBot pay for a St. Joseph cathedral on its city, ' + JSON.stringify(run), () => {
      const space = game.board.getAvailableSpacesForCity(marsBot.player)[0];
      game.simpleAddTile(marsBot.player, space, {tileType: TileType.CITY});
      marsBot.megacredits = run.megacredits;
      human.megaCredits = 5;
      human.popWaitingFor();

      new StJosephOfCupertinoMission().action(human);
      runAllActions(game);
      cast(human.popWaitingFor(), SelectSpace).cb(space);
      runAllActions(game);

      const advances = sum(marsBot.marsBotBoard.tracks.map((track) => track.position));
      expect({megacredits: marsBot.megacredits, advances}).deep.eq(run.expected);
    });
  }

  it('pays MarsBot 1 M€ instead of a card for Sponsored Academies', () => {
    Object.assign(human, {opponents: [marsBot.player]});

    new SponsoredAcademies().play(human);
    runAllActions(game);

    expect(marsBot.megacredits).eq(1);
    expect(marsBot.player.cardsInHand).is.empty;
  });

  for (const run of [
    {marsBotIsOpponent: false, expected: 2},
    {marsBotIsOpponent: true, expected: 2},
  ] as const) {
    it('counts half of the Jovian track for Galilean Waystation, ' + JSON.stringify(run), () => {
      Object.assign(human, {opponents: run.marsBotIsOpponent ? [marsBot.player] : []});
      setTrack(marsBot, Tag.JOVIAN, 5);

      new GalileanWaystation().play(human);

      expect(human.production.megacredits).eq(run.expected);
    });
  }
});
