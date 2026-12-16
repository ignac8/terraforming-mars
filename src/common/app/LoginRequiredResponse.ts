import {SpectatorId} from '@/common/Types';

/** The body of a refused player page in a game that requires login. */
export type LoginRequiredResponse = {
  /** The game's spectator id, so the client can show the spectator page instead. */
  spectatorId: SpectatorId;
};

/** The body of the 401 for a caller who has to log in, which tells it apart from a wrong seat password. */
export const LOGIN_REQUIRED_MESSAGE = 'Login required';
