import {expect} from 'chai';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {IGame} from '../../src/server/IGame';
import {Game} from '../../src/server/Game';
import {Phase} from '../../src/common/Phase';
import {MarsBot} from '../../src/server/automa/MarsBot';
import {BoardName} from '../../src/common/boards/BoardName';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {MarsBotCorps} from '../../src/server/automa/corps/MarsBotCorps';
import {CardName} from '../../src/common/cards/CardName';
import {ColonyName} from '../../src/common/colonies/ColonyName';
import {range} from '../../src/common/utils/utils';
import {formatMessage} from '../TestingUtils';
import {EarthCatapult} from '../../src/server/cards/base/EarthCatapult';
import {Algae} from '../../src/server/cards/base/Algae';
import {GanymedeColony} from '../../src/server/cards/base/GanymedeColony';
import {Mine} from '../../src/server/cards/base/Mine';
import {MarsBotBonusCard} from '../../src/server/automa/bonusCards/MarsBotBonusCard';
import {Difficulty} from '@/common/automa/AutomaTypes';

function createAutomaGameWithDraft(): {game: IGame, human: TestPlayer, marsBot: MarsBot} {
  const [game, human] = testGame(1, {
    automa: {enabled: true, difficulty: Difficulty.NORMAL},
    boardName: BoardName.THARSIS,
    draftVariant: true,
  });
  return {game, human, marsBot: game.marsBot!};
}

/** Drops what the human is asked and starts the research draft. */
function startDraft(game: IGame, human: TestPlayer) {
  human.popWaitingFor();
  (game as Game)['gotoDraftPhase']();
}

function createAutomaGameNoDraft(): {game: IGame, human: TestPlayer, marsBot: MarsBot} {
  const [game, human] = testGame(1, {
    automa: {enabled: true, difficulty: Difficulty.NORMAL},
    boardName: BoardName.THARSIS,
    draftVariant: false,
  });
  return {game, human, marsBot: game.marsBot!};
}

describe('MarsBot Draft Variant', () => {
  describe('Non-drafting research (default)', () => {
    it('MarsBot gets 4 cards without draft', () => {
      const {marsBot} = createAutomaGameNoDraft();
      marsBot.actionDeck.buildResearchDeck();
      expect(marsBot.actionDeck.cards.length).to.eq(4);
    });
  });

  describe('Draft research phase', () => {
    it('draft presents SelectCard to human player', () => {
      const {game, human} = createAutomaGameWithDraft();
      startDraft(game, human);

      // Human should be waiting for a SelectCard (draft round 1)
      const waitingFor = human.popWaitingFor();
      expect(waitingFor).to.not.be.undefined;
      // The waitingFor should be a SelectCard with 4 cards
      expect(waitingFor).to.be.instanceOf(SelectCard);
    });

    it('draft round 1 offers 4 cards', () => {
      const {game, human} = createAutomaGameWithDraft();
      startDraft(game, human);

      const waitingFor = human.popWaitingFor() as SelectCard<IProjectCard>;
      expect(waitingFor.cards.length).to.eq(4);
    });

    it('after picking 1 card, next round offers 3 cards (swapped pile)', () => {
      const {game, human} = createAutomaGameWithDraft();
      startDraft(game, human);

      const round1 = human.popWaitingFor() as SelectCard<IProjectCard>;
      const firstCard = round1.cards[0];

      round1.cb([firstCard]);

      const round2 = human.popWaitingFor() as SelectCard<IProjectCard>;
      expect(round2).to.not.be.undefined;
      expect(round2.cards.length).to.eq(3);
    });

    it('after 3 rounds of picking, human has buy phase', () => {
      const {game, human} = createAutomaGameWithDraft();
      startDraft(game, human);

      for (let round = 0; round < 3; round++) {
        const selectCard = human.popWaitingFor() as SelectCard<IProjectCard>;
        expect(selectCard).to.not.be.undefined;
        expect(selectCard.cards.length).to.eq(4 - round);
        selectCard.cb([selectCard.cards[0]]);
      }

      // After 3 rounds, the 4th card comes by itself and the human buys
      const buyPhase = human.popWaitingFor() as SelectCard<IProjectCard>;
      expect(buyPhase.cards.length).to.eq(4);
    });

    it('MarsBot gets 4 drafted cards → 3 kept + 1 bonus = 4 action deck', () => {
      const {game, human, marsBot} = createAutomaGameWithDraft();
      startDraft(game, human);

      for (let round = 0; round < 3; round++) {
        const selectCard = human.popWaitingFor() as SelectCard<IProjectCard>;
        selectCard.cb([selectCard.cards[0]]);
      }

      // MarsBot should have built its action deck from the draft
      // 4 drafted → discard 1 → 3 cards + 1 bonus = 4 total
      expect(marsBot.actionDeck.cards.length).to.eq(4);
    });

    it('project deck reduces by 8 cards (two piles of 4)', () => {
      const {game, human} = createAutomaGameWithDraft();
      const deckSizeBefore = game.projectDeck.drawPile.length;

      startDraft(game, human);

      const totalDrawn = deckSizeBefore - game.projectDeck.drawPile.length;
      expect(totalDrawn).to.eq(8);
    });

    it('MarsBot discards 1 drafted card to project discard', () => {
      const {game, human} = createAutomaGameWithDraft();
      const discardBefore = game.projectDeck.discardPile.length;

      startDraft(game, human);

      for (let round = 0; round < 3; round++) {
        const selectCard = human.popWaitingFor() as SelectCard<IProjectCard>;
        selectCard.cb([selectCard.cards[0]]);
      }

      expect(game.projectDeck.discardPile.length).to.eq(discardBefore + 1);
    });

    // With a draft priority the player sees every card MarsBot keeps and the one it discards (rulebook B p.2, Nick BGG 3542834).
    it("logs MarsBot's picks and discard when it has a draft priority", () => {
      const {game, human, marsBot} = createAutomaGameWithDraft();
      marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.SATURN_SYSTEMS)!);
      game.gameLog.length = 0;
      startDraft(game, human);

      for (let round = 0; round < 3; round++) {
        const selectCard = human.popWaitingFor() as SelectCard<IProjectCard>;
        selectCard.cb([selectCard.cards[0]]);
      }

      const messages = game.gameLog.map(formatMessage);
      const draftMessages = messages.filter((message) => message.startsWith('MarsBot drafts '));
      expect(draftMessages).has.length(4);
      const discarded = game.projectDeck.discardPile[game.projectDeck.discardPile.length - 1];
      expect(messages).to.include(`MarsBot discards ${discarded.name} after the draft`);
    });

    it("does not log MarsBot's picks without a draft priority", () => {
      const {game, human} = createAutomaGameWithDraft();
      startDraft(game, human);

      for (let round = 0; round < 3; round++) {
        const selectCard = human.popWaitingFor() as SelectCard<IProjectCard>;
        selectCard.cb([selectCard.cards[0]]);
      }

      const messages = game.gameLog.map(formatMessage);
      const draftMessages = messages.filter((message) => message.startsWith('MarsBot drafts '));
      expect(draftMessages).is.empty;
    });

    it('swapped piles mean the human sees the other pile each round', () => {
      const {game, human} = createAutomaGameWithDraft();
      startDraft(game, human);

      const round1 = human.popWaitingFor() as SelectCard<IProjectCard>;
      const round1Cards = [...round1.cards];
      round1.cb([round1Cards[0]]);

      const round2Cards = [...(human.popWaitingFor() as SelectCard<IProjectCard>).cards];
      expect(round2Cards).has.length(3);
      expect(round2Cards.filter((card) => round1Cards.includes(card))).is.empty;
    });
  });

  describe('A new generation', () => {
    it('starts with the draft', () => {
      const {game, human} = createAutomaGameWithDraft();
      human.popWaitingFor();

      (game as Game)['startGeneration']();

      expect(game.phase).to.eq(Phase.DRAFTING);
    });
  });

  describe('Like the players draft', () => {
    /** Takes the first card offered in every round, and returns how many each round offered. */
    function draft(game: IGame, human: TestPlayer): Array<number> {
      const offered: Array<number> = [];
      while (game.phase === Phase.DRAFTING) {
        const input = human.popWaitingFor() as SelectCard<IProjectCard>;
        offered.push(input.cards.length);
        input.cb([input.cards[0]]);
      }
      return offered;
    }

    it('has MarsBot take the best card for its draft priority', () => {
      const {game, human, marsBot} = createAutomaGameWithDraft();
      marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.SATURN_SYSTEMS)!);
      // The human is dealt the first 4 cards and MarsBot the next 4, with the Jovian card third.
      const ganymede = new GanymedeColony();
      game.projectDeck.drawPile.splice(0, 8, new Mine(), new Mine(), new Mine(), new Mine(), new Algae(), new Algae(), ganymede, new Algae());

      startDraft(game, human);

      expect(marsBot.player.draftedCards).deep.eq([ganymede]);
    });

    for (const run of [
      {difficulty: Difficulty.NORMAL, expected: {projectCards: 3, discarded: 1}},
      {difficulty: Difficulty.BRUTAL, expected: {projectCards: 4, discarded: 0}},
    ] as const) {
      it('builds the action deck from the drafted cards ' + JSON.stringify(run), () => {
        const [game, human] = testGame(1, {automa: {enabled: true, difficulty: run.difficulty}, draftVariant: true});
        const marsBot = game.marsBot!;
        startDraft(game, human);

        draft(game, human);

        const projectCards = marsBot.actionDeck.cards.filter((card) => !(card instanceof MarsBotBonusCard)).length;
        expect({projectCards, discarded: game.projectDeck.discardPile.length}).deep.eq(run.expected);
      });
    }

    it('keeps all 4 cards when the draft priority protects them all', () => {
      const {game, human, marsBot} = createAutomaGameWithDraft();
      marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.CREDICOR)!);
      // CrediCor keeps the most expensive cards, and these all cost the same.
      game.projectDeck.drawPile.splice(0, 8, ...range(8).map(() => new Mine()));
      startDraft(game, human);

      draft(game, human);

      expect(marsBot.actionDeck.cards.filter((card) => !(card instanceof MarsBotBonusCard))).has.length(4);
    });

    for (const run of [
      {difficulty: Difficulty.NORMAL, floaters: 0, expected: {projectCards: 3, floaters: 0}},
      {difficulty: Difficulty.NORMAL, floaters: 6, expected: {projectCards: 4, floaters: 1}},
      {difficulty: Difficulty.BRUTAL, floaters: 0, expected: {projectCards: 4, floaters: 0}},
      {difficulty: Difficulty.BRUTAL, floaters: 6, expected: {projectCards: 5, floaters: 1}},
    ] as const) {
      it('keeps and buys drafted cards by difficulty and floaters ' + JSON.stringify(run), () => {
        const [game, human] = testGame(1, {automa: {enabled: true, difficulty: run.difficulty}, draftVariant: true, expansions: {venus: true}});
        const marsBot = game.marsBot!;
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
      const [game, human] = testGame(1, {automa: {enabled: true, difficulty: Difficulty.BRUTAL}, draftVariant: true});
      const marsBot = game.marsBot!;
      marsBot.setCorpAndSetup(MarsBotCorps.get(CardName.CREDICOR)!);
      human.popWaitingFor();
      // CrediCor's priority would discard one of the cheaper cards.
      marsBot.player.draftedCards = [new Mine(), new Algae(), new Algae(), new GanymedeColony()];
      game.projectDeck.discardPile.length = 0;

      game.marsBot!.hooks.handleResearchPhase();

      expect(marsBot.actionDeck.cards.filter((card) => !(card instanceof MarsBotBonusCard))).has.length(4);
      expect(game.projectDeck.discardPile).is.empty;
    });

    it('keeps the 4th card for 5 Titan floaters with Colonies and without Venus Next', () => {
      const [game, human] = testGame(1, {automa: {enabled: true}, draftVariant: true, expansions: {colonies: true}});
      const marsBot = game.marsBot!;
      marsBot.shippingBoard.add(ColonyName.TITAN, 5);
      human.popWaitingFor();
      marsBot.player.draftedCards = game.projectDeck.drawN(game, 4);

      game.marsBot!.hooks.handleResearchPhase();

      expect(marsBot.actionDeck.cards.filter((card) => !(card instanceof MarsBotBonusCard))).has.length(4);
      expect(marsBot.shippingBoard.get(ColonyName.TITAN)).eq(0);
    });

    for (const difficulty of [Difficulty.NORMAL, Difficulty.BRUTAL] as const) {
      it('raises the temperature for Stormcraft when floaters are spent on a card, ' + difficulty, () => {
        const [game, human] = testGame(1, {automa: {enabled: true, difficulty: difficulty}, draftVariant: true, expansions: {venus: true}});
        const marsBot = game.marsBot!;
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

    it('shows the cards at their discounted cost', () => {
      const {game, human} = createAutomaGameWithDraft();
      human.playedCards.push(new EarthCatapult());
      startDraft(game, human);

      const input = human.popWaitingFor() as SelectCard<IProjectCard>;

      expect(input.toModel(human).cards.map((card) => card.calculatedCost))
        .deep.eq(input.cards.map((card) => Math.max(0, card.cost - 2)));
    });

    it('shows the picks as drafted during the draft', () => {
      const {game, human} = createAutomaGameWithDraft();
      startDraft(game, human);
      const input = human.popWaitingFor() as SelectCard<IProjectCard>;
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
        const {game, human} = createAutomaGameWithDraft();
        game.projectDeck.drawPile.length = run.cardsLeft;
        game.projectDeck.discardPile.length = 0;
        startDraft(game, human);

        const offered = draft(game, human);

        const bought = (human.popWaitingFor() as SelectCard<IProjectCard>).cards.length;
        expect({offered, bought}).deep.eq(run.expected);
      });
    }

    for (const run of [
      {picks: 1, expected: Phase.DRAFTING},
      {picks: 3, expected: Phase.RESEARCH},
    ] as const) {
      it('continues where it was after a reload ' + JSON.stringify(run), () => {
        const {game, human} = createAutomaGameWithDraft();
        game.generation = 2;
        let saved = game.serialize();
        game.save = () => {
          saved = game.serialize();
          return Promise.resolve();
        };
        startDraft(game, human);
        for (let i = 0; i < run.picks; i++) {
          const input = human.popWaitingFor() as SelectCard<IProjectCard>;
          input.cb([input.cards[0]]);
        }
        /* Takes the first card offered until the buy step, and returns what both sides end up with. */
        function finish(g: IGame) {
          const player = g.players[0];
          const offered = [];
          while (g.phase === Phase.DRAFTING) {
            const input = player.getWaitingFor() as SelectCard<IProjectCard>;
            player.clearWaitingFor();
            offered.push(input.cards.map((card) => card.name));
            input.cb([input.cards[0]]);
          }
          return {
            offered,
            bought: (player.getWaitingFor() as SelectCard<IProjectCard>).cards.map((card) => card.name),
            actionDeck: g.marsBot!.actionDeck.cards.map((card) => card.name),
          };
        }

        const reloaded = Game.deserialize(JSON.parse(JSON.stringify(saved)));

        expect(reloaded.phase).eq(run.expected);
        expect(finish(reloaded)).deep.eq(finish(game));
      });
    }

    it('starts the draft of a game saved with nothing drafted', () => {
      const {game} = createAutomaGameWithDraft();
      game.generation = 2;
      game.phase = Phase.RESEARCH;

      const reloaded = Game.deserialize(JSON.parse(JSON.stringify(game.serialize())));

      expect(reloaded.phase).eq(Phase.DRAFTING);
      expect(reloaded.players[0].getWaitingFor()).is.not.undefined;
    });
  });
});
