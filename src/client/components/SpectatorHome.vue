<template>
  <div id="spectator-home" :class="(game.turmoil ? 'with-turmoil': '')">
    <TopBar v-if="activePlayer !== undefined" :playerView="spectator" :player="activePlayer" />

    <div v-if="game.phase === 'end'">
      <div class="player-home-block">
        <DynamicTitle title="This game is over!" :color="spectator.color" />
        <a :href="'the-end?id='+ spectator.id" v-i18n>Go to game results</a>
      </div>
    </div>

    <Sidebar
      :actingPlayer="false"
      :playerColor="spectator.color"
      :generation="game.generation"
      :coloniesCount="game.colonies.length"
      :temperature="game.temperature"
      :oxygen="game.oxygenLevel"
      :oceans="game.oceans"
      :venus="game.venusScaleLevel"
      :turmoil="game.turmoil"
      :moonData="game.moon"
      :gameOptions="game.gameOptions"
      :playerNumber="humanPlayers.length"
      :lastSoloGeneration="game.lastSoloGeneration"
      :deckSize="game.deckSize"
      :discardPileSize="game.discardPileSize"
      :otherDeckSizes="game.otherDeckSizes" />

    <div v-if="!replay || replayLog !== undefined" class="player-home-block nofloat">
      <LogPanel :viewModel="spectator" :step="game.step" :replayLog="replayLog" @spaceClicked="onSpaceClicked" />
    </div>

    <PlayersOverview class="player-home-block player-home-block--players nofloat" :playerView="spectator" id="shortkey-playersoverview" />

    <GameBoardView
      ref="gameBoardView"
      :game="game"
      :tileView="tileView"
      :players="spectator.players"
      @toggleTileView="cycleTileView()"
    />

    <div v-if="game.colonies.length > 0" class="player-home-block" ref="colonies" id="shortkey-colonies">
      <a name="colonies" class="player-home-anchor"></a>
      <DynamicTitle title="Colonies" :color="spectator.color" />
      <div class="colonies-fleets-cont">
        <div class="colonies-player-fleets" v-for="player in humanPlayers" :key="player.color">
          <div :class="'colonies-fleet colonies-fleet-'+ player.color" v-for="idx in range(Math.max(0, player.fleetSize - player.tradesThisGeneration))" :key="idx"></div>
        </div>
      </div>
      <div class="player-home-colony-cont">
        <div class="player-home-colony" v-for="colony in spectator.game.colonies" :key="colony.name">
          <Colony :colony="colony" :active="colony.isActive" />
        </div>
      </div>
    </div>
    <WaitingFor v-show="false" v-if="!replay && game.phase !== 'end'" :playerView="spectator" :waitingfor="undefined" />
    <div>
      <a :href="'/spectator?id=' +game.spectatorId" target="_blank" rel="noopener noreferrer" v-i18n>Spectator link</a>
    </div>
    <PurgeWarning v-if="!replay" :expectedPurgeTimeMs="game.expectedPurgeTimeMs" />
    <!-- Whatever the page adds below the game, inside the home so that the top bar stays with it as it scrolls. -->
    <slot></slot>
    <KeyboardShortcuts v-show="keyboardShortcutOpened" @close="keyboardShortcutOpened = false" />
  </div>
</template>

<script lang="ts">
import {defineComponent} from 'vue';

import {GameModel} from '@/common/models/GameModel';
import {LogMessage} from '@/common/logs/LogMessage';
import {SpectatorModel} from '@/common/models/SpectatorModel';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import TopBar from '@/client/components/TopBar.vue';
import Colony from '@/client/components/colonies/Colony.vue';
import DynamicTitle from '@/client/components/common/DynamicTitle.vue';
import GameBoardView from '@/client/components/GameBoardView.vue';
import LogPanel from '@/client/components/logpanel/LogPanel.vue';
import Sidebar from '@/client/components/Sidebar.vue';
import WaitingFor from '@/client/components/WaitingFor.vue';
import PlayersOverview from '@/client/components/overview/PlayersOverview.vue';
import PurgeWarning from '@/client/components/common/PurgeWarning.vue';
import KeyboardShortcuts from '@/client/components/KeyboardShortcuts.vue';
import {range} from '@/common/utils/utils';
import {HomeMixin} from '@/client/mixins/HomeMixin';
import {setDocumentTitle} from '@/client/utils/documentTitle';
import {humanPlayers} from '@/client/utils/modelUtils';

export default defineComponent({
  name: 'SpectatorHome',
  mixins: [HomeMixin],
  props: {
    spectator: {
      type: Object as () => SpectatorModel,
      required: true,
    },
    /** True while replaying a finished game: no polling, so the replayed model is never replaced by the live one. */
    replay: {
      type: Boolean,
      default: false,
    },
    /** A replay's log up to the move shown. Given, the replay shows a log, made of these lines. */
    replayLog: {
      type: Array as () => Array<LogMessage>,
      default: undefined,
    },
  },
  computed: {
    game(): GameModel {
      return this.spectator.game;
    },
    humanPlayers(): Array<PublicPlayerModel> {
      return humanPlayers(this.spectator.players);
    },
    /** The top bar follows whoever is taking their turn. */
    activePlayer(): PublicPlayerModel | undefined {
      return this.spectator.players.find((p) => p.isActive);
    },
  },
  components: {
    Colony,
    DynamicTitle,
    GameBoardView,
    KeyboardShortcuts,
    LogPanel,
    PlayersOverview,
    PurgeWarning,
    Sidebar,
    TopBar,
    WaitingFor,
  },
  methods: {
    range(n: number): Array<number> {
      return range(n);
    },
  },
  mounted() {
    setDocumentTitle(this.game.name);
  },
});
</script>
