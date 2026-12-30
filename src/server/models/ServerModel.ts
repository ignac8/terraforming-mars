import {CardModel} from '../../common/models/CardModel';
import {Color} from '../../common/Color';
import {IGame, ResearchSnapshot} from '../IGame';
import {SimpleGameModel, SimplePlayerModel} from '../../common/models/SimpleGameModel';
import {GameOptionsModel} from '../../common/models/GameOptionsModel';
import {Board} from '../boards/Board';
import {Space} from '../boards/Space';
import {IPlayer} from '../IPlayer';
import {PlayerInput} from '../PlayerInput';
import {PlayerInputModel} from '../../common/models/PlayerInputModel';
import {PlayerViewModel, PrivatePlayerFields, Protection, PublicPlayerModel} from '../../common/models/PlayerModel';
import {SpaceHighlight, SpaceModel} from '../../common/models/SpaceModel';
import {TileType} from '../../common/TileType';
import {Phase} from '../../common/Phase';
import {Resource} from '../../common/Resource';
import {ClaimedMilestoneModel, MilestoneScore} from '../../common/models/ClaimedMilestoneModel';
import {FundedAwardModel, AwardScore} from '../../common/models/FundedAwardModel';
import {getTurmoilModel} from '../models/TurmoilModel';
import {SpectatorModel} from '../../common/models/SpectatorModel';
import {JudgeModel} from '../../common/models/JudgeModel';
import {GameModel, OtherDeckSizesModel} from '../../common/models/GameModel';
import {createPathfindersModel} from './PathfindersModel';
import {MoonModel} from '../../common/models/MoonModel';
import {CardName} from '../../common/cards/CardName';
import {AwardScorer} from '../awards/AwardScorer';
import {MilestoneName} from '../../common/ma/MilestoneName';
import {AwardName} from '../../common/ma/AwardName';
import {PlayerId, SpaceId} from '../../common/Types';
import {cardsToModel, coloniesToModel} from './ModelUtils';
import {toName} from '../../common/utils/utils';
import {MAX_AWARDS, MAX_MILESTONES} from '../../common/constants';
import {HARDEST_BOT_LEVEL} from '@/common/bot/BotLevel';
import {escapeVelocityPenalty} from '../game/calculateVictoryPoints';
import {providerId} from '@/server/server/auth/AuthUser';

/**
 * Whose view a game model is being built for. A player sees their own live research values; the
 * judge sees everyone's live; a spectator (undefined) sees everyone's frozen to the snapshot.
 */
type Viewer = IPlayer | 'judge' | undefined;

type FrozenSnapshot = {cards: number, megacredits: number};
/** Maps a live milestone/award score to what it was at the pre-research snapshot's hand size / M€. */
type FrozenScore = (live: number, player: IPlayer, frozen: FrozenSnapshot) => number;

// During the tournament research reveal window, opponents' hand size and M€ are frozen to a
// pre-purchase snapshot (see getPlayer / researchSnapshot). A milestone or award whose score reads
// one of those hidden values would otherwise leak a player's post-purchase figure to opponents
// before the reveal, so the ones that do are listed here with the adjustment that restores the
// frozen score. Keep these in sync with the matching getScore methods.
const frozenHandScore: FrozenScore = (live, player, frozen) => live - player.cardsInHand.length + frozen.cards;
const frozenMegacreditScore: FrozenScore = (live, player, frozen) => live - player.megaCredits + frozen.megacredits;

const RESEARCH_SENSITIVE_MILESTONES: Partial<Record<MilestoneName, FrozenScore>> = {
  Planner: frozenHandScore, // cards in hand
  Minimalist: frozenHandScore, // cards in hand
  Capitalist: frozenMegacreditScore, // M€
  Briber: frozenMegacreditScore, // spendableMegacredits(), dominated by M€; never on an official board
};

const RESEARCH_SENSITIVE_AWARDS: Partial<Record<AwardName, FrozenScore>> = {
  Visionary: frozenHandScore, // cards in hand
  // Collector counts distinct resource types held, so only whether any M€ is held can leak.
  Collector: (live, player, frozen) => live - (player.megaCredits > 0 ? 1 : 0) + (frozen.megacredits > 0 ? 1 : 0),
};

/** The research snapshot to score against: none for the judge, who sees live values. */
function researchSnapshotFor(game: IGame, viewer: Viewer): ResearchSnapshot | undefined {
  return viewer === 'judge' ? undefined : game.researchSnapshot;
}

/** The viewer's own seat, whose scores stay live. Undefined for the judge and for spectators. */
function viewerSeatId(viewer: Viewer): PlayerId | undefined {
  return viewer !== undefined && viewer !== 'judge' ? viewer.id : undefined;
}

/* Who a player model is for: the player themselves, another player in the game, or a spectator. */
type SeatViewer = 'self' | 'opponent' | 'spectator';

export class Server {
  /**
   * Returns the light view of a game: who sits at it, and how to reach it.
   *
   * While an incognito game runs, the players come out alphabetical, with the neutral color. Ids are kept.
   * Pass `real` for the organizer's routes, which need the true seat order and colors.
   */
  public static getSimpleGameModel(game: IGame, options?: {real?: boolean}): SimpleGameModel {
    const hidden = game.gameOptions.incognito && game.phase !== Phase.END && options?.real !== true;
    const players = game.playersInGenerationOrder.map((player): SimplePlayerModel => ({
      color: hidden ? 'neutral' as const : player.color,
      name: player.name,
      ...(player.isBot ? {isBot: true} : {id: player.id}),
    }));
    if (hidden) {
      // Equal names, which only people can have here, fall back to the random ids. Otherwise seat order would decide.
      players.sort((a, b) => a.name.localeCompare(b.name) || (a.id ?? '').localeCompare(b.id ?? ''));
    }
    return {
      activePlayer: hidden ? 'neutral' : game.activePlayer.color,
      id: game.id,
      name: game.name,
      phase: game.phase,
      players,
      spectatorId: game.spectatorId,
      // Like a player link, the judge link belongs to whoever opens it first.
      judgeId: game.judgeId,
      gameOptions: this.getGameOptionsAsModel(game),
      mode: game.gameMode,
      lastSoloGeneration: game.lastSoloGeneration(),
      expectedPurgeTimeMs: game.expectedPurgeTimeMs(),
    };
  }

  private static getOtherDeckSizes(game: IGame): OtherDeckSizesModel {
    const options = game.gameOptions;
    const sizes = (deck: {drawPile: ReadonlyArray<unknown>, discardPile: ReadonlyArray<unknown>}) => ({
      drawPile: deck.drawPile.length,
      discardPile: deck.discardPile.length,
    });
    const dealer = game.turmoil?.globalEventDealer;
    return {
      corporations: sizes(game.corporationDeck),
      preludes: options.expansions.prelude ? sizes(game.preludeDeck) : undefined,
      ceos: options.expansions.ceo ? sizes(game.ceoDeck) : undefined,
      globalEvents: dealer === undefined ? undefined : sizes(dealer.deck),
    };
  }

  public static getGameModel(game: IGame, viewer?: Viewer): GameModel {
    return {
      aresData: game.aresData,
      awards: this.getAwards(game, viewer),
      colonies: coloniesToModel(game, game.colonies, false, true),
      deckSize: game.projectDeck.drawPile.length,
      // Unbought cards are discarded as each player chooses, so the size waits like the purchases do.
      discardPileSize: game.researchSnapshot?.discardPileSize ?? game.projectDeck.discardPile.length,
      otherDeckSizes: this.getOtherDeckSizes(game),
      discardedColonies: game.discardedColonies.map(toName),
      expectedPurgeTimeMs: game.expectedPurgeTimeMs(),
      gameAge: game.gameAge,
      gameOptions: this.getGameOptionsAsModel(game),
      generation: game.getGeneration(),
      globalsPerGeneration: game.gameIsOver() ? game.globalsPerGeneration : [],
      mode: game.gameMode,
      isSoloModeWin: game.isSoloModeWin(),
      isTerraformed: game.marsIsTerraformed(),
      lastSoloGeneration: game.lastSoloGeneration(),
      milestones: this.getMilestones(game, viewer),
      moon: this.getMoonModel(game),
      name: game.name,
      oceans: game.board.getOceanSpaces().length,
      oxygenLevel: game.getOxygenLevel(),
      passedPlayers: game.getPassedPlayers(),
      pathfinders: createPathfindersModel(game),
      phase: game.phase,
      spaces: this.getSpaces(game.board, game.gagarinBase, game.stJosephCathedrals, game.nomadSpace),
      spectatorId: game.spectatorId,
      step: game.lastSaveId,
      temperature: game.getTemperature(),
      tags: game.tags,
      turmoil: getTurmoilModel(game),
      undoCount: game.undoCount,
      rewindCount: game.rewinds.length,
      venusScaleLevel: game.getVenusScaleLevel(),
      frozen: game.frozen,
    };
  }

  /** The players in generation order, then MarsBot's player if there is one. */
  private static getViewModelPlayers(game: IGame): ReadonlyArray<IPlayer> {
    const players = game.playersInGenerationOrder;
    return game.marsBotPlayer === undefined ? players : [...players, game.marsBotPlayer];
  }

  public static getPlayerModel(player: IPlayer): PlayerViewModel {
    const game = player.game;

    const players: Array<PublicPlayerModel> = this.getViewModelPlayers(game).map((p) => this.getPlayer(p, p.color === player.color ? 'self' : 'opponent'));

    const thisPlayerIndex = players.findIndex((p) => p.color === player.color);
    const thisPlayer: PublicPlayerModel = players[thisPlayerIndex];

    const privates = this.getPrivateFields(player);
    const rv: PlayerViewModel = {
      ...privates,
      // A frozen game takes no input. The judge still sees every prompt.
      waitingFor: game.frozen ? undefined : privates.waitingFor,
      game: this.getGameModel(player.game, player),
      id: player.id,
      password: player.password,
      color: player.color,
      requestId: player.requestId,
      thisPlayer: thisPlayer,
      players: players,
      autopass: player.autopass,
    };
    return rv;
  }

  /** The fields of a player's view that only that seat (or a judge) may see. */
  public static getPrivateFields(player: IPlayer): PrivatePlayerFields {
    return {
      cardsInHand: cardsToModel(player, player.cardsInHand, {showCalculatedCost: true}),
      ceoCardsInHand: cardsToModel(player, Array.from(player.ceoCardsInHand)),
      dealtCorporationCards: cardsToModel(player, player.dealtCorporationCards),
      dealtPreludeCards: cardsToModel(player, player.dealtPreludeCards),
      dealtCeoCards: cardsToModel(player, player.dealtCeoCards),
      dealtProjectCards: cardsToModel(player, player.dealtProjectCards),
      draftedCards: cardsToModel(player, player.draftedCards, {showCalculatedCost: true}),
      pickedCorporationCard: player.pickedCorporationCard ? cardsToModel(player, [player.pickedCorporationCard]) : [],
      preludeCardsInHand: cardsToModel(player, player.preludeCardsInHand),
      waitingFor: this.getWaitingFor(player, player.getWaitingFor()),
    };
  }

  public static getJudgeModel(game: IGame): JudgeModel {
    if (game.judgeId === undefined) {
      throw new Error('Game has no judge id');
    }
    const players = game.playersInGenerationOrder;
    return {
      color: 'neutral',
      id: game.judgeId,
      password: game.judgePassword,
      game: this.getGameModel(game, 'judge'),
      // The judge sees every player's VP. Passing 'self' also skips the research-phase snapshot,
      // so the judge sees live values. Player ids stay hidden until the game ends.
      players: players.map((p) => this.getPlayer(p, 'self')),
      thisPlayer: undefined,
      allVictoryPoints: true,
      signature: this.getJudgeSignature(game),
      privates: players.map((p) => ({...this.getPrivateFields(p), color: p.color})),
    };
  }

  /** Changes whenever anything a judge sees changes, including a pending draft or research pick. */
  public static getJudgeSignature(game: IGame): string {
    const requestIds = game.playersInGenerationOrder.map((p) => p.requestId ?? '-');
    return [game.lastSaveId, game.gameAge, game.undoCount, ...requestIds].join(':');
  }

  public static getSpectatorModel(game: IGame): SpectatorModel {
    return {
      color: 'neutral',
      id: game.spectatorId,
      game: this.getGameModel(game),
      players: this.getViewModelPlayers(game).map((p) => this.getPlayer(p, 'spectator')),
      thisPlayer: undefined,
    };
  }

  public static getSelfReplicatingRobotsTargetCards(player: IPlayer): Array<CardModel> {
    return player.getSelfReplicatingRobotsTargetCards().map((targetCard) => {
      const model: CardModel = {
        resources: targetCard.resourceCount,
        name: targetCard.name,
        calculatedCost: player.getCardCost(targetCard),
        isSelfReplicatingRobotsCard: true,
      };
      return model;
    });
  }

  public static getMilestones(game: IGame, viewer?: Viewer): Array<ClaimedMilestoneModel> {
    const allMilestones = game.milestones;
    const claimedMilestones = game.claimedMilestones;
    const milestoneModels: Array<ClaimedMilestoneModel> = [];
    const snapshot = researchSnapshotFor(game, viewer);
    const viewerId = viewerSeatId(viewer);

    for (const milestone of allMilestones) {
      const claimed = claimedMilestones.find(
        (m) => m.milestone.name === milestone.name,
      );
      let scores: Array<MilestoneScore> = [];
      if (claimed === undefined && claimedMilestones.length < MAX_MILESTONES) {
        scores = game.players.map((player) => ({
          color: player.color,
          score: this.researchScore(milestone.getScore(player), RESEARCH_SENSITIVE_MILESTONES[milestone.name], player, snapshot, viewerId),
          // Tournament games leave spotting a claimable milestone to the players.
          claimable: !game.gameOptions.expansions.tournament && milestone.canClaim(player),
        }));
      }

      milestoneModels.push({
        playerName: claimed?.player.name,
        color: claimed?.player.color,
        name: milestone.name,
        scores,
      });
    }

    return milestoneModels;
  }

  public static getAwards(game: IGame, viewer?: Viewer): Array<FundedAwardModel> {
    const fundedAwards = game.fundedAwards;
    const awardModels: Array<FundedAwardModel> = [];
    const snapshot = researchSnapshotFor(game, viewer);
    const viewerId = viewerSeatId(viewer);

    for (const award of game.awards) {
      const funded = fundedAwards.find((a) => a.award.name === award.name);
      const scorer = new AwardScorer(game, award);
      let scores: Array<AwardScore> = [];
      if (fundedAwards.length < MAX_AWARDS || funded !== undefined) {
        scores = game.players.map((player) => ({
          color: player.color,
          score: this.researchScore(scorer.get(player), RESEARCH_SENSITIVE_AWARDS[award.name], player, snapshot, viewerId),
        }));
      }

      awardModels.push({
        playerName: funded?.player.name,
        color: funded?.player.color,
        name: award.name,
        scores: scores,
      });
    }

    return awardModels;
  }

  /**
   * A milestone or award score for one player, with any research-hidden value frozen to the
   * snapshot for players other than the viewer, mirroring how getPlayer hides hand size and M€.
   */
  private static researchScore(
    live: number,
    frozenScore: FrozenScore | undefined,
    player: IPlayer,
    snapshot: ResearchSnapshot | undefined,
    viewerId: PlayerId | undefined,
  ): number {
    if (frozenScore === undefined || snapshot === undefined || player.id === viewerId) {
      return live;
    }
    const frozen = snapshot.players.get(player.id);
    return frozen === undefined ? live : frozenScore(live, player, frozen);
  }

  public static getWaitingFor(
    player: IPlayer,
    waitingFor: PlayerInput | undefined,
  ): PlayerInputModel | undefined {
    if (waitingFor === undefined) {
      return undefined;
    }
    // Only the top-level input's warning and request id reach the client. Those of inputs
    // nested in OrOptions, AndOptions, or SelectInitialCards are not sent.
    const model = waitingFor.toModel(player);
    model.warning = waitingFor.warning;
    return model;
    // showReset: player.game.inputsThisRound > 0 && player.game.resettable === true && player.game.phase === Phase.ACTION,
  }

  /**
   * Builds the public model of `player` as `viewer` sees it.
   *
   * Players see their own VP even if the feature is off. Spectators don't see Discord ids.
   */
  private static getPlayer(player: IPlayer, viewer: SeatViewer): PublicPlayerModel {
    const game = player.game;
    const useHandicap = game.players.some((p) => p.handicap !== 0);
    // Research purchases another player made this phase stay hidden until everyone has chosen.
    const beforeResearch = viewer === 'self' ? undefined : game.researchSnapshot?.players.get(player.id);
    const model: PublicPlayerModel = {
      actionsTakenThisRound: player.actionsTakenThisRound,
      actionsTakenThisGame: player.actionsTakenThisGame,
      actionsThisGeneration: Array.from(player.actionsThisGeneration),
      alliedParty: player.alliedParty,
      availableBlueCardActionCount: player.getPlayableActionCards().length,
      cardCost: player.cardCost,
      cardDiscount: player.colonies.cardDiscount,
      cardsInHandNbr: beforeResearch?.cards ?? player.cardsInHand.length,
      citiesCount: game.board.getCities(player).length,
      coloniesCount: player.getColoniesCount(),
      color: player.color,
      // A Discord id would tell everyone who sits where in a running incognito game.
      discordId: viewer === 'spectator' || (game.gameOptions.incognito && game.phase !== Phase.END) || player.user === undefined ? undefined : providerId(player.user, 'discord'),
      energy: player.energy,
      energyProduction: player.production.energy,
      fleetSize: player.colonies.getFleetSize(),
      handicap: useHandicap ? player.handicap : undefined,
      heat: player.heat,
      heatProduction: player.production.heat,
      // A finished game rewinds on a player's id alone when there are no seat passwords to check, and a solo seat never has one.
      id: game.phase === Phase.END && (viewer === 'self' || game.gameMode !== 'solo') ? player.id : undefined,
      influence: game.turmoil?.getInfluence(player) ?? 0,
      isActive: player.id === game.activePlayer.id,
      lastCardPlayed: player.lastCardPlayed,
      megacredits: beforeResearch?.megacredits ?? player.megaCredits,
      megacreditProduction: player.production.megacredits,
      name: player.name,
      needsToDraft: player.needsToDraft,
      needsToResearch: !game.hasResearched(player),
      noTagsCount: player.tags.numberOfCardsWithNoTags(),
      plants: player.plants,
      plantProduction: player.production.plants,
      protectedResources: Server.getResourceProtections(player),
      protectedProduction: Server.getProductionProtections(player),
      tableau: cardsToModel(player, player.tableau.asArray(), {showResources: true}),
      selfReplicatingRobotsCards: Server.getSelfReplicatingRobotsTargetCards(player),
      steel: player.steel,
      steelProduction: player.production.steel,
      steelValue: player.getSteelValue(),
      tags: player.tags.countAllTags(),
      terraformRating: player.terraformRating,
      timer: player.timer.toModel(),
      titanium: player.titanium,
      titaniumProduction: player.production.titanium,
      titaniumValue: player.getTitaniumValue(),
      tradesThisGeneration: player.colonies.usedTradeFleets,
      underworldData: player.underworldData,
      victoryPointsBreakdown: {
        terraformRating: 0,
        milestones: 0,
        awards: 0,
        greenery: 0,
        city: 0,
        escapeVelocity: 0,
        moonHabitats: 0,
        moonMines: 0,
        moonRoads: 0,
        planetaryTracks: 0,
        victoryPoints: 0,
        total: 0,
        detailsCards: [],
        detailsMilestones: [],
        detailsAwards: [],
        detailsPlanetaryTracks: [],
        negativeVP: 0,
      },
      victoryPointsByGeneration: [],
      globalParameterSteps: {},
    };

    const marsBot = player.isMarsBot ? game.marsBot : undefined;
    // Every viewer gets MarsBot's VP when players get their own.
    if (Server.isVictoryPointsVisible(game, marsBot === undefined ? viewer : 'self')) {
      this.addVictoryPoints(model, player);
    } else {
      // The clock and the action count are public, so the time penalty shows even while the rest of the VP is hidden.
      const penalty = escapeVelocityPenalty(player);
      if (penalty > 0) {
        model.victoryPointsBreakdown.escapeVelocity = -penalty;
      }
    }

    model.deltaProject = player.deltaProjectData;

    if (marsBot !== undefined) {
      model.megacredits = marsBot.megacredits;
      model.marsBot = marsBot.toModel();
    }

    return model;
  }

  /** Returns true when the player's victory points may be sent in this model. */
  private static isVictoryPointsVisible(game: IGame, viewer: SeatViewer): boolean {
    if (game.phase === Phase.END) {
      return true;
    }
    switch (game.gameOptions.showVP) {
    case 'all':
      return true;
    case 'yours':
      return viewer === 'self' || game.gameMode === 'solo';
    case 'none':
      return false;
    }
  }

  /** Fills in the VP of `player`, which a model for anyone else leaves at zero while the game runs. */
  public static addVictoryPoints(model: PublicPlayerModel, player: IPlayer): void {
    const marsBot = player.isMarsBot ? player.game.marsBot : undefined;
    model.victoryPointsBreakdown = (marsBot ?? player).getVictoryPoints();
    model.victoryPointsByGeneration = player.victoryPointsByGeneration;
    model.globalParameterSteps = player.globalParameterSteps;
  }

  private static getResourceProtections(player: IPlayer) {
    const protection: Record<Resource, Protection> = {
      megacredits: 'off',
      steel: 'off',
      titanium: 'off',
      plants: 'off',
      energy: 'off',
      heat: 'off',
    };

    if (player.alloysAreProtected()) {
      protection.steel = 'on';
      protection.titanium = 'on';
    }

    if (player.plantsAreProtected()) {
      protection.plants = 'on';
    } else if (player.tableau.has(CardName.BOTANICAL_EXPERIENCE)) {
      protection.plants = 'half';
    }

    return protection;
  }

  private static getProductionProtections(player: IPlayer) {
    const defaultProteection = player.tableau.has(CardName.PRIVATE_SECURITY) ? 'on' : 'off';
    const protection: Record<Resource, Protection> = {
      megacredits: defaultProteection,
      steel: defaultProteection,
      titanium: defaultProteection,
      plants: defaultProteection,
      energy: defaultProteection,
      heat: defaultProteection,
    };

    if (player.alloysAreProtected()) {
      protection.steel = 'on';
      protection.titanium = 'on';
    }

    return protection;
  }

  // Oceans can't be owned so they shouldn't have a color associated with them
  // Land claim can have a color on a space without a tile
  private static getColor(space: Space): Color | undefined {
    if (
      (space.tile === undefined || space.tile.tileType !== TileType.OCEAN) &&
    space.player !== undefined
    ) {
      return space.player.color;
    }
    if (space.tile?.protectedHazard === true) {
      return 'bronze';
    }
    return undefined;
  }

  private static getSpaces(
    board: Board,
    gagarin: ReadonlyArray<SpaceId> = [],
    cathedrals: ReadonlyArray<SpaceId> = [],
    nomads: SpaceId | undefined = undefined): Array<SpaceModel> {
    const noctisCitySpaceId = board.noctisCitySpaceId;

    return board.spaces.map((space) => {
      let highlight: SpaceHighlight = undefined;
      if (space.volcanic) {
        highlight = 'volcanic';
      } else if (noctisCitySpaceId === space.id) {
        highlight = 'noctis';
      }

      const model: SpaceModel = {
        id: space.id,
        spaceType: space.spaceType,
        bonus: space.bonus,
      };
      const a9 = board.A9[space.id];
      if (a9 !== undefined) {
        model.a9 = a9;
      }
      const tileType = space.tile?.tileType;
      if (tileType !== undefined) {
        model.tileType = tileType;
      }
      if (space.cube !== undefined) {
        model.cube = space.cube;
      }
      const color = this.getColor(space);
      if (color !== undefined) {
        model.color = color;
      }
      if (highlight !== undefined) {
        model.highlight = highlight;
      }
      if (space.tile?.rotated === true) {
        model.rotated = true;
      }
      const gagarinIndex = gagarin.indexOf(space.id);
      if (gagarinIndex > -1) {
        model.gagarin = gagarinIndex;
      }
      if (cathedrals.includes(space.id)) {
        model.cathedral = true;
      }
      if (space.id === nomads) {
        model.nomads = true;
      }
      if (space.undergroundResources !== undefined) {
        model.undergroundResource = space.undergroundResources;
      }
      if (space.excavator !== undefined) {
        model.excavator = space.excavator.color;
      }
      if (space.coOwner !== undefined) {
        model.coOwner = space.coOwner.color;
      }

      return model;
    });
  }

  public static getGameOptionsAsModel(game: IGame): GameOptionsModel {
    const options = game.gameOptions;
    const bots = game.players.filter((player) => player.isBot);
    return {
      altVenusBoard: options.altVenusBoard,
      aresExtremeVariant: options.aresExtremeVariant,
      boardName: options.boardName,
      bots: bots.length || undefined,
      // By name, since the order of seats is not for everybody who sees an incognito game
      botLevels: bots.length === 0 ? undefined : bots
        .map(({name, botLevel}) => ({name, level: botLevel ?? HARDEST_BOT_LEVEL}))
        .sort((a, b) => a.name.localeCompare(b.name)),
      bannedCards: options.bannedCards,
      cardRebalance: options.cardRebalance,
      draftVariant: options.draftVariant,
      escapeVelocity: options.escapeVelocity,
      expansions: options.expansions,
      experiment: options.experiment,
      fastModeOption: options.fastModeOption,
      includedCards: options.includedCards,
      includeFanMA: options.includeFanMA,
      initialDraftVariant: options.initialDraftVariant,
      preludeDraftVariant: options.preludeDraftVariant,
      ceosDraftVariant: options.ceosDraftVariant,
      politicalAgendasExtension: options.politicalAgendasExtension,
      removeNegativeGlobalEvents: options.removeNegativeGlobalEventsOption,
      showVP: options.showVP,
      playerPasswords: options.playerPasswords,
      incognito: options.incognito,
      showTimers: options.showTimers,
      shuffleMapOption: options.shuffleMapOption,
      solarPhaseOption: options.solarPhaseOption,
      soloTR: options.soloTR,
      randomMA: options.randomMA,
      requiresMoonTrackCompletion: options.requiresMoonTrackCompletion,
      requiresVenusTrackCompletion: options.requiresVenusTrackCompletion,
      twoCorpsVariant: options.twoCorpsVariant,
      undoOption: options.undoOption,
      judgeUndo: options.judgeUndo,
      automa: options.automa,

      // These are only supplied for the JSON, and
      // some of them can be a bit large.
      aresHazards: options.aresHazards,
      clonedGamedId: options.clonedGamedId,
      customCeos: options.customCeos,
      customColoniesList: options.customColoniesList,
      customCorporationsList: options.customCorporationsList,
      customPreludes: options.customPreludes,
      modularMA: options.modularMA,
      moonStandardProjectVariant: options.moonStandardProjectVariant,
      moonStandardProjectVariant1: options.moonStandardProjectVariant1,
      startingCeos: options.startingCeos,
      startingCorporations: options.startingCorporations,
      startingPreludes: options.startingPreludes,
    };
  }

  private static getMoonModel(game: IGame): MoonModel | undefined {
    const moonData = game.moonData;
    if (moonData) {
      return {
        logisticRate: moonData.logisticRate,
        miningRate: moonData.miningRate,
        habitatRate: moonData.habitatRate,
        spaces: this.getSpaces(moonData.moon),
      };
    }
    return undefined;
  }
}
