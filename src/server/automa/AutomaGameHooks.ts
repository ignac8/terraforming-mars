import {getAutomaMaxGeneration} from '@/common/automa/AutomaTypes';
import {IGame} from '@/server/IGame';
import {MarsBotModel} from '@/common/models/MarsBotModel';
import {IPlayer} from '@/server/IPlayer';
import {Space} from '@/server/boards/Space';
import {SerializedAutomaState} from '@/server/SerializedGame';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {SelectCard} from '@/server/inputs/SelectCard';
import {message} from '@/server/logs/MessageBuilder';
import {inplaceRemove} from '@/common/utils/utils';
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
   * Returns true with the draft variant, which runs the human's research too.
   */
  public handleResearchPhase(): boolean {
    this.marsBot.goesFirst = !this.marsBot.goesFirst;
    if (this.marsBot.game.gameOptions.draftVariant) {
      this.handleDraftResearchPhase();
      return true;
    }
    this.marsBot.actionDeck.buildResearch();
    return false;
  }

  /**
   * Drafts the research phase between the human and MarsBot (rulebook A, p.4).
   *
   * Each takes 1 card from their pile of 4, MarsBot at random, and they swap piles until both have 4.
   * The last card needs no choice. MarsBot builds its action deck from its cards, and the human buys from theirs.
   * With fewer than 8 cards left, both piles are equally smaller.
   */
  private handleDraftResearchPhase(): void {
    const {humanPlayer} = this.marsBot;
    const pileSize = Math.min(4, Math.floor(this.game.projectDeck.size() / 2));
    let humanPile = this.game.projectDeck.drawN(this.game, pileSize);
    let marsBotPile = this.game.projectDeck.drawN(this.game, pileSize);
    const humanKept: Array<IProjectCard> = [];
    humanPlayer.draftedCards = humanKept;
    const marsBotKept: Array<IProjectCard> = [];

    const runDraftRound = () => {
      if (marsBotPile.length > 0) {
        const picked = marsBotPile[this.game.rng.nextInt(marsBotPile.length)];
        inplaceRemove(marsBotPile, picked);
        marsBotKept.push(picked);
      }

      if (humanPile.length <= 1) {
        humanKept.push(...humanPile);
        this.marsBot.actionDeck.buildResearchFromDraft(marsBotKept);
        humanPlayer.runResearchPhase();
        return;
      }

      const title = message('Select a card to keep and pass the rest to ${0}', (b) => b.rawString(this.marsBot.player.name));
      humanPlayer.setWaitingFor(new SelectCard(title, 'Keep', humanPile, {played: false}).andThen(([selected]) => {
        humanKept.push(selected);
        inplaceRemove(humanPile, selected);
        [humanPile, marsBotPile] = [marsBotPile, humanPile];
        runDraftRound();
        return undefined;
      }));
    };

    runDraftRound();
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
