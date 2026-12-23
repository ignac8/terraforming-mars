import {BonusCardName} from '../common/automa/BonusCardName';
import {CardName} from '../common/cards/CardName';
import {ColonyName} from '../common/colonies/ColonyName';
import {Phase} from '../common/Phase';
import {SerializedRandom} from '../common/utils/Random';
import {MarsBotTrackCube} from './automa/MarsBotCorpTypes';
import {SerializedClaimedMilestone} from './milestones/ClaimedMilestone';
import {SerializedFundedAward} from './awards/FundedAward';
import {DeferredAction} from './deferredActions/DeferredAction';
import {SerializedColony} from './SerializedColony';
import {SerializedPlayer} from './SerializedPlayer';
import {SerializedTurmoil} from './turmoil/SerializedTurmoil';
import {PlayerId, GameId, SpectatorId, SpaceId} from '../common/Types';
import {GameOptions} from './game/GameOptions';
import {AresData} from '../common/ares/AresData';
import {LogMessage} from '../common/logs/LogMessage';
import {SerializedBoard} from './boards/SerializedBoard';
import {SerializedMoonData} from './moon/SerializedMoonData';
import {SerializedPathfindersData} from './pathfinders/SerializedPathfindersData';
import {SerializedDeck} from './cards/SerializedDeck';
import {UnderworldData} from './underworld/UnderworldData';
import {AwardName} from '../common/ma/AwardName';
import {GlobalParameter} from '../common/GlobalParameter';
import {MilestoneName} from '../common/ma/MilestoneName';
import {Tag} from '../common/cards/Tag';

export type SerializedGame = {
    activePlayer: PlayerId;
    aresData?: AresData;
    automaState?: SerializedAutomaState;
    awards: Array<AwardName>;
    beholdTheEmperor?: boolean;
    board: SerializedBoard;
    ceoDeck: SerializedDeck;
    // TODO(ignac8): Remove after 2027-01-01, along with the SeededRandom fallback in Game.deserialize.
    /** @deprecated superseded by `rng`; kept to load saves written before `rng` existed. */
    currentSeed?: number;
    claimedMilestones: Array<SerializedClaimedMilestone>;
    clonedGamedId?: string;
    colonies: Array<SerializedColony>;
    corporationDeck: SerializedDeck,
    createdTimeMs: number;
    deferredActions: Array<DeferredAction>;
    donePlayers: Array<PlayerId>;
    draftRound: number;
    exploitationOfVenusInEffect: boolean;
    first: PlayerId;
    fundedAwards: Array<SerializedFundedAward>;
    gagarinBase: Array<SpaceId>;
    gameAge: number;
    gameLog: Array<LogMessage>;
    gameOptions: GameOptions;
    generation: number;
    globalsPerGeneration: Array<Partial<Record<GlobalParameter, number>>>;
    id: GameId;
    initialDraftIteration: number;
    lastSaveId: number;
    milestones: Array<MilestoneName>;
    moonData: SerializedMoonData | undefined;
    name: string;
    nomadSpace: SpaceId | undefined;
    pathfindersData: SerializedPathfindersData | undefined;
    oxygenLevel: number;
    passedPlayers: Array<PlayerId>;
    phase: Phase;
    players: Array<SerializedPlayer>;
    preludeDeck: SerializedDeck,
    projectDeck: SerializedDeck,
    researchedPlayers: Array<PlayerId>;
    // TODO(ignac8): Remove after 2027-01-01, along with the SeededRandom fallback in Game.deserialize.
    /** @deprecated superseded by `rng`; kept to load saves written before `rng` existed. */
    seed?: number;
    // TODO(ignac8): Remove '?' after 2027-01-01
    /** The game's random generator. Absent only in saves written before `rng` existed, which carry `seed`/`currentSeed`. */
    rng?: SerializedRandom;
    someoneHasRemovedOtherPlayersPlants: boolean;
    spectatorId: SpectatorId;
    stJosephCathedrals: Array<SpaceId>;
    syndicatePirateRaider: PlayerId | undefined;
    tags: ReadonlyArray<Tag>
    temperature: number;
    tradeEmbargo?: boolean;
    turmoil?: SerializedTurmoil;
    undoCount: number;
    underworldData: UnderworldData;
    venusScaleLevel: number;
    verminInEffect: boolean;
}

/** MarsBot's part of a save. The optional fields are left out while they are empty. */
export type SerializedAutomaState = {
    /** How far each track has advanced, in board order. */
    trackPositions: Array<number>;
    /** The spaces each track regressed from and has not advanced back onto, in board order. */
    trackRegressedPositions: Array<Array<number>>;
    megacredits: number;
    goesFirst: boolean;
    actionDeckCardNames: Array<BonusCardName | CardName>;
    bonusDeck: SerializedDeck<BonusCardName | CardName>;
    playedProjectCardNames: Array<CardName>;
    /** The terraform rating of MarsBot's player, which isn't serialized with the other players. */
    terraformRating: number;
    /** The global parameter steps of MarsBot's player. */
    globalParameterSteps: Record<GlobalParameter, number>;
    corpId?: CardName;
    /** The corporation MarsBot will play, during the initial draft and until the player has played theirs. */
    revealedCorpId?: CardName;
    beforeActionPhasePending?: boolean;
    corpSpecificState?: Record<string, number>;
    /** The corp's cubes on the tracks. */
    trackCubePositions?: Array<MarsBotTrackCube>;
    /** The cubes the tracks have reached, by `MarsBotCorpTrackCubes.key`. */
    triggeredCubePositions?: Array<string>;
    destroyedBonusCards?: number;
    firstTurnCheckedGeneration?: number;
    /** The hand MarsBot passes on next in a draft. Absent outside of one. */
    draftHand?: Array<CardName>;
    /** The cards MarsBot has drafted so far. Absent once its action deck is built from them. */
    draftedCards?: Array<CardName>;
    floaters?: number;
    hasSecondTradeFleet?: boolean;
    /** The colony cubes the tracks haven't reached, by `MarsBotCorpTrackCubes.key`. */
    colonyCubePositions?: Array<string>;
    markerSpaceIds?: Array<SpaceId>;
    neuralInstanceSpaceId?: SpaceId;
    shippingBoard?: Partial<Record<ColonyName, number>>;
    temperatureRaises?: number;
    vpByGeneration?: Array<number>;
}
