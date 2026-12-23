import {IGame} from '../IGame';
import {IPlayer} from '../IPlayer';
import {Color} from '../../common/Color';
import {Phase} from '@/common/Phase';
import {TileType} from '../../common/TileType';
import {PlayerId} from '../../common/Types';
import {MarsBot} from './MarsBot';
import {MarsBotStock} from './MarsBotStock';
import {MarsBotModel} from '../../common/models/MarsBotModel';
import {getAutomaMaxGeneration} from '../../common/automa/AutomaTypes';
import {SelectCard} from '../inputs/SelectCard';
import {IProjectCard} from '../cards/IProjectCard';
import {copyAndClear, inplaceRemove, toName} from '../../common/utils/utils';
import {inplaceShuffle} from '../utils/shuffle';
import {MarsBotCorpResolver} from './corps/MarsBotCorpResolver';
import {MarsBotDraftResolver} from './corps/MarsBotDraftResolver';
import {IPreludeCard} from '../cards/prelude/IPreludeCard';
import {MarsBotMilestoneAwardEval} from './MarsBotMilestoneAwardEval';
import {SerializedAutomaState} from '../SerializedGame';
import {IAward} from '../awards/IAward';
import {IMilestone} from '../milestones/IMilestone';
import {Tag} from '../../common/cards/Tag';
import {Resource} from '../../common/Resource';
import {SelectOption} from '../inputs/SelectOption';
import {IColony} from '../colonies/IColony';
import {ColonyName} from '../../common/colonies/ColonyName';
import {CardResource} from '../../common/CardResource';
import {Space} from '../boards/Space';

/**
 * The hooks that let MarsBot into the Game lifecycle.
 *
 * `Game` holds this as `automaHooks?: AutomaGameHooks`. A hook that can decline returns whether it
 * handled the call. Without `automaHooks`, the game proceeds with its normal behavior.
 */
export class AutomaGameHooks {
  /**
   * True while MarsBot's Venus raise has crossed the colony bonus and the colony is not built yet.
   *
   * Only set inside one synchronous raise, so never saved.
   */
  private venusColonyDue: boolean = false;

  constructor(
    private readonly game: IGame,
    public readonly marsBot: MarsBot,
  ) {}

  // ---- Solo mode overrides ----

  /** False, since an automa game is not solo mode: it behaves as a 2-player game. */
  public isSoloMode(): boolean {
    return false;
  }

  /** The last generation of the game: 20, 18 with Prelude, two more on Amazonis Planitia. */
  public lastSoloGeneration(): number {
    return this.getMaxGeneration();
  }

  /** Gets the max generation for this automa game. */
  public getMaxGeneration(): number {
    const opts = this.game.gameOptions;
    return getAutomaMaxGeneration(opts.expansions.prelude, opts.boardName);
  }

  /** Whether the game is over: Mars is terraformed or, with a generation limit, the max generation is reached. */
  public isGameOver(): boolean {
    if (this.hasGenerationLimit() && this.game.generation >= this.getMaxGeneration()) {
      return true;
    }
    return this.game.marsIsTerraformed();
  }

  /** False when the game was created without a generation limit. */
  public hasGenerationLimit(): boolean {
    return this.game.gameOptions.automaNoGenerationLimit !== true;
  }

  // ---- Turn flow ----

  /**
   * Takes MarsBot's turn when `player` is MarsBot.
   *
   * Returns false when `player` is the human.
   */
  public handleStartActions(player: IPlayer): boolean {
    if (player === this.marsBot.player) {
      this.handleActionPhaseStart();
      this.marsBot.takeTurn();
      return true;
    }
    return false;
  }

  /**
   * Gets the player who goes next, alternating between the two.
   *
   * Returns undefined when both have passed, and the game proceeds to production.
   */
  public getNextPlayer(): IPlayer | undefined {
    const humanPlayer = this.game.players[0];
    const marsBotPlayer = this.marsBot.player;
    const humanPassed = this.game.hasPassedThisActionPhase(humanPlayer);
    const marsBotPassed = this.game.hasPassedThisActionPhase(marsBotPlayer);

    // MarsBot plays no preludes, so its turn of the prelude round is empty.
    if (this.game.phase === Phase.PRELUDES) {
      return humanPlayer;
    }

    if (humanPassed && marsBotPassed) {
      return undefined;
    }

    if (this.game.activePlayer === humanPlayer && !marsBotPassed) {
      return marsBotPlayer;
    }
    if (this.game.activePlayer === marsBotPlayer && !humanPassed) {
      return humanPlayer;
    }

    // One has passed, so the other keeps the turn.
    if (!humanPassed) {
      return humanPlayer;
    }
    if (!marsBotPassed) {
      return marsBotPlayer;
    }

    return undefined;
  }

  /** Whether MarsBot has passed, for `Player.allOtherPlayersHavePassed`. */
  public allOtherPlayersHavePassed(): boolean {
    return this.game.hasPassedThisActionPhase(this.marsBot.player);
  }

  /** Returns false when MarsBot has not passed. Otherwise undefined, to let the normal check of the human players go on. */
  public allPlayersHavePassed(): boolean | undefined {
    if (!this.game.hasPassedThisActionPhase(this.marsBot.player)) {
      return false;
    }
    return undefined;
  }

  /** Gets MarsBot's player when it goes first in the action phase, otherwise undefined to use the normal first player. */
  public getFirstPlayerForActionPhase(): IPlayer | undefined {
    if (this.marsBot.goesFirst) {
      return this.marsBot.player;
    }
    return undefined;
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

  // ---- Phase hooks ----

  /**
   * Runs MarsBot's research phase.
   *
   * Returns true when the draft variant handled it, and the caller must not call `runResearchPhase`.
   */
  public handleResearchPhase(): boolean {
    if (this.game.generation > 1) {
      this.marsBot.goesFirst = !this.marsBot.goesFirst;
    }

    this.marsBot.corp?.roundStart?.(this.marsBot);

    if (this.game.gameOptions.draftVariant) {
      this.handleDraftResearchPhase();
      return true;
    }
    this.marsBot.actionDeck.buildResearch();
    this.handleFloaterExtraCard();
    return false;
  }

  private draftResolver(): MarsBotDraftResolver {
    return new MarsBotDraftResolver(this.marsBot.marsBotBoard, (items) => inplaceShuffle(items, this.game.rng));
  }

  /**
   * Whether MarsBot can spend floaters for an extra card.
   *
   * With Venus Next it needs 5 floaters and Hoverlord unavailable. With Colonies and without Venus
   * Next it needs 5 floaters in its Titan storage, and Hoverlord counts as unavailable because it is
   * not in the game (rulebook C, p.4).
   */
  private canSpendFloatersForExtraCard(): boolean {
    const opts = this.game.gameOptions;
    if (opts.expansions.colonies && !opts.expansions.venus) {
      return this.marsBot.shippingBoard.get(ColonyName.TITAN) >= 5;
    }
    if (!opts.expansions.venus) {
      return false;
    }
    if (this.marsBot.floaters < 5) {
      return false;
    }
    // Hoverlord is unavailable when it is not in the game, already claimed, or all milestone slots are full.
    const hoverlordInGame = this.game.milestones.some((m) => m.name === 'Hoverlord');
    if (!hoverlordInGame) {
      return true;
    }
    if (this.game.allMilestonesClaimed()) {
      return true;
    }
    return this.game.claimedMilestones.some((cm) => cm.milestone.name === 'Hoverlord');
  }

  /** Spends 5 floaters for 1 extra card from the project deck, when MarsBot can and the draft variant is off. */
  private handleFloaterExtraCard(): void {
    if (!this.canSpendFloatersForExtraCard()) {
      return;
    }

    const opts = this.game.gameOptions;
    if (opts.expansions.colonies && !opts.expansions.venus) {
      this.marsBot.shippingBoard.spend(ColonyName.TITAN, 5);
      this.marsBot.drawProjectCardsToActionDeck(1);
      this.game.log('MarsBot spends 5 Titan floaters for an extra card');
    } else {
      this.marsBot.floaters -= 5;
      this.marsBot.drawProjectCardsToActionDeck(1);
      this.game.log('MarsBot spends 5 floaters for an extra card');
    }
    this.onFloatersSpentForExtraCard();
  }

  /** Tells MarsBot's corp it spent floaters to keep an extra card (Stormcraft). */
  private onFloatersSpentForExtraCard(): void {
    this.marsBot.corp?.onFloatersSpentForExtraCard?.(this.marsBot);
  }

  /**
   * Runs the draft variant of the research phase, by the automa draft rules (rulebook A, page 4).
   *
   * 1. Draw two piles of 4 cards.
   * 2. The human takes one pile, MarsBot gets the other.
   * 3. Each picks 1 card from their pile to keep. MarsBot picks at random from its pile.
   * 4. Swap piles. Repeat until both have 4 cards.
   * 5. Shuffle MarsBot's 4, discard 1, add 1 bonus card to the action deck (4 cards).
   * 6. The human chooses which of their 4 to keep and pay for.
   */
  private handleDraftResearchPhase(): void {
    const humanPlayer = this.game.players[0];
    const pileA = this.game.projectDeck.drawN(this.game, 4);
    const pileB = this.game.projectDeck.drawN(this.game, 4);

    let humanPile = [...pileA];
    let marsBotPile = [...pileB];
    const humanKept: Array<IProjectCard> = [];
    const marsBotKept: Array<IProjectCard> = [];
    const draftPriority = this.marsBot.corp?.draftPriority;

    const runDraftRound = (round: number) => {
      if (round > 4) {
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
        let finalMarsBotCards = marsBotKept;
        if (draftPriority !== undefined && !skipDiscard) {
          const result = this.draftResolver().discardAfterDraft(marsBotKept, draftPriority);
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
        humanPlayer.draftedCards = humanKept;
        humanPlayer.runResearchPhase();
        return;
      }

      if (marsBotPile.length > 0) {
        let picked: IProjectCard;
        if (draftPriority !== undefined) {
          picked = this.draftResolver().pickCard(marsBotPile, draftPriority);
          // The player sees what a draft priority keeps (rulebook B p.2).
          this.game.log('MarsBot drafts ${0}', (b) => b.card(picked));
        } else {
          picked = marsBotPile[this.game.rng.nextInt(marsBotPile.length)];
        }
        inplaceRemove(marsBotPile, picked);
        marsBotKept.push(picked);
      }

      const selectCard = new SelectCard<IProjectCard>(
        `Draft round ${round}/4: Pick 1 card to keep`,
        'Keep',
        humanPile,
        {min: 1, max: 1},
      ).andThen((selected) => {
        humanKept.push(selected[0]);
        inplaceRemove(humanPile, selected[0]);

        const temp = humanPile;
        humanPile = marsBotPile;
        marsBotPile = temp;

        runDraftRound(round + 1);
        return undefined;
      });

      humanPlayer.setWaitingFor(selectCard, () => {});
    };

    runDraftRound(1);
  }

  // ---- Initial draft ----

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
    this.marsBot.revealCorp(MarsBotCorpResolver.selectCorp(dealt, this.game.gameOptions, this.game.rng));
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
   * Selects and sets up MarsBot's corporation, if the corp option is on.
   *
   * Called once the human has played their corporation in generation 1, before the first action phase
   * starts (see `handleBeforeActionPhase`).
   */
  public handlePostCorporationSetup(): void {
    if (!this.game.gameOptions.automaCorpOption) {
      return;
    }

    const humanCorpName = this.game.players[0]?.pickedCorporationCard?.name;
    if (humanCorpName === undefined) {
      return;
    }

    const corp = this.marsBot.revealedCorp ?? MarsBotCorpResolver.selectCorp(humanCorpName, this.game.gameOptions, this.game.rng);
    if (corp === undefined) {
      this.game.log('No MarsBot corporations available');
      return;
    }

    this.marsBot.setCorpAndSetup(corp);

    // The corp's before-action-phase box waits for the player's preludes: it resolves before any
    // action of the action phase, and the preludes are the player's first action here. Designer
    // ruling, BGG thread 3738284.
    this.marsBot.beforeActionPhasePending = corp.beforeActionPhase !== undefined;
  }

  /**
   * Resolves the corp's before-action-phase box that generation 1 held back for the player's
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

  /**
   * Runs what MarsBot does before the action phase each generation.
   *
   * In generation 1 MarsBot picks its corporation here: the first action saves the game, so a
   * corporation picked after that is lost when the server restarts before the next save.
   * Later generations resolve the corporation's `beforeActionPhase` effect.
   */
  public handleBeforeActionPhase(): void {
    if (this.game.generation <= 1) {
      this.handlePostCorporationSetup();
      return;
    }
    const corp = this.marsBot.corp;
    if (corp === undefined) {
      return;
    }
    corp.beforeActionPhase?.(this.marsBot);
  }

  /** Runs MarsBot's production phase when `player` is MarsBot. Returns true when it did, and the game skips the normal production. */
  public handleProductionPhase(player: IPlayer): boolean {
    if (player === this.marsBot.player) {
      this.marsBot.runProductionPhase();
      return true;
    }
    return false;
  }

  /**
   * Places MarsBot's final greenery tiles when `player` is MarsBot. Returns false when it is the human.
   *
   * What they give the human, as with Philares, is resolved before the next player is asked.
   */
  public handleFinalGreenery(player: IPlayer): boolean {
    if (player !== this.marsBot.player) {
      return false;
    }
    this.marsBot.placeFinalGreeneries();
    this.game.drainQueue(() => this.game.playerIsDoneWithGame(player));
    return true;
  }

  // ---- Bonus interception ----

  /** Whether `player` gets placement bonuses: MarsBot never does. */
  public shouldGrantPlacementBonuses(player: IPlayer): boolean {
    return player !== this.marsBot.player;
  }

  /** Pays MarsBot 2 M€ instead of the heat production of the temperature bonus. Returns true if handled. */
  public handleTemperatureHeatBonus(player: IPlayer): boolean {
    if (player === this.marsBot.player) {
      this.marsBot.gainMc(2);
      this.game.log('MarsBot gains 2 MC (temperature heat bonus)');
      return true;
    }
    return false;
  }

  /**
   * Pays MarsBot 2 M€ instead of the plant production Amazonis Planitia prints at -12C, as for the
   * heat production bonuses on the temperature track. Returns true if handled.
   */
  public handleTemperaturePlantBonus(player: IPlayer): boolean {
    if (player === this.marsBot.player) {
      this.marsBot.gainMc(2);
      this.game.log('MarsBot gains 2 MC (temperature plant bonus)');
      return true;
    }
    return false;
  }

  /**
   * Pays MarsBot 2 M€ instead of a card for a card bonus (Venus 8%, and oxygen 7% on Amazonis
   * Planitia), as for the heat production bonus on the temperature track (BGG 3358342, 3424237,
   * 3733436). Government Intervention pays no M€ from bonuses. Returns true if handled.
   */
  public handleVenusCardBonus(player: IPlayer): boolean {
    if (player !== this.marsBot.player) {
      return false;
    }
    if (this.marsBot.bonusMcBlocked) {
      this.game.log('MarsBot gains no MC for the card bonus (Government Intervention)');
      return true;
    }
    this.marsBot.gainMc(2);
    this.game.log('MarsBot gains 2 MC (card bonus)');
    return true;
  }

  /**
   * Takes MarsBot's colony for the colony bonus Amazonis Planitia prints at 16% Venus, so no colony
   * choice is left for MarsBot to answer. The colony is built once the raise has finished
   * (`handleVenusRaised`), because a corporation's reaction to it can raise Venus again. Returns
   * true if handled, which includes the game without Colonies, where the bonus is ignored.
   */
  public handleVenusColonyBonus(player: IPlayer): boolean {
    if (player !== this.marsBot.player) {
      return false;
    }
    this.venusColonyDue = true;
    return true;
  }

  /**
   * Places the ocean of the temperature bonus at 0C for MarsBot, which is not asked for a space it
   * could never choose.
   *
   * Returns true if handled.
   */
  public handleTemperatureOceanBonus(player: IPlayer): boolean {
    if (player !== this.marsBot.player) {
      return false;
    }
    // With no ocean left to place, this is a Failed Action.
    this.marsBot.placeOcean();
    return true;
  }

  /**
   * Takes a Failed Action for MarsBot when a raise earns a terraforming bonus that can't be
   * resolved, such as the oxygen bonus step when the temperature is already at its maximum (rulebook A, p.9).
   */
  public handleUnresolvableTerraformingBonus(player: IPlayer): void {
    if (player !== this.marsBot.player) {
      return;
    }
    this.game.log('MarsBot cannot resolve the terraforming bonus, Failed Action');
    this.marsBot.turnResolver.failedAction();
  }

  // ---- Utility ----

  /** Resolves the color of a passed player's ID, when it is MarsBot's. */
  public getPassedPlayerColor(playerId: PlayerId): Color | undefined {
    if (this.marsBot.player.id === playerId) {
      return this.marsBot.player.color;
    }
    return undefined;
  }

  // ---- Serialization ----

  public serialize(): SerializedAutomaState {
    return this.marsBot.serialize();
  }

  public restoreState(state: SerializedAutomaState): void {
    this.marsBot.restoreState(state);
  }

  // ---- Award/Milestone helpers (for base classes) ----

  /** MarsBot's player, for award and milestone comparisons and the client model. */
  public get marsBotPlayer(): IPlayer {
    return this.marsBot.player;
  }

  /** Gets MarsBot's score for `award`. */
  public getMarsBotAwardScore(award: IAward): number {
    return this.marsBot.awardValue(award);
  }

  /** Gets MarsBot's score for `milestone`. */
  public getMarsBotMilestoneScore(milestone: IMilestone): number {
    return milestone.getScore(this.marsBot.player);
  }

  /** Checks whether MarsBot can claim `milestone`. */
  public canMarsBotClaimMilestone(milestone: IMilestone): boolean {
    return new MarsBotMilestoneAwardEval(this.marsBot).canClaimMilestone(milestone);
  }

  /** Records MarsBot's VP at the end of a generation, for the end-game chart. */
  public updateVPForGeneration(): void {
    const vp = this.marsBot.getVictoryPoints();
    this.marsBot.vpByGeneration.push(vp.total);
  }

  // ---- Resource removal targeting ----

  /**
   * The colony storage area that holds `resourceType` for the player's cards (rulebook C, p.5):
   * Enceladus holds microbes and Miranda animals.
   */
  private storageHolding(resourceType: CardResource | undefined): ColonyName | undefined {
    switch (resourceType) {
    case CardResource.MICROBE: return ColonyName.ENCELADUS;
    case CardResource.ANIMAL: return ColonyName.MIRANDA;
    default: return undefined;
    }
  }

  /** Checks whether MarsBot's M€ supply or colony storage is a valid target for card resource removal. */
  public hasRemoveResourceTarget(player: IPlayer, source: string, resourceType?: CardResource): boolean {
    if (source === 'self') {
      return false;
    }
    const botPlayer = this.marsBot.player;
    if (botPlayer === player) {
      return false;
    }
    const storage = this.storageHolding(resourceType);
    return this.marsBot.megacredits > 0 || (storage !== undefined && this.marsBot.shippingBoard.get(storage) > 0);
  }

  /**
   * The ways to remove card resources from MarsBot: its M€ supply, and the colony storage area
   * holding that resource. The player picks one, and may mix by removing again (BGG 3599965).
   */
  public getRemoveResourceOptions(player: IPlayer, count: number, source: string, cb: () => void, resourceType?: CardResource): Array<SelectOption> {
    if (!this.hasRemoveResourceTarget(player, source, resourceType)) {
      return [];
    }
    const options: Array<SelectOption> = [];
    if (this.marsBot.megacredits > 0) {
      options.push(new SelectOption(`Remove ${count} from MarsBot MC supply`)
        .andThen(() => {
          this.executeRemoveResource(player, count, cb);
          return undefined;
        }));
    }
    const storage = this.storageHolding(resourceType);
    if (storage !== undefined && this.marsBot.shippingBoard.get(storage) > 0) {
      options.push(new SelectOption(`Remove ${count} ${resourceType} from MarsBot's ${storage} colony storage`)
        .andThen(() => {
          this.executeRemoveStorageResource(storage, count, cb);
          return undefined;
        }));
    }
    return options;
  }

  /** Deducts from MarsBot's M€ supply as if card resources were removed. */
  private executeRemoveResource(player: IPlayer, count: number, cb: () => void): void {
    // The supply only: stock.deduct() would offer the colony storage areas too.
    (this.marsBot.player.stock as MarsBotStock).removeFromSupply(Resource.MEGACREDITS, count, -count, {log: true, from: {player}});
    cb();
  }

  /** Removes resources from a colony storage area, losing any excess. */
  private executeRemoveStorageResource(storage: ColonyName, count: number, cb: () => void): void {
    const removed = Math.min(count, this.marsBot.shippingBoard.get(storage));
    this.marsBot.shippingBoard.spend(storage, removed);
    this.game.log('${0} resources removed from MarsBot\'s ${1} colony storage', (b) => b.number(removed).string(storage));
    cb();
  }

  /** Builds the model sent to the client. */
  public toModel(): MarsBotModel {
    return this.marsBot.toModel();
  }

  // ---- Corp effect hooks ----

  /** Notifies MarsBot's corp that the human played a project card. */
  public handleHumanCardPlayed(card: IProjectCard): void {
    const corp = this.marsBot.corp;
    if (corp?.onHumanCardPlayed === undefined) {
      return;
    }
    corp.onHumanCardPlayed(this.marsBot, card);
  }

  /**
   * Replaces MarsBot's colony bonus, when the player trades with a colony where MarsBot has a colony.
   *
   * MarsBot gets 1 resource on its shipping board instead of the printed tile bonus, or 1 M€
   * for Europa (rulebook C, p.5).
   *
   * Returns true if MarsBot's colony bonus was handled, and the caller skips the normal flow.
   */
  public handleColonyBonus(colony: IColony, playerId: PlayerId): boolean {
    if (playerId !== this.marsBot.player.id) {
      return false;
    }
    if (colony.name === ColonyName.EUROPA) {
      this.marsBot.gainMc(1);
      this.game.log('MarsBot gains 1 M€ as Europa colony bonus');
      return true;
    }
    // Titan storage only holds floaters without Venus Next. With Venus Next MarsBot gains a floater.
    if (colony.name === ColonyName.TITAN && this.game.gameOptions.expansions.venus) {
      this.marsBot.floaters += 1;
      this.game.log('MarsBot gains 1 floater as Titan colony bonus');
    } else {
      this.marsBot.shippingBoard.add(colony.name, 1);
      this.game.log('MarsBot gains 1 resource to ${0} storage', (b) => b.colony(colony));
    }
    return true;
  }

  /** Settles MarsBot's special hexes and notifies its corp when any player places a tile. */
  public handleTilePlaced(player: IPlayer, tileType: TileType, space: Space): void {
    if (player === this.marsBot.player) {
      this.marsBot.turnResolver.tilePlacer.resolveSpecialHex(space);
    }
    const corp = this.marsBot.corp;
    if (corp?.onTilePlaced === undefined) {
      return;
    }
    corp.onTilePlaced(this.marsBot, player === this.marsBot.player, tileType, space);
  }

  /**
   * Notifies MarsBot's corp that `player` built a colony.
   *
   * MarsBot notifies its corp itself after building, so only the human's colonies notify it here.
   */
  public handleColonyBuilt(player: IPlayer): void {
    if (player === this.marsBot.player) {
      return;
    }
    this.marsBot.notifyColonyPlaced();
  }

  /**
   * Notifies MarsBot's corp that the Venus scale rose by `steps`, for either player, then builds the
   * colony MarsBot's raise earned.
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

  // ---- Card interaction hooks ----

  /** Has MarsBot pay 2 M€ and advance its least-advanced track for St. Joseph Cathedral. Returns true if handled. */
  public handleStJosephCathedral(spaceOwner: IPlayer): boolean {
    if (spaceOwner !== this.marsBot.player) {
      return false;
    }
    if (this.marsBot.megacredits >= 2) {
      this.marsBot.megacredits -= 2;
      this.marsBot.turnResolver.advanceTrack(this.marsBot.marsBotBoard.getLeastAdvancedTrackIndex());
      this.game.log('MarsBot pays 2 MC and advances least-advanced track (St. Joseph)');
    } else {
      this.game.log('MarsBot cannot afford 2 MC for St. Joseph cathedral');
    }
    return true;
  }

  /** Pays MarsBot 1 M€ instead of a card for Sponsored Academies. Returns true if handled. */
  public handleOpponentCardDraw(opponent: IPlayer): boolean {
    if (opponent !== this.marsBot.player) {
      return false;
    }
    this.marsBot.gainMc(1);
    this.game.log('MarsBot gains 1 MC (Sponsored Academies)');
    return true;
  }

  /**
   * Cuts the M€ production Galilean Waystation gave `player` to half of MarsBot's Jovian track position,
   * which the card's behavior gave in full.
   */
  public adjustGalileanWaystation(player: IPlayer): void {
    const jovianTrackIndex = this.marsBot.marsBotBoard.tagToTrack[Tag.JOVIAN];
    if (jovianTrackIndex === undefined) {
      return;
    }
    const fullPos = this.marsBot.marsBotBoard.tracks[jovianTrackIndex].position;
    const halfPos = Math.floor(fullPos / 2);
    const adjustment = halfPos - fullPos;
    if (adjustment !== 0) {
      player.production.add(Resource.MEGACREDITS, adjustment, {log: false});
    }
  }
}
