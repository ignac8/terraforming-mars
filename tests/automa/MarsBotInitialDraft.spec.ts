import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {Phase} from '@/common/Phase';
import {cast, range, toName} from '@/common/utils/utils';
import {MarsBotBonusCard} from '@/server/automa/bonusCards/MarsBotBonusCard';
import {MarsBotCorps} from '@/server/automa/corps/MarsBotCorps';
import {ElectroCatapult} from '@/server/cards/base/ElectroCatapult';
import {Lichen} from '@/server/cards/base/Lichen';
import {Research} from '@/server/cards/base/Research';
import {newCorporationCard} from '@/server/createCard';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {newInitialDraft} from '@/server/Draft';
import {Game} from '@/server/Game';
import {IGame} from '@/server/IGame';
import {SelectCard} from '@/server/inputs/SelectCard';
import {SelectInitialCards} from '@/server/inputs/SelectInitialCards';
import {testGame, TestGameOptions} from '../TestGame';
import {formatMessage} from '../TestingUtils';
import {Difficulty} from '@/common/automa/AutomaTypes';

function setup(options: Partial<TestGameOptions> = {}): IGame {
  const [game] = testGame(1, {automa: {enabled: true}, draftVariant: true, initialDraftVariant: true, skipInitialCardSelection: false, ...options});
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
  const marsBot = game.marsBot!;
  return marsBot.draftResolver.rankForInitialDraft(cards, marsBot.revealedCorp?.draftPriority).map(toName);
}

function actionDeckProjectCards(game: IGame): Array<CardName> {
  return game.marsBot!.actionDeck.cards.flatMap((card) => card instanceof MarsBotBonusCard ? [] : [card.name]);
}

describe('MarsBot initial draft', () => {
  for (const run of [
    {prelude: false, difficulty: Difficulty.NORMAL, expected: 3},
    {prelude: true, difficulty: Difficulty.NORMAL, expected: 6},
    {prelude: true, difficulty: Difficulty.BRUTAL, expected: 7},
  ] as const) {
    it("builds MarsBot's first action deck from its best drafted cards " + JSON.stringify(run), () => {
      const game = setup({expansions: {prelude: run.prelude}, automa: {enabled: true, difficulty: run.difficulty}});
      const marsBot = game.marsBot!;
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
      cast(game.players[0].getWaitingFor(), SelectInitialCards);
    });
  }

  for (const run of [
    {picks: 0, during: 'before the first pick'},
    {picks: 2, during: 'the first round'},
    {picks: 4, during: 'between the rounds'},
    {picks: 6, during: 'the second round'},
    {picks: 9, during: 'the prelude draft'},
    {picks: 11, during: 'the choice of initial cards'},
  ] as const) {
    it('goes on with the same cards when the game is loaded again during ' + run.during, () => {
      const game = setup({expansions: {prelude: true}, preludeDraftVariant: true, automa: {enabled: true, corporation: true}});
      pick(game, run.picks);
      const loaded = Game.deserialize(structuredClone(game.serialize()));

      const [expected, actual] = [game, loaded].map((g) => ({
        offers: pick(g, 11 - run.picks),
        actionDeck: g.marsBot!.actionDeck.cards.map((card) => card.name),
        projects: g.players[0].dealtProjectCards.map(toName),
        preludes: g.players[0].dealtPreludeCards.map(toName),
        corp: g.marsBot!.revealedCorp?.name,
      }));

      expect(expected.actionDeck).has.length(7);
      expect(actual).deep.eq(expected);
    });
  }

  it('reveals a corporation before the first pick, without setting it up', () => {
    const game = setup({automa: {enabled: true, corporation: true}});
    const marsBot = game.marsBot!;
    expect(marsBot.revealedCorp).is.not.undefined;

    // Helion puts cubes on the tracks once it is set up.
    marsBot.revealCorp(MarsBotCorps.get(CardName.HELION)!);

    const model = marsBot.toModel();
    expect(model.corpName).eq(CardName.HELION);
    expect(model.trackCubes).is.undefined;
    // Its effects wait for the player's corporation.
    expect(marsBot.corp).is.undefined;
    expect(marsBot.marsBotBoard.tracks.every((track) => track.position === 0)).is.true;
  });

  it('never reveals a corporation the player was dealt', () => {
    const game = setup({automa: {enabled: true, corporation: true}});
    const marsBot = game.marsBot!;
    // Always the first corporation that can be chosen.
    game.rng.nextInt = () => 0;
    game.marsBot!.hooks.revealCorporation();
    const first = marsBot.revealedCorp!.name;

    game.players[0].dealtCorporationCards = [newCorporationCard(first)!];
    game.marsBot!.hooks.revealCorporation();

    expect(marsBot.revealedCorp!.name).not.eq(first);
  });

  for (const run of [
    {corp: undefined, expected: CardName.RESEARCH},
    {corp: CardName.CREDICOR, expected: CardName.ELECTRO_CATAPULT},
  ] as const) {
    it("drafts by the revealed corporation's priority, then by tags " + JSON.stringify(run), () => {
      const game = setup();
      const marsBot = game.marsBot!;
      if (run.corp !== undefined) {
        marsBot.revealCorp(MarsBotCorps.get(run.corp)!);
      }
      // Research has 2 tags, Electro Catapult 1 and the higher cost. The cheapest comes first in the hand.
      marsBot.player.draftHand = [new Lichen(), new ElectroCatapult(), new Research()];
      marsBot.player.draftedCards = [];

      game.marsBot!.hooks.pickInitialDraftCard();

      expect(marsBot.player.draftedCards.map(toName)).deep.eq([run.expected]);
    });
  }

  it('has MarsBot take its most wanted card as soon as the draft deals its hand', () => {
    const game = setup();
    const marsBot = game.marsBot!;
    // The human is dealt the bottom 5 cards and MarsBot the next 5, with Research, the only 2 tags, third.
    const research = new Research();
    const lichens = range(9).map(() => new Lichen());
    game.projectDeck.drawPile.splice(0, 10, ...lichens.slice(0, 7), research, ...lichens.slice(7));
    game.players[0].clearWaitingFor();
    marsBot.player.draftedCards = [];

    newInitialDraft(game).startDraft();

    expect(marsBot.player.draftedCards).deep.eq([research]);
  });

  it('plays the revealed corporation once the player has played theirs, also after a load', () => {
    const original = setup({automa: {enabled: true, corporation: true}});
    const revealed = original.marsBot!.revealedCorp!;
    const game = Game.deserialize(structuredClone(original.serialize()));
    expect(game.marsBot!.revealedCorp?.name).eq(revealed.name);
    pick(game, 8);
    const human = game.players[0];
    human.process({type: 'initialCards', responses: [
      {type: 'card', cards: [human.dealtCorporationCards[0].name]},
      {type: 'card', cards: []},
    ]});

    expect(game.marsBot!.corp?.name).eq(revealed.name);
    expect(game.marsBot!.revealedCorp).is.undefined;
    const selected = game.gameLog.map(formatMessage).filter((message) => message.includes(' selects corporation: '));
    expect(selected).deep.eq(['bronze selects corporation: ' + revealed.name]);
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
});
