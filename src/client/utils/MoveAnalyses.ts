import {fetchAnalysisOffer, postAnalysisRequest} from '@/client/utils/fetchReplay';
import {MoveAnalysisOffer, MoveAnalysisReply} from '@/common/bot/MoveAnalysis';
import {Color} from '@/common/Color';
import {ParticipantId} from '@/common/Types';

/**
 * What the computer player would have done instead of moves of people in one replay.
 *
 * The replies are kept, so that a viewer who comes back to a move sees them again.
 */
export class MoveAnalyses {
  private readonly replies = new Map<string, MoveAnalysisReply>();

  /** `passwordFragment` is the seat's, as `passwordParam` makes it on the live game page. */
  constructor(private readonly id: ParticipantId, private readonly passwordFragment?: string) {}

  /** Whether the server can analyse the moves of this game. */
  public offer(): Promise<MoveAnalysisOffer> {
    return fetchAnalysisOffer(this.id, this.passwordFragment);
  }

  /** The last reply about this move, or undefined if nobody has asked on this page. */
  public get(saveId: number, color: Color): MoveAnalysisReply | undefined {
    return this.replies.get(MoveAnalyses.place(saveId, color));
  }

  /** Asks the server. While it answers `thinking`, asking again tells whether it has finished. */
  public async ask(saveId: number, color: Color): Promise<MoveAnalysisReply> {
    const reply = await postAnalysisRequest(this.id, {saveId, color}, this.passwordFragment);
    this.replies.set(MoveAnalyses.place(saveId, color), reply);
    return reply;
  }

  private static place(saveId: number, color: Color): string {
    return `${saveId}/${color}`;
  }
}
