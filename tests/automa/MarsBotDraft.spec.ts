import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {Phase} from '@/common/Phase';
import {cast, range, toName} from '@/common/utils/utils';
import {Game} from '@/server/Game';
import {IGame} from '@/server/IGame';
import {MarsBot} from '@/server/automa/MarsBot';
import {MarsBotBonusCard} from '@/server/automa/bonusCards/MarsBotBonusCard';
import {MarsBotCorps} from '@/server/automa/corps/MarsBotCorps';
import {Algae} from '@/server/cards/base/Algae';
import {GanymedeColony} from '@/server/cards/base/GanymedeColony';
import {Mine} from '@/server/cards/base/Mine';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {SelectCard} from '@/server/inputs/SelectCard';
import {TestPlayer} from '../TestPlayer';
import {testGame} from '../TestGame';
import {formatMessage} from '../TestingUtils';
import {Difficulty} from '@/common/automa/AutomaTypes';

describe('MarsBotDraft', () => {
  let game: IGame;
  let human: TestPlayer;
  let marsBot: MarsBot;

  beforeEach(() => {
    [game, human] = testGame(1, {automa: {enabled: true}, draftVariant: true});
    marsBot = game.marsBot!;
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

  for (const run of [
    {cardsLeft: 1, expected: {offered: [], bought: 0}},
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
    expect(marsBot.player.draftedCards).is.empty;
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
          actionDeck: g.marsBot!.actionDeck.cards.map((card) => card.name),
        };
      }

      const reloaded = Game.deserialize(JSON.parse(JSON.stringify(saved)));

      expect(reloaded.phase).eq(run.expected);
      expect(finish(reloaded)).deep.eq(finish(game));
    });
  }

  it("has MarsBot take the best card for its corporation's draft priority", () => {
    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.SATURN_SYSTEMS)!);
    // The human is dealt the first 4 cards and MarsBot the next 4, with the Jovian card third.
    const jovian = new GanymedeColony();
    game.projectDeck.drawPile.splice(0, 8, new Mine(), new Mine(), new Mine(), new Mine(), new Algae(), new Algae(), jovian, new Algae());

    redraft();

    expect(marsBot.player.draftedCards).deep.eq([jovian]);
  });

  it("shows MarsBot's picks and the card its draft priority discards", () => {
    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.SATURN_SYSTEMS)!);
    redraft();
    game.gameLog.length = 0;

    draft();

    const messages = game.gameLog.map(formatMessage);
    // The first pick is made as the draft starts, before the log is cleared.
    expect(messages.filter((message) => message.startsWith(`${marsBot.player.color} drafts `))).has.length(3);
    expect(messages).to.include(`${marsBot.player.color} discards ${game.projectDeck.discardPile.at(-1)!.name} after the draft`);
  });

  it("keeps MarsBot's picks hidden without a draft priority", () => {
    redraft();

    draft();

    expect(game.gameLog.map(formatMessage).filter((message) => message.startsWith(`${marsBot.player.color} drafts `))).is.empty;
  });

  it('keeps all 4 cards when the draft priority protects them all', () => {
    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.CREDICOR)!);
    // CrediCor keeps the most expensive cards, and these all cost the same.
    game.projectDeck.drawPile.splice(0, 8, ...range(8).map(() => new Mine()));
    redraft();

    draft();

    expect(marsBot.actionDeck.cards.filter((card) => !(card instanceof MarsBotBonusCard))).has.length(4);
  });

  for (const run of [
    {difficulty: Difficulty.NORMAL, floaters: 0, expected: {projectCards: 3, floaters: 0}},
    {difficulty: Difficulty.NORMAL, floaters: 6, expected: {projectCards: 4, floaters: 1}},
    {difficulty: Difficulty.BRUTAL, floaters: 0, expected: {projectCards: 4, floaters: 0}},
    {difficulty: Difficulty.BRUTAL, floaters: 6, expected: {projectCards: 5, floaters: 1}},
  ] as const) {
    it('keeps and buys drafted cards by difficulty and floaters ' + JSON.stringify(run), () => {
      [game, human] = testGame(1, {automa: {enabled: true, difficulty: run.difficulty}, draftVariant: true, expansions: {venus: true}});
      marsBot = game.marsBot!;
      // Without Hoverlord to claim, MarsBot spends its floaters on cards.
      game.milestones = [];
      marsBot.floaters = run.floaters;
      human.popWaitingFor();
      marsBot.player.draftedCards = game.projectDeck.drawN(game, 4);
      game.marsBot!.hooks.handleResearchPhase();

      const projectCards = marsBot.actionDeck.cards.filter((card) => !(card instanceof MarsBotBonusCard)).length;
      expect({projectCards, floaters: marsBot.floaters}).deep.eq(run.expected);
    });
  }

  it('discards nothing on Brutal when the corporation has a draft priority', () => {
    [game, human] = testGame(1, {automa: {enabled: true, difficulty: Difficulty.BRUTAL}, draftVariant: true});
    marsBot = game.marsBot!;
    marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.CREDICOR)!);
    human.popWaitingFor();
    // CrediCor's priority would discard one of the cheaper cards.
    marsBot.player.draftedCards = [new Mine(), new Algae(), new Algae(), new GanymedeColony()];
    game.projectDeck.discardPile.length = 0;

    game.marsBot!.hooks.handleResearchPhase();

    const projectCards = marsBot.actionDeck.cards.filter((card) => !(card instanceof MarsBotBonusCard));
    expect(projectCards).has.length(4);
    expect(game.projectDeck.discardPile).is.empty;
  });

  it('keeps the 4th card for 5 Titan floaters with Colonies and without Venus Next', () => {
    [game, human] = testGame(1, {automa: {enabled: true}, draftVariant: true, expansions: {colonies: true}});
    marsBot = game.marsBot!;
    marsBot.shippingBoard.add(ColonyName.TITAN, 5);
    human.popWaitingFor();
    marsBot.player.draftedCards = game.projectDeck.drawN(game, 4);

    game.marsBot!.hooks.handleResearchPhase();

    const projectCards = marsBot.actionDeck.cards.filter((card) => !(card instanceof MarsBotBonusCard));
    expect(projectCards).has.length(4);
    expect(marsBot.shippingBoard.get(ColonyName.TITAN)).eq(0);
  });

  for (const run of [
    {difficulty: Difficulty.NORMAL},
    {difficulty: Difficulty.BRUTAL},
  ] as const) {
    it('raises the temperature for Stormcraft when floaters are spent on a card ' + JSON.stringify(run), () => {
      [game, human] = testGame(1, {automa: {enabled: true, difficulty: run.difficulty}, draftVariant: true, expansions: {venus: true}});
      marsBot = game.marsBot!;
      game.milestones = [];
      marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.STORMCRAFT_INCORPORATED)!);
      // Stormcraft's round start adds the 5th floater.
      marsBot.floaters = 4;
      human.popWaitingFor();
      marsBot.player.draftedCards = game.projectDeck.drawN(game, 4);
      const temperature = game.getTemperature();

      game.marsBot!.hooks.handleResearchPhase();

      expect(marsBot.floaters).eq(0);
      expect(game.getTemperature()).eq(temperature + 2);
    });
  }
});
