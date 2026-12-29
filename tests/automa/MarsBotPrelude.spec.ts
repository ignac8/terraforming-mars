import {expect} from 'chai';
import {testGame} from '../TestGame';
import {IGame} from '../../src/server/IGame';
import {TestPlayer} from '../TestPlayer';
import {MarsBot} from '../../src/server/automa/MarsBot';
import {BoardName} from '../../src/common/boards/BoardName';
import {CardName} from '../../src/common/cards/CardName';
import {MarsBotBoard} from '../../src/server/automa/MarsBotBoard';
import {THARSIS_MARSBOT_BOARD} from '../../src/server/automa/boards/TharsisMarsBot';
import {MARSBOT_MAX_GENERATION, MARSBOT_MAX_GENERATION_PRELUDE} from '../../src/common/automa/AutomaTypes';
import {vpLine} from './vpLine';
import {Phase} from '@/common/Phase';
import {Payment} from '@/common/inputs/Payment';
import {cast} from '@/common/utils/utils';
import {newPrelude} from '@/server/createCard';
import {SelectCard} from '@/server/inputs/SelectCard';
import {runAllActions} from '../TestingUtils';
import {Difficulty} from '@/common/automa/AutomaTypes';

function createAutomaGame(opts: {prelude?: boolean, prelude2?: boolean, difficulty?: Difficulty} = {}): {game: IGame, human: TestPlayer, marsBot: MarsBot} {
  const [game, human] = testGame(1, {
    automa: {enabled: true, difficulty: opts.difficulty ?? Difficulty.NORMAL},
    boardName: BoardName.THARSIS,
    expansions: {prelude: opts.prelude ?? false, prelude2: opts.prelude2 ?? false},
  });
  expect(game.marsBot).to.not.be.undefined;
  return {game, human, marsBot: game.marsBot!};
}

describe('MarsBot Prelude Support', () => {
  describe('Setup', () => {
    it('MarsBot does NOT receive Prelude cards', () => {
      const {marsBot} = createAutomaGame({prelude: true});
      expect(marsBot.player.dealtPreludeCards).to.have.length(0);
    });

    it('MarsBot receives 3 extra project cards with Prelude (7 total in initial action deck)', () => {
      const {marsBot} = createAutomaGame({prelude: true});
      // Normal: 3 project + 1 bonus = 4. With Prelude: 6 project + 1 bonus = 7
      expect(marsBot.actionDeck.cards.length).to.eq(7);
    });

    it('MarsBot has normal 4-card action deck without Prelude', () => {
      const {marsBot} = createAutomaGame();
      expect(marsBot.actionDeck.cards.length).to.eq(4);
    });

    it('Brutal MarsBot starts with 4 project cards instead of 3', () => {
      const {marsBot} = createAutomaGame({difficulty: Difficulty.BRUTAL});
      expect(marsBot.actionDeck.cards.length).to.eq(5);
    });

    it('Brutal MarsBot with Prelude starts with 7 project cards', () => {
      const {marsBot} = createAutomaGame({prelude: true, difficulty: Difficulty.BRUTAL});
      expect(marsBot.actionDeck.cards.length).to.eq(8);
    });

    it('MarsBot receives 3 extra project cards with Prelude 2 only', () => {
      const {marsBot} = createAutomaGame({prelude: true, prelude2: true});
      expect(marsBot.actionDeck.cards.length).to.eq(7);
    });
  });

  for (const run of [
    {preludes: [CardName.ALLIED_BANK, CardName.SUPPLIER], headStartActions: 0},
    {preludes: [CardName.ALLIED_BANK, CardName.HEAD_START], headStartActions: 2},
  ] as const) {
    it('gives the human the first action after the preludes, ' + JSON.stringify(run), () => {
      const {game, human, marsBot} = createAutomaGame();
      human.popWaitingFor();
      human.preludeCardsInHand.push(...run.preludes.map((name) => newPrelude(name)!));
      human.megaCredits = 30;
      // As with a corporation whose box waits for the preludes
      marsBot.beforeActionPhasePending = true;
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

      expect(game.phase).to.eq(Phase.ACTION);
      expect(game.activePlayer).to.eq(human);
      expect(marsBot.actionDeck.cards).to.have.length(4);
      expect(marsBot.beforeActionPhasePending).is.false;
    });
  }

  describe('Recession removal', () => {
    it('Recession is removed from Prelude deck when automa + Prelude 2', () => {
      const {game} = createAutomaGame({prelude: true, prelude2: true});
      const allPreludeCards = [
        ...game.preludeDeck.drawPile,
        ...game.preludeDeck.discardPile,
      ];
      const recession = allPreludeCards.find((c) => c.name === CardName.RECESSION);
      expect(recession).to.be.undefined;
    });

    it('Recession is removed from a custom prelude list without Prelude 2', () => {
      const [game] = testGame(1, {
        automa: {enabled: true},
        expansions: {prelude: true},
        customPreludes: [CardName.RECESSION, CardName.ALLIED_BANK, CardName.SUPPLIER],
      });
      const names = [...game.preludeDeck.drawPile, ...game.players[0].dealtPreludeCards].map((card) => card.name);
      expect(names).to.include(CardName.SUPPLIER);
      expect(names).to.not.include(CardName.RECESSION);
    });

    it('Recession is NOT removed in non-automa games with Prelude 2', () => {
      const [game] = testGame(2, {
        expansions: {prelude: true, prelude2: true},
      });
      const allPreludeCards = [
        ...game.preludeDeck.drawPile,
        ...game.preludeDeck.discardPile,
      ];
      const recession = allPreludeCards.find((c) => c.name === CardName.RECESSION);
      expect(recession).to.not.be.undefined;
    });
  });

  describe('Wild tag handling', () => {
    it('Wild tag advances least-advanced track', () => {
      const marsBotBoard = new MarsBotBoard(THARSIS_MARSBOT_BOARD);
      marsBotBoard.tracks[0].position = 3;
      marsBotBoard.tracks[1].position = 2;
      marsBotBoard.tracks[2].position = 1;
      // Tracks 3-6 are all at 0, so the topmost of them is track 3.
      const leastIndex = marsBotBoard.getLeastAdvancedTrackIndex();
      expect(leastIndex).to.eq(3);
    });

    it('Wild tag with tie: topmost track (lowest index) wins', () => {
      const marsBotBoard = new MarsBotBoard(THARSIS_MARSBOT_BOARD);
      // All tracks at 0 — least advanced is track 0 (topmost)
      const leastIndex = marsBotBoard.getLeastAdvancedTrackIndex();
      expect(leastIndex).to.eq(0);
    });

    it('Wild tag with tie: picks lowest index among tied tracks', () => {
      const marsBotBoard = new MarsBotBoard(THARSIS_MARSBOT_BOARD);
      for (let i = 0; i < 7; i++) {
        marsBotBoard.tracks[i].position = 5;
      }
      marsBotBoard.tracks[2].position = 3;
      marsBotBoard.tracks[4].position = 3;
      const leastIndex = marsBotBoard.getLeastAdvancedTrackIndex();
      expect(leastIndex).to.eq(2); // Track 2 is topmost of the tied ones
    });
  });

  describe('Generation limits', () => {
    it('lastSoloGeneration returns 18 with Prelude', () => {
      const {game} = createAutomaGame({prelude: true});
      expect(game.marsBot!.hooks.lastSoloGeneration()).to.eq(18);
    });

    it('lastSoloGeneration returns 20 without Prelude', () => {
      const {game} = createAutomaGame();
      expect(game.marsBot!.hooks.lastSoloGeneration()).to.eq(20);
    });

    it('lastSoloGeneration returns 18 with Prelude', () => {
      const {game} = createAutomaGame({prelude: true});
      expect(game.marsBot!.hooks.lastSoloGeneration()).to.eq(MARSBOT_MAX_GENERATION_PRELUDE);
    });

    it('lastSoloGeneration returns 20 without Prelude', () => {
      const {game} = createAutomaGame();
      expect(game.marsBot!.hooks.lastSoloGeneration()).to.eq(MARSBOT_MAX_GENERATION);
    });

    it('isGameOver returns true at generation 18 with Prelude', () => {
      const {game} = createAutomaGame({prelude: true});
      game.generation = 18;
      expect(game.marsBot!.hooks.isGameOver()).to.be.true;
    });

    it('isGameOver returns false at generation 17 with Prelude', () => {
      const {game} = createAutomaGame({prelude: true});
      game.generation = 17;
      expect(game.marsBot!.hooks.isGameOver()).to.be.false;
    });

    it('isGameOver returns false at generation 18 without Prelude', () => {
      const {game} = createAutomaGame();
      game.generation = 18;
      expect(game.marsBot!.hooks.isGameOver()).to.be.false;
    });

    it('isGameOver returns true at generation 20 without Prelude', () => {
      const {game} = createAutomaGame();
      game.generation = 20;
      expect(game.marsBot!.hooks.isGameOver()).to.be.true;
    });
  });

  describe('M€ to VP with Prelude', () => {
    it('M€ to VP at gen 15 with Prelude: 1 VP per 3 MC', () => {
      const {game, marsBot} = createAutomaGame({prelude: true});
      game.generation = 15;
      marsBot.megacredits = 9;
      const scoring = marsBot.getVictoryPoints();
      expect(vpLine(scoring, 'M€ to VP')).to.eq(3); // 9 / 3 = 3
    });

    it('M€ to VP at gen 17 with Prelude: 1 VP per 1 MC', () => {
      const {game, marsBot} = createAutomaGame({prelude: true});
      game.generation = 17;
      marsBot.megacredits = 12;
      const scoring = marsBot.getVictoryPoints();
      expect(vpLine(scoring, 'M€ to VP')).to.eq(12); // 12 / 1 = 12
    });

    it('instant win at gen 18 with Prelude: mcToVP is 0', () => {
      const {game, marsBot} = createAutomaGame({prelude: true});
      game.generation = 18;
      marsBot.megacredits = 100;
      const scoring = marsBot.getVictoryPoints();
      expect(vpLine(scoring, 'M€ to VP')).to.eq(0); // Instant win, no VP calculation
    });

    it('gen 18 is NOT instant win without Prelude', () => {
      const {game, marsBot} = createAutomaGame();
      game.generation = 18;
      marsBot.megacredits = 8;
      const scoring = marsBot.getVictoryPoints();
      expect(vpLine(scoring, 'M€ to VP')).to.eq(4); // 8 / 2 = 4 (gen 18 = 1 VP per 2 MC)
    });
  });
});
