import {expect} from 'chai';
import {ApiGame} from '../../src/server/routes/ApiGame';
import {Game} from '../../src/server/Game';
import {MockResponse} from './HttpMocks';
import {TestPlayer} from '../TestPlayer';
import {RouteTestScaffolding} from './RouteTestScaffolding';
import {statusCode} from '../../src/common/http/statusCode';
import {Phase} from '../../src/common/Phase';
import {testGame} from '../TestGame';
import {Difficulty} from '@/common/automa/AutomaTypes';

describe('ApiGame', () => {
  let scaffolding: RouteTestScaffolding;
  let res: MockResponse;

  beforeEach(() => {
    scaffolding = new RouteTestScaffolding();
    res = new MockResponse();
  });

  it('no parameter', async () => {
    scaffolding.url = '/api/game';
    await scaffolding.get(ApiGame.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).eq('Bad request: missing id parameter');
  });

  it('invalid id', async () => {
    const player = TestPlayer.BLACK.newPlayer();
    scaffolding.ctx.gameLoader.add(Game.newInstance('game-valid-id', [player], player.id, 'spectatorid'));
    scaffolding.url = '/api/game?id=invalidId';
    await scaffolding.get(ApiGame.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).eq('Bad request: invalid game id');
  });

  it('valid id', async () => {
    const player = TestPlayer.BLACK.newPlayer();
    scaffolding.ctx.gameLoader.add(Game.newInstance('game-valid-id', [player], player.id, 'spectatorid'));
    scaffolding.url = '/api/game?id=game-valid-id';
    await scaffolding.get(ApiGame.INSTANCE, res);
    // This test is probably brittle.
    const json = JSON.parse(res.content);
    json.expectedPurgeTimeMs = -1;
    json.name = 'game-name';
    expect(json).deep.eq(
      {
        'activePlayer': 'black',
        'expectedPurgeTimeMs': -1,
        'id': 'game-valid-id',
        'lastSoloGeneration': 14,
        'mode': 'solo',
        'name': 'game-name',
        'phase': 'research',
        'players': [
          {
            'color': 'black',
            'id': 'p-black-id',
            'name': 'player-black',
          },
        ],
        'spectatorId': 'spectatorid',
        'gameOptions': {
          'altVenusBoard': false,
          'aresExtremeVariant': false,
          'bannedCards': [],
          'boardName': 'Tharsis',
          'draftVariant': false,
          'expansions': {
            'ares': false,
            'ceo': false,
            'colonies': false,
            'community': false,
            'corpera': true,
            'deltaProject': false,
            'extras': false,
            'moon': false,
            'pathfinders': false,
            'prelude': false,
            'prelude2': false,
            'promo': false,
            'starwars': false,
            'turmoil': false,
            'underworld': false,
            'venus': false,
          },
          'fastModeOption': false,
          'includedCards': [],
          'includeFanMA': false,
          'initialDraftVariant': false,
          'keepReplacedCards': false,
          'ceosDraftVariant': false,
          'politicalAgendasExtension': 'Standard',
          'preludeDraftVariant': false,
          'randomMA': 'No randomization',
          'removeNegativeGlobalEvents': false,
          'requiresMoonTrackCompletion': false,
          'requiresVenusTrackCompletion': false,
          'showVP': 'yours',
          'showTimers': true,
          'shuffleMapOption': false,
          'solarPhaseOption': false,
          'soloTR': false,
          'twoCorpsVariant': false,
          'undoOption': false,
          'automa': {
            'enabled': false,
            'difficulty': Difficulty.NORMAL,
            'corporation': false,
            'turmoilTRReduction': 10,
            'turmoilSetupDelegates': 0,
            'finalGreeneryNoCorpEffects': false,
            'colonyVP': false,
            'noGenerationLimit': false,
          },

          'aresHazards': true,
          'customCeos': [],
          'customColoniesList': [],
          'customCorporationsList': [],
          'customPreludes': [],
          'modularMA': false,
          'moonStandardProjectVariant': false,
          'moonStandardProjectVariant1': false,
          'startingCeos': 3,
          'startingCorporations': 2,
          'startingPreludes': 4,
        },
      },
    );
  });

  it('leaves out the player id of a finished solo or MarsBot game, which could still rewind it', async () => {
    const cases = [
      {name: '2 players', players: 2, automa: false, showsIds: true},
      {name: 'solo', players: 1, automa: false, showsIds: false},
      {name: 'MarsBot', players: 1, automa: true, showsIds: false},
    ];
    for (const {name, players, automa, showsIds} of cases) {
      const [game, player] = testGame(players, {automa: {enabled: automa}});
      game.phase = Phase.END;
      scaffolding = new RouteTestScaffolding();
      res = new MockResponse();
      await scaffolding.ctx.gameLoader.add(game);
      scaffolding.url = '/api/game?id=' + game.id;

      await scaffolding.get(ApiGame.INSTANCE, res);

      const ids = JSON.parse(res.content).players.map((p: {id?: string}) => p.id);
      expect(ids.includes(player.id), name).eq(showsIds);
      expect(ids.includes(undefined), name).eq(!showsIds);
    }
  });
});
