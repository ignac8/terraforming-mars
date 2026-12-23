import {DifficultyLevel} from '../common/automa/AutomaTypes';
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
import {RewindRecord} from './rewind/RewindRecord';
import {RecordedInput} from './rewind/RecordedInput';
import {RewindRequestLimits, SerializedRewindVote} from './rewind/tableState';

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
    /** Written only when true. */
    frozen?: boolean;
    fundedAwards: Array<SerializedFundedAward>;
    gagarinBase: Array<SpaceId>;
    gameAge: number;
    gameLog: Array<LogMessage>;
    gameOptions: GameOptions;
    generation: number;
    globalsPerGeneration: Array<Partial<Record<GlobalParameter, number>>>;
    id: GameId;
    initialDraftIteration: number;
    /** The inputs processed since the previous save. Missing in games saved before they were recorded. */
    inputs?: Array<RecordedInput>;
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
    rewinds?: Array<RewindRecord>;
    /** Written only when set. */
    rewindVote?: SerializedRewindVote;
    /** Written only for the game's current generation. */
    rewindRequestLimits?: RewindRequestLimits;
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

/** MarsBot's part of a save. The optional fields are left out while they are empty, or missing in older saves. */
export type SerializedAutomaState = {
    /** How far each track has advanced, in board order. */
    trackPositions: Array<number>;
    /** The spaces each track regressed from and has not advanced back onto, in board order. */
    trackRegressedPositions: Array<Array<number>>;
    megacredits: number;
    goesFirst: boolean;
    difficulty: DifficultyLevel;
    /** Saves made before BonusCardName hold bonus cards here by legacy id. */
    actionDeckCardNames: Array<string>;
    /** Saves made before BonusCardName hold bonus cards here by name with an ':automa' suffix. */
    bonusDeck: SerializedDeck<BonusCardName | CardName>;
    playedProjectCardNames: Array<CardName>;
    marsBotPlayerId: string;
    /** The terraform rating of MarsBot's player, which isn't serialized with the other players. */
    terraformRating?: number;
    /** The global parameter steps of MarsBot's player. */
    globalParameterSteps?: Partial<Record<GlobalParameter, number>>;
    corpId?: CardName;
    /** The corporation MarsBot will play, during the initial draft and until the player has played theirs. */
    revealedCorpId?: CardName;
    beforeActionPhasePending?: boolean;
    corpSpecificState?: Record<string, number>;
    /** The cubes on the tracks. */
    trackCubePositions?: Array<MarsBotTrackCube>;
    /** The cubes the tracks have reached, by `MarsBotCorpTrackCubes.key`. */
    triggeredCubePositions?: Array<string>;
    /** The cubes that cost M€ and build a colony, by `MarsBotCorpTrackCubes.key`. */
    colonyCubePositions?: Array<string>;
    /** The `MarsBotCorpTrackCubes.key` of the 2nd Trade Fleet cube. Older saves lack it and have it on Event 9 or Energy 9. */
    tradeFleetCubeKey?: string;
    destroyedBonusCards?: number;
    firstTurnCheckedGeneration?: number;
    /** The hand MarsBot passes on next in a draft. Absent outside of one. */
    draftHand?: Array<CardName>;
    /** The cards MarsBot has drafted so far. Absent once its action deck is built from them. */
    draftedCards?: Array<CardName>;
    floaters?: number;
    hasSecondTradeFleet?: boolean;
    markerSpaceIds?: Array<SpaceId>;
    neuralInstanceSpaceId?: SpaceId;
    shippingBoard?: Partial<Record<ColonyName, number>>;
    temperatureRaises?: number;
    vpByGeneration?: Array<number>;

    // Older saves hold megacredits and floaters under these names.
    mcSupply?: number;
    floaterCount?: number;
    // Older saves hold the bonus deck as these two piles, bonus cards by id and project cards by name.
    bonusDeckDrawPile?: Array<string>;
    bonusDeckDiscardPile?: Array<string>;
}
