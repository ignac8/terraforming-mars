import {BonusCardName} from '@/common/automa/BonusCardName';
import {DifficultyLevel, FAILED_ACTION_MC, FAILED_ACTION_MC_EASY, LAKEFRONT_OCEAN_BONUS, TrackDefinition, getAutomaMaxGeneration} from '@/common/automa/AutomaTypes';
import {marsBotMapRules} from '@/common/automa/MarsBotMapRules';
import {GlobalParameter} from '@/common/GlobalParameter';
import {SpaceId} from '@/common/Types';
import {TileType} from '@/common/TileType';
import {CardName} from '@/common/cards/CardName';
import {Tag} from '@/common/cards/Tag';
import {ColonyName} from '@/common/colonies/ColonyName';
import {VictoryPointsBreakdown} from '@/common/game/VictoryPointsBreakdown';
import {MarsBotModel} from '@/common/models/MarsBotModel';
import {definedOrThrow, inplaceRemove, toName} from '@/common/utils/utils';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {LogHelper} from '@/server/LogHelper';
import {SerializedAutomaState} from '@/server/SerializedGame';
import {IAward} from '@/server/awards/IAward';
import {IMilestone} from '@/server/milestones/IMilestone';
import {Space} from '@/server/boards/Space';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {cardsFromJSON, newProjectCard} from '@/server/createCard';
import {calculateVictoryPoints} from '@/server/game/calculateVictoryPoints';
import {IMarsBot} from '@/server/automa/IMarsBot';
import {MarsBotActionDeck} from '@/server/automa/MarsBotActionDeck';
import {MarsBotBoard} from '@/server/automa/MarsBotBoard';
import {MarsBotBonusDeck} from '@/server/automa/MarsBotBonusDeck';
import {MarsBotCorp} from '@/server/automa/MarsBotCorp';
import {MarsBotCorpTrackCubes} from '@/server/automa/MarsBotCorpTrackCubes';
import {MarsBotTrackCube} from '@/server/automa/MarsBotCorpTypes';
import {MarsBotMilestoneAwardEval} from '@/server/automa/MarsBotMilestoneAwardEval';
import {MarsBotProduction} from '@/server/automa/MarsBotProduction';
import {MarsBotScoring} from '@/server/automa/MarsBotScoring';
import {MarsBotStock} from '@/server/automa/MarsBotStock';
import {MarsBotTilePlacer} from '@/server/automa/MarsBotTilePlacer';
import {MarsBotTurnResolver} from '@/server/automa/MarsBotTurnResolver';
import {MarsBotBonusCards} from '@/server/automa/bonusCards/MarsBotBonusCards';
import {MarsBotColonyPlacer} from '@/server/automa/colonies/MarsBotColonyPlacer';
import {MarsBotShippingBoard} from '@/server/automa/colonies/MarsBotShippingBoard';
import {MarsBotTrader} from '@/server/automa/colonies/MarsBotTrader';
import {MarsBotCorpResolver} from '@/server/automa/corps/MarsBotCorpResolver';
import {MarsBotCorps} from '@/server/automa/corps/MarsBotCorps';
import {MarsBotDraftResolver} from '@/server/automa/corps/MarsBotDraftResolver';
import {bonusCardNameFromSave} from '@/server/automa/legacyBonusCards';

/**
 * The MarsBot opponent: its board, its M€ and floaters, and its bonus and action decks.
 *
 * It is not a `Player`. It drives the `Player` that owns its tiles and holds its TR from outside.
 */
export class MarsBot implements IMarsBot {
  public readonly player: IPlayer;
  public readonly humanPlayer: IPlayer;
  public readonly marsBotBoard: MarsBotBoard;
  public bonusDeck: MarsBotBonusDeck;
  public actionDeck: MarsBotActionDeck;
  /** Where the bot's colonies and trades store their resources, and its floaters without Venus Next (rulebook C, p.5). */
  public readonly shippingBoard: MarsBotShippingBoard = new MarsBotShippingBoard(this);
  private readonly milestoneAwardEval: MarsBotMilestoneAwardEval = new MarsBotMilestoneAwardEval(this);
  public readonly tilePlacer: MarsBotTilePlacer = new MarsBotTilePlacer(this);
  public readonly turnResolver: MarsBotTurnResolver = new MarsBotTurnResolver(this, this.tilePlacer);
  public readonly colonyPlacer: MarsBotColonyPlacer = new MarsBotColonyPlacer(this);
  private readonly trader: MarsBotTrader = new MarsBotTrader(this);
  public readonly draftResolver: MarsBotDraftResolver = new MarsBotDraftResolver(this);

  public megacredits: number = 0;
  public mcKeptThroughIntervention: number | undefined = undefined;
  public bonusMcBlocked: boolean = false;
  public floaters: number = 0;
  public playedProjectCards: Array<IProjectCard> = [];
  public temperatureRaises: number = 0;
  /** The space holding the bot's Neural Instance tile. Undefined until it places one. */
  public neuralInstanceSpace: Space | undefined = undefined;
  /** Spaces holding one of the bot's player markers and no tile yet. */
  public markerSpaceIds: Array<SpaceId> = [];
  public corpSpecificState: Map<string, number> = new Map();
  /** The last generation whose first turn the bot has started. 0 before its first. */
  public firstTurnCheckedGeneration: number = 0;
  /** True while the corp's before-action-phase box waits for the player's preludes (generation 1). */
  public beforeActionPhasePending: boolean = false;

  /** MarsBot's corporation (rulebook B). Undefined until `setCorpAndSetup`. */
  public corp: MarsBotCorp | undefined = undefined;
  /**
   * The corporation MarsBot will play, known to the player from the start of the initial draft.
   *
   * It only sets the draft priority: its effects start when it becomes `corp`. Undefined without an initial
   * draft, and once `corp` is set.
   */
  public revealedCorp: MarsBotCorp | undefined = undefined;
  /** The cubes on the bot's tracks, the corp's and those of Colonies, by `MarsBotCorpTrackCubes.key`. */
  public trackCubePositions: Map<string, MarsBotTrackCube> = new Map();
  /** Keys of the cubes the bot's tracks have reached, which stay reached when a track regresses. */
  public triggeredCubePositions: Set<string> = new Set();
  /** Keys of the cubes that cost M€ and build a colony, with the modular Pioneer or Constructor in the game (rulebook C, p.14). */
  public colonyCubePositions: Set<string> = new Set();
  /**
   * Key of the cube that unlocks the 2nd Trade Fleet (Colonies, rulebook C, p.4). Undefined without Colonies.
   *
   * Saved with the game, because a save can have the cube on the Event track.
   */
  public tradeFleetCubeKey: string | undefined = undefined;

  constructor(
    public readonly game: IGame,
    boardData: ReadonlyArray<TrackDefinition>,
    /** True when a save is loaded: `restoreState` fills the bonus deck, so it starts empty. */
    restoring: boolean = false,
  ) {
    this.player = definedOrThrow(game.marsBotPlayer);
    this.humanPlayer = game.players[0];
    this.marsBotBoard = new MarsBotBoard(boardData);
    this.bonusDeck = restoring ? new MarsBotBonusDeck([], [], game.rng) : MarsBotBonusDeck.create(game.rng, {
      venus: game.gameOptions.expansions.venus,
      colonies: game.gameOptions.expansions.colonies,
      boardName: game.gameOptions.boardName,
      modularMA: game.gameOptions.modularMA,
    });
    this.actionDeck = new MarsBotActionDeck(this);
    // The 2nd Trade Fleet starts on space 9 of the Energy track (rulebook C, p.4), moved up by the map's shift
    const energyTrack = this.marsBotBoard.tagToTrack[Tag.POWER];
    if (game.gameOptions.expansions.colonies && energyTrack !== undefined) {
      this.tradeFleetCubeKey = MarsBotCorpTrackCubes.key(energyTrack, 9 + marsBotMapRules(game.gameOptions.boardName).tradeFleetCubeShift);
    }
    // Cards that remove, steal or decrease then work on MarsBot's M€ and tracks.
    this.player.setStock(new MarsBotStock(this));
    this.player.setProduction(new MarsBotProduction(this));
  }

  public get difficulty(): DifficultyLevel {
    return this.game.gameOptions.automaDifficulty;
  }

  public get failedActionMc(): number {
    return this.difficulty === 'easy' ? FAILED_ACTION_MC_EASY : FAILED_ACTION_MC;
  }

  /**
   * Claims a Hard mode milestone on the generation's first turn, then plays the bot's next action deck
   * card, or passes when the deck is empty, and ends its turn.
   */
  public takeTurn(): void {
    if (this.firstTurnCheckedGeneration !== this.game.generation) {
      this.firstTurnCheckedGeneration = this.game.generation;
      this.hardModeFirstTurnMilestone();
    }
    if (this.actionDeck.cards.length === 0) {
      this.game.playerHasPassed(this.player);
      this.game.log('${0} passed', (b) => b.player(this.player));
    } else {
      this.actionDeck.playTopCard();
    }
    this.game.playerIsFinishedTakingActions();
  }

  /**
   * On Hard and Brutal, claims a milestone for 8 M€ when the claimed milestones and the ones the bot
   * meets add up to 3 or more (rulebook A p.11).
   */
  private hardModeFirstTurnMilestone(): void {
    if ((this.difficulty !== 'hard' && this.difficulty !== 'brutal') || this.megacredits < 8) {
      return;
    }
    const claimable = this.milestoneAwardEval.getClaimableMilestones();
    if (this.game.claimedMilestones.length + claimable.length < 3) {
      return;
    }
    const milestone = this.milestoneAwardEval.selectMilestone(claimable);
    if (milestone === undefined) {
      return;
    }
    this.milestoneAwardEval.claim(milestone);
    this.loseMc(8);
    this.game.log('MarsBot loses 8 M€ (Hard mode)');
  }

  /**
   * Places the bot's final greeneries, one for each track whose next space is a greenery.
   *
   * The track moves onto that space and the corp's cube there triggers, unless `automaFinalGreeneryNoCorpEffects`
   * is on (the designers leave it to the players). Nothing chains from that space
   * (BGG 3385156): the game has ended, so a cube's track advances and card draws do nothing, while its
   * M€ and temperature step still count. With no legal space for the tile the track stays, and the bot
   * takes a Failed Action (rulebook A p.8, BGG 3404826).
   */
  public placeFinalGreeneries(): void {
    for (const [trackIndex, track] of this.marsBotBoard.tracks.entries()) {
      if (track.peek() !== 'greenery') {
        continue;
      }
      const name = track.definition.tags[0];
      const space = this.tilePlacer.findGreenerySpace();
      if (space === undefined) {
        this.game.log('MarsBot: no space for a final greenery (${0} track)', (b) => b.string(name));
        this.turnResolver.failedAction();
        continue;
      }
      // A final greenery raises neither the oxygen nor the TR.
      this.game.addGreenery(this.player, space, false);
      this.gainMc(this.tilePlacer.getTotalPlacementMC(space));
      track.advance();
      this.game.log('MarsBot places final greenery (${0} track)', (b) => b.string(name));
      if (!this.game.gameOptions.automaFinalGreeneryNoCorpEffects) {
        MarsBotCorpResolver.onTrackAdvanced(this, trackIndex, track.position, true);
      }
    }
  }

  public getVictoryPoints(): VictoryPointsBreakdown {
    return calculateVictoryPoints(this.player, this);
  }

  /**
   * The generation the game can't go past. The bot wins when it starts (rulebook A, p.10).
   *
   * Amazonis Planitia adds two. A game without a generation limit goes on after it.
   */
  public get maxGeneration(): number {
    const {expansions, boardName} = this.game.gameOptions;
    return getAutomaMaxGeneration(expansions.prelude, boardName);
  }

  /**
   * True once the game reaches its generation limit, which wins it for the bot.
   *
   * The limit is 20, or 18 with Prelude, and two more on Amazonis Planitia. Without one the bot never wins this way.
   */
  public isInstantWin(): boolean {
    if (this.game.gameOptions.automaNoGenerationLimit) {
      return false;
    }
    return this.game.generation >= this.maxGeneration;
  }

  /** Plays the bot's next action deck card, or passes when the deck is empty, and ends its turn. */
  public takeTurn(): void {
    if (this.actionDeck.cards.length === 0) {
      this.game.playerHasPassed(this.player);
      this.game.log('${0} passed', (b) => b.player(this.player));
    } else {
      this.actionDeck.playTopCard();
    }
    this.game.playerIsFinishedTakingActions();
  }

  /**
   * Places the bot's final greeneries, one for each track whose next space is a greenery.
   *
   * The track moves onto that space. With no legal space for the tile it stays, and the bot takes a
   * Failed Action (rulebook A p.8, BGG 3404826).
   */
  public placeFinalGreeneries(): void {
    for (const track of this.marsBotBoard.tracks) {
      if (track.peek() !== 'greenery') {
        continue;
      }
      const name = track.definition.tags[0];
      const space = this.tilePlacer.findGreenerySpace();
      if (space === undefined) {
        this.game.log('MarsBot: no space for a final greenery (${0} track)', (b) => b.string(name));
        this.turnResolver.failedAction();
        continue;
      }
      // A final greenery raises neither the oxygen nor the TR.
      this.game.addGreenery(this.player, space, false);
      this.gainMc(this.tilePlacer.getTotalPlacementMC(space));
      track.advance();
      this.game.log('MarsBot places final greenery (${0} track)', (b) => b.string(name));
    }
  }

  public getVictoryPoints(): VictoryPointsBreakdown {
    return calculateVictoryPoints(this.player, this);
  }

  /** True once the game reaches its generation limit, 20 or 18 with Prelude, which wins it for the bot. */
  public isInstantWin(): boolean {
    return this.game.generation >= getAutomaMaxGeneration(this.game.gameOptions.expansions.prelude);
  }

  public get destroyedBonusCards(): number {
    return this.actionDeck.destroyedBonusCards;
  }

  public get actionDeckBonusCard(): BonusCardName | undefined {
    return this.corp?.actionDeckBonusCard;
  }

  /** Septem Tribus uses Gray Eminence (B29) instead of Party Politics (B21), rulebook C, p.6. */
  public get replacesPartyPolitics(): boolean {
    return this.corp?.name === CardName.SEPTUM_TRIBUS;
  }

  public gainMc(amount: number): void {
    if (amount <= 0) {
      return;
    }
    this.megacredits += amount;
    // M€ that Government Intervention takes back doesn't count for the corp
    if (this.mcKeptThroughIntervention === undefined) {
      this.corp?.onMcGained?.(this, amount);
    }
  }

  public loseMc(amount: number): number {
    const lost = Math.min(amount, this.megacredits);
    this.megacredits -= lost;
    return lost;
  }

  public raiseTR(steps: number): void {
    if (steps > 0) {
      this.player.increaseTerraformRating(steps);
    } else if (steps < 0) {
      this.player.decreaseTerraformRating(-steps);
    }
  }

  /** The floaters the bot can spend, in its floater pool or in Titan storage. */
  public get storedFloaters(): number {
    return this.usesTitanStorageForFloaters() ? this.shippingBoard.get(ColonyName.TITAN) : this.floaters;
  }

  public addFloaters(count: number): void {
    if (this.usesTitanStorageForFloaters()) {
      this.shippingBoard.add(ColonyName.TITAN, count);
    } else {
      this.floaters += count;
    }
  }

  public spendFloaters(count: number): void {
    if (count > this.storedFloaters) {
      throw new Error(`MarsBot spends ${count} floaters but has ${this.storedFloaters}`);
    }
    if (this.usesTitanStorageForFloaters()) {
      this.shippingBoard.storage.set(ColonyName.TITAN, this.storedFloaters - count);
    } else {
      this.floaters -= count;
    }
  }

  /** True when the bot keeps its floaters in the Titan storage area: Colonies without Venus Next (rulebook C, p.4-5). */
  private usesTitanStorageForFloaters(): boolean {
    const expansions = this.game.gameOptions.expansions;
    return expansions.colonies && !expansions.venus;
  }

  public advanceTrack(trackIndex: number): void {
    this.turnResolver.advanceTrack(trackIndex);
  }

  public maybeAdvanceTrack(trackIndex: number): void {
    if (!this.marsBotBoard.tracks[trackIndex].canAdvance()) {
      this.game.log('MarsBot: track ${0} at max, no effect', (b) => b.number(trackIndex + 1));
      return;
    }
    this.advanceTrack(trackIndex);
  }

  public advanceTrackOfTag(tag: Tag): boolean {
    return this.turnResolver.advanceTrackOfTag(tag);
  }

  public onTagAdvance(tag: Tag): void {
    this.turnResolver.notifyTagAdvance(tag);
  }

  public resolveProjectCard(card: IProjectCard): void {
    this.playProjectCard(card, false);
  }

  public maybeDrawAndResolveProjectCard(): void {
    this.maybeDrawAndPlayProjectCard(false);
  }

  public maybeDrawAndResolveProjectCardFirstTagOnly(): void {
    this.maybeDrawAndPlayProjectCard(true);
  }

  private maybeDrawAndPlayProjectCard(firstTagOnly: boolean): void {
    if (this.game.isDoneWithFinalProduction()) {
      return;
    }
    const card = this.game.projectDeck.draw(this.game);
    if (card === undefined) {
      return;
    }
    this.playProjectCard(card, firstTagOnly);
  }

  /**
   * Puts `card` on the bot's played pile and resolves it, only its first tag with `firstTagOnly`.
   *
   * A resolved project card goes to the played pile (rulebook A, p.5), not the project discard pile,
   * so it can't be drawn again.
   */
  private playProjectCard(card: IProjectCard, firstTagOnly: boolean): void {
    this.playedProjectCards.push(card);
    this.turnResolver.resolveProjectCard(card, firstTagOnly);
  }

  public removePlayedProjectCard(card: IProjectCard): void {
    inplaceRemove(this.playedProjectCards, card);
  }

  public placeOcean(): void {
    this.turnResolver.placeOcean();
  }

  public placeCity(): void {
    this.turnResolver.placeCity();
  }

  public placeGreenery(): void {
    this.turnResolver.placeGreenery();
  }

  public placeNeuralInstance(space: Space): void {
    this.game.simpleAddTile(this.player, space, {tileType: TileType.NEURAL_INSTANCE});
    this.gainMc(this.tilePlacer.getTotalPlacementMC(space));
    this.game.automaHooks?.handleTilePlaced(this.player, TileType.NEURAL_INSTANCE, space);
    this.neuralInstanceSpace = space;
  }

  public placeMarker(space: Space): void {
    space.player = this.player;
    this.markerSpaceIds.push(space.id);
    LogHelper.logBoardTileAction(this.player, space, 'player marker');
  }

  public removeMarker(space: Space): boolean {
    return inplaceRemove(this.markerSpaceIds, space.id);
  }

  public maybeDrawAndResolveBonusCard(): void {
    if (this.game.isDoneWithFinalProduction()) {
      return;
    }
    const card = this.bonusDeck.draw(this.game);
    if (card === undefined) {
      return;
    }
    this.actionDeck.playCard(card);
  }

  public resolveBonusCard(bonusCardName: BonusCardName): void {
    const card = MarsBotBonusCards.create(bonusCardName);
    this.game.log('MarsBot resolves bonus card: ${0}', (b) => b.bonusCardName(card.name));
    card.resolve(this);
  }

  public addBonusCardToBonusDeck(bonusCardName: BonusCardName): void {
    this.actionDeck.addBonusCardToBonusDeck(bonusCardName);
  }

  public addBonusCardToBottomOfBonusDeck(bonusCardName: BonusCardName): void {
    this.actionDeck.addBonusCardToBottomOfBonusDeck(bonusCardName);
  }

  public addProjectCardsToBonusDeck(tag: Tag, count: number): void {
    this.actionDeck.addProjectCardsToBonusDeck(tag, count);
  }

  public maybeMoveBonusCardToActionDeck(): void {
    this.actionDeck.maybeMoveBonusCardToActionDeck();
  }

  public returnSetupBonusCardToBonusDeck(): void {
    this.actionDeck.returnSetupBonusCardToBonusDeck();
  }

  public drawProjectCardsToActionDeck(count: number): void {
    this.actionDeck.drawProjectCards(count);
  }

  public addBonusCardToActionDeck(bonusCardName: BonusCardName): void {
    if (this.actionDeck.addBonusCard(bonusCardName)) {
      const corp = this.corp;
      if (corp !== undefined) {
        this.game.log('MarsBot (${0}): ${1} added to action deck', (b) => b.cardName(corp.name).bonusCardName(bonusCardName));
        return;
      }
      this.game.log('MarsBot: ${0} added to action deck', (b) => b.bonusCardName(bonusCardName));
    }
  }

  public removeBonusCard(bonusCardName: BonusCardName): void {
    this.actionDeck.removeBonusCard(bonusCardName);
  }

  public maybeDiscardProjectCardWithFewestTags(): void {
    this.actionDeck.maybeDiscardProjectCardWithFewestTags();
  }

  /** Checks whether MarsBot can claim `milestone`. */
  public canClaimMilestone(milestone: IMilestone): boolean {
    return this.milestoneAwardEval.canClaimMilestone(milestone);
  }

  public maybeClaimMilestone(): boolean {
    return this.milestoneAwardEval.maybeClaimMilestone();
  }

  public maybeFundAward(): boolean {
    return this.milestoneAwardEval.maybeFundAward();
  }

  public awardValue(award: IAward): number {
    const score = award.marsBotScore?.(this) ?? award.getScore(this.player);
    const handicap = this.difficulty === 'easy' ? -5 : 0;
    return score + handicap + (this.corp?.awardScoreBonus?.(this) ?? 0);
  }

  /** Raises the temperature `steps` times. Pristar's cube cancels only the first, as the steps resolve one at a time (BGG 3431297, 3432237). */
  public raiseTemperature(steps: 1 | 2): void {
    if (this.game.getTemperature() >= this.game.max.temperature) {
      return;
    }
    const taken = this.interceptsParameterRaise(GlobalParameter.TEMPERATURE) ? steps - 1 : steps;
    if (taken === 0) {
      return;
    }
    const before = this.game.getTemperature();
    this.game.increaseTemperature(this.player, taken as 1 | 2);
    const raised = (this.game.getTemperature() - before) / 2;
    this.temperatureRaises += raised;
    this.game.log('MarsBot raises temperature ${0} step(s)', (b) => b.number(raised));
  }

  public interceptsParameterRaise(parameter: GlobalParameter): boolean {
    return this.corp?.interceptGlobalParameterRaise?.(this, parameter) ?? false;
  }

  public corpVictoryPoints(): number {
    return this.corp?.vpBonus?.(this) ?? 0;
  }

  public notifyTagResolved(tag: Tag): void {
    this.corp?.onTagResolved?.(this, tag);
  }

  public notifyProjectCardResolved(card: IProjectCard): void {
    this.corp?.onProjectCardResolved?.(this, card);
  }

  public triggerTrackCube(trackIndex: number, position: number): boolean {
    return MarsBotCorpResolver.onTrackAdvanced(this, trackIndex, position);
  }

  public notifyTrackSpaceResolved(trackIndex: number, position: number): void {
    this.corp?.afterTrackSpaceResolved?.(this, trackIndex, position);
  }

  public notifyFailedAction(): void {
    this.corp?.onFailedAction?.(this);
  }

  public advanceFurthestParameter(bonusCardName: BonusCardName, allowCorpIntercept: boolean = true): boolean {
    const game = this.game;
    const intercepts = (parameter: GlobalParameter) => allowCorpIntercept && this.interceptsParameterRaise(parameter);
    const parameters: Array<{message: string, remaining: number, raise: () => boolean}> = [
      {message: 'MarsBot (${0}): raises the oxygen, furthest from completion', remaining: game.max.oxygen - game.getOxygenLevel(), raise: () => {
        if (game.getOxygenLevel() >= game.max.oxygen) {
          return false;
        }
        if (!intercepts(GlobalParameter.OXYGEN)) {
          game.increaseOxygenLevel(this.player, 1);
        }
        return true;
      }},
      {message: 'MarsBot (${0}): places an ocean, furthest from completion', remaining: game.max.oceans - game.board.getOceanSpaces().length, raise: () => {
        const space = game.canAddOcean() ? this.tilePlacer.findOceanSpace() : undefined;
        if (space === undefined) {
          return false;
        }
        if (!intercepts(GlobalParameter.OCEANS)) {
          game.addOcean(this.player, space);
          this.gainMc(this.tilePlacer.getTotalPlacementMC(space));
        }
        return true;
      }},
      {message: 'MarsBot (${0}): raises the temperature, furthest from completion', remaining: (game.max.temperature - game.getTemperature()) / 2, raise: () => {
        if (game.getTemperature() >= game.max.temperature) {
          return false;
        }
        if (!intercepts(GlobalParameter.TEMPERATURE)) {
          game.increaseTemperature(this.player, 1);
        }
        return true;
      }},
    ];
    // Most steps remaining first. The sort is stable, so a tie keeps the order above.
    parameters.sort((first, second) => second.remaining - first.remaining);
    for (const parameter of parameters) {
      if (parameter.raise()) {
        game.log(parameter.message, (b) => b.bonusCardName(bonusCardName));
        return true;
      }
    }
    return false;
  }

  public maybePlaceGreenery(filter?: (space: Space) => boolean): boolean {
    const space = this.tilePlacer.findGreenerySpace(filter);
    if (space === undefined) {
      return false;
    }
    const raiseOxygen = this.game.getOxygenLevel() >= this.game.max.oxygen || !this.interceptsParameterRaise(GlobalParameter.OXYGEN);
    this.game.addGreenery(this.player, space, raiseOxygen);
    this.gainMc(this.tilePlacer.getTotalPlacementMC(space));
    return true;
  }

  public withoutTRGain(action: () => void): void {
    const trBefore = this.player.terraformRating;
    action();
    const trGained = this.player.terraformRating - trBefore;
    if (trGained > 0) {
      this.player.decreaseTerraformRating(trGained);
      this.game.log('MarsBot (${0}): returns ${1} TR', (b) => b.bonusCardName(BonusCardName.GOVERNMENT_INTERVENTION).number(trGained));
    }
  }

  public withoutTRorMcGain(action: () => void): void {
    this.withoutMcGain(() => this.withoutTRGain(action));
  }

  public withoutMcGain(action: () => void): void {
    const mcBefore = this.megacredits;
    this.mcKeptThroughIntervention = 0;
    action();
    const kept = this.mcKeptThroughIntervention ?? 0;
    this.mcKeptThroughIntervention = undefined;
    const returned = this.megacredits - (mcBefore + kept);
    if (returned > 0) {
      this.megacredits = mcBefore + kept;
      this.game.log('MarsBot (${0}): returns ${1}:r:mc:', (b) => b.bonusCardName(BonusCardName.GOVERNMENT_INTERVENTION).number(returned));
    }
  }

  public breakTie<T>(options: ReadonlyArray<T>): T {
    if (!this.game.projectDeck.canDraw(1)) {
      return options[this.game.rng.nextInt(options.length)];
    }
    const cost = this.game.discardForCost(1);
    return options[(cost - 1 + options.length) % options.length];
  }

  public maybePlaceRandomColony(): boolean {
    const colony = this.colonyPlacer.selectColony();
    if (colony === undefined) {
      return false;
    }
    this.colonyPlacer.place(colony);
    return true;
  }

  public canPlaceColony(): boolean {
    return this.player.colonies.getPlayableColonies().length > 0;
  }

  public notifyColonyPlaced(): void {
    this.corp?.onColonyPlaced?.(this);
  }

  public maybeTrade(bonusCardName: BonusCardName): void {
    this.trader.maybeTrade(bonusCardName);
  }

  /** Sets MarsBot's corporation and runs its setup. */
  public setCorpAndSetup(corp: MarsBotCorp): void {
    this.corp = corp;
    if (this.revealedCorp === undefined) {
      this.logCorp(corp);
    }
    MarsBotCorpResolver.setupCorp(corp, this);
    this.revealedCorp = undefined;
  }

  /** Shows the player the corporation MarsBot will play, without setting it up. */
  public revealCorp(corp: MarsBotCorp): void {
    this.revealedCorp = corp;
    this.logCorp(corp);
  }

  private logCorp(corp: MarsBotCorp): void {
    this.game.log('MarsBot selects corporation: ${0}', (b) => b.cardName(corp.name));
  }

  public getCorpState(key: string): number {
    return this.corpSpecificState.get(key) ?? 0;
  }

  public setCorpState(key: string, value: number): void {
    this.corpSpecificState.set(key, value);
  }

  public toModel(): MarsBotModel {
    const model: MarsBotModel = {
      name: this.player.name,
      color: this.player.color,
      difficulty: this.difficulty,
      tracks: this.marsBotBoard.tracks.map((track) => ({
        tags: track.definition.tags,
        productions: track.definition.productions,
        position: track.position,
        layout: track.definition.layout,
      })),
      terraformRating: this.player.terraformRating,
      megacredits: this.megacredits,
      actionDeckSize: this.actionDeck.cards.length,
      bonusDeckSize: this.bonusDeck.drawPile.length,
      vpBreakdown: this.getVictoryPoints(),
      instantWin: this.isInstantWin(),
      mcPerVP: MarsBotScoring.currentMcPerVP(this.game),
      globalParameterSteps: this.player.globalParameterSteps,
      vpByGeneration: this.player.victoryPointsByGeneration,
    };
    this.addCorpToModel(model);
    this.addColoniesToModel(model);
    this.addTrackCubesToModel(model);
    return model;
  }

  private addCorpToModel(model: MarsBotModel): void {
    const corp = this.corp ?? this.revealedCorp;
    if (corp !== undefined) {
      model.corpName = corp.name;
      model.corpDescription = corp.description;
    }
  }

  /** Adds the cubes the tracks show to `model`: the corp's cubes, and the colony and Trade Fleet cubes that haven't fired. */
  private addTrackCubesToModel(model: MarsBotModel): void {
    const corpKeys = new Set(this.corp === undefined ? [] :
      MarsBotCorpTrackCubes.onBoard(this.corp, this.marsBotBoard).map((cube) => MarsBotCorpTrackCubes.key(cube.trackIndex, cube.position)));
    const cubes: Array<MarsBotTrackCube> = [];
    for (const [key, cube] of this.trackCubePositions) {
      // A corp's cube stays on its space after it fires
      if (corpKeys.has(key)) {
        cubes.push(cube);
      }
      if (this.colonyCubePositions.has(key) && !this.triggeredCubePositions.has(key)) {
        cubes.push({trackIndex: cube.trackIndex, position: cube.position, cubeType: 'black'});
      }
      if (key === this.tradeFleetCubeKey && this.player.colonies.getFleetSize() <= 1) {
        cubes.push({trackIndex: cube.trackIndex, position: cube.position, cubeType: 'white'});
      }
    }
    if (cubes.length > 0) {
      model.trackCubes = cubes;
    }
  }

  private addColoniesToModel(model: MarsBotModel): void {
    if (this.game.gameOptions.expansions.colonies && this.shippingBoard.storage.size > 0) {
      model.shippingBoard = this.shippingBoard.serialize();
    }
  }

  public serialize(): SerializedAutomaState {
    const state: SerializedAutomaState = {
      trackPositions: this.marsBotBoard.tracks.map((track) => track.position),
      trackRegressedPositions: this.marsBotBoard.tracks.map((track) => Array.from(track.regressedPositions)),
      megacredits: this.megacredits,
      difficulty: this.difficulty,
      ...this.actionDeck.serialize(),
      bonusDeck: this.bonusDeck.serialize(),
      playedProjectCardNames: this.playedProjectCards.map(toName),
      marsBotPlayerId: this.player.id,
      terraformRating: this.player.terraformRating,
      globalParameterSteps: {...this.player.globalParameterSteps},
      beforeActionPhasePending: this.beforeActionPhasePending,
      firstTurnCheckedGeneration: this.firstTurnCheckedGeneration,
    };
    if (this.corp !== undefined) {
      state.corpId = this.corp.name;
    }
    if (this.revealedCorp !== undefined) {
      state.revealedCorpId = this.revealedCorp.name;
    }
    if (this.trackCubePositions.size > 0) {
      state.trackCubePositions = Array.from(this.trackCubePositions.values());
    }
    if (this.triggeredCubePositions.size > 0) {
      state.triggeredCubePositions = Array.from(this.triggeredCubePositions);
    }
    if (this.colonyCubePositions.size > 0) {
      state.colonyCubePositions = Array.from(this.colonyCubePositions);
    }
    if (this.tradeFleetCubeKey !== undefined) {
      state.tradeFleetCubeKey = this.tradeFleetCubeKey;
    }
    if (this.corpSpecificState.size > 0) {
      state.corpSpecificState = Object.fromEntries(this.corpSpecificState);
    }
    if (this.player.draftHand.length > 0) {
      state.draftHand = this.player.draftHand.map(toName);
    }
    if (this.player.draftedCards.length > 0) {
      state.draftedCards = this.player.draftedCards.map(toName);
    }
    if (this.floaters > 0) {
      state.floaters = this.floaters;
    }
    if (this.player.colonies.getFleetSize() > 1) {
      state.hasSecondTradeFleet = true;
    }
    if (this.markerSpaceIds.length > 0) {
      state.markerSpaceIds = [...this.markerSpaceIds];
    }
    if (this.neuralInstanceSpace !== undefined) {
      state.neuralInstanceSpaceId = this.neuralInstanceSpace.id;
    }
    if (this.shippingBoard.storage.size > 0) {
      state.shippingBoard = this.shippingBoard.serialize();
    }
    if (this.temperatureRaises > 0) {
      state.temperatureRaises = this.temperatureRaises;
    }
    if (this.player.victoryPointsByGeneration.length > 0) {
      state.vpByGeneration = [...this.player.victoryPointsByGeneration];
    }
    return state;
  }

  /** Restores the bot, and what its player holds: a load recreates that player instead of deserializing it. */
  public restoreState(state: SerializedAutomaState): void {
    this.marsBotBoard.tracks.forEach((track, index) => {
      track.position = state.trackPositions[index] ?? 0;
      track.regressedPositions = new Set(state.trackRegressedPositions[index]);
    });
    this.megacredits = state.megacredits ?? state.mcSupply ?? 0;
    // An action deck card that no longer exists is left out, so the game still loads
    const actionDeckCardNames = (state.actionDeckCardNames ?? []).map(MarsBot.deckEntryFromSave)
      .filter((name) => MarsBotBonusCards.isName(name) || newProjectCard(name) !== undefined);
    this.actionDeck = MarsBotActionDeck.deserialize({...state, actionDeckCardNames}, this);
    // Older saves hold the piles under their own keys
    this.bonusDeck = MarsBotBonusDeck.deserialize({
      drawPile: (state.bonusDeck?.drawPile ?? state.bonusDeckDrawPile ?? []).map(MarsBot.deckEntryFromSave),
      discardPile: (state.bonusDeck?.discardPile ?? state.bonusDeckDiscardPile ?? []).map(MarsBot.deckEntryFromSave),
    }, this.game.rng);
    // The corp decides which bonus cards return to the action deck, so it comes before the bonus deck's piles
    this.corp = state.corpId === undefined ? undefined : MarsBotCorps.get(state.corpId);
    // Older saves put cards that return to the action deck in the bonus deck's piles once they resolved
    this.bonusDeck.drawPile = this.bonusDeck.drawPile.filter((card) => !this.actionDeck.returnsToActionDeck(card));
    this.bonusDeck.discardPile = this.bonusDeck.discardPile.filter((card) => !this.actionDeck.returnsToActionDeck(card));
    this.playedProjectCards = cardsFromJSON(state.playedProjectCardNames ?? []);
    this.removePlayedCardsFromProjectDeck();
    if (state.terraformRating !== undefined) {
      this.player.setTerraformRating(state.terraformRating);
    }
    Object.assign(this.player.globalParameterSteps, state.globalParameterSteps);
    this.beforeActionPhasePending = state.beforeActionPhasePending ?? false;
    this.revealedCorp = state.revealedCorpId === undefined ? undefined : MarsBotCorps.get(state.revealedCorpId);
    // What the corp's setup put on the bot's player, which the setup doesn't run again to restore
    if (this.corp?.name === CardName.LAKEFRONT_RESORTS) {
      this.player.oceanBonus = LAKEFRONT_OCEAN_BONUS;
    }
    this.trackCubePositions = new Map((state.trackCubePositions ?? []).map((cube) => [MarsBotCorpTrackCubes.key(cube.trackIndex, cube.position), cube]));
    this.triggeredCubePositions = new Set(state.triggeredCubePositions);
    this.colonyCubePositions = new Set(state.colonyCubePositions);
    if (state.tradeFleetCubeKey !== undefined) {
      this.tradeFleetCubeKey = state.tradeFleetCubeKey;
    } else {
      this.keepLegacyTradeFleetCube(state.hasSecondTradeFleet === true);
    }
    this.corpSpecificState = new Map(Object.entries(state.corpSpecificState ?? {}));
    // Older saves kept Ecoline's plant under its own key, where the player couldn't reach it
    const plantOnCard = this.corpSpecificState.get('plantOnCard');
    if (plantOnCard !== undefined) {
      this.corpSpecificState.delete('plantOnCard');
      this.corpSpecificState.set('plantResources', plantOnCard);
    }
    // Older saves lack it: assume the check for the current generation already ran
    this.firstTurnCheckedGeneration = state.firstTurnCheckedGeneration ?? this.game.generation;
    this.floaters = state.floaters ?? state.floaterCount ?? 0;
    this.player.draftHand = cardsFromJSON(state.draftHand ?? []);
    this.player.draftedCards = cardsFromJSON(state.draftedCards ?? []);
    this.player.colonies.setFleetSize(state.hasSecondTradeFleet === true ? 2 : 1);
    this.markerSpaceIds = [...state.markerSpaceIds ?? []];
    this.neuralInstanceSpace = this.game.board.spaces.find((space) => space.id === state.neuralInstanceSpaceId);
    this.shippingBoard.restoreState(state.shippingBoard ?? {});
    this.temperatureRaises = state.temperatureRaises ?? 0;
    this.player.victoryPointsByGeneration = [...state.vpByGeneration ?? []];
  }

  /** Reads a saved action deck or bonus deck entry, which holds a bonus card in any form a save has held it, or a project card. */
  private static deckEntryFromSave(entry: string): BonusCardName | CardName {
    return bonusCardNameFromSave(entry) ?? entry as CardName;
  }

  /**
   * Takes the bot's played cards out of the project deck.
   *
   * Older saves left every resolved card in the project discard pile, where it could be reshuffled and drawn
   * again. A reshuffle may already have moved some into the draw pile.
   */
  private removePlayedCardsFromProjectDeck(): void {
    const played = new Set(this.playedProjectCards.map(toName));
    for (const pile of [this.game.projectDeck.discardPile, this.game.projectDeck.drawPile]) {
      pile.splice(0, pile.length, ...pile.filter((card) => !played.has(card.name)));
    }
  }

  /**
   * Keeps the 2nd Trade Fleet cube on the Event track for a save that doesn't record where it is.
   *
   * Those saves have it on space 9 of the Event track, so the game keeps using that cube to unlock
   * the 2nd Trade Fleet. Energy 9 can't settle it when the corporation is Helion, whose own white
   * cube sits there, so the Event track decides then.
   */
  private keepLegacyTradeFleetCube(hasSecondTradeFleet: boolean): void {
    const eventTrack = this.marsBotBoard.tagToTrack[Tag.EVENT];
    if (hasSecondTradeFleet || this.tradeFleetCubeKey === undefined || eventTrack === undefined) {
      return;
    }
    const legacyKey = MarsBotCorpTrackCubes.key(eventTrack, 9);
    const energyCube = this.trackCubePositions.has(this.tradeFleetCubeKey) && this.corp?.name !== CardName.HELION;
    if (!energyCube && this.trackCubePositions.get(legacyKey)?.cubeType === 'white') {
      this.tradeFleetCubeKey = legacyKey;
    }
  }
}
