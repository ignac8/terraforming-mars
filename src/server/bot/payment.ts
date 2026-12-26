/* The way to pay is taken from the wrybit fork of this repo (GPL-3.0), cut down to what base cards can be paid with. */
import {IProjectCard} from '@/server/cards/IProjectCard';
import {IStandardProjectCard, isIStandardProjectCard} from '@/server/cards/IStandardProjectCard';
import {Payment, PaymentOptions} from '@/common/inputs/Payment';
import {AwardName} from '@/common/ma/AwardName';
import {View} from './View';

type Metal = 'steel' | 'titanium';

/** The awards that count metal in stock, and which. */
const METAL_AWARDS: Partial<Record<AwardName, ReadonlyArray<Metal>>> = {
  'Miner': ['steel', 'titanium'],
  'Industrialist': ['steel'],
};

/** In what is probably the last generation: the metal that the player needs for the lead in a funded award. */
function metalForAwards(view: View): Record<Metal, number> {
  const keep = {steel: 0, titanium: 0};
  const {player, left} = view;
  const steps = left.temperature + left.oxygen + left.oceans;
  if (steps > Math.max(3, player.game.players.length + 1)) {
    return keep;
  }
  for (const {award} of player.game.fundedAwards) {
    const metals = METAL_AWARDS[award.name] ?? [];
    const own = award.getScore(player);
    const best = Math.max(0, ...player.opponents.map((opponent) => award.getScore(opponent)));
    if (metals.length === 0 || own < best) {
      continue;
    }
    const steel = player.steel;
    const titanium = metals.includes('titanium') ? player.titanium : 0;
    const kept = Math.max(0, steel + titanium - Math.max(0, own - best - 1));
    // Titanium pays more, so it goes first
    keep.steel = Math.max(keep.steel, Math.min(steel, kept));
    keep.titanium = Math.max(keep.titanium, kept - Math.min(steel, kept));
  }
  return keep;
}

/**
 * Pays `cost` with titanium and steel where `allowed`, then with M€ and heat, and only then with metal that an award needs.
 *
 * If that leaves a rest, one more unit of metal covers it. The caller has checked that the player can afford it.
 */
export function payFor(view: View, cost: number, allowed: Partial<PaymentOptions>): Payment {
  const {player} = view;
  const payment = {megacredits: 0, heat: 0, steel: 0, titanium: 0};
  let rest = cost;
  const spend = (unit: keyof typeof payment, available: number, value: number) => {
    const count = Math.min(available - payment[unit], Math.floor(rest / value));
    if (count > 0) {
      payment[unit] += count;
      rest -= count * value;
    }
  };
  const metals = (['titanium', 'steel'] as const).filter((metal) => allowed[metal] === true);
  const values = {titanium: player.getTitaniumValue(), steel: player.getSteelValue()};
  const keep = metals.length > 0 ? metalForAwards(view) : {steel: 0, titanium: 0};
  for (const metal of metals) {
    spend(metal, player[metal] - keep[metal], values[metal]);
  }
  spend('megacredits', player.megaCredits, 1);
  if (allowed.heat === true || player.canUseHeatAsMegaCredits) {
    spend('heat', player.heat, 1);
  }
  for (const metal of metals) {
    spend(metal, player[metal], values[metal]);
  }
  const more = metals.find((metal) => player[metal] > payment[metal]);
  if (rest > 0 && more !== undefined) {
    payment[more]++;
  }
  return Payment.of(payment);
}

/** Pays for playing `card` or for using a standard project. */
export function payForCard(view: View, card: IProjectCard | IStandardProjectCard): Payment {
  const {player} = view;
  if (isIStandardProjectCard(card)) {
    return payFor(view, card.getAdjustedCost(player), card.canPayWith(player));
  }
  const options = player.affordOptionsForCard(card);
  return payFor(view, options.cost, options);
}
