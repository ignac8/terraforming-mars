import {IPlayer} from '@/server/IPlayer';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {MarsBotCorps} from '@/server/automa/corps/MarsBotCorps';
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
    this.handleActionPhaseStart();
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
    this.marsBot.corp?.roundStart?.(this.marsBot);
    this.marsBot.actionDeck.buildResearch();
  }

  /**
   * Called every generation when research is over, before the first turn.
   *
   * In generation 1 MarsBot picks its corporation here, once the player has played theirs (rulebook B,
   * p.1), and before the first turn saves the game. Later generations resolve the corporation's box.
   */
  public handleBeforeActionPhase(): void {
    if (this.marsBot.game.generation <= 1) {
      this.handlePostCorporationSetup();
      return;
    }
    this.marsBot.corp?.beforeActionPhase?.(this.marsBot);
  }

  /**
   * Resolves the corporation's before-action-phase box that generation 1 held back for the player's
   * preludes. Returns true when it ran.
   */
  public handleActionPhaseStart(): boolean {
    if (!this.marsBot.beforeActionPhasePending) {
      return false;
    }
    this.marsBot.beforeActionPhasePending = false;
    this.marsBot.corp?.beforeActionPhase?.(this.marsBot);
    return true;
  }

  /** Chooses and sets up MarsBot's corporation, if the game has corporations for it. */
  private handlePostCorporationSetup(): void {
    const game = this.marsBot.game;
    const humanCorp = this.marsBot.humanPlayer.pickedCorporationCard;
    if (!game.gameOptions.automaCorpOption || humanCorp === undefined) {
      return;
    }
    const corp = MarsBotCorps.choose(humanCorp.name, game.gameOptions.expansions, game.rng);
    this.marsBot.setCorpAndSetup(corp);
    // The box waits for the player's preludes: it resolves before any action of the action phase,
    // and the preludes are the player's first action here (designer ruling, BGG 3738284).
    this.marsBot.beforeActionPhasePending = corp.beforeActionPhase !== undefined;
  }

  // ---- Reactions ----

  /** Called when the human player plays a card. */
  public handleHumanCardPlayed(card: IProjectCard): void {
    this.marsBot.corp?.onHumanCardPlayed?.(this.marsBot, card);
  }

  /** Called when `player` builds a colony. MarsBot's own colonies reach its corporation as it places them. */
  public handleColonyBuilt(player: IPlayer): void {
    if (!player.isMarsBot) {
      this.marsBot.notifyColonyPlaced();
    }
  }

  /** Called after either player raises Venus, with the number of steps it moved. */
  public handleVenusRaised(steps: number): void {
    this.marsBot.corp?.onVenusRaised?.(this.marsBot, steps);
  }

  // ---- Save and restore ----

  public serialize(): SerializedAutomaState {
    return this.marsBot.serialize();
  }

  public restoreState(state: SerializedAutomaState): void {
    this.marsBot.restoreState(state);
  }
}
