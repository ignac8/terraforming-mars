import {CardResource} from '@/common/CardResource';
import {Resource} from '@/common/Resource';
import {ColonyName} from '@/common/colonies/ColonyName';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {SerializedAutomaState} from '@/server/SerializedGame';
import {MarsBot} from '@/server/automa/MarsBot';
import {Source} from '@/server/deferredActions/RemoveResourcesFromCard';
import {SelectOption} from '@/server/inputs/SelectOption';
import {message} from '@/server/logs/MessageBuilder';

/**
 * The hooks that let MarsBot into the `Game` lifecycle.
 *
 * `Game` holds them as `automaHooks`, which is undefined in a game without MarsBot. A hook that can
 * decline returns whether it handled the call.
 */
export class AutomaGameHooks {
  constructor(
    private readonly game: IGame,
    public readonly marsBot: MarsBot,
  ) {}

  // ---- Turn flow ----

  /** Takes MarsBot's turn when `player` is MarsBot. Returns false when it is the human. */
  public handleStartActions(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    this.marsBot.takeTurn();
    return true;
  }

  /**
   * Gets the player who takes the next turn. The two alternate until one passes, and the other goes on alone.
   *
   * Returns undefined when both have passed.
   */
  public getNextPlayer(): IPlayer | undefined {
    const {player, humanPlayer} = this.marsBot;
    const order = this.game.activePlayer === humanPlayer ? [player, humanPlayer] : [humanPlayer, player];
    return order.find((next) => !this.game.hasPassedThisActionPhase(next));
  }

  /** True when MarsBot, the human's only opponent, has passed. */
  public allOtherPlayersHavePassed(): boolean {
    return this.game.hasPassedThisActionPhase(this.marsBot.player);
  }

  /** Gets the player who starts the action phase. */
  public getFirstPlayerForActionPhase(): IPlayer {
    return this.marsBot.goesFirst ? this.marsBot.player : this.marsBot.humanPlayer;
  }

  // ---- Phases ----

  /**
   * Runs MarsBot's research phase, from generation 2 on.
   *
   * The human goes first in generation 1, and the first turn then alternates (rulebook A, p.4).
   */
  public handleResearchPhase(): void {
    this.marsBot.goesFirst = !this.marsBot.goesFirst;
    this.marsBot.actionDeck.buildResearch();
  }

  // ---- Card resource removal ----

  /** True when `player` can take a card resource from MarsBot's M€ supply or colony storage. */
  public hasRemoveResourceTarget(player: IPlayer, source: Source, resourceType?: CardResource): boolean {
    if (source === 'self' || player.isMarsBot) {
      return false;
    }
    const storage = this.storageHolding(resourceType);
    return this.marsBot.megacredits > 0 || (storage !== undefined && this.marsBot.shippingBoard.get(storage) > 0);
  }

  /**
   * The ways for `player` to remove `count` card resources from MarsBot, calling `cb` after the one picked.
   *
   * One takes from its M€ supply and one from the colony storage area holding `resourceType`, never both; removing
   * again may mix them (BGG 3599965). Empty when `hasRemoveResourceTarget` is false.
   */
  public getRemoveResourceOptions(player: IPlayer, count: number, source: Source, cb: () => void, resourceType?: CardResource): Array<SelectOption> {
    const options: Array<SelectOption> = [];
    if (!this.hasRemoveResourceTarget(player, source, resourceType)) {
      return options;
    }
    if (this.marsBot.megacredits > 0) {
      options.push(new SelectOption(message('${0} ${1} from MarsBot\'s M€ supply', (b) => b.string('Remove').number(count)))
        .andThen(() => {
          const lost = this.marsBot.loseMc(count);
          this.game.log('${0} lost ${1} ${2} because of ${3}',
            (b) => b.player(this.marsBot.player).number(lost).resource(Resource.MEGACREDITS).player(player));
          cb();
          return undefined;
        }));
    }
    const storage = this.storageHolding(resourceType);
    if (resourceType !== undefined && storage !== undefined && this.marsBot.shippingBoard.get(storage) > 0) {
      options.push(new SelectOption(message('Remove ${0} ${1} from MarsBot\'s ${2} colony storage',
        (b) => b.number(count).string(resourceType).string(storage)))
        .andThen(() => {
          const removed = Math.min(count, this.marsBot.shippingBoard.get(storage));
          this.marsBot.shippingBoard.spend(storage, removed);
          this.game.log('${0} resources removed from MarsBot\'s ${1} colony storage', (b) => b.number(removed).string(storage));
          cb();
          return undefined;
        }));
    }
    return options;
  }

  /** The colony storage area that holds `resourceType`: Enceladus microbes, Miranda animals (rulebook C, p.5). */
  private storageHolding(resourceType: CardResource | undefined): ColonyName | undefined {
    switch (resourceType) {
    case CardResource.MICROBE:
      return ColonyName.ENCELADUS;
    case CardResource.ANIMAL:
      return ColonyName.MIRANDA;
    default:
      return undefined;
    }
  }

  // ---- Save and restore ----

  public serialize(): SerializedAutomaState {
    return this.marsBot.serialize();
  }

  public restoreState(state: SerializedAutomaState): void {
    this.marsBot.restoreState(state);
  }
}
