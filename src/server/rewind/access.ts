import {IGame} from '../IGame';
import {IPlayer} from '../IPlayer';
import {ParticipantId} from '../../common/Types';
import {RouteError} from '../routes/RouteError';

/** The people at the table: nobody has to ask a bot. */
function people(game: IGame): Array<IPlayer> {
  return game.players.filter((player) => !player.isBot);
}

/** The one human player of a solo game, a MarsBot game or a game against bots, with Player undo on. */
export function canRewind(game: IGame, participantId: ParticipantId): boolean {
  const players = people(game);
  return players.length === 1 && game.gameOptions.undoOption && players[0].id === participantId;
}

/** The judge of a game with Judge undo on. */
export function judgeCanRewind(game: IGame, participantId: ParticipantId): boolean {
  return game.gameOptions.judgeUndo && game.judgeId !== undefined && participantId === game.judgeId;
}

/**
 * The refusal of a request for the moves and lines a rewind undid, which only the judge of a Judge undo game and the
 * player of `canRewind` may make.
 */
export function checkMayShowUndone(game: IGame, participantId: ParticipantId): void {
  if (!judgeCanRewind(game, participantId) && !canRewind(game, participantId)) {
    throw RouteError.forbidden();
  }
}

/** A player at a table of several people with Player undo: may browse its history and ask for a rewind by vote, also at a table with a judge. */
export function canVoteRewind(game: IGame, participantId: ParticipantId): boolean {
  const players = people(game);
  return players.length > 1 && game.gameOptions.undoOption && players.some((p) => p.id === participantId);
}

/** Who may browse a running game's history: whoever could rewind it. */
export function canBrowseHistory(game: IGame, participantId: ParticipantId): boolean {
  return canRewind(game, participantId) || judgeCanRewind(game, participantId) || canVoteRewind(game, participantId);
}
