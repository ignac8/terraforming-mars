import {DifficultyLevel, TrackAction, CubeType} from '../automa/AutomaTypes';
import {Tag} from '../cards/Tag';
import {CardName} from '../cards/CardName';
import {Resource} from '../Resource';

export type MarsBotTrackModel = {
  tags: ReadonlyArray<Tag>;
  productions: ReadonlyArray<Resource>;
  position: number;
  layout?: ReadonlyArray<TrackAction | undefined>;
};

/** What MarsBot has beyond the `PublicPlayerModel` that holds it. */
export type MarsBotModel = {
  difficulty: DifficultyLevel;
  tracks: ReadonlyArray<MarsBotTrackModel>;
  actionDeckSize: number;
  bonusDeckSize: number;
  instantWin: boolean;
  corpName?: CardName;
  corpDescription?: string;
  trackCubes?: ReadonlyArray<{trackIndex: number, position: number, cubeType: CubeType}>;
  mcPerVP?: number;
};
