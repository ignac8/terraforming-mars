import {expect} from 'chai';
import {SerializedRandom} from '../../src/common/utils/Random';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {SerializedGame} from '../../src/server/SerializedGame';
import {GameLoader} from '../../src/server/database/GameLoader';
import {OrOptions} from '../../src/server/inputs/OrOptions';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {clearReplayCache} from '../../src/server/replay/ReplayService';
import {rewindGame, rewindMetrics} from '../../src/server/rewind/RewindService';
import {BoardName} from '../../src/common/boards/BoardName';
import {CardName} from '../../src/common/cards/CardName';
import {Phase} from '../../src/common/Phase';
import {cast} from '../../src/common/utils/utils';
import {restoreTestDatabase, restoreTestGameLoader, setTestDatabase} from '../testing/setup';
import {SnapshotDatabase} from '../testing/SnapshotDatabase';
import {TestPlayer} from '../TestPlayer';
import {testGame} from '../TestingUtils';
import {Difficulty} from '@/common/automa/AutomaTypes';

function choose(p: IPlayer, title: string) {
  const action = cast(p.getWaitingFor(), OrOptions);
  p.process({type: 'or', index: action.options.findIndex((option) => option.title === title), response: {type: 'option'}});
}

function offered(p: IPlayer): Array<CardName> {
  return cast(p.getWaitingFor(), SelectCard).cards.map((card) => card.name);
}

async function rebuilds(result: string): Promise<number> {
  return (await rewindMetrics.rebuilds.get()).values.find((v) => v.labels.result === result)?.value ?? 0;
}

describe('Rewinding a MarsBot game', () => {
  let db: SnapshotDatabase;
  let game: IGame;
  let player: TestPlayer;
  // The save of the second generation's first draft round.
  let deal: number;
  // The cards the first draft round of that generation offered.
  let firstPile: Array<CardName>;
  // Where the random generator stood when that pile was offered.
  let firstSeed: SerializedRandom;
  // The action prompt after the draft and one heat conversion.
  let convert: number;

  const rows = () => db.games.get(game.id) as Array<SerializedGame>;

  beforeEach(async () => {
    clearReplayCache();
    db = new SnapshotDatabase();
    setTestDatabase(db);
    [game, player] = testGame(1, {undoOption: true, automa: {enabled: true, difficulty: Difficulty.EASY}, boardName: BoardName.THARSIS, draftVariant: true});
    await GameLoader.getInstance().add(game);
    player.heat = 40;
    player.takeAction();
    choose(player, 'Pass for this generation');
    expect(game.phase).eq(Phase.DRAFTING);
    deal = game.lastSaveId - 1;
    firstPile = offered(player);
    firstSeed = game.rng.serialize();
    // Every draft pick, against MarsBot's random ones, then the buy.
    while (game.phase === Phase.DRAFTING) {
      player.process({type: 'card', cards: [offered(player)[0]]});
    }
    player.process({type: 'card', cards: []});
    choose(player, 'Convert 8 heat into temperature');
    convert = game.lastSaveId - 1;
    choose(player, 'Convert 8 heat into temperature');
  });

  afterEach(() => {
    restoreTestDatabase();
    restoreTestGameLoader();
  });

  it('offers the same first draft pile again with the same cards', async () => {
    const restored = await rewindGame(game, player, deal, 'same');

    expect(offered(restored.getPlayerById(player.id))).deep.eq(firstPile);
    expect(restored.rng.serialize()).deep.eq(firstSeed);
  });

  /** The cards a save's draft can deal or has dealt, in order of name. */
  function draftCards(save: SerializedGame) {
    const state = save.automaState!;
    return [...save.projectDeck.drawPile, ...save.players[0].draftHand, ...state.draftHand ?? [], ...state.draftedCards ?? []].sort();
  }

  it('deals the first draft round again after a shuffle, from the same cards', async () => {
    const saved = structuredClone(rows()[deal]);

    const restored = await rewindGame(game, player, deal, 'shuffle');

    const dealt = rows()[rows().length - 1];
    expect(offered(restored.getPlayerById(player.id))).not.deep.eq(firstPile);
    expect(dealt.automaState!.draftedCards).not.deep.eq(saved.automaState!.draftedCards);
    expect(dealt.players[0].draftHand).has.length(4);
    expect(dealt.automaState!.draftHand).has.length(3);
    expect(dealt.automaState!.draftedCards).has.length(1);
    expect(draftCards(dealt)).deep.eq(draftCards(saved));
  });

  it('keeps the hands on a shuffle to a round after a pick', async () => {
    const saved = structuredClone(rows()[deal + 1]);

    const restored = await rewindGame(game, player, deal + 1, 'shuffle');

    expect(offered(restored.getPlayerById(player.id))).deep.eq(saved.players[0].draftHand);
  });

  it("replays MarsBot's draft picks to a later move without a mismatch", async () => {
    const replayed = await rebuilds('replayed');
    const mismatches = await rebuilds('mismatch');
    const saved = structuredClone(rows()[convert]);

    const restored = await rewindGame(game, player, convert, 'same');

    expect(await rebuilds('replayed')).eq(replayed + 1);
    expect(await rebuilds('mismatch')).eq(mismatches);
    expect(restored.getPlayerById(player.id).heat).eq(saved.players[0].heat);
    expect(restored.marsBot!.serialize()).deep.eq(saved.automaState);
  });

  it("brings back the moves an earlier rewind undid, MarsBot's draft picks with them", async () => {
    // The first rewind undid the draft and both conversions.
    const first = await rewindGame(game, player, deal, 'same');
    const mismatches = await rebuilds('mismatch');
    const saved = structuredClone(rows()[convert]);

    const restored = await rewindGame(first, first.getPlayerById(player.id), convert, 'same');

    expect(await rebuilds('mismatch')).eq(mismatches);
    expect(restored.getPlayerById(player.id).heat).eq(saved.players[0].heat);
    expect(restored.marsBot!.serialize()).deep.eq(saved.automaState);
    const lastMessage = restored.gameLog[restored.gameLog.length - 1].message;
    expect(lastMessage).eq('${0} brought back undone moves and rewound the game to generation ${1}');
  });
});
