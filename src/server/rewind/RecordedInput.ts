import {PlayerInputType} from '../../common/input/PlayerInputType';
import {InputResponse} from '../../common/inputs/InputResponse';
import {PlayerId} from '../../common/Types';
import {BotThought} from '../../common/bot/BotThought';

export type RecordedInput = {
  playerId: PlayerId;
  /** The prompt the answer was for: its PlayerInput `type`, and its title as text (`Message.message` when it is a Message). */
  prompt: {type: PlayerInputType; title: string};
  /** The answer as processed (PlayerInput has already removed requestId). A copy. */
  response: InputResponse;
  /** stateHash of the game just before the answer was applied. */
  stateHash: string;
  /** When the answer was given, in epoch milliseconds. Undefined in saves written before it was recorded. */
  at?: number;
  /** What the bot thought that gave it. Nobody may get it before the game has ended. */
  thought?: BotThought;
};
