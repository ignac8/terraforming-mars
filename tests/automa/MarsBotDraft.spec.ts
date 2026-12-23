import {expect} from 'chai';
import {Phase} from '@/common/Phase';
import {cast, toName} from '@/common/utils/utils';
import {Game} from '@/server/Game';
import {IGame} from '@/server/IGame';
import {MarsBot} from '@/server/automa/MarsBot';
import {MarsBotBonusCard} from '@/server/automa/bonusCards/MarsBotBonusCard';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {SelectCard} from '@/server/inputs/SelectCard';
import {EarthCatapult} from '@/server/cards/base/EarthCatapult';
import {TestPlayer} from '../TestPlayer';
import {testGame} from '../TestGame';
import {formatMessage} from '../TestingUtils';

describe('MarsBotDraft', () => {
  let game: IGame;
  let human: TestPlayer;
  let marsBot: MarsBot;

  beforeEach(() => {
    [game, human] = testGame(1, {automa: true, draftVariant: true});
    marsBot = game.automaHooks!.marsBot;
    // Buy nothing and pass, which leads into the research phase of generation 2.
    human.popWaitingFor();
    game.playerIsFinishedWithResearchPhase(human);
    human.popWaitingFor();
    human.pass();
    game.playerIsFinishedTakingActions();
  });

  function selectCard(): SelectCard<IProjectCard> {
    return cast(human.popWaitingFor(), SelectCard<IProjectCard>);
  }

  /** Takes the first card offered in each of the 3 rounds. Returns the cards offered each round. */
  function draft(): Array<Array<IProjectCard>> {
    const offered: Array<Array<IProjectCard>> = [];
    for (let round = 1; round <= 3; round++) {
      const input = selectCard();
      offered.push([...input.cards]);
      input.cb([input.cards[0]]);
    }
    return offered;
  }

  /** Drops the draft in progress and starts another one. */
  function redraft() {
    human.popWaitingFor();
    marsBot.player.draftedCards = [];
    (game as Game)['gotoDraftPhase']();
  }

  it('passes the piles between the human and MarsBot until each has 4 cards', () => {
    expect(game.phase).eq(Phase.DRAFTING);

    const offered = draft();

    expect(offered.map((cards) => cards.length)).deep.eq([4, 3, 2]);
    // The pile MarsBot passes on holds none of the human's first pile, and comes back a card short.
    expect(offered[0]).to.not.include.members(offered[1]);
    expect(offered[0]).to.include.members(offered[2]);
  });

  it('offers the human the 4 cards they drafted to buy', () => {
    const offered = draft();

    // The 4th card comes without a choice, from the pile MarsBot passed on last.
    const bought = selectCard().cards;
    expect(bought).has.length(4);
    expect(bought).to.include.members(offered.map((cards) => cards[0]));
  });

  it('names MarsBot as who the cards are passed to', () => {
    expect(formatMessage(selectCard().title)).eq('Select a card to keep and pass the rest to MarsBot');
  });

  it('shows the cards at their discounted cost', () => {
    human.playedCards.push(new EarthCatapult());

    const input = selectCard();

    expect(input.toModel(human).cards.map((card) => card.calculatedCost))
      .deep.eq(input.cards.map((card) => Math.max(0, card.cost - 2)));
  });

  it('shows the picks as drafted during the draft', () => {
    const input = selectCard();
    const picked = input.cards[0];

    input.cb([picked]);

    expect(human.draftedCards).deep.eq([picked]);
  });

  for (const run of [
    {cardsLeft: 0, expected: {offered: [], bought: 0}},
    {cardsLeft: 1, expected: {offered: [], bought: 0}},
    {cardsLeft: 2, expected: {offered: [1], bought: 1}},
    {cardsLeft: 5, expected: {offered: [2], bought: 2}},
    {cardsLeft: 7, expected: {offered: [3, 2], bought: 3}},
  ] as const) {
    it('drafts from a nearly empty deck ' + JSON.stringify(run), () => {
      game.projectDeck.drawPile.length = run.cardsLeft;
      game.projectDeck.discardPile.length = 0;
      redraft();

      const offered = [];
      let input = selectCard();
      while (offered.length < run.expected.offered.length) {
        offered.push(input.cards.length);
        input.cb([input.cards[0]]);
        input = selectCard();
      }

      expect({offered, bought: input.cards.length}).deep.eq(run.expected);
    });
  }

  it('builds the action deck from 3 of the 4 cards MarsBot drafted and a bonus card', () => {
    // Drafts again, from 8 cards known up front.
    const drawn = game.projectDeck.drawPile.slice(0, 8);
    redraft();

    draft();

    const bought = selectCard().cards;
    const marsBotCards = drawn.filter((card) => !bought.includes(card));
    const projectCards = marsBot.actionDeck.cards.filter((card) => !(card instanceof MarsBotBonusCard));
    expect(marsBot.actionDeck.cards).has.length(4);
    expect(projectCards).has.length(3);
    expect([...projectCards, game.projectDeck.discardPile.at(-1)]).to.have.members(marsBotCards);
  });

  for (const run of [
    {picks: 1, expected: Phase.DRAFTING},
    {picks: 3, expected: Phase.RESEARCH},
  ] as const) {
    it('continues where it was after a reload ' + JSON.stringify(run), () => {
      let saved = game.serialize();
      game.save = () => {
        saved = game.serialize();
        return Promise.resolve();
      };
      redraft();
      for (let i = 0; i < run.picks; i++) {
        const input = selectCard();
        input.cb([input.cards[0]]);
      }
      /* Takes the first card offered until the buy step, and returns what both sides end up with. */
      function finish(g: IGame) {
        const player = g.players[0];
        const offered = [];
        while (g.phase === Phase.DRAFTING) {
          const input = cast(player.getWaitingFor(), SelectCard<IProjectCard>);
          player.clearWaitingFor();
          offered.push(input.cards.map(toName));
          input.cb([input.cards[0]]);
        }
        return {
          offered,
          bought: cast(player.getWaitingFor(), SelectCard<IProjectCard>).cards.map(toName),
          actionDeck: g.automaHooks!.marsBot.actionDeck.cards.map((card) => card.name),
        };
      }

      const reloaded = Game.deserialize(JSON.parse(JSON.stringify(saved)));

      expect(reloaded.phase).eq(run.expected);
      expect(finish(reloaded)).deep.eq(finish(game));
    });
  }
});
