import {CardResource} from '@/common/CardResource';
import {Phase} from '@/common/Phase';
import {Resource} from '@/common/Resource';
import {TileType} from '@/common/TileType';
import {PlayerId} from '@/common/Types';
import {getAutomaMaxGeneration} from '@/common/automa/AutomaTypes';
import {Tag} from '@/common/cards/Tag';
import {ColonyName} from '@/common/colonies/ColonyName';
import {MarsBotModel} from '@/common/models/MarsBotModel';
import {copyAndClear, inplaceRemove, toName} from '@/common/utils/utils';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {SerializedAutomaState} from '@/server/SerializedGame';
import {MarsBot} from '@/server/automa/MarsBot';
import {MarsBotMilestoneAwardEval} from '@/server/automa/MarsBotMilestoneAwardEval';
import {MarsBotCorps} from '@/server/automa/corps/MarsBotCorps';
import {MarsBotDraftResolver} from '@/server/automa/corps/MarsBotDraftResolver';
import {Space} from '@/server/boards/Space';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {IPreludeCard} from '@/server/cards/prelude/IPreludeCard';
import {IColony} from '@/server/colonies/IColony';
import {Source} from '@/server/deferredActions/RemoveResourcesFromCard';
import {SelectOption} from '@/server/inputs/SelectOption';
import {IMilestone} from '@/server/milestones/IMilestone';
import {inplaceShuffle} from '@/server/utils/shuffle';

/**
 * The hooks that let MarsBot into the `Game` lifecycle.
 *
 * `Game` holds them as `automaHooks`, which is undefined in a game without MarsBot. A hook that can
 * decline returns whether it handled the call.
 */
export class AutomaGameHooks {
  /**
   * True while MarsBot's Venus raise has crossed the colony bonus and the colony is not built yet.
   *
   * Only set inside one synchronous raise, so never saved.
   */
  private venusColonyDue: boolean = false;

  constructor(public readonly marsBot: MarsBot) {}

  private get game(): IGame {
    return this.marsBot.game;
  }

  // ---- Turn flow ----

  /**
   * Takes MarsBot's turn when `player` is MarsBot. Returns false when it is the human.
   *
   * MarsBot plays no preludes, so its turn of the prelude round is empty.
   */
  public handleStartActions(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    if (this.game.phase === Phase.PRELUDES) {
      this.game.playerIsFinishedTakingActions();
    } else {
      this.handleActionPhaseStart();
      this.marsBot.takeTurn();
    }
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

  /** Gets who goes first once the next research phase has switched the turn order. */
  public nextFirstPlayer(): IPlayer {
    return this.marsBot.goesFirst ? this.marsBot.humanPlayer : this.marsBot.player;
  }

  // ---- Phases ----

  /**
   * Runs MarsBot's research phase, from generation 2 on.
   *
   * The human goes first in generation 1, and the first turn then alternates (rulebook A, p.4).
   * With the draft variant MarsBot builds its action deck from the cards it drafted.
   */
  public handleResearchPhase(): void {
    this.marsBot.goesFirst = !this.marsBot.goesFirst;
    this.marsBot.corp?.roundStart?.(this.marsBot);
    if (this.game.gameOptions.draftVariant) {
      this.buildResearchFromDraft();
    } else {
      this.marsBot.actionDeck.buildResearch();
      this.handleFloaterExtraCard();
    }
  }

  /**
   * Whether MarsBot can spend floaters for an extra card.
   *
   * It needs 5 floaters, and Hoverlord unavailable: not in the game, or no longer claimable (rulebook C, p.2).
   * With Colonies and without Venus Next the floaters are in its Titan storage, and Hoverlord counts as unavailable
   * (rulebook C, p.4).
   */
  private canSpendFloatersForExtraCard(): boolean {
    const {expansions} = this.game.gameOptions;
    if (expansions.colonies && !expansions.venus) {
      return this.marsBot.shippingBoard.get(ColonyName.TITAN) >= 5;
    }
    if (!expansions.venus || this.marsBot.floaters < 5) {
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
    if (this.game.gameOptions.expansions.venus) {
      this.game.log('MarsBot spends 5 floaters for an extra card');
    } else {
      this.game.log('MarsBot spends 5 Titan floaters for an extra card');
    }
    this.onFloatersSpentForExtraCard();
  }

  /** Tells MarsBot's corp it spent floaters to keep an extra card (Stormcraft). */
  private onFloatersSpentForExtraCard(): void {
    this.marsBot.corp?.onFloatersSpentForExtraCard?.(this.marsBot);
  }

  /**
   * Takes a card from MarsBot's draft hand in the research phase draft.
   *
   * It picks by its corp's draft priority, and at random without one (rulebook A, p.4).
   */
  public pickDraftCard(): void {
    const {draftHand, draftedCards} = this.marsBot.player;
    const priority = this.marsBot.corp?.draftPriority;
    const picked = priority === undefined ?
      draftHand[this.game.rng.nextInt(draftHand.length)] :
      this.draftResolver().pickCard(draftHand, priority);
    inplaceRemove(draftHand, picked);
    draftedCards.push(picked);
    this.logResearchDraftPicks([picked]);
  }

  /** Logs cards MarsBot drafted, which the player sees when a draft priority keeps them (rulebook B p.2). */
  public logResearchDraftPicks(cards: ReadonlyArray<IProjectCard>): void {
    if (this.marsBot.corp?.draftPriority === undefined) {
      return;
    }
    for (const card of cards) {
      this.game.log('MarsBot drafts ${0}', (b) => b.card(card));
    }
  }

  private draftResolver(): MarsBotDraftResolver {
    return new MarsBotDraftResolver(this.marsBot.marsBotBoard, (items) => inplaceShuffle(items, this.game.rng));
  }

  /**
   * Builds MarsBot's action deck from the cards it drafted in the research phase.
   *
   * It discards 1 of its 4 (rulebook A, p.4), which a corp's draft priority chooses.
   */
  private buildResearchFromDraft(): void {
    const drafted = copyAndClear(this.marsBot.player.draftedCards);
    const draftPriority = this.marsBot.corp?.draftPriority;
    // Brutal keeps the 4th card free. The others spend 5 floaters to skip the discard.
    const isBrutal = this.marsBot.difficulty === 'brutal';
    const canSpend = this.canSpendFloatersForExtraCard();
    const skipDiscard = isBrutal || canSpend;
    if (!isBrutal && canSpend) {
      this.marsBot.spendFloaters(5);
      this.game.log('MarsBot spends 5 floaters to keep 4th drafted card');
      this.onFloatersSpentForExtraCard();
    }
    // A corp with a draft priority chooses which card goes, so it stands in for the discard
    // below rather than happening on top of it.
    let finalMarsBotCards = drafted;
    if (draftPriority !== undefined && !skipDiscard) {
      const result = this.draftResolver().discardAfterDraft(drafted, draftPriority);
      finalMarsBotCards = result.kept;
      for (const discarded of result.discarded) {
        this.game.projectDeck.discard(discarded);
        this.game.log('MarsBot discards ${0} after the draft', (b) => b.card(discarded));
      }
    }
    this.marsBot.actionDeck.buildResearchFromDraft(finalMarsBotCards, skipDiscard || draftPriority !== undefined);
    // Brutal also spends 5 floaters for a 5th card.
    if (isBrutal && canSpend) {
      this.marsBot.spendFloaters(5);
      this.marsBot.drawProjectCardsToActionDeck(1);
      this.game.log('MarsBot (Brutal) spends 5 floaters for a 5th card');
      this.onFloatersSpentForExtraCard();
    }
  }

  /** True when the game is due a research draft that nobody has taken a card in. */
  public isResearchDraftMissing(): boolean {
    return this.game.gameOptions.draftVariant &&
      this.game.generation > 1 &&
      this.marsBot.player.draftedCards.length === 0 &&
      this.marsBot.humanPlayer.draftedCards.length === 0;
  }

  /**
   * Reveals the corporation MarsBot will play, if the corp option is on, so it can draft by its priority.
   *
   * A house rule: the rulebook picks it after the player has played theirs (rulebook B, p.1), and has no
   * initial draft. It is never one the player was dealt, so it can't turn out to be the player's.
   */
  public revealCorporation(): void {
    if (!this.game.gameOptions.automaCorpOption) {
      return;
    }
    const dealt = this.game.players[0].dealtCorporationCards.map(toName);
    this.marsBot.revealCorp(MarsBotCorps.choose(dealt, this.game.gameOptions.expansions, this.game.rng));
  }

  private rankForInitialDraft(cards: ReadonlyArray<IProjectCard>): Array<IProjectCard> {
    return this.draftResolver().rankForInitialDraft(cards, this.marsBot.revealedCorp?.draftPriority);
  }

  /** Moves MarsBot's pick from its draft hand to its drafted cards, in the initial or the prelude draft. */
  public pickInitialDraftCard(): void {
    const player = this.marsBot.player;
    const picked = this.rankForInitialDraft(player.draftHand)[0];
    inplaceRemove(player.draftHand, picked);
    player.draftedCards.push(picked);
    this.game.log('MarsBot drafts ${0}', (b) => b.card(picked));
  }

  /** Builds MarsBot's first action deck from the project cards it drafted. */
  public finishInitialDraft(): void {
    this.marsBot.actionDeck.buildInitial(this.rankForInitialDraft(copyAndClear(this.marsBot.player.draftedCards)));
  }

  /** Discards the preludes MarsBot drafted: it plays none, and gets extra project cards instead. */
  public finishPreludeDraft(): void {
    this.game.preludeDeck.discard(...copyAndClear(this.marsBot.player.draftedCards) as Array<IPreludeCard>);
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
    const corp = this.marsBot.revealedCorp ?? MarsBotCorps.choose(humanCorp.name, this.game.gameOptions.expansions, this.game.rng);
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

  /**
   * Called after either player raises Venus, with the number of steps it moved.
   *
   * It tells MarsBot's corporation, then builds the colony MarsBot's raise earned on Amazonis Planitia.
   *
   * When Government Intervention raised Venus, the colony pays MarsBot no M€ and the corp's payment
   * for the raise stays.
   */
  public handleVenusRaised(steps: number): void {
    this.marsBot.corp?.onVenusRaised?.(this.marsBot, steps);
    if (this.venusColonyDue) {
      this.venusColonyDue = false;
      const turnResolver = this.marsBot.turnResolver;
      if (this.marsBot.bonusMcBlocked) {
        this.marsBot.withoutMcGain(() => turnResolver.placeColony());
      } else {
        turnResolver.placeColony();
      }
    }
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
      this.game.log('MarsBot gains 1 M€ as Europa colony bonus');
    } else if (colony.name === ColonyName.TITAN && this.game.gameOptions.expansions.venus) {
      this.marsBot.addFloaters(1);
      this.game.log('MarsBot gains 1 floater as Titan colony bonus');
    } else {
      this.marsBot.shippingBoard.add(colony.name, 1);
      this.game.log('MarsBot gains 1 resource to ${0} storage', (b) => b.colony(colony));
    }
    return true;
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
    this.game.log('MarsBot gains 2 MC (temperature heat bonus)');
    return true;
  }

  /**
   * Pays MarsBot 2 M€ instead of the plant production Amazonis Planitia prints at -12C, as for the
   * heat production bonuses on the temperature track. Returns true if handled.
   */
  public handleTemperaturePlantBonus(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    this.marsBot.gainMc(2);
    this.game.log('MarsBot gains 2 MC (temperature plant bonus)');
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

  /**
   * Pays MarsBot 2 M€ instead of the card on the Venus track, and on Amazonis Planitia's oxygen track
   * (BGG 3358342, 3424237, 3733436).
   *
   * Government Intervention pays no M€ from bonuses. Returns false when `player` is the human.
   */
  public handleVenusCardBonus(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    if (this.marsBot.bonusMcBlocked) {
      this.game.log('MarsBot gains no MC for the card bonus (Government Intervention)');
    } else {
      this.marsBot.gainMc(2);
      this.game.log('MarsBot gains 2 MC (card bonus)');
    }
    return true;
  }

  /**
   * Takes MarsBot's colony for the colony bonus Amazonis Planitia prints at 16% Venus, so no colony
   * choice is left for MarsBot to answer.
   *
   * The colony is built once the raise has finished (`handleVenusRaised`), because a corporation's reaction to
   * it can raise Venus again. Returns true if handled, which includes the game without Colonies, where the
   * bonus is ignored.
   */
  public handleVenusColonyBonus(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    this.venusColonyDue = true;
    return true;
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
   * The ways to remove `count` card resources from MarsBot, calling `cb` after the one picked.
   *
   * One takes from its M€ supply and one from the colony storage area holding `resourceType`, never both; removing
   * again may mix them (BGG 3599965). Empty when `hasRemoveResourceTarget` is false.
   */
  public getRemoveResourceOptions(count: number, source: Source, cb: () => void, resourceType?: CardResource): Array<SelectOption> {
    const options: Array<SelectOption> = [];
    if (!this.hasRemoveResourceTarget(source, resourceType)) {
      return options;
    }
    if (this.marsBot.megacredits > 0) {
      options.push(new SelectOption(`Remove ${count} from MarsBot MC supply`)
        .andThen(() => {
          const lost = this.marsBot.loseMc(count);
          this.game.log('MarsBot loses ${0} MC (${1} removed)', (b) => b.number(lost).resource(Resource.MEGACREDITS));
          cb();
          return undefined;
        }));
    }
    const storage = this.storageHolding(resourceType);
    if (storage !== undefined && this.marsBot.shippingBoard.get(storage) > 0) {
      options.push(new SelectOption(`Remove ${count} ${resourceType} from MarsBot's ${storage} colony storage`)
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

  // ---- Game end ----

  /**
   * Gets the generation the game can't go past. MarsBot wins when it starts (rulebook A, p.10).
   *
   * Amazonis Planitia adds two. A game without a generation limit goes on after it.
   */
  public lastSoloGeneration(): number {
    const {expansions, boardName} = this.game.gameOptions;
    return getAutomaMaxGeneration(expansions.prelude, boardName);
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
      this.game.log('MarsBot pays 2 MC and advances least-advanced track (St. Joseph)');
    } else {
      this.game.log('MarsBot cannot afford 2 MC for St. Joseph cathedral');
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
    this.game.log('MarsBot gains 1 MC (Sponsored Academies)');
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
      player.production.add(Resource.MEGACREDITS, -excess);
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
