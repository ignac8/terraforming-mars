import {BonusCardName} from '@/common/automa/BonusCardName';
import {IGame} from '@/server/IGame';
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
    this.handleFloaterExtraCard();
  }

  /**
   * Whether MarsBot can spend floaters for an extra card.
   *
   * It needs 5 floaters, and Hoverlord unavailable: not in the game, or no longer claimable (rulebook C, p.2).
   */
  private canSpendFloatersForExtraCard(): boolean {
    if (this.marsBot.floaters < 5) {
      return false;
    }
    const hoverlord = this.game.milestones.find((milestone) => milestone.name === 'Hoverlord');
    return hoverlord === undefined || this.game.allMilestonesClaimed() || this.game.milestoneClaimed(hoverlord);
  }

  /** Spends 5 floaters for 1 extra card from the project deck, when MarsBot can. */
  private handleFloaterExtraCard(): void {
    if (!this.canSpendFloatersForExtraCard()) {
      return;
    }
    this.marsBot.spendFloaters(5);
    this.marsBot.drawProjectCardsToActionDeck(1);
    this.game.log('MarsBot spends 5 floaters for an extra card');
    this.onFloatersSpentForExtraCard();
  }

  /** Tells MarsBot's corp it spent floaters for an extra card. Does nothing: MarsBot has no corp yet. */
  private onFloatersSpentForExtraCard(): void {}

  // ---- Global parameter bonuses ----

  /**
   * Pays MarsBot 2 M€ instead of the card on the Venus track (BGG 3358342, 3424237, 3733436).
   *
   * Government Intervention pays no M€ from bonuses. Returns false when `player` is the human.
   */
  public handleVenusCardBonus(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    if (this.marsBot.bonusMcBlocked) {
      this.game.log('MarsBot (${0}): gains no M€ for the card bonus', (b) => b.bonusCardName(BonusCardName.GOVERNMENT_INTERVENTION));
      return true;
    }
    this.marsBot.gainMc(2);
    this.game.log('MarsBot gains 2 M€ (card bonus)');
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
