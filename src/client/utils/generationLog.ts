import {LogMessage} from '@/common/logs/LogMessage';
import {LogMessageType} from '@/common/logs/LogMessageType';

/**
 * The generation a line announces, if it does. A line that a rewind hid is from another line of play,
 * so it announces nothing.
 */
export function announcedGeneration(message: LogMessage): number | undefined {
  if (message.undone === true || message.type !== LogMessageType.NEW_GENERATION) {
    return undefined;
  }
  return Number(message.data[0]?.value);
}

/** The newest generation the lines announce, which is the first until one says otherwise. */
export function latestLoggedGeneration(messages: ReadonlyArray<LogMessage>): number {
  return messages.reduce((latest, message) => Math.max(latest, announcedGeneration(message) ?? 0), 1);
}
