import {flushPromises, shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {afterEach, beforeEach, vi} from 'vitest';
import {globalConfig} from './getLocalVue';
import GameEnd from '@/client/components/GameEnd.vue';
import RewindVoteBanner from '@/client/components/replay/RewindVoteBanner.vue';
import VictoryPointChart from '@/client/components/gameend/VictoryPointChart.vue';
import {fakeGameModel, fakeGameOptionsModel, fakePlayerViewModel, fakePublicPlayerModel, fakeSpectatorModel, fakeVictoryPointsBreakdown} from './testHelpers';
import {BoardName} from '@/common/boards/BoardName';
import {getGlobalParameterMaximums} from '@/common/boards/GlobalParameterMaximums';
import {GlobalParameter} from '@/common/GlobalParameter';
import {GameMode} from '@/common/game/GameMode';
import {ViewModel} from '@/common/models/PlayerModel';
import {SpectatorModel} from '@/common/models/SpectatorModel';
import {Difficulty} from '@/common/automa/AutomaTypes';

function mountAutomaGame(total: number, instantWin: boolean, victoryPointsByGeneration: Array<number> = []) {
  const marsBotPlayer = fakePublicPlayerModel({
    name: 'MarsBot',
    color: 'bronze',
    megacredits: 0,
    victoryPointsBreakdown: fakeVictoryPointsBreakdown({total}),
    victoryPointsByGeneration,
    globalParameterSteps: {'temperature': 2, 'oceans': 1},
    marsBot: {difficulty: Difficulty.NORMAL, tracks: [], actionDeckSize: 0, bonusDeckSize: 0, instantWin},
  });
  const participant = fakePlayerViewModel({game: fakeGameModel({mode: 'automa'})});
  participant.players[0].megacredits = 10;
  participant.players.push(marsBotPlayer);
  return shallowMount(GameEnd, {
    ...globalConfig,
    props: {
      participant,
    },
  });
}

describe('GameEnd', () => {
  it('mounts without errors', () => {
    const wrapper = shallowMount(GameEnd, {
      ...globalConfig,
      props: {
        participant: fakePlayerViewModel(),
      },
    });
    expect(wrapper.exists()).to.be.true;
  });

  it('shows the time left before the Escape Velocity penalty under the clock, negative when over', () => {
    const player = fakePublicPlayerModel({
      timer: {sumElapsed: 29 * 60_000 + 7_000, startedAt: 0, running: false},
      actionsTakenThisGame: 175,
    });
    const escapeVelocity = {thresholdMinutes: 20, bonusSectionsPerAction: 2, penaltyPeriodMinutes: 1, penaltyVPPerPeriod: 1};
    const wrapper = shallowMount(GameEnd, {
      ...globalConfig,
      props: {
        participant: fakePlayerViewModel({
          thisPlayer: player,
          players: [player],
          game: fakeGameModel({gameOptions: fakeGameOptionsModel({showTimers: true, escapeVelocity})}),
        }),
      },
    });
    expect(wrapper.find('.game-end-timer').text()).eq('29:07');
    expect(wrapper.find('.game-end-timer-remaining').text()).contains('-03:17');
  });

  it('links to the replay of the game', () => {
    const wrapper = shallowMount(GameEnd, {
      ...globalConfig,
      props: {
        participant: fakePlayerViewModel({id: 'p-blue-id'}),
      },
    });
    expect(wrapper.find('a.game-end-replay-link').attributes('href')).to.equal('replay?id=p-blue-id');
  });

  it('carries the seat password on the replay link', () => {
    const wrapper = shallowMount(GameEnd, {
      ...globalConfig,
      props: {
        participant: fakePlayerViewModel({id: 'p-blue-id', password: '0123456789ab'}),
      },
    });
    expect(wrapper.find('a.game-end-replay-link').attributes('href')).to.equal('replay?id=p-blue-id&password=0123456789ab');
  });

  describe('the vote to rewind the game', () => {
    // A finished game's model carries the players' ids.
    const blue = fakePublicPlayerModel({color: 'blue', id: 'p-blue-id'});
    const red = fakePublicPlayerModel({color: 'red', id: 'p-red-id'});

    function mountEnd(options: Parameters<typeof fakeGameOptionsModel>[0], mode: GameMode = 'multiplayer') {
      return shallowMount(GameEnd, {
        ...globalConfig,
        props: {
          participant: fakePlayerViewModel({
            id: 'p-blue-id',
            password: '0123456789ab',
            thisPlayer: blue,
            players: mode === 'solo' ? [blue] : [blue, red],
            game: fakeGameModel({mode, undoCount: 4, rewindCount: 3, gameOptions: fakeGameOptionsModel(options)}),
          }),
        },
      });
    }

    it('shows the vote to the players of a table with Player undo, and to no one else', () => {
      const spectator = {...fakeSpectatorModel(), players: [blue, red], game: fakeGameModel({mode: 'multiplayer', gameOptions: fakeGameOptionsModel({undoOption: true})})};
      for (const [label, wrapper, shown] of [
        ['player', mountEnd({undoOption: true}), true],
        ['no Player undo', mountEnd({undoOption: false}), false],
        ['Player undo and Judge undo', mountEnd({undoOption: true, judgeUndo: true}), true],
        ['Judge undo only', mountEnd({undoOption: false, judgeUndo: true}), false],
        ['solo', mountEnd({undoOption: true}, 'solo'), false],
        ['MarsBot', mountEnd({undoOption: true}, 'automa'), false],
        ['only bots besides the player', mountEnd({undoOption: true, bots: 1}), false],
        ['spectator', shallowMount(GameEnd, {...globalConfig, props: {participant: spectator}}), false],
      ] as const) {
        expect(wrapper.findComponent(RewindVoteBanner).exists(), label).equals(shown);
      }
    });

    it('polls slowly and links the replay, because every poll reloads a game that was evicted', () => {
      const banner = mountEnd({undoOption: true}).findComponent(RewindVoteBanner);

      expect(banner.props()).deep.include({
        participantId: 'p-blue-id',
        color: 'blue',
        password: '&password=0123456789ab',
        rewindCount: 3,
        pollMs: 10_000,
        replayUrl: 'replay?id=p-blue-id&password=0123456789ab',
      });
    });
  });

  describe('following a rewind of the finished game', () => {
    const blue = fakePublicPlayerModel({color: 'blue', id: 'p-blue-id'});
    const red = fakePublicPlayerModel({color: 'red', id: 'p-red-id'});
    let requests: Array<string>;
    let result: string;

    beforeEach(() => {
      vi.useFakeTimers();
      vi.stubGlobal('location', {href: 'http://localhost/the-end', search: ''});
      requests = [];
      result = 'WAIT';
      vi.stubGlobal('fetch', (url: string) => {
        requests.push(url);
        return Promise.resolve({ok: true, status: 200, json: () => Promise.resolve({result, waitingFor: []})});
      });
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    function mountEnd(participant: ViewModel) {
      return shallowMount(GameEnd, {...globalConfig, props: {participant}});
    }

    function player(options: Parameters<typeof fakeGameOptionsModel>[0], players = [blue, red]) {
      return fakePlayerViewModel({
        id: 'p-blue-id',
        password: '0123456789ab',
        thisPlayer: blue,
        players,
        game: fakeGameModel({mode: players.length > 1 ? 'multiplayer' : 'solo', undoCount: 4, gameAge: 9, gameOptions: fakeGameOptionsModel(options)}),
      });
    }

    function spectator(options: Parameters<typeof fakeGameOptionsModel>[0]): SpectatorModel {
      return {...fakeSpectatorModel(), id: 's-id', players: [blue, red], game: fakeGameModel({mode: 'multiplayer', undoCount: 4, gameAge: 9, gameOptions: fakeGameOptionsModel(options)})};
    }

    async function ticks(ms: number) {
      await vi.advanceTimersByTimeAsync(ms);
      await flushPromises();
    }

    it('reloads the game page when the undo count changes, for every viewer of a game that nobody polls otherwise', async () => {
      for (const [label, participant, url, page] of [
        ['judge undo player', player({undoOption: false, judgeUndo: true}), 'api/waitingfor?id=p-blue-id&password=0123456789ab&gameAge=9&undoCount=4', 'player?id=p-blue-id&password=0123456789ab'],
        ['judge undo spectator', spectator({undoOption: true, judgeUndo: true}), 'api/waitingfor?id=s-id&gameAge=9&undoCount=4', 'spectator?id=s-id'],
        ['player undo spectator', spectator({undoOption: true}), 'api/waitingfor?id=s-id&gameAge=9&undoCount=4', 'spectator?id=s-id'],
        ['solo player undo', player({undoOption: true}, [blue]), 'api/waitingfor?id=p-blue-id&password=0123456789ab&gameAge=9&undoCount=4', 'player?id=p-blue-id&password=0123456789ab'],
      ] as const) {
        requests = [];
        result = 'WAIT';
        window.location.href = 'http://localhost/the-end';
        const wrapper = mountEnd(participant);
        await ticks(9_999);
        expect(requests, label).has.length(0);
        await ticks(1);
        expect(requests, label).deep.equals([url]);
        expect(window.location.href, label).equals('http://localhost/the-end');
        result = 'REFRESH';
        await ticks(10_000);
        expect(window.location.href, label).equals(page);
        wrapper.unmount();
      }
    });

    it('does not poll a game that cannot be rewound or one whose vote banner polls, and stops after unmount', async () => {
      const never = mountEnd(player({undoOption: false}));
      const voters = mountEnd(player({undoOption: true}));
      await ticks(30_000);
      expect(requests).has.length(0);
      never.unmount();
      voters.unmount();

      // A player who votes has the banner poll, judge or not.
      mountEnd(player({undoOption: true, judgeUndo: true})).unmount();
      await ticks(30_000);
      expect(requests).has.length(0);
    });
  });

  it('links a player to their page only when the model carries their id', () => {
    const solo = fakePublicPlayerModel({color: 'blue', name: 'Blue', id: undefined});
    const wrapper = shallowMount(GameEnd, {...globalConfig, props: {participant: {...fakeSpectatorModel(), players: [solo]}}});

    expect(wrapper.find('.game-end-table a').exists()).is.false;
    expect(wrapper.find('.game-end-table').text()).contains('Blue');
  });

  it('carries the seat password on the link to the viewer\'s own page, and on no other player\'s', () => {
    const blue = fakePublicPlayerModel({color: 'blue', name: 'Blue', id: 'p-blue-id'});
    const red = fakePublicPlayerModel({color: 'red', name: 'Red', id: 'p-red-id'});
    const participant = fakePlayerViewModel({id: 'p-blue-id', password: '0123456789ab', players: [blue, red]});
    const wrapper = shallowMount(GameEnd, {...globalConfig, props: {participant}});

    const hrefs = wrapper.findAll('a').map((a) => a.attributes('href') ?? '').filter((href) => href.startsWith('player?id='));
    expect(hrefs.filter((href) => href.includes('p-blue-id'))).deep.eq(Array(2).fill('player?id=p-blue-id&password=0123456789ab&noredirect'));
    expect(hrefs.filter((href) => href.includes('p-red-id'))).deep.eq(Array(2).fill('player?id=p-red-id&noredirect'));
  });

  for (const boardName of [BoardName.THARSIS, BoardName.AMAZONIS_PLANITIA]) {
    it('globals chart peaks at exactly 100% when every parameter is maxed on ' + boardName, () => {
      const max = getGlobalParameterMaximums(boardName);
      const game = fakeGameModel({
        gameOptions: fakeGameOptionsModel({boardName, expansions: {venus: true}}),
        globalsPerGeneration: [
          {},
          {
            [GlobalParameter.TEMPERATURE]: max.temperature,
            [GlobalParameter.OXYGEN]: max.oxygen,
            [GlobalParameter.OCEANS]: max.oceans,
            [GlobalParameter.VENUS]: max.venus,
          },
        ],
      });
      const wrapper = shallowMount(GameEnd, {
        ...globalConfig,
        props: {
          participant: fakePlayerViewModel({game}),
        },
      });

      const datasets = wrapper.vm.globalsDataset;

      expect(datasets.map((d) => d.label)).to.deep.eq(['Temperature', 'Oxygen', 'Oceans', 'Venus']);
      for (const dataset of datasets) {
        expect(dataset.data, dataset.label).to.deep.eq([0, 100]);
      }
    });
  }

  // The human scores 20.
  for (const run of [
    {total: 15, instantWin: false, expected: 'You beat MarsBot! (20 vs 15)'},
    {total: 20, instantWin: false, expected: 'MarsBot wins! (20 vs 20)Tie goes to MarsBot!'},
    {total: 25, instantWin: false, expected: 'MarsBot wins! (25 vs 20)'},
    {total: 15, instantWin: true, expected: 'MarsBot wins! (Generation 1 reached)'},
  ] as const) {
    it('announces the winner against MarsBot ' + JSON.stringify(run), () => {
      const wrapper = mountAutomaGame(run.total, run.instantWin);
      expect(wrapper.find('.game_end > div').text()).to.eq(run.expected);
      expect(wrapper.find('.game-end-winner-announcement').exists()).is.false;
    });
  }

  for (const run of [
    {instantWin: false, expected: {row: true, column: true, chartLine: true}},
    {instantWin: true, expected: {row: false, column: false, chartLine: false}},
  ] as const) {
    it('shows no MarsBot score after its win at the generation limit, ' + JSON.stringify(run), () => {
      const wrapper = mountAutomaGame(30, run.instantWin, [21, 25]);

      expect({
        row: wrapper.find('tbody').findAll('tr').some((row) => row.find('td').text() === 'MarsBot'), // the score table comes first
        column: wrapper.findAll('.game-end-player').some((title) => title.text() === 'MarsBot'),
        chartLine: wrapper.findComponent(VictoryPointChart).props('datasets').some((dataset) => dataset.label === 'MarsBot'),
      }).deep.eq(run.expected);
    });
  }

  for (const run of [
    {total: 15, expected: 1},
    {total: 20, expected: 0}, // MarsBot wins ties, even with less M€
    {total: 25, expected: 0},
  ] as const) {
    it('ranks MarsBot with the other players ' + JSON.stringify(run), () => {
      const rows = mountAutomaGame(run.total, false).find('tbody').findAll('tr');

      expect(rows.length).eq(2);
      expect(rows.findIndex((row) => row.find('td').text() === 'MarsBot')).eq(run.expected);
    });
  }
});
