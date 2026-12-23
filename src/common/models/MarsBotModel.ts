import {DifficultyLevel, TrackAction, CubeType} from '../automa/AutomaTypes';
import {Tag} from '../cards/Tag';
import {CardName} from '../cards/CardName';
import {ColonyName} from '../colonies/ColonyName';
import {Color} from '../Color';
import {VictoryPointsBreakdown} from '../game/VictoryPointsBreakdown';
import {GlobalParameter} from '../GlobalParameter';
import {Resource} from '../Resource';

export type MarsBotTrackModel = {
  tags: ReadonlyArray<Tag>;
  productions: ReadonlyArray<Resource>;
  position: number;
  layout?: ReadonlyArray<TrackAction | undefined>;
};

export type MarsBotModel = {
  name: string;
  color: Color;
  difficulty: DifficultyLevel;
  tracks: ReadonlyArray<MarsBotTrackModel>;
  terraformRating: number;
  megacredits: number;
  actionDeckSize: number;
  bonusDeckSize: number;
  vpBreakdown: VictoryPointsBreakdown;
  instantWin: boolean;
  corpName?: CardName;
  corpDescription?: string;
  trackCubes?: ReadonlyArray<{trackIndex: number, position: number, cubeType: CubeType}>;
  mcPerVP?: number;
  mcVP?: number;
  globalParameterSteps: Record<GlobalParameter, number>;
  vpByGeneration: ReadonlyArray<number>;
  /** The resources in the Colonies Shipping Board's storage areas (rulebook C, p.5). Undefined without any. */
  shippingBoard?: Partial<Record<ColonyName, number>>;
};
