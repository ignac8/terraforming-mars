import {MoveAnalysis} from '@/common/bot/MoveAnalysis';
import {Color} from '@/common/Color';
import {GameId} from '@/common/Types';

/** What came out for the answers that one player gave from the state of one save. It can be lost at any time: then it is worked out again. */
export type StoredAnalysis = {
  gameId: GameId;
  saveId: number;
  color: Color;
  /** Empty when the computer player can't judge the move. */
  analyses: ReadonlyArray<MoveAnalysis>;
  /** True when nobody asked about just this move. */
  whole?: true;
};
