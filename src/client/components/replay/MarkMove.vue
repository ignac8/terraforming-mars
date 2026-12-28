<template>
  <div class="mark-move">
    <button v-if="!isOpen && answer === undefined" class="mark-move-open" type="button" @click="open" v-i18n>Bad move?</button>

    <template v-else-if="!isOpen && answer !== undefined">
      <div><span v-i18n>Marked as a bad move. Better:</span> {{ better(answer.better) }}</div>
      <div v-if="answer.text !== undefined" class="mark-move-text">{{ answer.text }}</div>
      <div class="mark-move-buttons">
        <button class="mark-move-open" type="button" :disabled="isSending" @click="open" v-i18n>Change</button>
        <button class="mark-move-take-back" type="button" :disabled="isSending" @click="takeBack" v-i18n>Take back</button>
      </div>
    </template>

    <form v-else @submit.prevent="send">
      <fieldset>
        <legend v-i18n>What would have been better?</legend>
        <label v-for="place in places" :key="place" class="mark-move-option">
          <input type="radio" :name="`better-${saveId}-${index}`" :value="place" v-model="choice">
          <span>{{ better(place) }}</span>
        </label>
      </fieldset>
      <input
        v-model="text"
        class="mark-move-input"
        type="text"
        :maxlength="MOST_MARK_LETTERS"
        :placeholder="$t('Why? (optional)')"
        :aria-label="$t('Why? (optional)')">
      <div class="mark-move-buttons">
        <button class="mark-move-send" type="submit" :disabled="isSending || choice === undefined" v-i18n>Send</button>
        <button class="mark-move-cancel" type="button" @click="isOpen = false" v-i18n>Cancel</button>
      </div>
    </form>

    <div v-if="error !== undefined" class="replay-error">{{ error }}</div>
  </div>
</template>

<script setup lang="ts">
import {computed, ref} from 'vue';
import {translateText} from '@/client/directives/i18n';
import {BotThoughtWords} from '@/client/utils/BotThoughtWords';
import {translateRefusal} from '@/client/utils/fetchReplay';
import {MoveMarks} from '@/client/utils/MoveMarks';
import {BotThought} from '@/common/bot/BotThought';
import {MOST_MARK_LETTERS} from '@/common/replay/MoveMark';

const ELSE = 0;

// Lets the viewer of a replay say that a move of a bot was bad and what would have been better.
const props = defineProps<{
  marks: MoveMarks,
  /** The save of the move. */
  saveId: number,
  /** The place of `thought` among the thoughts of the move. */
  index: number,
  thought: BotThought,
  words: BotThoughtWords,
}>();

const answer = ref(props.marks.get(props.saveId, props.index));
const isOpen = ref(false);
const isSending = ref(false);
/** The place of the better move among those of the thought, or `ELSE`. */
const choice = ref<number>();
const text = ref('');
const error = ref<string>();

const places = computed(() => [...props.thought.moves.keys()].slice(1).concat(ELSE));

function better(place: number | undefined): string {
  const move = place === undefined || place === ELSE ? undefined : props.thought.moves[place];
  return move === undefined ? translateText('Something else') : props.words.move(move);
}

function open(): void {
  choice.value = answer.value === undefined ? undefined : answer.value.better ?? ELSE;
  text.value = answer.value?.text ?? '';
  isOpen.value = true;
}

async function trySending(request: () => Promise<void>): Promise<void> {
  isSending.value = true;
  error.value = undefined;
  try {
    await request();
    answer.value = props.marks.get(props.saveId, props.index);
    isOpen.value = false;
  } catch (err) {
    error.value = translateRefusal(err instanceof Error ? err.message : String(err));
  } finally {
    isSending.value = false;
  }
}

function send(): Promise<void> {
  const better = choice.value === ELSE ? undefined : choice.value;
  return trySending(() => props.marks.mark(props.saveId, props.index, {better, text: text.value.trim() || undefined}));
}

function takeBack(): Promise<void> {
  return trySending(() => props.marks.takeBack(props.saveId, props.index));
}
</script>
