import {expect} from 'chai';
import mindJson from '@/server/bot/mind.json';
import {gain, potential} from '@/server/bot/cardWorth';
import {chooseAnswer, weighCorporation} from '@/server/bot/chooseAnswer';
import {copyWithCorporation} from '@/server/bot/copyPlayer';
import {DEFAULT_WEIGHTS, MIND} from '@/server/bot/Mind';
import {payFor} from '@/server/bot/payment';
import {View} from '@/server/bot/View';
import {FundedAward} from '@/server/awards/FundedAward';
import {Miner} from '@/server/awards/Miner';
import {ICorporationCard} from '@/server/cards/corporation/ICorporationCard';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {newCard} from '@/server/createCard';
import {OrOptions} from '@/server/inputs/OrOptions';
import {SelectCard} from '@/server/inputs/SelectCard';
import {SelectInitialCards} from '@/server/inputs/SelectInitialCards';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {Phase} from '@/common/Phase';
import {SelectInitialCardsResponse} from '@/common/inputs/InputResponse';
import {cast} from '@/common/utils/utils';
import {TileType} from '@/common/TileType';
import {Units} from '@/common/Units';
import {testGame} from '../TestGame';

describe('chooseAnswer', () => {
  it('mind.json names cards of this version', () => {
    const names = new Set<string>(Object.values(CardName));
    expect([...Object.keys(mindJson.taste), ...Object.keys(mindJson.corps)].filter((name) => !names.has(name))).is.empty;
  });

  it('mind.json has the weights of this code, no more and no less', () => {
    expect(Object.keys(mindJson.weights)).has.members(Object.keys(DEFAULT_WEIGHTS));
  });

  for (const run of [
    {boardName: BoardName.THARSIS, tournament: true},
    {boardName: BoardName.HELLAS, tournament: false},
    {boardName: BoardName.ELYSIUM, tournament: false},
  ] as const) {
    it('changes nothing in the game while it chooses ' + JSON.stringify(run), () => {
      const [game, ...players] = testGame(2, {
        boardName: run.boardName, expansions: {tournament: run.tournament}, skipInitialCardSelection: false, cardRebalance: 3,
      });
      while (game.phase !== Phase.END) {
        const player = players.find((one) => one.getWaitingFor() !== undefined);
        if (player === undefined) {
          throw new Error('nobody is asked anything');
        }
        const before = JSON.stringify(game.serialize());
        const answer = chooseAnswer(player.getWaitingFor()!, player, MIND);
        expect(JSON.stringify(game.serialize())).eq(before);
        player.process(answer);
      }
    }).timeout(20000);
  }

  it('claims the milestone that it meets, not another one that tournament games list', () => {
    const [/* game */, player] = testGame(3, {expansions: {tournament: true}});
    player.megaCredits = 20;
    player.tagsForTest = {building: 8};
    player.takeAction();
    const menu = cast(player.getWaitingFor(), OrOptions);

    const answer = chooseAnswer(menu, player, MIND);
    player.process(answer);

    expect(player.game.claimedMilestones.map((claimed) => claimed.milestone.name)).deep.eq(['Builder']);
  });

  it('judges a rebalanced card by the learned number of the printed one and by its own cost', () => {
    const [/* game */, player] = testGame(3);
    const printed = newCard(CardName.OPTIMAL_AEROBRAKING) as IProjectCard;
    const rebalanced = newCard(CardName.OPTIMAL_AEROBRAKING_REBALANCED) as IProjectCard;
    const without = new View(player, {...MIND, taste: {}});
    const view = new View(player, MIND);

    expect(potential(view, rebalanced)).not.eq(potential(without, rebalanced));
    expect(gain(view, printed) - gain(without, printed)).closeTo(gain(view, rebalanced) - gain(without, rebalanced), 0.001);
    // It pays 2 M€ instead of 3
    expect(gain(view, printed)).greaterThan(gain(view, rebalanced));
  });

  for (const cardName of Object.values(CardName).filter((name) => name.endsWith(':tournament'))) {
    it('puts a finite worth on ' + cardName, () => {
      const [/* game */, player] = testGame(2, {expansions: {tournament: true}});
      expect(gain(new View(player, MIND), newCard(cardName) as ICorporationCard)).is.finite;
    });
  }

  it('has a learned number for each tournament corporation', () => {
    const corporations = Object.values(CardName).filter((name) => name.endsWith(':tournament'));
    expect(corporations.filter((name) => !(name in mindJson.corps))).is.empty;
  });

  for (const run of [
    {corporation: CardName.CREDICOR_TOURNAMENT, cardName: CardName.GIANT_ICE_ASTEROID}, // 36 M€
    {corporation: CardName.INTERPLANETARY_CINEMATICS_TOURNAMENT, cardName: CardName.COMET}, // an event
    {corporation: CardName.INVENTRIX_TOURNAMENT, cardName: CardName.KELP_FARMING}, // 6 oceans
    {corporation: CardName.SAGITTA_FRONTIER_SERVICES_TOURNAMENT, cardName: CardName.SPONSORS}, // 1 tag
    {corporation: CardName.RECYCLON_TOURNAMENT, cardName: CardName.MINE}, // a building tag
    {corporation: CardName.PALLADIN_SHIPPING_TOURNAMENT, cardName: CardName.COMET}, // a space event
    {corporation: CardName.ECOTEC_TOURNAMENT, cardName: CardName.LICHEN}, // a plant tag
    {corporation: CardName.MANUTECH_TOURNAMENT, cardName: CardName.SPONSORS}, // production
    {corporation: CardName.PHOBOLOG_TOURNAMENT, cardName: CardName.COMET}, // its titanium pays for it
    {corporation: CardName.CHEUNG_SHING_MARS_TOURNAMENT, cardName: CardName.MINE}, // 2 M€ less
  ] as const) {
    it('likes a card better with a corporation that suits it ' + JSON.stringify(run), () => {
      const [/* game */, player] = testGame(3, {expansions: {tournament: true}});
      const card = newCard(run.cardName) as IProjectCard;
      const withCorporation = copyWithCorporation(player, newCard(run.corporation) as ICorporationCard);
      expect(potential(new View(withCorporation, MIND), card)).greaterThan(potential(new View(player, MIND), card));
    });
  }

  it('buys no cards at the start with a corporation that makes it discard', () => {
    const [/* game */, player] = testGame(3, {expansions: {tournament: true}});
    player.dealtProjectCards = [CardName.MINE, CardName.SPONSORS, CardName.EARTH_OFFICE, CardName.MOHOLE_AREA].map((name) => newCard(name) as IProjectCard);
    const cards = (name: CardName) => weighCorporation(new View(player, MIND), newCard(name) as ICorporationCard).cards;
    expect(cards(CardName.UNITED_NATIONS_MARS_INITIATIVE_TOURNAMENT)).is.empty;
    expect(cards(CardName.CREDICOR_TOURNAMENT)).is.not.empty;
  });

  it('takes the best corporation that no other bot has picked', () => {
    const [/* game */, player, person, bot] = testGame(3, {expansions: {tournament: true}, skipInitialCardSelection: false, initialDraftVariant: false});
    const input = cast(player.getWaitingFor(), SelectInitialCards);
    const dealt = player.dealtCorporationCards;
    const choose = () => {
      const {responses} = chooseAnswer(input, player, MIND) as SelectInitialCardsResponse;
      return dealt.find((corporation) => responses.some((one) => one.type === 'card' && one.cards.includes(corporation.name)));
    };
    const best = choose();
    bot.isBot = true;

    person.pickedCorporationCard = best;
    expect(choose()).eq(best);

    bot.pickedCorporationCard = best;
    expect(choose()).is.not.eq(best);

    player.dealtCorporationCards = dealt.filter((corporation) => corporation === best);
    expect(choose()).eq(best);
  });

  it('drafts the first cards for the corporation that it will probably take', () => {
    const [/* game */, player] = testGame(3, {expansions: {tournament: true}, skipInitialCardSelection: false, initialDraftVariant: true});
    const pack = [CardName.COMET, CardName.SPONSORS].map((name) => newCard(name) as IProjectCard);
    const drafted = (corporation: CardName) => {
      player.dealtCorporationCards = [newCard(corporation) as ICorporationCard];
      return chooseAnswer(new SelectCard('Select a card to keep', 'Select', pack), player, MIND);
    };
    expect(drafted(CardName.PHOBOLOG_TOURNAMENT)).deep.eq({type: 'card', cards: [CardName.COMET]});
    expect(drafted(CardName.MANUTECH_TOURNAMENT)).deep.eq({type: 'card', cards: [CardName.SPONSORS]});
  });

  it('keeps the metal that leads an award at the end of the game', () => {
    const [game, player, player2] = testGame(2);
    player.stock.override({...Units.EMPTY, megacredits: 10, titanium: 4});
    player2.stock.override({...Units.EMPTY, titanium: 1});
    const pay = () => payFor(new View(player, MIND), 6, {titanium: true}).titanium;
    expect(pay()).eq(2);

    game.fundedAwards.push({award: new Miner(), player} as FundedAward);
    expect(pay()).eq(2);

    (game as unknown as {temperature: number}).temperature = 8;
    (game as unknown as {oxygenLevel: number}).oxygenLevel = 14;
    while (game.canAddOcean()) {
      game.simpleAddTile(player, game.board.getAvailableSpacesForOcean(player)[0], {tileType: TileType.OCEAN});
    }
    expect(pay()).eq(2);
    player2.titanium = 3;
    expect(pay()).eq(0);
  });
});
