import {shallowReactive} from 'vue';
import {fetchAnalysisOffer, postAnalysisRequest, postWholeGameRequest} from '@/client/utils/fetchReplay';
import {MoveAnalysisOffer, MoveAnalysisReply, WholeGameReply} from '@/common/bot/MoveAnalysis';
import {MoveGrade, MoveGrader} from '@/common/bot/MoveGrader';
import {Color} from '@/common/Color';
import {ParticipantId} from '@/common/Types';

/**
 * What the computer player would have done instead of moves of people in one replay.
 *
 * The replies are kept, so that a viewer who comes back to a move sees them again.
 */
export class MoveAnalyses {
  private readonly replies = shallowReactive(new Map<string, MoveAnalysisReply>());
  private readonly wholeGames = shallowReactive(new Map<Color, WholeGameReply>());

  /** `passwordFragment` is the seat's, as `passwordParam` makes it on the live game page. */
  constructor(private readonly id: ParticipantId, private readonly passwordFragment?: string) {}

  /** Whether the server can analyse the moves of this game. What it knows already can be read here afterwards. */
  public async offer(): Promise<MoveAnalysisOffer> {
    const offer = await fetchAnalysisOffer(this.id, this.passwordFragment);
    offer.known?.forEach(({color, reply}) => this.keep(color, reply));
    return offer;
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

  /** The mark of a move, as `MoveGrader.overall` gives it, or undefined if it isn't known. */
  public grade(saveId: number, color: Color, players: number): MoveGrade | undefined {
    const reply = this.get(saveId, color);
    if (reply?.status === 'done') {
      return MoveGrader.overall(reply.analyses.map((analysis) => MoveGrader.grade(analysis, players)));
    }
    const whole = this.wholeGames.get(color);
    return whole !== undefined && 'summary' in whole ? whole.summary.marked.find((one) => one.saveId === saveId)?.grade : undefined;
  }

  /** The last reply about all moves of this player, or undefined if nothing is known. */
  public getWholeGame(color: Color): WholeGameReply | undefined {
    return this.wholeGames.get(color);
  }

  /** Asks about all moves of this player. The moves that it names are known afterwards. */
  public async askWholeGame(color: Color): Promise<WholeGameReply> {
    const reply = await postWholeGameRequest(this.id, color, this.passwordFragment);
    this.keep(color, reply);
    return reply;
  }

  /** Whether anything is known about all moves of a player. */
  public get knowsWholeGame(): boolean {
    return this.wholeGames.size > 0;
  }

  private keep(color: Color, reply: WholeGameReply): void {
    this.wholeGames.set(color, reply);
    if ('summary' in reply) {
      reply.summary.differences.forEach(({saveId, analyses}) => this.replies.set(MoveAnalyses.place(saveId, color), {status: 'done', analyses}));
    }
  }

  private static place(saveId: number, color: Color): string {
    return `${saveId}/${color}`;
  }
}
