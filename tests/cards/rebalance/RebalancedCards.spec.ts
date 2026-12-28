import {expect} from 'chai';
import fs from 'fs';
import {CardName} from '@/common/cards/CardName';
import {printedCardName} from '@/common/cards/CardRebalance';
import {Payment} from '@/common/inputs/Payment';
import {Units} from '@/common/Units';
import {cast} from '@/common/utils/utils';
import {IActionCard, ICard} from '@/server/cards/ICard';
import {REBALANCED_CARDS, RETIRED_CARDS} from '@/server/cards/rebalance/RebalancedCards';
import {newCard, newProjectCard} from '@/server/createCard';
import {IGame} from '@/server/IGame';
import {SelectAmount} from '@/server/inputs/SelectAmount';
import {SelectProjectCardToPlay} from '@/server/inputs/SelectProjectCardToPlay';
import {maxOutOceans, runAllActions} from '../../TestingUtils';
import {testGame} from '../../TestGame';
import {TestPlayer} from '../../TestPlayer';

type PageCard = {
  id: string,
  name: string,
  cost: number,
  place: string,
  /** `left` says why a card on the list stays as printed. */
  proposal?: {cost: number, left: string},
};

/** The JSON that /proposal holds in the script element `id`. */
function pageData(id: string) {
  const html = fs.readFileSync('assets/proposal.html', 'utf8');
  const json = html.split(`<script type="application/json" id="${id}">`)[1].split('</script>')[0];
  return JSON.parse(json);
}

const LEVELS: Record<string, number> = {first: 1, second: 2, maybe: 3};

describe('RebalancedCards', () => {
  let game: IGame;
  let player: TestPlayer;

  beforeEach(() => {
    [game, player] = testGame(2);
  });

  it('are the cards, levels and costs on /proposal', () => {
    const cards: ReadonlyArray<PageCard> = pageData('index').cards;
    const onPage = cards
      .filter((card) => card.place in LEVELS && card.proposal?.left === '')
      .map((card) => ({name: card.name, level: LEVELS[card.place], printedCost: card.cost, cost: card.proposal?.cost}));
    const inGame = REBALANCED_CARDS.map(({name, level}) => {
      const printed = printedCardName(name);
      return {name: printed, level, printedCost: newCard(printed).cost, cost: newCard(name).cost};
    });

    expect(inGame).has.length(65);
    expect(inGame).to.have.deep.members(onPage);
  });

  it('have the new texts on /proposal', () => {
    const cards: ReadonlyArray<PageCard> = pageData('index').cards;
    const drawn = pageData('drawn-cards').cards;
    const changed = REBALANCED_CARDS.filter((card) => 'Factory' in card);

    expect(changed).has.length(7);
    for (const {name} of changed) {
      const id = cards.find((card) => card.name === printedCardName(name))?.id ?? '';
      const text = drawn[id].proposed.replace(/<[^>]+>/g, '').replaceAll('\u00a0', ' ').match(/\((.*)\)/)[1];
      expect(JSON.stringify(newCard(name).metadata), name).contains(text);
    }
  });

  for (const name of RETIRED_CARDS) {
    it(`${name} is no longer rebalanced and costs what is printed`, () => {
      expect(REBALANCED_CARDS.map((card) => card.name)).does.not.include(name);
      expect(newCard(name).cost).eq(newCard(printedCardName(name)).cost);
    });
  }

  it('cost what the rebalance says when played', () => {
    const soletta = newProjectCard(CardName.SOLETTA_REBALANCED)!;
    player.cardsInHand = [soletta];
    player.megaCredits = 26;
    expect(player.canPlay(soletta)).is.false;

    player.megaCredits = 27;
    new SelectProjectCardToPlay(player).process(
      {type: 'projectCard', card: CardName.SOLETTA_REBALANCED, payment: Payment.of({megacredits: 27})});
    runAllActions(game);

    expect(player.megaCredits).eq(0);
    expect(player.production.heat).eq(7);
    expect(player.playedCards.has(CardName.SOLETTA_REBALANCED)).is.true;
  });

  for (const run of [
    {name: CardName.UNDERGROUND_DETONATIONS_REBALANCED, cost: 6, expected: {heat: 2}},
    {name: CardName.SPACE_MIRRORS_REBALANCED, cost: 4, expected: {energy: 1}},
  ] as const) {
    it(`${run.name} costs ${run.cost} M€ to use`, () => {
      const card = newCard(run.name) as ICard & IActionCard;
      player.megaCredits = run.cost - 1;
      expect(card.canAct(player)).is.false;

      player.megaCredits = run.cost;
      expect(card.canAct(player)).is.true;
      cast(card.action(player), undefined);
      runAllActions(game);

      expect(player.megaCredits).eq(0);
      expect(player.production.asUnits()).deep.eq(Units.of(run.expected));
    });
  }

  it('Power Infrastructure gives 1 M€ more than the energy spent', () => {
    const card = newCard(CardName.POWER_INFRASTRUCTURE_REBALANCED) as ICard & IActionCard;
    expect(card.canAct(player)).is.false;

    player.energy = 4;
    expect(card.canAct(player)).is.true;
    cast(card.action(player), SelectAmount).cb(3);

    expect(player.stock.asUnits()).deep.eq(Units.of({energy: 1, megacredits: 4}));
  });

  for (const run of [
    {oceans: 5, expected: true},
    {oceans: 6, expected: false},
  ] as const) {
    it('Dust Seals ' + JSON.stringify(run), () => {
      const card = newCard(CardName.DUST_SEALS_REBALANCED);
      maxOutOceans(player, run.oceans);
      expect(card.canPlay(player)).eq(run.expected);
      expect(card.getVictoryPoints(player)).eq(1);
    });
  }

  for (const run of [
    {played: CardName.LUNA_GOVERNOR, expected: 4},
    {played: CardName.MINE, expected: 0},
  ] as const) {
    it('Earth Office ' + JSON.stringify(run), () => {
      const card = newCard(CardName.EARTH_OFFICE_REBALANCED);
      expect(card.getCardDiscount?.(player, newProjectCard(run.played)!)).eq(run.expected);
    });
  }

  for (const run of [
    {name: CardName.MEDIA_GROUP_REBALANCED, played: CardName.VIRUS, expected: {megacredits: 2}},
    {name: CardName.MEDIA_GROUP_REBALANCED, played: CardName.MICRO_MILLS, expected: {}},
    {name: CardName.OPTIMAL_AEROBRAKING_REBALANCED, played: CardName.ASTEROID, expected: {megacredits: 2, heat: 3}},
    {name: CardName.OPTIMAL_AEROBRAKING_REBALANCED, played: CardName.VIRUS, expected: {}},
  ] as const) {
    it('effect ' + JSON.stringify(run), () => {
      newCard(run.name).onCardPlayed?.(player, newCard(run.played));
      runAllActions(game);
      expect(player.stock.asUnits()).deep.eq(Units.of(run.expected));
    });
  }
});
