import {PlayerId} from '@/common/Types';
import {getAutomaMaxGeneration} from '@/common/automa/AutomaTypes';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {Space} from '@/server/boards/Space';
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
  }

  /** Places MarsBot's final greeneries, unless `donePlayers` already holds it, and adds it there. */
  public handleFinalGreenery(donePlayers: Set<PlayerId>): void {
    const playerId = this.marsBot.player.id;
    if (!donePlayers.has(playerId)) {
      this.marsBot.placeFinalGreeneries();
      donePlayers.add(playerId);
    }
  }

  // ---- Tiles and global parameters ----

  /** True when `player` gets the bonuses of the tiles it places. MarsBot gains M€ for them instead (rulebook A, p.9). */
  public shouldGrantPlacementBonuses(player: IPlayer): boolean {
    return !player.isMarsBot;
  }

  /** Resolves a hex whose bonus costs M€, when MarsBot is the one who placed a tile on it. */
  public handleTilePlaced(player: IPlayer, space: Space): void {
    if (player.isMarsBot) {
      this.marsBot.turnResolver.tilePlacer.resolveSpecialHex(space);
    }
  }

  /** Pays MarsBot 2 M€ instead of the heat production of the temperature bonus. Returns true if handled. */
  public handleTemperatureHeatBonus(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    this.marsBot.gainMc(2);
    this.game.log('MarsBot gains 2:r:mc: (temperature heat bonus)');
    return true;
  }

  /**
   * Places the ocean of the temperature bonus for MarsBot, which can't be asked for a space.
   *
   * With no ocean left it takes a Failed Action (rulebook A, p.6). Returns true if handled.
   */
  public handleTemperatureOceanBonus(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    this.marsBot.placeOcean();
    return true;
  }

  /** Takes a Failed Action when MarsBot earns a terraforming bonus that has nothing left to raise (rulebook A, p.6). */
  public handleUnresolvableTerraformingBonus(player: IPlayer): void {
    if (player.isMarsBot) {
      this.marsBot.turnResolver.failedAction();
    }
  }

  // ---- Game end ----

  /** Gets the generation the game can't go past. MarsBot wins when it starts (rulebook A, p.10). */
  public lastSoloGeneration(): number {
    return getAutomaMaxGeneration(this.game.gameOptions.expansions.prelude);
  }

  /** True once Mars is terraformed or the generation limit is reached. */
  public isGameOver(): boolean {
    return this.marsBot.isInstantWin() || this.game.marsIsTerraformed();
  }

  /** Records MarsBot's VP at the end of a generation, for the end-game chart. */
  public updateVPForGeneration(): void {
    this.marsBot.vpByGeneration.push(this.marsBot.getVictoryPoints().total);
  }

  // ---- Save and restore ----

  public serialize(): SerializedAutomaState {
    return this.marsBot.serialize();
  }

  public restoreState(state: SerializedAutomaState): void {
    this.marsBot.restoreState(state);
  }
}
