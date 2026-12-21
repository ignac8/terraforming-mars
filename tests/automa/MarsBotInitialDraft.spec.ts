import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {Phase} from '@/common/Phase';
import {cast, toName} from '@/common/utils/utils';
import {MarsBotBonusCard} from '@/server/automa/bonusCards/MarsBotBonusCard';
import {MarsBotDraftResolver} from '@/server/automa/corps/MarsBotDraftResolver';
import {getMarsBotCorp} from '@/server/automa/corps/MarsBotCorpRegistry';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {Game} from '@/server/Game';
import {IGame} from '@/server/IGame';
import {SelectCard} from '@/server/inputs/SelectCard';
import {SelectInitialCards} from '@/server/inputs/SelectInitialCards';
import {draftHandsOf} from '@/server/replay/picks';
import {testGame, TestGameOptions} from '../TestGame';
import {formatMessage} from '../TestingUtils';

function setup(options: Partial<TestGameOptions> = {}): IGame {
  const [game] = testGame(1, {automa: true, initialDraftVariant: true, skipInitialCardSelection: false, ...options});
  return game;
}

/** Drafts the first card on offer, `count` times, and returns the names of the cards it was offered. */
function pick(game: IGame, count: number): Array<Array<CardName>> {
  const offers: Array<Array<CardName>> = [];
  for (let i = 0; i < count; i++) {
    const cards = cast(game.players[0].getWaitingFor(), SelectCard).cards;
    offers.push(cards.map(toName));
    game.players[0].process({type: 'card', cards: [cards[0].name]});
  }
  return offers;
}

/** The names of `cards` in the order MarsBot wants them. */
function ranked(game: IGame, cards: ReadonlyArray<IProjectCard>): Array<CardName> {
  const marsBot = game.automaHooks!.marsBot;
  return new MarsBotDraftResolver(marsBot.marsBotBoard, () => {}).rankForInitialDraft(cards, marsBot.revealedCorp?.draftPriority).map(toName);
}

function actionDeckProjectCards(game: IGame): Array<CardName> {
  return game.automaHooks!.marsBot.actionDeck.cards.flatMap((card) => card instanceof MarsBotBonusCard ? [] : [card.name]);
}

describe('MarsBot initial draft', () => {
  for (const run of [
    {automaDifficulty: 'normal', prelude: false, expected: 3},
    {automaDifficulty: 'normal', prelude: true, expected: 6},
    {automaDifficulty: 'brutal', prelude: true, expected: 7},
  ] as const) {
    it("builds MarsBot's first action deck from its best drafted cards " + JSON.stringify(run), () => {
      const game = setup({automaDifficulty: run.automaDifficulty, expansions: {prelude: run.prelude}});
      const marsBot = game.automaHooks!.marsBot;
      expect(marsBot.actionDeck.cards).is.empty;

      pick(game, 7);
      const drafted = [...marsBot.player.draftedCards];
      expect(drafted).has.length(9);
      const lastCard = cast(game.players[0].getWaitingFor(), SelectCard<IProjectCard>).cards[1];
      pick(game, 1);

      const names = ranked(game, [...drafted, lastCard]);
      expect(actionDeckProjectCards(game)).to.have.members(names.slice(0, run.expected));
      expect(game.projectDeck.discardPile.map(toName)).to.have.members(names.slice(run.expected));
      expect(marsBot.player.draftedCards).is.empty;
      expect(game.players[0].dealtProjectCards).has.length(10);
      expect(game.phase).eq(Phase.RESEARCH);
      cast(game.players[0].getWaitingFor(), SelectInitialCards);
    });
  }

  it('swaps hands with MarsBot after each pick', () => {
    const game = setup();
    const marsBotHand = game.marsBotPlayer!.draftHand.map(toName);

    const [first, second, third] = pick(game, 3);

    expect(first).has.length(5);
    expect(second).deep.eq(marsBotHand);
    expect(third).has.length(3);
    expect(first).to.include.members(third);
  });

  it('names MarsBot as the player the cards go to', () => {
    const title = cast(setup().players[0].getWaitingFor(), SelectCard).title;

    expect(typeof title === 'string' ? title : formatMessage(title)).eq('Select a card to keep and pass the rest to bronze');
  });

  for (const run of [
    {picks: 2, during: 'the first round'},
    {picks: 6, during: 'the second round'},
    {picks: 9, during: 'the prelude draft'},
  ]) {
    it('goes on with the same cards when the game is loaded again during ' + run.during, () => {
      const game = setup({expansions: {prelude: true}, preludeDraftVariant: true});
      pick(game, run.picks);
      const loaded = Game.deserialize(structuredClone(game.serialize()));

      const [expected, actual] = [game, loaded].map((g) => ({
        offers: pick(g, 11 - run.picks),
        actionDeck: g.automaHooks!.marsBot.actionDeck.cards.map((card) => card.name),
        projects: g.players[0].dealtProjectCards.map(toName),
        preludes: g.players[0].dealtPreludeCards.map(toName),
        phase: g.phase,
      }));

      expect(expected.phase).eq(Phase.RESEARCH);
      expect(actual).deep.eq(expected);
    });
  }

  it('reveals a corporation the player was not dealt, before the first pick', () => {
    const game = setup({automaCorpOption: true});
    const marsBot = game.automaHooks!.marsBot;
    const revealed = marsBot.revealedCorp!;

    expect(game.players[0].dealtCorporationCards.map(toName)).does.not.include(revealed.name);
    expect(marsBot.toModel().corpName).eq(revealed.name);
    // Its effects wait for the player's corporation.
    expect(marsBot.corp).is.undefined;
    expect(marsBot.marsBotBoard.tracks.every((track) => track.position === 0)).is.true;
  });

  it("drafts by the revealed corporation's priority", () => {
    const game = setup({automaCorpOption: true});
    const marsBot = game.automaHooks!.marsBot;
    marsBot.revealCorp(getMarsBotCorp(CardName.CREDICOR)!);
    // The player's hand less one card is MarsBot's next hand.
    const passed = cast(game.players[0].getWaitingFor(), SelectCard<IProjectCard>).cards.slice(1);

    pick(game, 1);

    expect(marsBot.player.draftedCards[1].cost).eq(Math.max(...passed.map((card) => card.cost)));
  });

  it('plays the revealed corporation once the player has played theirs, also after a load', () => {
    const game = Game.deserialize(structuredClone(setup({automaCorpOption: true}).serialize()));
    const revealed = game.automaHooks!.marsBot.revealedCorp!;
    pick(game, 8);
    const human = game.players[0];
    human.process({type: 'initialCards', responses: [
      {type: 'card', cards: [human.dealtCorporationCards[0].name]},
      {type: 'card', cards: []},
    ]});

    expect(game.automaHooks!.marsBot.corp?.name).eq(revealed.name);
    expect(game.automaHooks!.marsBot.revealedCorp).is.undefined;
    const selected = game.gameLog.map(formatMessage).filter((message) => message.startsWith('MarsBot selects corporation'));
    expect(selected).deep.eq(['MarsBot selects corporation: ' + revealed.name]);
  });

  it('drafts preludes with MarsBot, which discards its own', () => {
    const game = setup({expansions: {prelude: true}, preludeDraftVariant: true});
    pick(game, 8);
    const human = game.players[0];
    const marsBotHand = game.marsBotPlayer!.draftHand.map(toName);
    expect(marsBotHand).has.length(3);

    const offers = pick(game, 3);

    expect(offers[0]).has.length(4);
    expect(offers[1]).deep.eq(marsBotHand);
    expect(human.dealtPreludeCards).has.length(4);
    expect(game.preludeDeck.discardPile).has.length(4);
    expect(human.dealtPreludeCards.filter((card) => game.preludeDeck.discardPile.includes(card))).is.empty;
    expect(game.marsBotPlayer!.draftedCards).is.empty;
    cast(human.getWaitingFor(), SelectInitialCards);
  });

  it('skips the prelude draft when the deck has no hand for MarsBot', () => {
    const game = setup({expansions: {prelude: true}, preludeDraftVariant: true});
    const dealt = game.players[0].dealtPreludeCards.map(toName);
    game.preludeDeck.drawPile.length = 3;

    pick(game, 8);

    expect(game.phase).eq(Phase.RESEARCH);
    expect(game.players[0].dealtPreludeCards.map(toName)).deep.eq(dealt);
  });

  it("keeps MarsBot's hand among the hands of a save, for the replay", () => {
    const game = setup();

    expect(draftHandsOf(game.serialize())?.[1]).deep.eq({
      playerId: game.marsBotPlayer!.id,
      needsToDraft: false,
      hand: game.marsBotPlayer!.draftHand.map(toName),
    });
  });
});
