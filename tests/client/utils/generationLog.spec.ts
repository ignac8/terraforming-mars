import {expect} from 'chai';
import {latestLoggedGeneration} from '@/client/utils/generationLog';
import {LogMessage} from '@/common/logs/LogMessage';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {LogMessageType} from '@/common/logs/LogMessageType';

function line(text: string): LogMessage {
  return new LogMessage(LogMessageType.DEFAULT, text, []);
}

function generation(n: number, undone: boolean = false): LogMessage {
  const message = new LogMessage(LogMessageType.NEW_GENERATION, 'Generation ${0}', [{type: LogMessageDataType.RAW_STRING, value: String(n)}]);
  if (undone) {
    message.undone = true;
  }
  return message;
}

describe('generationLog', () => {
  const log = [line('setup'), generation(1), line('a'), generation(2), line('b'), line('c'), generation(3), line('d')];

  describe('latestLoggedGeneration', () => {
    it('is the newest generation a line announces', () => {
      expect(latestLoggedGeneration(log)).eq(3);
    });

    it('is the first before any line announces another', () => {
      expect(latestLoggedGeneration([])).eq(1);
      expect(latestLoggedGeneration([line('a')])).eq(1);
    });

    it('leaves out a line that a rewind hid', () => {
      expect(latestLoggedGeneration([generation(1), generation(2), generation(3, true)])).eq(2);
    });
  });
});
