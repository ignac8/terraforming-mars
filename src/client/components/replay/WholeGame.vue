<template>
  <div class="whole-game bot-thoughts">
    <template v-if="summary !== undefined && summary.seen + Number(reply?.status === 'thinking') > 0">
      <div class="bot-thought-title"><span class="bot-thought-name" :class="playerColorClass(color, 'bg')">{{ name }}</span></div>
      <p v-if="reply?.status !== 'done'" :role="reply?.status === 'thinking' ? 'status' : undefined">{{ words.progress(summary, reply?.status === 'thinking') }}</p>
      <ul class="whole-game-grades">
        <li v-for="grade in MOVE_GRADES" :key="grade"><GradeBadge :grade="grade" />: {{ summary.grades[grade] }}</li>
      </ul>
      <p>{{ words.average(summary) }}</p>
      <p v-i18n>Points of lead are what a move gained or cost in lead over the best opponent, counted as in a close game.</p>
      <p v-if="summary.differences.length > 0" class="bot-thought-made" v-i18n>The largest differences:</p>
      <ol class="whole-game-differences">
        <li v-for="{saveId, analysis, more, number} in differences" :key="saveId">
          <button type="button" @click="emit('select', saveId)"><GradeBadge :grade="MoveGrader.grade(analysis)" :value="words.value(analysis)" /> {{ words.instead(number, analysis, more) }}</button>
        </li>
      </ol>
      <p v-i18n>After this move computer players play for everyone, so a plan of several moves can look worse than it was.</p>
    </template>
    <p v-if="reply?.status === 'busy' || reply?.status === 'cannot'" v-i18n>{{ reply.reason }}</p>
    <button v-if="reply === undefined || reply.status === 'busy' || reply.status === 'partial'" class="move-analysis-ask" type="button" :disabled="isAsking" @click="ask">
      <span class="bot-thought-name" :class="playerColorClass(color, 'bg')">{{ name }}</span>
      <span v-if="summary !== undefined && summary.seen > 0" v-i18n>Go on with the other moves</span>
      <span v-else v-i18n>Go through all moves</span>
    </button>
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
import {WholeGameReply} from '@/common/bot/MoveAnalysis';
import {MOVE_GRADES, MoveGrader} from '@/common/bot/MoveGrader';
import {Color} from '@/common/Color';
import {ViewModel} from '@/common/models/PlayerModel';
import {ReplayMove} from '@/common/replay/ReplayModel';
import {playerColorClass} from '@/common/utils/utils';

const ASK_AGAIN_MS = 10_000;

// Lets the computer player go through all moves of a person, and lists those where it would clearly have done something else.
const props = defineProps<{
  analyses: MoveAnalyses,
  viewModel: ViewModel,
  /** The person whose moves they are. */
  color: Color,
  /** Those of the replay, for their numbers. */
  moves: ReadonlyArray<ReplayMove>,
}>();

const emit = defineEmits<{select: [saveId: number]}>();

const reply = ref<WholeGameReply | undefined>(props.analyses.getWholeGame(props.color));
const isAsking = ref(false);
const error = ref<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
let isGone = false;

const words = computed(() => new BotThoughtWords(props.viewModel, [HARDEST_BOT_LEVEL]));
const name = computed(() => getPlayerName(props.viewModel, props.color) ?? props.color);
const summary = computed(() => reply.value !== undefined && 'summary' in reply.value ? reply.value.summary : undefined);
const differences = computed(() => (summary.value?.differences ?? []).map(({saveId, analyses, clearest, more}) =>
  ({saveId, analysis: analyses[clearest], more, number: props.moves.findIndex((move) => move.saveId === saveId) + 1})));

async function ask() {
  isAsking.value = true;
  error.value = undefined;
  try {
    reply.value = await props.analyses.askWholeGame(props.color);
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
