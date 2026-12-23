import {getAutomaMaxGeneration} from '@/common/automa/AutomaTypes';
import {CardName} from '@/common/cards/CardName';
import {Tag} from '@/common/cards/Tag';
import {Resource} from '@/common/Resource';
import {IGame} from '@/server/IGame';
import {MarsBotModel} from '@/common/models/MarsBotModel';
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

  // ---- Cards ----

  /**
   * Has MarsBot pay 2 M€ for a St. Joseph cathedral on its city, and advance its least advanced track.
   *
   * Returns false when `cityOwner` is the human.
   */
  public handleStJosephCathedral(cityOwner: IPlayer): boolean {
    if (!cityOwner.isMarsBot) {
      return false;
    }
    if (this.marsBot.megacredits >= 2) {
      this.marsBot.loseMc(2);
      this.marsBot.advanceTrack(this.marsBot.marsBotBoard.getLeastAdvancedTrackIndex());
      this.game.log('MarsBot pays 2 M€ and advances its least advanced track (${0})', (b) => b.cardName(CardName.ST_JOSEPH_OF_CUPERTINO_MISSION));
    } else {
      this.game.log('MarsBot cannot afford 2 M€ (${0})', (b) => b.cardName(CardName.ST_JOSEPH_OF_CUPERTINO_MISSION));
    }
    return true;
  }

  /**
   * Pays MarsBot 1 M€ instead of the card Sponsored Academies deals an opponent.
   *
   * Returns false when `opponent` is the human.
   */
  public handleOpponentCardDraw(opponent: IPlayer): boolean {
    if (!opponent.isMarsBot) {
      return false;
    }
    this.marsBot.gainMc(1);
    this.game.log('MarsBot gains 1 M€ (${0})', (b) => b.cardName(CardName.SPONSORED_ACADEMIES));
    return true;
  }

  /**
   * Cuts `player`'s Galilean Waystation production to count half of MarsBot's Jovian track position, rounded down.
   *
   * The card counts the whole position, as it does every opponent's Jovian tags.
   */
  public adjustGalileanWaystation(player: IPlayer): void {
    const position = this.marsBot.marsBotBoard.trackPosition(Tag.JOVIAN);
    const excess = Math.ceil(position / 2);
    if (excess > 0) {
      player.production.add(Resource.MEGACREDITS, -excess, {log: true});
    }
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
