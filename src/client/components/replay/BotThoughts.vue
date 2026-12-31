<template>
  <div class="bot-thoughts">
    <div v-for="({color, thought}, i) in thoughts" :key="i" class="bot-thought">
      <div class="bot-thought-title">
        <span class="bot-thought-name" :class="playerColorClass(color, 'bg')">{{ getPlayerName(viewModel, color) ?? color }}</span>
        <span v-if="words.question(thought) !== undefined">{{ words.question(thought) }}</span>
      </div>
      <div class="bot-thought-made">{{ words.move(thought.moves[0]) }}</div>
      <MarkMove v-if="marks !== undefined" :key="saveId" :marks="marks" :saveId="saveId" :index="i" :thought="thought" :words="words" />
      <p v-for="(reason, j) in words.reasons(thought)" :key="j">{{ reason }}</p>
      <p>{{ words.effort(thought) }}</p>
      <table v-if="thought.moves[0].odds !== undefined">
        <thead>
          <tr>
            <th v-i18n>Move</th>
            <th v-if="words.showsChance" v-i18n :title="words.chance(thought)">Chance to win</th>
            <th v-i18n>Points</th>
            <th v-i18n>Place</th>
            <th v-i18n>Games</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, j) in words.rows(thought)" :key="j" :class="{'bot-thought-made': j === 0}">
            <td>{{ row.move }}</td>
            <td v-if="words.showsChance">{{ row.win }}</td>
            <td>{{ row.points }}</td>
            <td>{{ row.place }}</td>
            <td>{{ row.games }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import {computed} from 'vue';
import MarkMove from '@/client/components/replay/MarkMove.vue';
import {BotThoughtWords} from '@/client/utils/BotThoughtWords';
import {getPlayerName} from '@/client/utils/modelUtils';
import {MoveMarks} from '@/client/utils/MoveMarks';
import {ViewModel} from '@/common/models/PlayerModel';
import {ReplayThought} from '@/common/replay/ReplayModel';
import {playerColorClass} from '@/common/utils/utils';

// What bots thought about the selected move of a replay: the moves they considered and why it was this one.
const props = defineProps<{
  thoughts: ReadonlyArray<ReplayThought>,
  viewModel: ViewModel,
  /** The save of the move. */
  saveId: number,
  /** The marks of bad moves in this replay. Without them the viewer can't mark any. */
  marks?: MoveMarks,
}>();

const words = computed(() => new BotThoughtWords(props.viewModel));
</script>
