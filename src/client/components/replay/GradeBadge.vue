<template>
  <span class="move-grade" :class="'move-grade--' + grade"><span aria-hidden="true">{{ SIGNS[grade] }}</span> <span v-i18n>{{ WORDS[grade] }}</span><span v-if="value !== undefined"> ({{ value }})</span></span>
</template>

<script setup lang="ts">
import {MoveGrade} from '@/common/bot/MoveGrader';

const SIGNS: Record<MoveGrade, string> = {beats: '++', best: '+', good: '=', inaccuracy: '−', mistake: '−−', blunder: '−−−'};
const WORDS: Record<MoveGrade, string> = {
  beats: 'Better than the computer player',
  best: 'Best move',
  good: 'Good move',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
};

// The mark of a move of a person, as a sign and a word.
defineProps<{
  grade: MoveGrade,
  /** What the move gained or cost, in words. */
  value?: string,
}>();
</script>
