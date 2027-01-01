<template>
  <div :class="'topmost-'+screen">
    <section>
      <dialog id="alert-dialog" class="alert-dialog">
        <form method="dialog">
          <p id="alert-dialog-title" class="title" v-i18n>Error with input</p>
          <p id="alert-dialog-message"></p>
          <menu class="dialog-menu centered-content">
            <button id="alert-dialog-button" class="btn btn-lg btn-primary">OK</button>
          </menu>
        </form>
      </dialog>
    </section>
    <BannerStack />
    <ReportProblemsBanner v-if="showReportProblems" />
    <div class="main-container">
      <StartScreen v-if="screen === 'start-screen'" />
      <CreateGameForm
        v-else-if="screen === 'create-game-form'"
      />
      <LoadGameForm v-else-if="screen === 'load'" />
      <GameHome
        v-else-if="screen === 'game-home' && game !== undefined"
        :game="game"
      />
      <ReplayScreen
        v-else-if="screen === 'player-home' && playerView !== undefined && hasHistory"
        :participantId="playerView.id"
        :liveView="playerView"
      />
      <PlayerHome
        v-else-if="screen === 'player-home' && playerView !== undefined"
        :player-view="playerView"
      />
      <SpectatorHome
        v-else-if="screen === 'spectator-home' && spectator !== undefined"
        :spectator="spectator"
      />
      <GameEnd
        v-else-if="screen === 'the-end' && participant !== undefined"
        :participant="participant"
      />
      <GamesOverview
        v-else-if="screen === 'games-overview'"
      />
      <CardList v-else-if="screen === 'cards'" />
      <ReplayScreen
        v-else-if="screen === 'replay' && replayParticipantId !== undefined"
        :participantId="replayParticipantId"
      />
      <AdminHome v-else-if="screen === 'admin'" />
      <LoginHome v-else-if="screen === 'login-home'" />
      <MyAccount v-else-if="screen === 'my-account'" />
      <MyGames v-else-if="screen === 'my-games'" />
      <Help v-else-if="screen === 'help'" />
    </div>
    <div class="notice" v-i18n>
      Not affiliated with FryxGames, Asmodee Digital or Steam in any way.
    </div>
  </div>
</template>

<script lang="ts">
import {defineAsyncComponent, defineComponent} from 'vue';
import * as constants from '@/common/constants';

const AdminHome = defineAsyncComponent(() => import('@/client/components/admin/AdminHome.vue'));
const CardList = defineAsyncComponent(() => import('@/client/components/cardlist/CardList.vue'));
const CreateGameForm = defineAsyncComponent(() => import('@/client/components/create/CreateGameForm.vue'));
const GameEnd = defineAsyncComponent(() => import('@/client/components/GameEnd.vue'));
const GameHome = defineAsyncComponent(() => import('@/client/components/GameHome.vue'));
const GamesOverview = defineAsyncComponent(() => import('@/client/components/GamesOverview.vue'));
const Help = defineAsyncComponent(() => import('@/client/components/help/Help.vue'));
const LoginHome = defineAsyncComponent(() => import('@/client/components/auth/LoginHome.vue'));
const MyAccount = defineAsyncComponent(() => import('@/client/components/auth/MyAccount.vue'));
const MyGames = defineAsyncComponent(() => import('@/client/components/auth/MyGames.vue'));
const LoadGameForm = defineAsyncComponent(() => import('@/client/components/LoadGameForm.vue'));
const PlayerHome = defineAsyncComponent(() => import('@/client/components/PlayerHome.vue'));
const SpectatorHome = defineAsyncComponent(() => import('@/client/components/SpectatorHome.vue'));
const ReplayScreen = defineAsyncComponent(() => import('@/client/components/replay/ReplayScreen.vue'));
const StartScreen = defineAsyncComponent(() => import('@/client/components/StartScreen.vue'));
import {$t, setTranslationContext} from '@/client/directives/i18n';
import {paths} from '@/common/app/paths';
import {LoginRequiredResponse} from '@/common/app/LoginRequiredResponse';
import {statusCode} from '@/common/http/statusCode';
import {PlayerViewModel, ViewModel} from '@/common/models/PlayerModel';
import {SimpleGameModel} from '@/common/models/SimpleGameModel';
import {SpectatorModel} from '@/common/models/SpectatorModel';
import {isPlayerId, isSpectatorId, ParticipantId} from '@/common/Types';
import {hasShowModal, showModal, windowHasHTMLDialogElement} from './HTMLDialogElementCompatibility';

import dialogPolyfill from 'dialog-polyfill';
import {setDocumentTitle} from '../utils/documentTitle';
import {reloadForChunkError} from '@/client/utils/chunkReload';
import BannerStack from '@/client/components/replay/BannerStack.vue';
import ReportProblemsBanner from '@/client/components/ReportProblemsBanner.vue';
import {localPlayerView} from '@/client/utils/localColors';

type Screen = 'admin' |
            'create-game-form' |
            'cards' |
            'empty' |
            'game-home' |
            'games-overview' |
            'help' |
            'load' |
            'login-home' |
            'my-account' |
            'my-games' |
            'player-home' |
            'replay' |
            'spectator-home' |
            'start-screen' |
            'the-end';
export type MainAppData = {
    screen: Screen;
    /**
     * player or spectator are set once the app component has loaded.
     * Vue only watches properties that exist initially. When we
     * use this property we can't trigger vue state without
     * a refactor.
     */
    spectator?: SpectatorModel;
    playerView?: PlayerViewModel;
    isServerSideRequestInProgress: boolean;
    componentsVisibility: {[x: string]: boolean};
    game: SimpleGameModel | undefined;
    login: string | undefined;
    replayParticipantId: ParticipantId | undefined;
}

// NOTE: this simplistic truncation to the last segment might cause issues if
// this page starts supporting paths more than one level deep.
function getLastPathSegment() {
  // Leave only the last part of /path
  return window.location.pathname.replace(/.*\//g, '');
}

export default defineComponent({
  name: 'App',
  data(): MainAppData {
    return {
      screen: 'empty',
      isServerSideRequestInProgress: false,
      componentsVisibility: {
        'milestones': true,
        'awards_list': true,
        'tags_concise': false,
        'pinned_player_0': false,
        'pinned_player_1': false,
        'pinned_player_2': false,
        'pinned_player_3': false,
        'pinned_player_4': false,
        'turmoil_parties': false,
      } as {[x: string]: boolean},
      game: undefined as SimpleGameModel | undefined,
      playerView: undefined,
      spectator: undefined,
      login: undefined,
      replayParticipantId: undefined,
    };
  },
  components: {
    BannerStack,
    ReportProblemsBanner,
    StartScreen,
    CreateGameForm,
    LoadGameForm,
    GameHome,
    PlayerHome,
    SpectatorHome,
    GameEnd,
    GamesOverview,
    CardList,
    Help,
    AdminHome,
    LoginHome,
    MyAccount,
    MyGames,
    ReplayScreen,
  },
  computed: {
    participant(): ViewModel | undefined {
      return this.playerView ?? this.spectator;
    },
    /** The pages that any player can reach, except the pages of a game being played. */
    showReportProblems(): boolean {
      // Reporting takes the network, which the offline Android app doesn't have
      if (process.env.TM_MARSBOT_ONLY === '1') {
        return false;
      }
      switch (this.screen) {
      case 'start-screen':
      case 'create-game-form':
      case 'game-home':
      case 'cards':
      case 'help':
      case 'the-end':
        return true;
      default:
        return false;
      }
    },
    /** A game with Player undo keeps its history on the game page, where a solo player rewinds it and a table votes on it. */
    hasHistory(): boolean {
      return this.playerView?.game.gameOptions.undoOption === true;
    },
  },
  methods: {
    showAlert(title: string, message: string, cb: () => void = () => {}): void {
      const dialogElement: HTMLElement | null = document.getElementById('alert-dialog');
      const buttonElement: HTMLElement | null = document.getElementById('alert-dialog-button');
      const messageElement: HTMLElement | null = document.getElementById('alert-dialog-message');
      const titleElement: HTMLElement | null = document.getElementById('alert-dialog-title');
      if (buttonElement !== null && titleElement !== null && messageElement !== null && dialogElement !== null && hasShowModal(dialogElement)) {
        messageElement.innerHTML = $t(message);
        titleElement.textContent = $t(title);
        const handler = () => {
          buttonElement.removeEventListener('click', handler);
          cb();
        };
        buttonElement.addEventListener('click', handler);
        showModal(dialogElement);
      } else {
        alert(message);
        cb();
      }
    },
    setVisibilityState(targetVar: string, isVisible: boolean) {
      if (isVisible === this.getVisibilityState(targetVar)) {
        return;
      }
      (this as unknown as MainAppData).componentsVisibility[targetVar] = isVisible;
    },
    getVisibilityState(targetVar: string): boolean {
      return (this as unknown as MainAppData).componentsVisibility[targetVar] ? true : false;
    },
    /**
     * Fetches and shows the latest player or spectator view.
     *
     * Resolves to false when the fetch fails.
     */
    update(path: typeof paths.PLAYER | typeof paths.SPECTATOR): Promise<boolean> {
      const currentPathname = getLastPathSegment();
      const app = this as unknown as MainAppData;

      const url = 'api/' + path + window.location.search.replace('&noredirect', '');

      return fetch(url)
        .then(async (resp) => {
          if (path === paths.PLAYER) {
            switch (resp.status) {
            // TODO(kberg): send any 401 to the login page, which needs a shared fetch helper.
            case statusCode.unauthorized: {
              // Access to this player page is denied because the player isn't logged in.
              const redirect = window.location.pathname + window.location.search;
              window.location.replace(`${paths.LOGIN}?redirect=${encodeURIComponent(redirect)}`);
              return undefined;
            }

            case statusCode.forbidden:
              if (resp.headers.get('Content-Type')?.startsWith('application/json')) {
                // Access to this player page is denied because they don't own that player.
                const refusal: LoginRequiredResponse = await resp.json();
                window.location.replace(`${paths.SPECTATOR}?id=${refusal.spectatorId}`);
                return undefined;
              }
            }
          }

          if (!resp.ok) {
            throw new Error(`Error getting game data: ${resp.statusText}`);
          }
          return resp.json();
        })
        .then((model: ViewModel | undefined) => {
          if (model === undefined) {
            return false;
          }
          if (path === paths.PLAYER) {
            app.playerView = localPlayerView(model as PlayerViewModel);
            setTranslationContext(app.playerView);
          } else if (path === paths.SPECTATOR) {
            app.spectator = model as SpectatorModel;
          }
          if (
            model.game.phase === 'end' &&
              window.location.search.includes('&noredirect') === false
          ) {
            app.screen = 'the-end';
            if (currentPathname !== paths.THE_END) {
              window.history.replaceState(
                model,
                `${constants.APP_NAME} - Player`,
                `${paths.THE_END}?id=${model.id}`,
              );
            }
          } else {
            if (path === paths.PLAYER) {
              app.screen = 'player-home';
            } else if (path === paths.SPECTATOR) {
              app.screen = 'spectator-home';
            }
            if (currentPathname !== path) {
              window.history.replaceState(
                model,
                `${constants.APP_NAME} - Game`,
                `${path}?id=${model.id}`,
              );
            }
          }
          return true;
        })
        .catch((err) => {
          alert('Error getting game data');
          console.error(err);
          return false;
        });
    },
    updatePlayer(): Promise<boolean> {
      return this.update(paths.PLAYER);
    },
    updateSpectator(): Promise<boolean> {
      return this.update(paths.SPECTATOR);
    },
  },
  mounted() {
    setDocumentTitle();
    if (!windowHasHTMLDialogElement()) {
      dialogPolyfill.registerDialog(document.getElementById('alert-dialog') as HTMLDialogElement);
    }
    const currentPathname = getLastPathSegment();
    const app = this as unknown as MainAppData & {updatePlayer(): void; updateSpectator(): void};
    if (currentPathname === paths.PLAYER) {
      app.updatePlayer();
    } else if (currentPathname === paths.THE_END) {
      const urlParams = new URLSearchParams(window.location.search);
      const id = urlParams.get('id') || '';
      if (isPlayerId(id)) {
        app.updatePlayer();
      } else if (isSpectatorId(id)) {
        app.updateSpectator();
      } else {
        alert('Bad id URL parameter.');
      }
    } else if (currentPathname === paths.REPLAY) {
      const id = new URLSearchParams(window.location.search).get('id') || '';
      if (isPlayerId(id) || isSpectatorId(id)) {
        app.replayParticipantId = id;
        app.screen = 'replay';
      } else {
        alert('Bad id URL parameter.');
      }
    } else if (currentPathname === paths.GAME) {
      const url = paths.API_GAME + window.location.search;
      fetch(url)
        .then((resp) => {
          if (!resp.ok) {
            throw new Error(`Error getting game data: ${resp.statusText}`);
          }
          return resp.json();
        })
        .then((appGame: SimpleGameModel) => {
          app.screen = 'game-home';
          app.game = appGame;
          window.history.replaceState(
            appGame,
            `${constants.APP_NAME} - Game`,
            `${paths.GAME}?id=${appGame.id}`,
          );
        })
        .catch((err) => {
          alert('Error getting game data');
          console.error(err);
        });
    } else if (currentPathname === paths.GAMES_OVERVIEW) {
      app.screen = 'games-overview';
    } else if (currentPathname === paths.NEW_GAME) {
      app.screen = 'create-game-form';
    } else if (currentPathname === paths.LOAD) {
      app.screen = 'load';
    } else if (currentPathname === paths.CARDS) {
      app.screen = 'cards';
    } else if (currentPathname === paths.HELP) {
      app.screen = 'help';
    } else if (currentPathname === paths.SPECTATOR) {
      app.updateSpectator();
    } else if (currentPathname === paths.ADMIN) {
      app.screen = 'admin';
    } else if (currentPathname === paths.LOGIN) {
      app.screen = 'login-home';
    } else if (window.location.pathname === '/' + paths.ME) {
      app.screen = 'my-account';
    } else if (window.location.pathname === '/' + paths.ME_GAMES) {
      app.screen = 'my-games';
    } else {
      app.screen = 'start-screen';
    }
  },
  // A lazy-loaded screen that fails to load lands here. In production builds Vue only logs the
  // error, so it never shows up as an unhandled rejection.
  errorCaptured(err: unknown) {
    reloadForChunkError(err);
  },
});
</script>
