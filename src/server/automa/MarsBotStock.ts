import {ALL_RESOURCES, Resource} from '@/common/Resource';
import {Units} from '@/common/Units';
import {sum} from '@/common/utils/utils';
import {CrashSiteCleanup} from '@/server/cards/promo/CrashSiteCleanup';
import {IMarsBot} from '@/server/automa/IMarsBot';
import {COLONY_STORAGE_FOR_RESOURCE} from '@/server/automa/colonies/MarsBotShippingBoard';
import {Priority} from '@/server/deferredActions/Priority';
import {IPlayer} from '@/server/IPlayer';
import {OrOptions} from '@/server/inputs/OrOptions';
import {SelectAmount} from '@/server/inputs/SelectAmount';
import {SelectOption} from '@/server/inputs/SelectOption';
import {From, isFromPlayer} from '@/server/logs/From';
import {message} from '@/server/logs/MessageBuilder';
import {Stock} from '@/server/player/Stock';

/**
 * The stock of MarsBot's player, whose resources are MarsBot's M€ supply and what it stores.
 *
 * Every resource reads as that supply, so a card that removes or steals any of them takes M€ instead, and a thief
 * gains the resource it came for (rulebook A, p.4). Each also counts the colony storage area that holds it (rulebook C,
 * p.5), and plants count the ones on MarsBot's corporation card (rulebook B, p.4). MarsBot doesn't use resources, so a
 * gain does nothing.
 */
export class MarsBotStock extends Stock {
  constructor(private readonly marsBot: IMarsBot) {
    super(marsBot.player);
    // `BaseStock` declares the resources as fields, which a subclass can't override with getters.
    for (const resource of ALL_RESOURCES) {
      Object.defineProperty(this, resource, {
        get: () => this.marsBot.megacredits + this.stored(resource) + this.plantsOnCard(resource),
        set: () => {},
      });
    }
  }

  /** Returns true when the M€ supply covers all of `units` together. */
  public override has(units: Units): boolean {
    return this.marsBot.megacredits >= sum(Units.values(units));
  }

  /** Returns true when the M€ supply covers every loss in `units` together. */
  public override canAdjust(units: Units): boolean {
    return this.marsBot.megacredits >= sum(Units.values(units).map((amount) => Math.max(0, -amount)));
  }

  /** Takes a loss of `resource` from MarsBot, stopping at zero. */
  public override add(resource: Resource, amount: number, options?: {log?: boolean, from?: From, stealing?: boolean}): void {
    if (amount >= 0) {
      return;
    }
    this.lose(resource, -amount, options);
  }

  /** `thief` steals up to `qty` of `resource`, or as much as MarsBot has where the thief takes it from. */
  public override steal(resource: Resource, qty: number, thief: IPlayer, options?: {log?: boolean}): void {
    const theft = {log: options?.log ?? true, from: {player: thief}, stealing: true};
    this.lose(resource, qty, theft, (stolen) => thief.stock.add(resource, stolen));
  }

  private stored(resource: Resource): number {
    return this.marsBot.shippingBoard.get(COLONY_STORAGE_FOR_RESOURCE[resource]);
  }

  private plantsOnCard(resource: Resource): number {
    return resource === Resource.PLANTS ? this.marsBot.getCorpState('plantResources') : 0;
  }

  /**
   * Takes up to `wanted` of `resource` from MarsBot, then calls `andThen` with the amount taken.
   *
   * Another player picks between the sources when more than one can pay, so `andThen` may run later. Plants on the
   * corporation card are otherwise taken first.
   */
  private lose(
    resource: Resource,
    wanted: number,
    options: {log?: boolean, from?: From, stealing?: boolean} | undefined,
    andThen?: (lost: number) => void,
  ): void {
    const from = options?.from;
    const taker = isFromPlayer(from) && from.player !== this.player ? from.player : undefined;
    const report = (lost: number) => {
      if (options?.log === true) {
        this.logUnitDelta(resource, -lost, /* production*/ false, from, options.stealing);
      }
      if (isFromPlayer(from)) {
        CrashSiteCleanup.resourceHook(this.player, resource, -lost, from.player);
      }
      andThen?.(lost);
    };
    const fromSupplyAndStorage = () => this.takeFromSupplyAndStorage(resource, wanted, taker, report);
    const fromCard = () => report(this.takePlantsFromCard(wanted));

    if (this.plantsOnCard(resource) === 0) {
      fromSupplyAndStorage();
    } else if (taker !== undefined && this.marsBot.megacredits + this.stored(resource) > 0) {
      this.choosePlantSource(taker, options?.stealing === true, wanted, fromCard, fromSupplyAndStorage);
    } else {
      fromCard();
    }
  }

  /** Takes up to `wanted` plants off the corporation card and returns how many it took. */
  private takePlantsFromCard(wanted: number): number {
    const plants = this.marsBot.getCorpState('plantResources');
    const taken = Math.min(wanted, plants);
    this.marsBot.setCorpState('plantResources', plants - taken);
    return taken;
  }

  /**
   * Lets `taker` choose between the plants on the corporation card and the usual sources.
   *
   * It is one or the other, never both, and what the card can't cover is lost (rulebook B, p.4; BGG 3341536).
   */
  private choosePlantSource(taker: IPlayer, stealing: boolean, wanted: number, fromCard: () => void, fromSupplyAndStorage: () => void): void {
    const verb = stealing ? 'Steal' : 'Remove';
    const cardAmount = Math.min(wanted, this.plantsOnCard(Resource.PLANTS));
    const otherAmount = Math.min(wanted, this.marsBot.megacredits + this.stored(Resource.PLANTS));
    const otherTitle = this.stored(Resource.PLANTS) > 0 ?
      message('${0} ${1} from MarsBot\'s M€ supply or its ${2} colony storage',
        (b) => b.string(verb).number(otherAmount).string(COLONY_STORAGE_FOR_RESOURCE[Resource.PLANTS])) :
      message('${0} ${1} from MarsBot\'s M€ supply', (b) => b.string(verb).number(otherAmount));
    taker.defer(new OrOptions(
      new SelectOption(message('${0} ${1} plants from MarsBot\'s corporation card (the rest is lost)', (b) => b.string(verb).number(cardAmount)))
        .andThen(() => {
          fromCard();
          return undefined;
        }),
      new SelectOption(otherTitle).andThen(() => {
        fromSupplyAndStorage();
        return undefined;
      }),
    ).setTitle(message('${0} ${1} plants from MarsBot', (b) => b.string(verb).number(wanted))), Priority.BEFORE_OPPONENT_TRIGGER);
  }

  /**
   * Takes up to `wanted` of `resource` from the M€ supply and the colony storage area that holds it, then calls
   * `andThen` with the amount taken.
   *
   * Only a `taker` reaches the storage area, and picks the split when there is one (BGG 3398852, 3599965).
   */
  private takeFromSupplyAndStorage(resource: Resource, wanted: number, taker: IPlayer | undefined, andThen: (taken: number) => void): void {
    const colony = COLONY_STORAGE_FOR_RESOURCE[resource];
    const stored = taker === undefined ? 0 : this.stored(resource);
    const total = Math.min(wanted, this.marsBot.megacredits + stored);
    const least = Math.max(0, total - this.marsBot.megacredits);
    const most = Math.min(total, stored);
    const take = (chosen: number) => {
      // An earlier queued removal may have cut either source down
      const fromStorage = Math.min(chosen, this.stored(resource));
      this.marsBot.shippingBoard.spend(colony, fromStorage);
      andThen(fromStorage + this.marsBot.loseMc(total - chosen));
    };
    if (taker === undefined || least === most) {
      take(least);
      return;
    }
    taker.defer(new SelectAmount(
      message('Take ${0} ${1} from MarsBot: how many from its ${2} colony storage? The rest comes from its M€ supply',
        (b) => b.number(total).string(resource).string(colony)),
      'Take', least, most, true)
      .andThen((chosen) => {
        take(chosen);
        return undefined;
      }), Priority.BEFORE_OPPONENT_TRIGGER);
  }
}
