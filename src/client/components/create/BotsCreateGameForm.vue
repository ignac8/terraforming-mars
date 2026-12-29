<!--
  The create-game page of the offline Android app (`TM_BOTS_ONLY`): one person against computer players.

  It is `CreateGameForm` with a shorter page, which shows only what bots can play and nothing that needs the network or other people.
-->
<template>
  <div id="create-game" class="create-game">
    <h1><span v-i18n>{{ constants.APP_NAME }}</span> — <span v-i18n>Create New Game</span></h1>
    <div class="create-game-form create-game-panel create-game--block">
      <div class="create-game-options">
        <div class="create-game-page-container">
          <div class="create-game-page-column">
            <h4 v-i18n>Computer players</h4>
            <div class="create-game-page-column-row create-game-showVP-options">
              <div v-for="count in botCounts" :key="count">
                <input type="radio" :id="`bots-${count}-radio`" name="botCount" :value="count + 1" v-model="playersCount">
                <label class="label-showVP" :for="`bots-${count}-radio`">{{ count }}</label>
              </div>
            </div>

            <h4 v-i18n>Board</h4>
            <div v-for="board in shownBoards" :key="board">
              <input type="checkbox" :id="`${board}-checkbox`" :value="board" v-model="boards">
              <label :for="`${board}-checkbox`" class="expansion-button">
                <span class="create-game-board-hexagon" :class="boardColorClass(board)">&#x2B22;</span>
                <span v-i18n>{{ boardNameToString(board) }}</span>
              </label>
            </div>
          </div>

          <div class="create-game-page-column">
            <h4 v-i18n>Options</h4>
            <input type="checkbox" id="tournament-checkbox" name="tournament" v-model="expansions.tournament">
            <label for="tournament-checkbox" class="expansion-button">
              <div class="create-game-expansion-icon expansion-icon-tournament"></div>
              <span v-i18n>Tournament rules</span>
            </label>

            <template v-if="!expansions.tournament">
              <template v-for="expansion in botExpansions" :key="expansion">
                <input type="checkbox" :id="`${expansion}-checkbox`" :name="expansion" v-model="expansions[expansion]">
                <label :for="`${expansion}-checkbox`" class="expansion-button"><span v-i18n>{{ MODULE_NAMES[expansion] }}</span></label>
              </template>

              <input type="checkbox" id="draft-checkbox" v-model="draftVariant">
              <label for="draft-checkbox"><span v-i18n>Draft variant</span></label>

              <input type="checkbox" id="initialDraft-checkbox" v-model="initialDraft">
              <label for="initialDraft-checkbox"><span v-i18n>Initial Draft variant</span></label>
            </template>

            <input type="checkbox" id="undo-checkbox" v-model="undoOption">
            <label for="undo-checkbox"><span v-i18n>Player undo</span></label>

            <input type="checkbox" id="timer-checkbox" v-model="showTimers">
            <label for="timer-checkbox"><span v-i18n>Show timers</span></label>

            <div class="create-game-subsection-label" v-i18n>Card rebalance</div>
            <div class="create-game-page-column-row create-game-showVP-options">
              <div v-for="option in CARD_REBALANCE_OPTIONS" :key="option.value">
                <input type="radio" name="cardRebalance" :id="`cardRebalance-${option.value}-radio`" :value="option.value" v-model="cardRebalance">
                <label class="label-showVP" :for="`cardRebalance-${option.value}-radio`" :title="$t(option.tooltip)"><span v-i18n>{{ option.label }}</span></label>
              </div>
            </div>

            <template v-if="!expansions.tournament">
              <div class="create-game-subsection-label" v-i18n>Show real-time VP</div>
              <div class="create-game-page-column-row create-game-showVP-options">
                <div v-for="option in SHOW_VP_OPTIONS" :key="option.value">
                  <input type="radio" name="showVP" :id="`showVP-${option.value}-radio`" :value="option.value" v-model="showVP">
                  <label class="label-showVP" :for="`showVP-${option.value}-radio`"><span v-i18n>{{ option.label }}</span></label>
                </div>
              </div>
            </template>
          </div>

          <div class="create-game-players-cont">
            <div class="container">
              <div class="columns">
                <div class="form-group col6 create-game-player" :class="getPlayerContainerColorClass(players[0].color)">
                  <input class="form-input create-game-player-name" :placeholder="$t('Your name')" :maxlength="constants.MAX_PLAYER_NAME_LENGTH" v-model="players[0].name">
                  <div class="create-game-page-color-row">
                    <div v-for="color in PLAYER_COLORS" :key="color">
                      <input type="radio" name="playerColor" :id="`color-${color}-radio`" :value="color" v-model="players[0].color">
                      <label :for="`color-${color}-radio`"><div class="create-game-colorbox" :class="getPlayerCubeColorClass(color)"></div></label>
                    </div>
                  </div>
                </div>
                <div v-for="(player, index) in getPlayers.slice(1)" :key="player.color" class="form-group col6 create-game-player" :class="getPlayerContainerColorClass(player.color)">
                  <span v-i18n>Computer player</span> {{ index + 1 }}
                  <BotLevelSelect v-model="player.botLevel" :levels="botLevels" @set-all="setBotLevels" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <p v-if="validationErrors.botsCannotPlay !== ''" class="create-game-bots-problem" data-test="bots-problem">{{ $t(validationErrors.botsCannotPlay) }}</p>
      <p v-else-if="botsHaveToLearn" class="create-game-bots-note" v-i18n>The game has been updated. Computer players do not know everything new yet and may play badly in places.</p>
      <div class="create-game-action-row">
        <div class="create-game-action">
          <AppButton title="Create game" size="big" data-test="create-game" @click="createGame" :disabled="hasBlockingValidationErrors || boards.length === 0" />
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import {defineComponent} from 'vue';
import CreateGameForm from '@/client/components/create/CreateGameForm.vue';
import {boardColorClass} from '@/client/utils/boardColorClass';
import {BoardName, boardNameToString} from '@/common/boards/BoardName';
import {DEFAULT_EXPANSIONS, Expansion, EXPANSIONS, MODULE_NAMES} from '@/common/cards/GameModule';
import {paths} from '@/common/app/paths';
import {CORPORATION_CARDS_DEALT_PER_PLAYER} from '@/common/constants';
import {BotSetup, whyBotsCannotPlay, whyBotsCannotSit} from '@/common/game/validateNewGameConfig';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {SimpleGameModel} from '@/common/models/SimpleGameModel';

/** A game that bots can play, to try single boards and expansions in. */
const PLAIN_SETUP: BotSetup = {
  players: [{beginner: false}, {beginner: false, bot: true}],
  expansions: DEFAULT_EXPANSIONS,
  boards: [BoardName.THARSIS],
  shuffleMapOption: false,
  solarPhaseOption: false,
  twoCorpsVariant: false,
  startingCorporations: CORPORATION_CARDS_DEALT_PER_PLAYER,
  randomMA: RandomMAOptionType.NONE,
  customCorporationsList: [],
  includedCards: [],
  bannedCards: [],
  initialDraft: true,
  fastModeOption: false,
};

const botsCanPlay = (change: Partial<BotSetup>) => whyBotsCannotPlay({...PLAIN_SETUP, ...change}) === '';

const SHOW_VP_OPTIONS = [
  {value: 'none', label: 'None'},
  {value: 'yours', label: 'Yours'},
  {value: 'all', label: 'All'},
] as const;

export default defineComponent({
  name: 'BotsCreateGameForm',
  extends: CreateGameForm,
  created() {
    this.playersCount = 2;
    this.players.forEach((player, i) => player.bot = i > 0);
    this.boards = [...this.shownBoards];
  },
  watch: {
    /** Bots don't choose colors, so the one who has the person's new color gets the old one. */
    'players.0.color': function(value, old) {
      const other = this.players.slice(1).find((player) => player.color === value);
      if (other !== undefined) {
        other.color = old;
      }
    },
  },
  computed: {
    /** How many computer players can sit at a table with one person. */
    botCounts(): ReadonlyArray<number> {
      return this.players.map((_, i) => i).filter((count) => count > 0 &&
        whyBotsCannotSit(Array.from({length: count + 1}, (_, seat) => ({beginner: false, bot: seat > 0}))) === '');
    },
    /** The boards that bots can play on and that the rules allow. */
    shownBoards(): ReadonlyArray<BoardName> {
      return Object.values(BoardName).filter((board) => botsCanPlay({boards: [board]}) && !this.isBoardDisabledForTournament(board));
    },
    /** The expansions that bots can play with, besides Corporate Era which they need. */
    botExpansions(): ReadonlyArray<Expansion> {
      return EXPANSIONS.filter((expansion) => expansion !== 'corpera' && expansion !== 'tournament' &&
        botsCanPlay({expansions: {...DEFAULT_EXPANSIONS, [expansion]: true}}));
    },
    MODULE_NAMES(): typeof MODULE_NAMES {
      return MODULE_NAMES;
    },
    SHOW_VP_OPTIONS(): typeof SHOW_VP_OPTIONS {
      return SHOW_VP_OPTIONS;
    },
  },
  methods: {
    boardColorClass,
    boardNameToString,
    /** Creates the game and goes to the person's page in it, as there is nobody to give the other links to. */
    async createGame() {
      const config = await this.serializeSettings();
      if (config === undefined) {
        return;
      }
      try {
        const response = await fetch(paths.API_CREATEGAME, {method: 'POST', body: JSON.stringify(config), headers: {'Content-Type': 'application/json'}});
        const text = await response.text();
        if (!response.ok) {
          throw new Error(text);
        }
        const game: SimpleGameModel = JSON.parse(text);
        window.location.href = 'player?id=' + game.players.find((player) => player.id !== undefined)?.id;
      } catch (error) {
        alert(error instanceof Error ? error.message : String(error));
      }
    },
  },
});
</script>
