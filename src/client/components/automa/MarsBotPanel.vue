<!-- MarsBot's tracks, shown under its row in the player overview. -->
<template>
  <div class="marsbot-panel">
    <h2 class="marsbot-title" v-i18n>MarsBot tracks</h2>
    <div v-if="marsBot.corpDescription" class="marsbot-corp-desc" v-i18n>{{ marsBot.corpDescription }}</div>
    <div v-if="showVp" class="marsbot-vp-sources">
      <span v-for="source in vpSources" :key="source.label" class="marsbot-vp-source"><span v-i18n>{{ source.label }}</span> <b>{{ source.vp }}</b></span>
    </div>
    <div class="marsbot-tracks">
      <div v-for="(track, trackIndex) in marsBot.tracks" :key="trackIndex" class="marsbot-track">
        <div class="marsbot-track-label">
          <div v-for="tag in track.tags" :key="tag" class="marsbot-tag tooltip tooltip-bottom" :class="'tag-' + tag" :data-tooltip="$t(tag)"></div>
          <div v-for="production in track.productions" :key="production" class="marsbot-prod tooltip tooltip-bottom" :class="'marsbot-prod--' + production" :data-tooltip="$t(production)"></div>
        </div>
        <span class="marsbot-track-pos">{{ track.position }}</span>
        <div class="marsbot-track-squares">
          <div
            v-for="i in trackLength(track)"
            :key="i"
            class="marsbot-square"
            :class="{
              filled: i <= track.position,
              'cube-white': hasCube(trackIndex, i, 'white'),
              'cube-black': hasCube(trackIndex, i, 'black'),
              'cube-credit': hasCube(trackIndex, i, 'credit'),
              'has-action': getAction(track, i) !== undefined,
            }"
            :title="getActionTooltip(track, i)"
          >
            <template v-for="icon in actionIcon(track, i)" :key="icon.className">
              <span class="marsbot-action-icon" :class="icon.className">{{ icon.text }}</span>
              <span v-if="icon.count" class="marsbot-action-count">{{ icon.count }}</span>
            </template>
          </div>
        </div>
      </div>
    </div>
    <div v-if="marsBot.shippingBoard" class="marsbot-shipping-board">
      <div class="marsbot-shipping-board-title" v-i18n>Shipping Board</div>
      <span v-for="(amount, colony) in marsBot.shippingBoard" :key="colony" class="marsbot-shipping-area">
        <span v-i18n>{{ colony }}</span>: <b>{{ amount }}</b>
      </span>
    </div>
  </div>
</template>

<script lang="ts">
import {defineComponent} from 'vue';
import {CubeType, TrackAction} from '@/common/automa/AutomaTypes';
import {MarsBotModel, MarsBotTrackModel} from '@/common/models/MarsBotModel';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {translateTextWithParams} from '@/client/directives/i18n';

const ACTION_LABELS: Partial<Record<TrackAction, string>> = {
  'greenery': 'Place greenery',
  'ocean': 'Place ocean',
  'city': 'Place city',
  'temperature': 'Raise temperature',
  'temperature2': 'Raise temperature 2 steps',
  'milestone': 'Claim milestone',
  'award': 'Fund award',
  'advance': 'Advance 1 more',
  'venus': 'Raise Venus',
  'venus2': 'Raise Venus 2 steps',
  'floater': 'Gain 1 floater',
  'floater2': 'Gain 2 floaters',
  'colony': 'Place colony',
};

/** Actions drawn with their one-step icon and a "2". */
const TWO_STEP_ACTIONS: ReadonlyArray<TrackAction> = ['temperature2', 'venus2', 'floater2'];

/** Text shown in place of an icon. */
const ACTION_TEXT: Partial<Record<TrackAction, string>> = {
  'milestone': 'M',
  'award': 'A',
  'advance': '»',
};

/** An action square's icon. */
type ActionIcon = {className: string, text: string, count: string};

export default defineComponent({
  name: 'MarsBotPanel',
  props: {
    player: {
      type: Object as () => PublicPlayerModel,
      required: true,
    },
    marsBot: {
      type: Object as () => MarsBotModel,
      required: true,
    },
    showVp: {
      type: Boolean,
      required: true,
    },
  },
  computed: {
    vpSources(): Array<{label: string, vp: number}> {
      const breakdown = this.player.victoryPointsBreakdown;
      return [
        {label: 'TR', vp: breakdown.terraformRating},
        {label: 'Milestones', vp: breakdown.milestones},
        {label: 'Awards', vp: breakdown.awards},
        {label: 'Greenery', vp: breakdown.greenery},
        {label: 'Cities', vp: breakdown.city},
        ...breakdown.detailsCards.map((line) => ({label: line.cardName, vp: line.victoryPoint})),
      ].filter((source) => source.vp);
    },
  },
  methods: {
    hasCube(trackIndex: number, position: number, cubeType: CubeType): boolean {
      return this.marsBot.trackCubes?.some((cube) => cube.trackIndex === trackIndex && cube.position === position && cube.cubeType === cubeType) === true;
    },
    trackLength(track: MarsBotTrackModel): number {
      return track.layout ? track.layout.length - 1 : 18;
    },
    getAction(track: MarsBotTrackModel, position: number): TrackAction | undefined {
      if (!track.layout) {
        return undefined;
      }
      // JSON sends the empty squares as null.
      return track.layout[position] ?? undefined;
    },
    /*
     * Lists the icon of the action at `position`: one icon, or none on a square without an action.
     *
     * A list so the template can bind it with v-for instead of calling getAction again.
     */
    actionIcon(track: MarsBotTrackModel, position: number): Array<ActionIcon> {
      const action = this.getAction(track, position);
      if (action === undefined) {
        return [];
      }
      return [{className: this.actionClass(action), text: ACTION_TEXT[action] ?? '', count: this.actionCount(action)}];
    },
    /*
     * Names the CSS class that picks the action's icon.
     *
     * A track advance takes the tag's own class, `tag-<tag>`.
     */
    actionClass(action: TrackAction): string {
      if (action.startsWith('tag_')) {
        return 'tag-' + action.slice(4);
      }
      if (this.trSteps(action) !== undefined) {
        return 'marsbot-action-icon--tr';
      }
      if (TWO_STEP_ACTIONS.includes(action)) {
        return 'marsbot-action-icon--' + action.slice(0, -1);
      }
      return 'marsbot-action-icon--' + action;
    },
    /* Numbers the corner of the action's square: its TR steps, 2 for a two-step action, or nothing. */
    actionCount(action: TrackAction): string {
      return this.trSteps(action) ?? (TWO_STEP_ACTIONS.includes(action) ? '2' : '');
    },
    /* Gets the TR steps of a `tr<n>` action. Undefined for any other action. */
    trSteps(action: TrackAction): string | undefined {
      return /^tr(\d)$/.exec(action)?.[1];
    },
    getActionTooltip(track: MarsBotTrackModel, position: number): string {
      const action = this.getAction(track, position);
      if (!action) {
        return translateTextWithParams('Position ${0}', [String(position)]);
      }
      if (action.startsWith('tag_')) {
        return translateTextWithParams('Advance ${0} track', [this.$t(action.slice(4))]);
      }
      const steps = this.trSteps(action);
      if (steps !== undefined) {
        return translateTextWithParams('Raise TR +${0}', [steps]);
      }
      const label = ACTION_LABELS[action];
      return label ? this.$t(label) : action;
    },
  },
});
</script>

<style scoped lang="less">
.marsbot-panel {
  background: @bg_main;
  border: 1px solid rgba(170, 170, 170, 0.6);
  border-radius: 4px;
  padding: 10px 12px;
  margin: 8px 0;
  color: @text_main;
  display: block;
  width: fit-content;
  max-width: 100%;
  font-family: @font_family_main;
  text-shadow: 1px 1px 1px @grey_900;
}
.marsbot-title {
  font-family: @font_family_main;
  margin: 0 0 6px 0;
  font-size: 16px;
  color: #ffcc64;
  text-transform: uppercase;
  letter-spacing: 1px;
}
.marsbot-corp-desc {
  font-size: 12px;
  color: #aaa;
  font-style: italic;
  margin-bottom: 6px;
  contain: inline-size;
}
.marsbot-vp-sources {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  font-size: 12px;
  color: #aaa;
  margin-bottom: 8px;
  // Wraps to the tracks' width instead of widening the overview (and so both rows).
  contain: inline-size;
}
.marsbot-vp-source b {
  color: @text_main;
  font-weight: normal;
  font-family: Prototype, monospace;
}
// One grid for all rows, so the squares start on the same column whatever the label width.
.marsbot-tracks {
  display: grid;
  grid-template-columns: max-content max-content max-content;
  align-items: center;
  gap: 3px 8px;
}
.marsbot-track {
  display: contents;
}
.marsbot-track-label {
  display: flex;
  gap: 2px;
  align-items: center;
}
.marsbot-tag {
  width: 22px;
  height: 22px;
  border-radius: @radius_circle;
  background-size: cover !important;
  background-position: center !important;
  box-shadow: 0 0 2px #000;
}
.marsbot-prod {
  width: 20px;
  height: 20px;
  margin-left: 4px;
  background: center / contain no-repeat;
  outline: 2px solid #8b5a2b;
  outline-offset: -1px;
  border-radius: 2px;
}
.marsbot-prod--megacredits { background-image: url(/assets/resources/megacredit.png); }
.marsbot-prod--steel { background-image: url(/assets/resources/steel.png); }
.marsbot-prod--titanium { background-image: url(/assets/resources/titanium.png); }
.marsbot-prod--plants { background-image: url(/assets/resources/plant.png); }
.marsbot-prod--energy { background-image: url(/assets/resources/power.png); }
.marsbot-prod--heat { background-image: url(/assets/resources/heat.png); }
.marsbot-track-pos {
  font-family: Prototype, monospace;
  font-size: 14px;
  color: #ffcc64;
  min-width: 18px;
  text-align: right;
}
.marsbot-track-squares {
  display: flex;
  gap: 2px;
}
.marsbot-square {
  width: 24px;
  height: 24px;
  box-sizing: border-box;
  border: 1px solid #555;
  border-radius: 3px;
  background: @grey_900;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}
.marsbot-square.has-action {
  border-color: #777;
}
.marsbot-square.filled {
  background: @bg_action;
  border-color: @border_action;
}
.marsbot-square.cube-white {
  border-color: #fff;
  box-shadow: inset 0 0 0 2px #fff;
}
// The light outline keeps a black cube visible on the dark board.
.marsbot-square.cube-black {
  border-color: #c8c8c8;
  box-shadow: inset 0 0 0 3px #000;
}
.marsbot-square.cube-credit {
  border-color: #ffcc64;
  box-shadow: inset 0 0 0 2px #ffcc64;
}
.marsbot-square.filled.cube-white {
  background: #7b79e0;
}
.marsbot-square.filled.cube-black {
  background: #000;
}
// A colony cube can share a space with a corp's cube: a white ring around a black one.
.marsbot-square.cube-white.cube-black {
  border-color: #fff;
  box-shadow: inset 0 0 0 2px #fff, inset 0 0 0 5px #000;
}
.marsbot-square.filled.cube-white.cube-black {
  background: #7b79e0;
}
.marsbot-square.filled.cube-credit {
  background: #d4a017;
}
.marsbot-action-icon {
  width: 19px;
  height: 19px;
  // Longhands, so that the tag classes of cards.less keep their image.
  background-position: center;
  background-size: contain;
  background-repeat: no-repeat;
  opacity: 0.55;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: Prototype, monospace;
  font-size: 11px;
  color: #888;
}
.marsbot-square.filled .marsbot-action-icon {
  opacity: 1;
  color: @text_action;
}
.marsbot-action-count {
  position: absolute;
  right: 1px;
  bottom: -1px;
  font-family: Prototype, monospace;
  font-size: 10px;
  color: #fff;
  text-shadow: 0 0 2px #000, 0 0 2px #000;
}
.marsbot-action-icon--greenery { background-image: url(/assets/tiles/greenery_no_O2.png); }
.marsbot-action-icon--ocean { background-image: url(/assets/tiles/ocean.png); }
.marsbot-action-icon--city { background-image: url(/assets/tiles/city.png); }
.marsbot-action-icon--colony { background-image: url(/assets/tiles/colony.png); }
.marsbot-action-icon--temperature { background-image: url(/assets/global-parameters/temperature.png); }
.marsbot-action-icon--venus { background-image: url(/assets/global-parameters/venus.png); }
.marsbot-action-icon--floater { background-image: url(/assets/resources/floater.png); }
.marsbot-action-icon--tr { background-image: url(/assets/resources/tr.png); }
.marsbot-action-icon--milestone,
.marsbot-action-icon--award {
  width: auto;
  height: auto;
  padding: 0 2px;
  border-radius: 2px;
  background: #ffcc64;
  color: @grey_900;
  text-shadow: none;
}
.marsbot-square.filled .marsbot-action-icon--milestone,
.marsbot-square.filled .marsbot-action-icon--award {
  color: @grey_900;
}
.marsbot-shipping-board {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 14px;
  margin-top: 10px;
  font-size: 14px;
  color: #ccc;
  // Wraps to the tracks' width instead of widening the overview (and so both rows).
  contain: inline-size;
}
.marsbot-shipping-board-title {
  font-size: 12px;
  color: #aaa;
  text-transform: uppercase;
  letter-spacing: 1px;
}
.marsbot-shipping-area b {
  color: #ffcc64;
  font-family: Prototype, monospace;
}
</style>
