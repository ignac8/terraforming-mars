import {PlayerId} from '@/common/Types';
import {getAutomaMaxGeneration} from '@/common/automa/AutomaTypes';
import {ColonyName} from '@/common/colonies/ColonyName';
import {IGame} from '@/server/IGame';
import {MarsBotModel} from '@/common/models/MarsBotModel';
import {IColony} from '@/server/colonies/IColony';
import {IPlayer} from '@/server/IPlayer';
import {TileType} from '@/common/TileType';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {MarsBotCorps} from '@/server/automa/corps/MarsBotCorps';
import {Space} from '@/server/boards/Space';
import {SerializedAutomaState} from '@/server/SerializedGame';
import {MarsBot} from '@/server/automa/MarsBot';
import {IMilestone} from '@/server/milestones/IMilestone';
import {MarsBotMilestoneAwardEval} from '@/server/automa/MarsBotMilestoneAwardEval';

/**
 * The hooks that let MarsBot into the `Game` lifecycle.
 *
 * `Game` holds them as `automaHooks`, which is undefined in a game without MarsBot. A hook that can
 * decline returns whether it handled the call.
 */
export class AutomaGameHooks {
  /** True when MarsBot has earned a colony from the Venus track that isn't built yet. */
  private venusColonyDue: boolean = false;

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
    this.handleActionPhaseStart();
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
    this.marsBot.corp?.roundStart?.(this.marsBot);
    this.marsBot.actionDeck.buildResearch();
    this.handleFloaterExtraCard();
  }

  /**
   * Whether MarsBot can spend floaters for an extra card.
   *
   * It needs 5 floaters, and Hoverlord unavailable: not in the game, or no longer claimable (rulebook C, p.2).
   * With Colonies and without Venus Next the floaters are in Titan storage, and Hoverlord counts as
   * unavailable because it is not in the game (rulebook C, p.4).
   */
  private canSpendFloatersForExtraCard(): boolean {
    const {expansions} = this.game.gameOptions;
    if (expansions.colonies && !expansions.venus) {
      return this.marsBot.shippingBoard.get(ColonyName.TITAN) >= 5;
    }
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
    const {expansions} = this.game.gameOptions;
    this.game.log(expansions.colonies && !expansions.venus ?
      'MarsBot spends 5 Titan floaters for an extra card' :
      'MarsBot spends 5 floaters for an extra card');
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
      this.game.log('MarsBot gains 1 M€ as ${0} colony bonus', (b) => b.colony(colony));
    } else if (colony.name === ColonyName.TITAN) {
      this.marsBot.addFloaters(1);
      this.game.log('MarsBot gains 1 floater as ${0} colony bonus', (b) => b.colony(colony));
    } else {
      this.marsBot.shippingBoard.add(colony.name, 1);
      this.game.log('MarsBot gains 1 resource to ${0} storage', (b) => b.colony(colony));
    }
    return true;
  }

  // ---- Global parameter bonuses ----

  /**
   * Pays MarsBot 2 M€ instead of the card on a global parameter track (BGG 3358342, 3424237, 3733436).
   *
   * Government Intervention pays no M€ from bonuses. Returns false when `player` is the human.
   */
  public handleVenusCardBonus(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    if (!this.marsBot.bonusMcBlocked) {
      this.marsBot.gainMc(2);
      this.game.log('MarsBot gains 2 M€ (card bonus)');
    } else {
      this.game.log('MarsBot gains no M€ for the card bonus (Government Intervention)');
    }
    return true;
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

  /**
   * Called every generation when research is over, before the first turn.
   *
   * In generation 1 MarsBot picks its corporation here, once the player has played theirs (rulebook B,
   * p.1), and before the first turn saves the game. Later generations resolve the corporation's box.
   */
  public handleBeforeActionPhase(): void {
    if (this.game.generation <= 1) {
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
    const humanCorp = this.marsBot.humanPlayer.pickedCorporationCard;
    if (!this.game.gameOptions.automaCorpOption || humanCorp === undefined) {
      return;
    }
    const corp = MarsBotCorps.choose(humanCorp.name, this.game.gameOptions.expansions, this.game.rng);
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
    if (this.venusColonyDue) {
      this.venusColonyDue = false;
      const placeColony = () => this.marsBot.turnResolver.placeColony();
      // Government Intervention takes back the M€ of the raise, the colony's included.
      if (this.marsBot.bonusMcBlocked) {
        this.marsBot.withoutMcGain(placeColony);
      } else {
        placeColony();
      }
    }
  }

  // ---- Tiles and global parameters ----

  /**
   * Called when either side places a tile on `space`.
   *
   * Resolves a hex whose bonus costs M€ when MarsBot placed it, then tells MarsBot's corporation.
   */
  public handleTilePlaced(player: IPlayer, tileType: TileType, space: Space): void {
    if (player.isMarsBot) {
      this.marsBot.turnResolver.tilePlacer.resolveSpecialHex(space);
    }
    this.marsBot.corp?.onTilePlaced?.(this.marsBot, player.isMarsBot, tileType, space);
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

  /** Pays MarsBot 2 M€ instead of the plant production of Amazonis Planitia's temperature bonus. Returns true if handled. */
  public handleTemperaturePlantBonus(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    this.marsBot.gainMc(2);
    this.game.log('MarsBot gains 2:r:mc: (temperature plant bonus)');
    return true;
  }

  /**
   * Takes MarsBot's colony for the colony bonus on Amazonis Planitia's Venus track, so no colony choice is
   * left for MarsBot to answer. Returns false when `player` is the human.
   *
   * The colony is built once the raise has finished (`handleVenusRaised`), because a corporation's
   * reaction to it can raise Venus again.
   */
  public handleVenusColonyBonus(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    this.venusColonyDue = true;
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

  /**
   * Gets the generation MarsBot wins at when it starts (rulebook A, p.10).
   *
   * The game goes past it with the `automaNoGenerationLimit` option.
   */
  public lastSoloGeneration(): number {
    return getAutomaMaxGeneration(this.game.gameOptions.expansions.prelude, this.game.gameOptions.boardName);
  }

  /** True once Mars is terraformed or the generation limit is reached. */
  public isGameOver(): boolean {
    return this.marsBot.isInstantWin() || this.game.marsIsTerraformed();
  }

  /** Records MarsBot's VP at the end of a generation, for the end-game chart. */
  public updateVPForGeneration(): void {
    this.marsBot.vpByGeneration.push(this.marsBot.getVictoryPoints().total);
  }

  // ---- Milestones and awards ----

  /** Gets MarsBot's score for `milestone`. */
  public getMarsBotMilestoneScore(milestone: IMilestone): number {
    return milestone.getScore(this.marsBot.player);
  }

  /** Checks whether MarsBot can claim `milestone`. */
  public canMarsBotClaimMilestone(milestone: IMilestone): boolean {
    return new MarsBotMilestoneAwardEval(this.marsBot).canClaimMilestone(milestone);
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
