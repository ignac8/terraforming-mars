<template>
  <div>
    <div v-if="showtitle === true">{{ $t(playerinput.title) }}</div>
    <label v-for="player in (playerinput.players || [])" :key="player" class="form-radio form-inline">
      <input type="radio" v-model="selectedPlayer" :value="player">
      <i class="form-icon"></i>
      <SelectPlayerRow :player="getPlayer(player)" :fallbackName="playerView.game?.marsBot?.name" />
      <span v-if="playerinput.markSelf && player === playerView.thisPlayer.color">{{ ' ' + $t('(you)') }}</span>
    </label>
    <AppButton v-if="showsave === true" size="big" @click="saveData" :title="$t(playerinput.buttonLabel)" />
  </div>
</template>

<script lang="ts">

import {defineComponent} from 'vue';
import AppButton from '@/client/components/common/AppButton.vue';
import {SelectPlayerModel} from '@/common/models/PlayerInputModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import SelectPlayerRow from '@/client/components/SelectPlayerRow.vue';
import {SelectPlayerResponse} from '@/common/inputs/InputResponse';
import {Color, ColorWithNeutral} from '@/common/Color';
import {serverColor} from '@/client/utils/localColors';
import {getPlayer} from '@/client/utils/modelUtils';

type DataModel = {
  selectedPlayer: ColorWithNeutral | undefined;
}

export default defineComponent({
  name: 'SelectPlayer',
  props: {
    playerView: {
      type: Object as () => PlayerViewModel,
      required: true,
    },
    playerinput: {
      type: Object as () => SelectPlayerModel,
      required: true,
    },
    onsave: {
      type: Function as unknown as () => (out: SelectPlayerResponse) => void,
      required: true,
    },
    showsave: {
      type: Boolean,
    },
    showtitle: {
      type: Boolean,
    },
  },
  data(): DataModel {
    // Against MarsBot every player choice is an attack, so it defaults to MarsBot.
    const marsBotColor = this.playerView.game?.marsBot?.color;
    return {
      selectedPlayer: marsBotColor !== undefined && this.playerinput.players.includes(marsBotColor) ? marsBotColor : undefined,
    };
  },
  components: {
    SelectPlayerRow,
    AppButton,
  },
  methods: {
    // Undefined for MarsBot, which is not in the player list.
    getPlayer(color: Color) {
      return getPlayer(this.playerView, color);
    },
    saveData() {
      if (this.selectedPlayer === undefined) {
        return;
      }
      this.onsave({type: 'player', player: serverColor(this.selectedPlayer)});
    },
  },
});

</script>
