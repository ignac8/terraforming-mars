<template>
  <div>
    <div class="card-cost" :class="{'visibility-hidden': amount === undefined, 'card-cost--rebalanced': printedCost !== undefined}" :title="printedCostTooltip">{{ amount }}</div>
    <template v-if="displayTwoCosts">
      <div class="card-cost-transition"></div>
      <div class="card-old-cost">{{ newCost }}</div>
    </template>
  </div>
</template>

<script lang="ts">

import {defineComponent} from 'vue';
import {getPreferences} from '@/client/utils/PreferencesManager';
import {translateTextWithParams} from '@/client/directives/i18n';

export default defineComponent({
  name: 'CardCost',
  props: {
    amount: {
      type: Number as () => number | undefined,
      default: undefined,
    },
    newCost: {
      type: Number as () => number | undefined,
      default: undefined,
    },
    /** The cost on the printed card, when the card rebalance changes it. */
    printedCost: {
      type: Number as () => number | undefined,
      default: undefined,
    },
  },
  computed: {
    printedCostTooltip(): string | undefined {
      return this.printedCost === undefined ? undefined : translateTextWithParams('Printed cost: ${0} M€', [String(this.printedCost)]);
    },
    displayTwoCosts(): boolean {
      const hideDiscount = getPreferences().hide_discount_on_cards;
      return this.newCost !== undefined && this.newCost !== this.amount && !hideDiscount;
    },
  },
});

</script>

