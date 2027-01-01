import {LogMessage} from '../../common/logs/LogMessage';
import {LogMessageType} from '../../common/logs/LogMessageType';
import {LogCursor, LogUpdate} from '@/common/models/LogUpdate';
import {ParticipantId, PlayerId} from '../../common/Types';
import {Color} from '../../common/Color';
import {IGame} from '../IGame';
import {Phase} from '../../common/Phase';
import {Log} from '../../common/logs/Log';
import {LogMessageData} from '../../common/logs/LogMessageData';
import {LogMessageDataType} from '../../common/logs/LogMessageDataType';
import {visibleLog} from '../rewind/RewindRecord';

/**
 * A private line as everyone sees it once the game has ended: it loses its `playerId` and carries the color of the
 * player it was for in `owner` instead, so a player id never reaches a viewer. Returns a copy.
 */
export function withOwner(message: LogMessage, colors: ReadonlyMap<PlayerId, Color>): LogMessage {
  const copy = {...message};
  if (message.playerId !== undefined) {
    delete copy.playerId;
    copy.owner = colors.get(message.playerId);
  }
  return copy;
}

/** MarsBot's player is in it too, since a line can be reserved for it. */
export function playerColors(game: IGame): ReadonlyMap<PlayerId, Color> {
  return new Map(game.playersPlusMarsBot.map((player) => [player.id, player.color]));
}

export class GameLogs {
  private getLogsForGeneration(messages: Array<LogMessage>, generation: number): Array<LogMessage> {
    let foundStart = generation === 1;
    const newMessages = [];
    for (const message of messages) {
      if (message.type === LogMessageType.NEW_GENERATION) {
        const value = Number(message.data[0]?.value);
        if (value === generation) {
          foundStart = true;
        } else if (value === generation + 1) {
          break;
        }
      }
      if (foundStart === true) {
        newMessages.push(message);
      }
    }
    return newMessages;
  }

  /**
   * The lines of `messages` that `playerId` may see: its own private lines and the public ones. Once the game has
   * ended everyone sees every line, each private one in the form of `withOwner`.
   */
  private linesFor(playerId: ParticipantId, game: IGame, messages: ReadonlyArray<LogMessage>): Array<LogMessage> {
    if (game.phase === Phase.END) {
      const colors = playerColors(game);
      return messages.map((message) => withOwner(message, colors));
    }
    return messages.filter((message) => message.playerId === undefined || message.playerId === playerId);
  }

  /** The lines a rewind hid are from another line of play, so they neither show nor start or end a generation. */
  private shownLog(game: IGame): Array<LogMessage> {
    // Older saves can have holes in their logs.
    return visibleLog(game.gameLog, game.rewinds).filter((message) => message !== undefined && message !== null);
  }

  public getLogsForGameView(playerId: ParticipantId, game: IGame, generation: number | undefined): Array<LogMessage> {
    const log = this.shownLog(game);
    // Default view keeps the payload small. An explicit generation request should
    // always return the full generation, including the current one.
    if (generation === undefined) {
      return this.linesFor(playerId, game, log).slice(-50);
    }
    return this.linesFor(playerId, game, this.getLogsForGeneration(log, generation));
  }

  /**
   * The lines missing from a copy of the log that ends at `cursor`.
   *
   * If the cursor's timestamp doesn't match the game's log, some of the copy's lines were undone or rewound,
   * and the result is the whole log. An undefined `cursor` is an empty copy.
   *
   * It is also the whole log once the game has ended, since a copy from before lacks the other players' private lines.
   */
  public getLogUpdate(playerId: ParticipantId, game: IGame, cursor: LogCursor | undefined): LogUpdate {
    const log = this.shownLog(game);
    // The caller expects the line at `cursor` to have the cursor's timestamp. If it doesn't, there was
    // an undo or a rewind, so send the entire log.
    const isCurrent = game.phase !== Phase.END && cursor !== undefined && log[cursor.lines - 1]?.timestamp === cursor.timestamp;
    const start = isCurrent ? cursor.lines : 0;
    const finalLine = log.at(-1);
    return {
      from: start,
      messages: this.linesFor(playerId, game, log.slice(start)),
      cursor: finalLine === undefined ? undefined : {lines: log.length, timestamp: finalLine.timestamp},
    };
  }

  public getLogsForGameEnd(game: IGame): Array<string> {
    if (game.phase !== Phase.END) {
      throw new Error('Game is not over');
    }

    return this.shownLog(game).map((message) => Log.applyData(message, (datum: LogMessageData) => {
      if (datum.type === undefined || datum.value === undefined) {
        return '';
      }

      switch (datum.type) {
      case LogMessageDataType.PLAYER:
        for (const player of game.players) {
          if (datum.value === player.color) {
            return player.name;
          }
        }
        // Fall-back, show the player color.
        return datum.value;

      case LogMessageDataType.RESOURCE:
      case LogMessageDataType.PRODUCTION:
      case LogMessageDataType.CARD_RESOURCE:
        return Log.shortcode(datum) ?? datum.value.toString();

      case LogMessageDataType.CARD:
      case LogMessageDataType.GLOBAL_EVENT:
      case LogMessageDataType.TILE_TYPE:
      case LogMessageDataType.COLONY:
      default:
        return datum.value.toString();
      }
    }));
  }
}
