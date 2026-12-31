import {mount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import {fakeGameModel, fakePublicPlayerModel, fakeViewModel} from '../testHelpers';
import BotThoughts from '@/client/components/replay/BotThoughts.vue';
import {BotThoughtWords} from '@/client/utils/BotThoughtWords';
import {BoardName} from '@/common/boards/BoardName';
import {Color} from '@/common/Color';
import {BotThought} from '@/common/bot/BotThought';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';

const view = fakeViewModel({players: [fakePublicPlayerModel({color: 'red', name: 'Robot'})], game: fakeGameModel()});

const mohole: BotThought = {
  ended: 'time', games: 340, tried: 7,
  moves: [
    {kind: 'play', cards: [CardName.MOHOLE_AREA], paid: {megacredits: 18, steel: 1}, odds: [41.2, 71.3, 1.6, 50, 0, 0]},
    {kind: 'pass', odds: [38, 69, 1.71, 50, 3.2, 1.1]},
  ],
  apart: {cards: -1.2, rating: 3.1},
  card: {worth: 31, price: 20, parts: {production: 28}},
};

describe('BotThoughts', () => {
  it('shows the moves and what speaks for the first one', () => {
    const text = mount(BotThoughts, {...globalConfig, props: {viewModel: view, saveId: 1, thoughts: [{color: 'red', thought: mohole}]}}).text();
    for (const words of [
      'Robot', 'Play Mohole Area for 18 M€, Steel: 1', '41.2%', 'Moves tried: 7. Imagined games: 340. It stopped because the time ran out.',
      'Lead over the closest other move: 3.2 ± 1.1 percentage points. That is more than luck.', 'points from terraforming: +3.1; points from cards: -1.2',
      'Mohole Area is worth 31 M€ to the computer player and costs 20 M€. Largest parts in M€: production: +28.',
    ]) {
      expect(text).includes(words);
    }
  });

  it('names the colony tile of a trade and of a new colony', () => {
    const words = new BotThoughtWords(view);
    expect((['trade', 'colony'] as const).map((kind) => words.move({kind, name: ColonyName.LUNA}))).deep.eq(['Trade with Luna', 'Colony tile: Luna']);
  });

  it('names what was learned about drafts', () => {
    const [reason] = new BotThoughtWords(view).reasons({
      ended: 'quick', games: 0, tried: 1, moves: [{kind: 'draft', cards: [CardName.AI_CENTRAL]}], card: {worth: 25.1, price: 21, parts: {draft: 3.1}},
    });
    expect(reason).includes('Largest parts in M€: experience from drafts: +3.1.');
  });

  it('reads thoughts from before bots had numbers', () => {
    const words = new BotThoughtWords(view);
    const [old, now] = [mohole, {...mohole, bot: 2}].map((thought) => [words.rows(thought), words.effort(thought), words.reasons(thought)]);
    expect(old).deep.eq(now);
  });

  it('shows the part of games that such bots win, where that is known', () => {
    const two = fakeViewModel({players: ['red', 'blue'].map((color) => fakePublicPlayerModel({color: color as Color})), game: fakeGameModel()});
    two.game.gameOptions.botLevels = [{name: 'one', level: 5}, {name: 'two', level: 5}];
    const words = new BotThoughtWords(two);
    const thought = {...mohole, bot: 2};
    expect(words.rows(thought).map(({win}) => win)).deep.eq(['26.8%', '23.4%']);
    expect(words.reasons(thought)[0]).includes('3.4 ± 1.2 percentage points. That is more than luck.');
    expect(words.wholeGame([{saveId: 1, messages: [], thoughts: [{color: 'red', thought}]}])).includes('corrected by how often');
    expect(words.rows(mohole).map(({win}) => win)).deep.eq(['41.2%', '38%']);
    two.game.gameOptions.botLevels = [{name: 'one', level: 5}, {name: 'two', level: 6}];
    expect(words.rows(thought).map(({win}) => win)).deep.eq(['41.2%', '38%']);
  });

  for (const run of [
    {ahead: 3, error: 1, apart: undefined, expected: ['more than luck', 'Nothing else in the imagined games']},
    {ahead: 1, error: 1, apart: undefined, expected: ['could be luck', 'Nothing else in the imagined games']},
    {ahead: -1, error: 1, apart: undefined, expected: ['too uncertain to count', 'Nothing else in the imagined games']},
    {ahead: 0, error: 0, apart: undefined, expected: ['came out the same']},
  ] as const) {
    it('invents no reason ' + JSON.stringify(run), () => {
      const [first, second] = mohole.moves;
      const reasons = new BotThoughtWords(view).reasons({
        ...mohole, card: undefined, apart: run.apart, moves: [first, {...second, odds: [38, 69, 1.7, 50, run.ahead, run.error]}],
      });
      expect(reasons).has.length(run.expected.length);
      run.expected.forEach((words, i) => expect(reasons[i]).includes(words));
    });
  }

  it('writes the thoughts of a whole game as text', () => {
    const choice: BotThought = {
      ended: 'quick', games: 0, tried: 1, about: 'Select an option',
      moves: [{kind: 'option', name: {message: 'Remove ${0} plants from ${1}', data: [
        {type: LogMessageDataType.RAW_STRING, value: '3'}, {type: LogMessageDataType.CARD, value: CardName.PETS},
      ]}}],
    };
    const text = new BotThoughtWords(view).wholeGame([
      {saveId: 1, messages: []},
      {saveId: 2, messages: [], thoughts: [{color: 'red', thought: mohole}]},
      {saveId: 3, messages: [], undone: true, thoughts: [{color: 'red', thought: choice}]},
    ]);
    expect(text).includes('2. Generation 1, Robot\n> Play Mohole Area for 18 M€, Steel: 1 | chance to win 41.2%, points 71.3, place 1.6, games 50\n  Pass for this');
    expect(text).includes('3. Generation 1, Robot (undone)\nSelect an option\n> Remove 3 plants from Pets\nIt answered at once');
  });

  it('tells no chance on a map without test games', () => {
    const two = fakeViewModel({players: ['red', 'blue'].map((color) => fakePublicPlayerModel({color: color as Color})), game: fakeGameModel()});
    Object.assign(two.game.gameOptions, {boardName: BoardName.UTOPIA_PLANITIA, botLevels: [{name: 'one', level: 5}]});
    const thought = {...mohole, bot: 5};
    const words = new BotThoughtWords(two);
    const text = mount(BotThoughts, {...globalConfig, props: {viewModel: two, saveId: 1, thoughts: [{color: 'red', thought}]}}).text();
    for (const shown of [text, words.wholeGame([{saveId: 1, messages: [], thoughts: [{color: 'red', thought}]}])]) {
      expect(shown).includes('71.3').and.includes('points from terraforming: +3.1');
      expect(shown).does.not.match(/%|percent|chance/i);
    }
    expect(words.knowsChance(thought)).is.false;
  });

  it('does not explain imagined games when there were none', () => {
    const quick: BotThought = {ended: 'quick', games: 0, tried: 1, moves: [{kind: 'pass'}]};
    const text = new BotThoughtWords(view).wholeGame([{saveId: 1, messages: [], thoughts: [{color: 'red', thought: quick}]}]);
    expect(text).does.not.include('plays the rest of the game many times');
  });
});
