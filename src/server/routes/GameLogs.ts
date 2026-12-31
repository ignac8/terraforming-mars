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
import {activeRewinds, hiddenBy, visibleLog} from '../rewind/RewindRecord';

/**
 * What a judge sees of a log line: a private line loses its `playerId` and carries the owner's
 * color in `owner` instead, so a judge never sees a player id. Returns a copy.
 */
export function toJudgeMessage(message: LogMessage, colors: ReadonlyMap<PlayerId, Color>): LogMessage {
  const copy = {...message};
  if (message.playerId !== undefined) {
    delete copy.playerId;
    copy.owner = colors.get(message.playerId);
  }
  return copy;
}

export function playerColors(game: IGame): ReadonlyMap<PlayerId, Color> {
  return new Map(game.players.map((player) => [player.id, player.color]));
}

// A line of the game log, and whether a rewind hid it.
type Line = {message: LogMessage, undone: boolean};

export class GameLogs {
  private getLogsForGeneration(lines: Array<Line>, generation: number): Array<Line> {
    let foundStart = generation === 1;
    const newLines = [];
    for (const line of lines) {
      const {message} = line;
      // A line that a rewind hid is from another line of play, so it neither starts nor ends a generation.
      if (!line.undone && message.type === LogMessageType.NEW_GENERATION) {
        const value = Number(message.data[0]?.value);
        if (value === generation) {
          foundStart = true;
        } else if (value === generation + 1) {
          break;
        }
      }
      if (foundStart === true) {
        newLines.push(line);
      }
    }
    return newLines;
  }

  /* A filter that accepts the messages `playerId` may see. */
  private messagesForPlayer(playerId: ParticipantId): (message: LogMessage) => boolean {
    return (message: LogMessage) => {
      try {
        if (message === undefined || message === null) {
          return false;
        }
        return message.playerId === undefined || message.playerId === playerId;
      } catch (e) {
        console.error('Error checking message for player', e);
        return false;
      }
    };
  }

  /**
   * The lines `playerId` may see. Once the game has ended everyone sees what a judge sees (see `getLogsForJudge`).
   */
  public getLogsForGameView(playerId: ParticipantId, game: IGame, generation: number | undefined): Array<LogMessage> {
    if (game.phase === Phase.END) {
      return this.getLogsForJudge(game, generation);
    }
    return this.selectLogs(game, generation, this.messagesForPlayer(playerId), false).map((line) => line.message);
  }

  /**
   * Every line, private ones included. Each copy loses its `playerId` and carries
   * the owner's color in `owner` instead, so a judge never sees a player id.
   * `showUndone`: the lines a rewind hid stay in, each copy marked `undone: true`.
   */
  public getLogsForJudge(game: IGame, generation: number | undefined, showUndone: boolean = false): Array<LogMessage> {
    return this.selectLogs(game, generation, () => true, showUndone).map(this.judgeView(game));
  }

  /* Shows a line the way `getLogsForJudge` describes. */
  private judgeView(game: IGame): (line: Line) => LogMessage {
    const colors = playerColors(game);
    return ({message, undone}: Line) => {
      const copy = toJudgeMessage(message, colors);
      if (undone) {
        copy.undone = true;
      }
      return copy;
    };
  }

  /* The lines of the log from `start` on, without those that a rewind hid unless `showUndone`. */
  private linesFrom(game: IGame, start: number, showUndone: boolean): Array<Line> {
    const active = activeRewinds(game.rewinds);
    return game.gameLog.slice(start)
      .map((message, idx) => ({message, undone: hiddenBy(start + idx, active)}))
      // Older saves can have holes in their logs.
      .filter((line) => line.message !== undefined && line.message !== null)
      .filter((line) => showUndone || !line.undone);
  }

  // Default view keeps the payload small. An explicit generation request should
  // always return the full generation, including the current one.
  private selectLogs(game: IGame, generation: number | undefined, keep: (message: LogMessage) => boolean, showUndone: boolean): Array<Line> {
    const lines = this.linesFrom(game, 0, showUndone);
    if (generation === undefined) {
      return lines.filter((line) => keep(line.message)).slice(-50);
    }
    return this.getLogsForGeneration(lines, generation).filter((line) => keep(line.message));
  }

  /**
   * The lines missing from a copy of the log that ends at `cursor`, as `playerId` may see them.
   *
   * If the cursor's timestamp doesn't match the game's log, some of the copy's lines were undone. If its `view` is
   * another one, a rewind or the end of the game changed which of the copy's lines `playerId` may see. In both cases
   * the result is the whole log. An undefined `cursor` is an empty copy.
   */
  public getLogUpdate(playerId: ParticipantId, game: IGame, cursor: LogCursor | undefined): LogUpdate {
    if (game.phase === Phase.END) {
      return this.getLogUpdateForJudge(game, cursor);
    }
    const mayRead = this.messagesForPlayer(playerId);
    return this.logUpdate(game, cursor, false, (lines) => lines.map((line) => line.message).filter(mayRead));
  }

  /** The same for a judge, who sees the lines the way `getLogsForJudge` describes. */
  public getLogUpdateForJudge(game: IGame, cursor: LogCursor | undefined, showUndone: boolean = false): LogUpdate {
    return this.logUpdate(game, cursor, showUndone, (lines) => lines.map(this.judgeView(game)));
  }

  private logUpdate(game: IGame, cursor: LogCursor | undefined, showUndone: boolean, show: (lines: Array<Line>) => Array<LogMessage>): LogUpdate {
    const {gameLog} = game;
    const view = [
      ...(game.phase === Phase.END ? ['end'] : []),
      ...(showUndone ? ['undone'] : []),
      ...activeRewinds(game.rewinds).map((rewind) => rewind.saveId),
    ].join('.');
    // The caller expects the line at `cursor` to have the cursor's timestamp. If it doesn't, there was
    // an undo, so send the entire log.
    const isCurrent = cursor !== undefined && cursor.view === view && gameLog[cursor.lines - 1]?.timestamp === cursor.timestamp;
    const start = isCurrent ? cursor.lines : 0;
    const finalLine = gameLog.at(-1);
    return {
      from: start,
      messages: show(this.linesFrom(game, start, showUndone)),
      cursor: finalLine === undefined ? undefined : {lines: gameLog.length, timestamp: finalLine.timestamp, view},
    };
  }

  public getLogsForGameEnd(game: IGame): Array<string> {
    if (game.phase !== Phase.END) {
      throw new Error('Game is not over');
    }

    return visibleLog(game.gameLog, game.rewinds).filter((message) => message !== undefined && message !== null).map((message) => Log.applyData(message, (datum: LogMessageData) => {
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
