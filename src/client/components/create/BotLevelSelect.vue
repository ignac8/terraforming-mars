<template>
  <div class="bot-level">
    <label>
      <span v-i18n>Level</span>
      <select class="form-select form-inline" v-model="level" data-test="bot-level">
        <option v-for="(one, i) in BOT_LEVELS" :key="i" :value="i + 1">{{ i + 1 }}. {{ $t(one.name) }}</option>
      </select>
    </label>
    <div class="bot-level-note" data-test="bot-level-description">{{ $t(BOT_LEVELS[level - 1].description) }}</div>
    <AppButton v-if="levels.some((other) => other !== level)" title="Same level for all" size="tiny" data-test="same-bot-level" @click="emit('set-all', level)" />
  </div>
</template>

<script setup lang="ts">
import AppButton from '@/client/components/common/AppButton.vue';
import {BOT_LEVELS, BotLevel, HARDEST_BOT_LEVEL} from '@/common/bot/BotLevel';

// How well one computer player will play, with a way to give its level to all of them.
const level = defineModel<BotLevel>({default: HARDEST_BOT_LEVEL});

defineProps<{
  /** The levels of all computer players of the new game. */
  levels: ReadonlyArray<BotLevel | undefined>,
}>();

const emit = defineEmits<{'set-all': [level: BotLevel]}>();
</script>

<style scoped>
.bot-level {
  margin-top: 10px;
}

.bot-level .form-select {
  color: #222;
}

/* The box of a player is as wide as its row of colors, and the texts wrap inside it. */
.bot-level-note {
  width: 0;
  min-width: 100%;
}
</style>
