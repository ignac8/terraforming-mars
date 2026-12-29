import {shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import {fakePublicPlayerModel, fakeVictoryPointsBreakdown} from '../testHelpers';
import {Difficulty} from '@/common/automa/AutomaTypes';
import MarsBotPanel from '@/client/components/automa/MarsBotPanel.vue';
import {MarsBotModel, MarsBotTrackModel} from '@/common/models/MarsBotModel';
import {VictoryPointsBreakdown} from '@/common/game/VictoryPointsBreakdown';
import {Tag} from '@/common/cards/Tag';
import {ColonyName} from '@/common/colonies/ColonyName';
import {Difficulty} from '@/common/automa/AutomaTypes';

function mount(layout: MarsBotTrackModel['layout'], victoryPoints: Partial<VictoryPointsBreakdown> = {}, showVp = true, overrides: Partial<MarsBotModel> = {}) {
  const player = fakePublicPlayerModel({victoryPointsBreakdown: fakeVictoryPointsBreakdown(victoryPoints)});
  const marsBot: MarsBotModel = {
    difficulty: Difficulty.NORMAL,
    tracks: [{tags: [Tag.SCIENCE], position: 2, layout}],
    actionDeckSize: 0,
    bonusDeckSize: 0,
    instantWin: false,
    ...overrides,
  };
  return shallowMount(MarsBotPanel, {...globalConfig, props: {player, marsBot, showVp}});
}

describe('MarsBotPanel', () => {
  it('fills the track up to its position and marks the action squares', () => {
    // JSON turns the layout's empty squares into null.
    const wrapper = mount(JSON.parse(JSON.stringify([undefined, undefined, undefined, 'ocean'])));

    expect(wrapper.findAll('.marsbot-square').map((square) => square.classes().slice(1))).deep.eq([
      ['filled'],
      ['filled'],
      ['has-action'],
    ]);
  });

  for (const run of [
    {action: 'ocean', expected: {className: 'marsbot-action-icon--ocean', text: '', count: []}},
    {action: 'tag_space', expected: {className: 'tag-space', text: '', count: []}},
    {action: 'milestone', expected: {className: 'marsbot-action-icon--milestone', text: 'M', count: []}},
    {action: 'tr3', expected: {className: 'marsbot-action-icon--tr', text: '', count: ['3']}},
    {action: 'temperature2', expected: {className: 'marsbot-action-icon--temperature', text: '', count: ['2']}},
  ] as const) {
    it('draws the action ' + JSON.stringify(run), () => {
      const wrapper = mount([undefined, run.action]);

      const icon = wrapper.find('.marsbot-action-icon');
      expect(icon.classes()).includes(run.expected.className);
      expect(icon.text()).eq(run.expected.text);
      expect(wrapper.findAll('.marsbot-action-count').map((count) => count.text())).deep.eq(run.expected.count);
    });
  }

  it('describes each square in its tooltip', () => {
    const wrapper = mount([undefined, 'tag_space', 'tr3', 'ocean', undefined]);

    expect(wrapper.findAll('.marsbot-square').map((square) => square.attributes('title')))
      .deep.eq(['Advance space track', 'Raise TR +3', 'Place ocean', 'Position 4']);
  });

  it('lists the sources that score VP', () => {
    const detailsCards = [{cardName: 'Neural Instance', victoryPoint: 3}, {cardName: 'M€ to VP', victoryPoint: 4}];
    const wrapper = mount(undefined, {terraformRating: 20, awards: 5, detailsCards});

    expect(wrapper.findAll('.marsbot-vp-source').map((source) => source.text())).deep.eq(['TR 20', 'Awards 5', 'Neural Instance 3', 'M€ to VP 4']);
  });

  for (const run of [
    {corpDescription: 'Setup: +10 M€.', expected: ['Setup: +10 M€.']},
    {corpDescription: undefined, expected: []},
  ] as const) {
    it('describes the corporation, ' + JSON.stringify(run), () => {
      const wrapper = mount(undefined, {}, true, {corpDescription: run.corpDescription});

      expect(wrapper.findAll('.marsbot-corp-desc').map((desc) => desc.text())).deep.eq(run.expected);
    });
  }

  it('marks the spaces holding a cube', () => {
    const trackCubes = [
      {trackIndex: 0, position: 1, cubeType: 'white'},
      {trackIndex: 0, position: 3, cubeType: 'black'},
      {trackIndex: 0, position: 2, cubeType: 'credit'},
      {trackIndex: 1, position: 2, cubeType: 'black'},
    ] as const;
    const wrapper = mount([undefined, undefined, undefined, undefined], {}, true, {trackCubes});

    expect(wrapper.findAll('.marsbot-square').map((square) => square.classes().filter((name) => name.startsWith('cube-'))))
      .deep.eq([['cube-white'], ['cube-credit'], ['cube-black']]);
  });

  for (const run of [
    {shippingBoard: {[ColonyName.LUNA]: 3, [ColonyName.TITAN]: 0}, expected: {board: true, areas: ['Luna: 3', 'Titan: 0']}},
    {shippingBoard: undefined, expected: {board: false, areas: []}},
  ]) {
    it('lists the shipping board, ' + JSON.stringify(run), () => {
      const wrapper = mount(undefined, {}, true, {shippingBoard: run.shippingBoard});

      const areas = wrapper.findAll('.marsbot-shipping-area').map((area) => area.text());
      expect({board: wrapper.find('.marsbot-shipping-board').exists(), areas}).deep.eq(run.expected);
    });
  }

  it('leaves out the VP sources when VP is hidden', () => {
    const wrapper = mount(undefined, {terraformRating: 20}, false);

    expect(wrapper.find('.marsbot-vp-sources').exists()).is.false;
  });
});
