import {Phase} from '../common/Phase';
import {SerializedRandom} from '../common/utils/Random';
import {SerializedClaimedMilestone} from './milestones/ClaimedMilestone';
import {SerializedFundedAward} from './awards/FundedAward';
import {DeferredAction} from './deferredActions/DeferredAction';
import {SerializedColony} from './SerializedColony';
import {SerializedPlayer} from './SerializedPlayer';
import {SerializedTurmoil} from './turmoil/SerializedTurmoil';
import {PlayerId, GameId, SpectatorId, SpaceId, JudgeId, Password} from '../common/Types';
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
import {SerializedMarsBot} from '@/server/automa/SerializedMarsBot';

export type SerializedGame = {
    activePlayer: PlayerId;
    aresData?: AresData;
    automaState?: SerializedMarsBot;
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
    judgeId?: JudgeId;
    judgePassword?: Password;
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
