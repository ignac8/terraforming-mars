import {expect} from 'chai';
import {Phase} from '@/common/Phase';
import {IGame} from '@/server/IGame';
import {MarsBot} from '@/server/automa/MarsBot';
import {MarsBotBonusCard} from '@/server/automa/bonusCards/MarsBotBonusCard';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {SelectCard} from '@/server/inputs/SelectCard';
import {TestPlayer} from '../TestPlayer';
import {testGame} from '../TestGame';
import {cast} from '@/common/utils/utils';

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

  /** Takes the first card offered in each of the 4 rounds. Returns the cards offered each round. */
  function draft(): Array<Array<IProjectCard>> {
    const offered: Array<Array<IProjectCard>> = [];
    for (let round = 1; round <= 4; round++) {
      const input = selectCard();
      offered.push([...input.cards]);
      input.cb([input.cards[0]]);
    }
    return offered;
  }

  it('passes the piles between the human and MarsBot until each has 4 cards', () => {
    expect(game.phase).eq(Phase.RESEARCH);

    const offered = draft();

    expect(offered.map((cards) => cards.length)).deep.eq([4, 3, 2, 1]);
    // The pile MarsBot passes on holds none of the human's first pile, and comes back a card short.
    expect(offered[0]).to.not.include.members(offered[1]);
    expect(offered[0]).to.include.members(offered[2]);
    expect(offered[1]).to.include.members(offered[3]);
  });

  it('offers the human the 4 cards they drafted to buy', () => {
    const picks = draft().map((cards) => cards[0]);

    expect(selectCard().cards).to.have.members(picks);
  });

  it('builds the action deck from 3 of the 4 cards MarsBot drafted and a bonus card', () => {
    // Drafts again, from 8 cards known up front.
    human.popWaitingFor();
    const drawn = game.projectDeck.drawPile.slice(-8);
    game.gotoResearchPhase();

    const picks = draft().map((cards) => cards[0]);

    const marsBotCards = drawn.filter((card) => !picks.includes(card));
    const projectCards = marsBot.actionDeck.cards.filter((card) => !(card instanceof MarsBotBonusCard));
    expect(marsBot.actionDeck.cards).has.length(4);
    expect(projectCards).has.length(3);
    expect([...projectCards, game.projectDeck.discardPile.at(-1)]).to.have.members(marsBotCards);
  });
});
