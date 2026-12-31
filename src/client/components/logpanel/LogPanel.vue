<template>
  <div class="log-container">
    <LogGenerationList
      :max="generation"
      :selected="selectedGeneration"
      :lastSoloGeneration="lastSoloGeneration"
      @selected="selectGeneration">
      <template #title>
        <h2 :class="titleClasses">
          <span v-i18n>Game log</span>
        </h2>
      </template>
    </LogGenerationList>
    <div class="panel log-panel">
      <div id="logpanel-scrollable" class="panel-body" @scroll="updateScrollState">
        <LogMessageComponent
          v-for="(message, index) in messages"
          :key="index"
          v-memo="[message]"
          :class="{'log-undone': message.undone}"
          :data-generation="generationStarted(message)"
          :message="message"
          :viewModel="viewModel"
          @click="messageClicked(message)"
          @spaceClicked="$emit('spaceClicked', $event)" />
      </div>
      <button
        v-show="showScrollToBottomButton"
        type="button"
        class="log-latest-button"
        aria-label="Latest logs"
        title="Latest logs"
        data-test="log-latest"
        @click="scrollToEnd"
      >
        <svg class="log-latest-button-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
          <path d="M12 5v14M19 12l-7 7-7-7" />
        </svg>
      </button>
      <div class="debugid">(debugid {{ step }})</div>
    </div>
    <LogMessageInspector ref="messageInspector" :viewModel="viewModel" />
  </div>
</template>

<script lang="ts">

import {defineComponent} from 'vue';
import {LogMessage} from '@/common/logs/LogMessage';
import {LogMessageType} from '@/common/logs/LogMessageType';
import {ViewModel} from '@/common/models/PlayerModel';
import {playerColorClass} from '@/common/utils/utils';
import {SoundManager} from '@/client/utils/SoundManager';
import {getPreferences} from '@/client/utils/PreferencesManager';
import LogMessageComponent from '@/client/components/logpanel/LogMessageComponent.vue';
import LogMessageInspector from '@/client/components/logpanel/LogMessageInspector.vue';
import LogGenerationList from '@/client/components/logpanel/LogGenerationList.vue';
import {ClientLog} from '@/client/utils/ClientLog';
import {fetchLogs} from '@/client/utils/fetchLogs';
import {latestLoggedGeneration} from '@/client/utils/generationLog';

const BOTTOM_SCROLL_THRESHOLD = 24; // Roughly one line of log text.

type Refs = {
  messageInspector: InstanceType<typeof LogMessageInspector>;
};

type LogPanelModel = {
  log: ClientLog,
  selectedGeneration: number,
  showScrollToBottomButton: boolean,
  // Where the panel scrolled to when a generation was clicked. That generation stays
  // selected while the panel is still there. Undefined after a scroll or a new message.
  clickedScrollTop: number | undefined,
};

export default defineComponent({
  name: 'LogPanel',
  props: {
    viewModel: {
      type: Object as () => ViewModel,
      required: true,
    },
    step: {
      type: Number,
      required: false,
      default: 0,
    },
    /** The judge's log keeps the lines that rewinds hid, dimmed. */
    showUndone: {
      type: Boolean,
      default: false,
    },
    /**
     * A replay's log up to the move shown. Given, the panel keeps to these lines, and fetches none, because the
     * game's own log goes on past this move.
     */
    replayLog: {
      type: Array as () => Array<LogMessage>,
      default: undefined,
    },
  },
  data(): LogPanelModel {
    return {
      log: ClientLog.for(this.viewModel.id),
      selectedGeneration: 1,
      showScrollToBottomButton: false,
      clickedScrollTop: undefined,
    };
  },
  components: {
    LogMessageComponent,
    LogMessageInspector,
    LogGenerationList,
  },
  emits: ['spaceClicked'],
  watch: {
    viewModel(): void {
      if (this.viewModel.id !== this.log.id) {
        this.log = ClientLog.for(this.viewModel.id);
      }
      this.updateLog();
    },
    showUndone(): void {
      this.updateLog();
    },
    replayLog(): void {
      this.showChange(this.isNearBottom());
      this.updateLog();
    },
  },
  methods: {
    messageClicked(message: LogMessage) {
      this.typedRefs.messageInspector.show(message);
    },
    /* The generation `message` starts, if it starts one. A line that a rewind hid is from another line of play, so it starts none. */
    generationStarted(message: LogMessage): number | undefined {
      return message.undone !== true && message.type === LogMessageType.NEW_GENERATION ? Number(message.data[0]?.value) : undefined;
    },
    generationElements(): Array<HTMLElement> {
      return Array.from(this.scrollablePanel?.querySelectorAll<HTMLElement>('[data-generation]') ?? []);
    },
    selectGeneration(gen: number): void {
      this.selectedGeneration = gen;
      const panel = this.scrollablePanel;
      if (panel === null) {
        return;
      }
      if (gen === 1) {
        panel.scrollTop = 0;
      } else {
        const element = this.generationElements().find((e) => Number(e.dataset.generation) === gen);
        if (element !== undefined) {
          panel.scrollTop += element.getBoundingClientRect().top - panel.getBoundingClientRect().top;
        }
      }
      this.clickedScrollTop = panel.scrollTop;
    },
    async updateLog(): Promise<void> {
      if (this.replayLog !== undefined) {
        return;
      }
      const log = this.log;
      const update = await fetchLogs(this.viewModel, log.cursor, this.showUndone);
      if (update === undefined) {
        return;
      }
      const follow = this.isNearBottom();
      if (!log.apply(update)) {
        return;
      }
      if (getPreferences().enable_sounds && window.location.search.includes('experimental=1') ) {
        SoundManager.newLog();
      }
      await this.showChange(follow);
    },
    /* Moves the panel after its lines have changed. `follow`: it was at the end before. */
    async showChange(follow: boolean): Promise<void> {
      await this.$nextTick();
      this.clickedScrollTop = undefined;
      if (follow) {
        this.scrollToEnd();
      } else {
        this.updateScrollState();
      }
    },
    scrollToEnd() {
      const scrollablePanel = this.scrollablePanel;
      if (scrollablePanel !== null) {
        scrollablePanel.scrollTop = scrollablePanel.scrollHeight;
        this.clickedScrollTop = undefined;
        this.updateScrollState();
      }
    },
    updateScrollState(): void {
      this.showScrollToBottomButton = !this.isNearBottom();
      if (this.clickedScrollTop !== undefined && this.scrollablePanel?.scrollTop === this.clickedScrollTop) {
        return;
      }
      this.clickedScrollTop = undefined;
      this.selectedGeneration = this.lowestVisibleGeneration();
    },
    /* The generation of the lowest message on the screen. */
    lowestVisibleGeneration(): number {
      const panel = this.scrollablePanel;
      if (panel === null || this.messages.length === 0) {
        return this.generation;
      }
      const bottom = panel.getBoundingClientRect().bottom;
      const element = this.generationElements().findLast((e) => {
        const rect = e.getBoundingClientRect();
        // A message counts once at least half of it is showing.
        return rect.top + rect.height / 2 <= bottom;
      });
      return element === undefined ? 1 : Number(element.dataset.generation);
    },
    isNearBottom(): boolean {
      const scrollablePanel = this.scrollablePanel;
      if (scrollablePanel === null) {
        return true;
      }
      const remaining = scrollablePanel.scrollHeight - scrollablePanel.clientHeight - scrollablePanel.scrollTop;
      return remaining <= BOTTOM_SCROLL_THRESHOLD;
    },
  },
  computed: {
    typedRefs(): Refs {
      return this.$refs as unknown as Refs;
    },
    messages(): ReadonlyArray<LogMessage> {
      return this.replayLog ?? this.log.messages;
    },
    /**
     * The newest generation to show. A replayed board can be a generation ahead of its log: loading the save at the
     * end of a generation runs production, and the log announces the next generation only after it.
     */
    generation(): number {
      const shown = this.viewModel.game.generation;
      return this.replayLog === undefined ? shown : Math.min(shown, latestLoggedGeneration(this.replayLog));
    },
    lastSoloGeneration(): number | undefined {
      const {game} = this.viewModel;
      return game.mode === 'multiplayer' ? undefined : game.lastSoloGeneration;
    },
    titleClasses(): string {
      const classes = ['log-title'];
      classes.push(playerColorClass(this.viewModel.color, 'shadow'));
      return classes.join(' ');
    },
    scrollablePanel(): HTMLElement | null {
      return document.getElementById('logpanel-scrollable');
    },
  },
  mounted() {
    this.selectedGeneration = this.generation;
    this.scrollToEnd();
    this.updateLog();
  },
});

</script>
