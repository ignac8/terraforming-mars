import {LocalStorageStore} from '@/client/utils/LocalStorageStore';
import {safeLocalStorage} from '@/client/utils/SafeLocalStorage';
import {postMoveMark} from '@/client/utils/fetchReplay';
import {MoveMarkAnswer, VIEWER_KEY} from '@/common/replay/MoveMark';
import {ParticipantId} from '@/common/Types';

const VIEWER = 'move-mark-viewer';

/**
 * The moves of bots that this browser has marked as bad in one replay.
 *
 * The server tells nobody what is marked, so the browser remembers its own marks.
 */
export class MoveMarks {
  private static readonly store = new LocalStorageStore<MoveMarkAnswer>({prefix: 'move-mark:'});

  /** `passwordFragment` is the seat's, as `passwordParam` makes it on the live game page. */
  constructor(private readonly id: ParticipantId, private readonly passwordFragment?: string) {}

  /** What this browser has said about the bot's thought at place `thought` of the move saved as `saveId`. */
  public get(saveId: number, thought: number): MoveMarkAnswer | undefined {
    return MoveMarks.store.get(this.place(saveId, thought));
  }

  public async mark(saveId: number, thought: number, answer: MoveMarkAnswer): Promise<void> {
    await postMoveMark(this.id, {action: 'mark', viewer: MoveMarks.viewer(), saveId, thought, answer}, this.passwordFragment);
    MoveMarks.store.set(this.place(saveId, thought), answer);
  }

  public async takeBack(saveId: number, thought: number): Promise<void> {
    await postMoveMark(this.id, {action: 'unmark', viewer: MoveMarks.viewer(), saveId, thought}, this.passwordFragment);
    MoveMarks.store.remove(this.place(saveId, thought));
  }

  private place(saveId: number, thought: number): string {
    return `${this.id}/${saveId}/${thought}`;
  }

  private static viewer(): string {
    const known = safeLocalStorage.getItem(VIEWER);
    if (known !== null && VIEWER_KEY.test(known)) {
      return known;
    }
    const fresh = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    safeLocalStorage.setItem(VIEWER, fresh);
    return fresh;
  }
}
