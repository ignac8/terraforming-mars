import {PlayerId} from '@/common/Types';
import {ColonyName} from '@/common/colonies/ColonyName';
import {IColony} from '@/server/colonies/IColony';
import {IPlayer} from '@/server/IPlayer';
import {SerializedAutomaState} from '@/server/SerializedGame';
import {MarsBot} from '@/server/automa/MarsBot';

/**
 * The hooks that let MarsBot into the `Game` lifecycle.
 *
 * `Game` holds them as `automaHooks`, which is undefined in a game without MarsBot. A hook that can
 * decline returns whether it handled the call.
 */
export class AutomaGameHooks {
  constructor(public readonly marsBot: MarsBot) {}

  // ---- Turn flow ----

  /** Takes MarsBot's turn when `player` is MarsBot. Returns false when it is the human. */
  public handleStartActions(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    this.marsBot.takeTurn();
    return true;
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
    this.handleFloaterExtraCard();
  }

  /**
   * Whether MarsBot can spend floaters for an extra card.
   *
   * With Colonies and without Venus Next it needs 5 floaters in its Titan storage, and Hoverlord counts
   * as unavailable because it is not in the game (rulebook C, p.4).
   */
  private canSpendFloatersForExtraCard(): boolean {
    const {expansions} = this.marsBot.game.gameOptions;
    if (expansions.colonies && !expansions.venus) {
      return this.marsBot.shippingBoard.get(ColonyName.TITAN) >= 5;
    }
    return false;
  }

  /** Spends 5 floaters for 1 extra card from the project deck, when MarsBot can. */
  private handleFloaterExtraCard(): void {
    if (!this.canSpendFloatersForExtraCard()) {
      return;
    }
    this.marsBot.spendFloaters(5);
    this.marsBot.drawProjectCardsToActionDeck(1);
    this.marsBot.game.log('MarsBot spends 5 floaters for an extra card');
  }

  // ---- Colonies ----

  /**
   * Gives MarsBot its own colony bonus, when the human trades with a colony where MarsBot has one.
   *
   * MarsBot stores 1 resource in the tile's storage area instead of the printed bonus, or gains 1 M€ for
   * Europa (rulebook C, p.5). Returns false when `playerId` is not MarsBot.
   */
  public handleColonyBonus(colony: IColony, playerId: PlayerId): boolean {
    if (playerId !== this.marsBot.player.id) {
      return false;
    }
    if (colony.name === ColonyName.EUROPA) {
      this.marsBot.gainMc(1);
      this.marsBot.game.log('MarsBot gains 1 M€ as ${0} colony bonus', (b) => b.colony(colony));
    } else if (colony.name === ColonyName.TITAN && this.marsBot.game.gameOptions.expansions.venus) {
      // Titan storage only holds floaters without Venus Next
      this.marsBot.addFloaters(1);
      this.marsBot.game.log('MarsBot gains 1 floater as ${0} colony bonus', (b) => b.colony(colony));
    } else {
      this.marsBot.shippingBoard.add(colony.name, 1);
      this.marsBot.game.log('MarsBot gains 1 resource to ${0} storage', (b) => b.colony(colony));
    }
    return true;
  }

  // ---- Save and restore ----

  public serialize(): SerializedAutomaState {
    return this.marsBot.serialize();
  }

  public restoreState(state: SerializedAutomaState): void {
    this.marsBot.restoreState(state);
  }
}
