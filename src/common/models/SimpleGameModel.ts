
import {Color} from '../Color';
import {PlayerId, GameId, JudgeId, SpectatorId} from '../Types';
import {Phase} from '../Phase';
import {GameOptionsModel} from './GameOptionsModel';
import {GameMode} from '@/common/game/GameMode';

export type SimpleGameModel = {
    activePlayer: Color;
    id: GameId;
    name: string;
    phase: Phase;
    players: Array<SimplePlayerModel>;
    spectatorId: SpectatorId;
    judgeId?: JudgeId;
    gameOptions: GameOptionsModel;
    mode: GameMode;
    lastSoloGeneration: number;
    expectedPurgeTimeMs: number;
}

export type SimplePlayerModel = {
    color: Color;
    /** Absent for a bot, whose page nobody may open. */
    id?: PlayerId;
    name: string;
    isBot?: true;
}
