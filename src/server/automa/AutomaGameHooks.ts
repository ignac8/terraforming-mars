import {CardResource} from '@/common/CardResource';
import {Resource} from '@/common/Resource';
import {ColonyName} from '@/common/colonies/ColonyName';
import {getAutomaMaxGeneration} from '@/common/automa/AutomaTypes';
import {IGame} from '@/server/IGame';
import {MarsBotModel} from '@/common/models/MarsBotModel';
import {IPlayer} from '@/server/IPlayer';
import {Space} from '@/server/boards/Space';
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
  constructor(public readonly marsBot: MarsBot) {}

  private get game(): IGame {
    return this.marsBot.game;
  }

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
    return this.playersInGenerationOrder[0];
  }

  /** Gets who goes first once the next research phase has switched the turn order. */
  public nextFirstPlayer(): IPlayer {
    return this.marsBot.goesFirst ? this.marsBot.humanPlayer : this.marsBot.player;
  }

  /** The human and MarsBot, in the turn order of this generation. */
  public get playersInGenerationOrder(): ReadonlyArray<IPlayer> {
    const {player, humanPlayer, goesFirst} = this.marsBot;
    return goesFirst ? [player, humanPlayer] : [humanPlayer, player];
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

  /** True when a card resource can be taken from MarsBot's M€ supply or colony storage. */
  public hasRemoveResourceTarget(source: Source, resourceType?: CardResource): boolean {
    if (source === 'self') {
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
    if (!this.hasRemoveResourceTarget(source, resourceType)) {
      return options;
    }
    if (this.marsBot.megacredits > 0) {
      const amount = Math.min(count, this.marsBot.megacredits);
      options.push(new SelectOption(message('Remove ${0} ${1} from ${2}', (b) => b.number(amount).string('M€').player(this.marsBot.player)))
        .andThen(() => {
          const lost = this.marsBot.loseMc(count);
          this.marsBot.game.log('${0} lost ${1} ${2} because of ${3}',
            (b) => b.player(this.marsBot.player).number(lost).resource(Resource.MEGACREDITS).player(player));
          cb();
          return undefined;
        }));
    }
    const storage = this.storageHolding(resourceType);
    if (resourceType !== undefined && storage !== undefined && this.marsBot.shippingBoard.get(storage) > 0) {
      const amount = Math.min(count, this.marsBot.shippingBoard.get(storage));
      options.push(new SelectOption(message('Remove ${0} ${1} from MarsBot\'s ${2} colony storage',
        (b) => b.number(amount).string(resourceType).string(storage)))
        .andThen(() => {
          const removed = Math.min(count, this.marsBot.shippingBoard.get(storage));
          this.marsBot.shippingBoard.spend(storage, removed);
          this.marsBot.game.log('${0} lost ${1} ${2} from its ${3} colony storage because of ${4}',
            (b) => b.player(this.marsBot.player).number(removed).cardResource(resourceType).string(storage).player(player));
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

  /**
   * Places MarsBot's final greeneries when `player` is MarsBot. Returns false when it is the human.
   *
   * What they give the human, as with Philares, is resolved before the next player is asked.
   */
  public handleFinalGreenery(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    this.marsBot.placeFinalGreeneries();
    this.game.drainQueue(() => this.game.playerIsDoneWithGame(player));
    return true;
  }

  // ---- Tiles and global parameters ----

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
      this.game.log('MarsBot cannot resolve the terraforming bonus, Failed Action');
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

  // ---- Client model ----

  public toModel(): MarsBotModel {
    return this.marsBot.toModel();
  }

  // ---- Save and restore ----

  public serialize(): SerializedAutomaState {
    return this.marsBot.serialize();
  }

  public restoreState(state: SerializedAutomaState): void {
    this.marsBot.restoreState(state);
  }
}
