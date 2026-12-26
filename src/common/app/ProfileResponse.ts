import {LoginProvider} from '@/common/app/LoginProvider';

/** The logged-in user, as `api/profile` describes them. */
export type ProfileUser = {
  /** The name to show for the user. Not an id. */
  name: string;
};

/** The body of the `api/profile` response. */
export type ProfileResponse = {
  success: true;
  /** True when this server has Require Login turned on (`AUTH_ENABLED`). */
  requireLoginEnabled: boolean;
  /** The services a user can log in with on this server. */
  loginProviders: ReadonlyArray<LoginProvider>;
  /** True when there are no new games with bots, because the game has changed and they haven't. */
  botsHaveToLearn: boolean;
  /** The logged-in user, absent when nobody is logged in. */
  user?: ProfileUser;
};
