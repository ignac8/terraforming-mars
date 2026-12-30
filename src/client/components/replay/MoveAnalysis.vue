<template>
  <div class="move-analysis bot-thoughts">
    <p v-if="reply?.status === 'busy'" v-i18n>{{ reply.reason }}</p>
    <button v-if="reply === undefined || reply.status === 'busy'" class="move-analysis-ask" type="button" :disabled="isAsking" @click="ask">
      <span class="bot-thought-name" :class="playerColorClass(color, 'bg')">{{ name }}</span>
      <span v-i18n>What would the computer player have done?</span>
    </button>
    <p v-else-if="reply.status === 'thinking'" role="status" v-i18n>The computer player is thinking. This can take a minute.</p>
    <p v-else-if="reply.status === 'cannot'" v-i18n>{{ reply.reason }}</p>
    <template v-else>
      <div v-for="(analysis, i) in reply.analyses" :key="i" class="bot-thought">
        <div class="bot-thought-title">
          <span class="bot-thought-name" :class="playerColorClass(color, 'bg')">{{ name }}</span>
          <span v-if="words.question(analysis.thought) !== undefined">{{ words.question(analysis.thought) }}</span>
        </div>
        <p><GradeBadge :grade="MoveGrader.grade(analysis)" :value="words.value(analysis)" /></p>
        <p class="bot-thought-made">{{ words.verdict(analysis) }}</p>
        <p v-if="analysis.later" v-i18n>The move of the computer player was made later in the same generation, so only the order differs. That counts as an inaccuracy at most.</p>
        <p v-if="words.difference(analysis.thought) !== undefined">{{ words.difference(analysis.thought) }}</p>
        <table v-if="analysis.thought.moves[0].odds !== undefined">
          <thead>
            <tr>
              <th v-i18n>Move</th>
              <th v-if="words.knowsChance(analysis.thought)" v-i18n>Chance to win</th>
              <th v-i18n>Points</th>
              <th v-i18n>Place</th>
              <th v-i18n>Games</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, j) in words.rows(analysis.thought)" :key="j" :class="{'bot-thought-made': j === analysis.played}">
              <td>{{ row.move }} <span v-if="j === analysis.played" v-i18n>(played)</span></td>
              <td v-if="words.knowsChance(analysis.thought)">{{ row.win }}</td>
              <td>{{ row.points }}</td>
              <td>{{ row.place }}</td>
              <td>{{ row.games }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="hasValue" v-i18n>Points of lead are what a move gained or cost in lead over the best opponent, counted as in a close game.</p>
      <p v-if="hasChance" v-i18n>The chance to win is corrected by how often computer players won against each other in test games.</p>
      <p v-i18n>After this move computer players play for everyone, so a plan of several moves can look worse than it was.</p>
    </template>
    <div v-if="error !== undefined" class="replay-error">{{ error }}</div>
  </div>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import GradeBadge from '@/client/components/replay/GradeBadge.vue';
import {BotThoughtWords} from '@/client/utils/BotThoughtWords';
import {translateRefusal} from '@/client/utils/fetchReplay';
import {getPlayerName} from '@/client/utils/modelUtils';
import {MoveAnalyses} from '@/client/utils/MoveAnalyses';
import {HARDEST_BOT_LEVEL} from '@/common/bot/BotLevel';
import {MoveAnalysisReply} from '@/common/bot/MoveAnalysis';
import {MoveGrader} from '@/common/bot/MoveGrader';
import {Color} from '@/common/Color';
import {ViewModel} from '@/common/models/PlayerModel';
import {playerColorClass} from '@/common/utils/utils';

const ASK_AGAIN_MS = 2000;

// Asks what the computer player would have done in the place of a person, and shows it.
const props = defineProps<{
  analyses: MoveAnalyses,
  viewModel: ViewModel,
  /** The save of the move. */
  saveId: number,
  /** The person who made the move. */
  color: Color,
}>();

const reply = ref<MoveAnalysisReply | undefined>(props.analyses.get(props.saveId, props.color));
const isAsking = ref(false);
const error = ref<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
let isGone = false;

const words = computed(() => new BotThoughtWords(props.viewModel, [HARDEST_BOT_LEVEL]));
const name = computed(() => getPlayerName(props.viewModel, props.color) ?? props.color);
const hasChance = computed(() => reply.value?.status === 'done' &&
  reply.value.analyses.some(({thought}) => thought.moves[0].odds !== undefined && words.value.knowsChance(thought)));

const hasValue = computed(() => reply.value?.status === 'done' && reply.value.analyses.some((analysis) => words.value.value(analysis) !== undefined));

async function ask() {
  isAsking.value = true;
  error.value = undefined;
  try {
    reply.value = await props.analyses.ask(props.saveId, props.color);
    if (reply.value.status === 'thinking' && !isGone) {
      timer = setTimeout(ask, ASK_AGAIN_MS);
    }
  } catch (e) {
    reply.value = undefined;
    error.value = translateRefusal(e instanceof Error ? e.message : String(e));
  } finally {
    isAsking.value = false;
  }
}

onMounted(() => {
  if (reply.value?.status === 'thinking') {
    void ask();
  }
});

onBeforeUnmount(() => {
  isGone = true;
  clearTimeout(timer);
});
</script>
