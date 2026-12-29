import {expect} from 'chai';
import {SeatWalk} from '@/server/analysis/SeatWalk';
import {BotTurn} from '@/server/bot/BotTurn';
import {BotWords} from '@/server/bot/BotWords';
import cards from '@/server/bot/cards.json';
import {RustBot} from '@/server/bot/RustBot';
import {Game} from '@/server/Game';
import {ICorporationCard} from '@/server/cards/corporation/ICorporationCard';
import {IGame} from '@/server/IGame';
import {SelectCard} from '@/server/inputs/SelectCard';
import {SelectInitialCards} from '@/server/inputs/SelectInitialCards';
import {GameLoader} from '@/server/database/GameLoader';
import {clearReplayCache} from '@/server/replay/ReplayService';
import {CardName} from '@/common/cards/CardName';
import {Phase} from '@/common/Phase';
import {PlayerId} from '@/common/Types';
import {cast} from '@/common/utils/utils';
import {FakeClock} from '../common/FakeClock';
import {testGame} from '../TestGame';
import {restoreTestDatabase, restoreTestGameLoader, setTestDatabase, setTestGameLoader} from '../testing/setup';
import {SnapshotDatabase} from '../testing/SnapshotDatabase';
import {TestPlayer} from '../TestPlayer';

/** What a seat was asked in a running game, and what it did, in the words of the bot. */
type Asked = {id: PlayerId, saveId: number, text: string, answer: string, isTurnOfOther: boolean};

describe('SeatWalk', () => {
  const quick = new RustBot(1);
  const words = new BotWords(cards, {picksOfBots: false});
  const originalLog = console.log;
  let db: SnapshotDatabase;

  beforeEach(() => {
    console.log = () => {};
    db = new SnapshotDatabase();
    setTestDatabase(db);
    setTestGameLoader(GameLoader.newTestInstance({sleepMillis: 0, evictMillis: 1e9, idleMillis: 1e9, recentAccessMillis: 0, sweep: 'manual'}, new FakeClock()));
    clearReplayCache();
  });

  afterEach(() => {
    console.log = originalLog;
    clearReplayCache();
    restoreTestDatabase();
    restoreTestGameLoader();
  });

  after(() => quick.stop());

  const think = (text: string) => quick.answer({program: BotWords.BIG, text: 'plan work=0\n' + text, ms: 0, seed: 0});

  function take<T extends {name: CardName}>(deck: Array<T>, name: CardName): T {
    return deck.splice(deck.findIndex((card) => card.name === name), 1)[0];
  }

  /** Gives the players cards that ask in the turns of others: how to pay for an ocean, and which resources to gain. */
  function dealCardsThatAsk(game: IGame, players: ReadonlyArray<TestPlayer>) {
    const [corporations, projects] = [game.corporationDeck.drawPile, game.projectDeck.drawPile];
    players.forEach((player) => corporations.push(...player.dealtCorporationCards.splice(0)));
    [CardName.PHILARES, CardName.SPLICE, CardName.CREDICOR].forEach((name, i) => {
      players[i].dealtCorporationCards.push(take(corporations, name), corporations.splice(0, 1)[0]);
      cast(cast(players[i].getWaitingFor(), SelectInitialCards).options[0], SelectCard<ICorporationCard>).cards = players[i].dealtCorporationCards;
    });
    players[0].playedCards.push(take(projects, CardName.NEPTUNIAN_POWER_CONSULTANTS));
  }

  it('gives the questions again that promo cards ask in the turns of others', async () => {
    const [live, ...players] = testGame(3, {skipInitialCardSelection: false, expansions: {promo: true}});
    dealCardsThatAsk(live, players);
    await live.save();
    await GameLoader.getInstance().add(live);
    const turns = new Map(players.map((player) => [player.id, new BotTurn(words, player)]));
    const asked: Array<Asked> = [];
    const wasAsked = (kind: string) => asked.some(({answer, isTurnOfOther}) => isTurnOfOther && answer.startsWith(kind));
    while (!wasAsked('payoption') || !wasAsked('units')) {
      const player = players.find((one) => one.getWaitingFor() !== undefined);
      const input = player?.getWaitingFor();
      const turn = player && turns.get(player.id);
      if (player === undefined || input === undefined || turn === undefined || live.generation > 8) {
        throw new Error('nobody was asked');
      }
      const text = turn.ask(input);
      const [quickAnswer, memory] = (await think(text)).split('\n');
      const answer = quickAnswer.replace(/^start \d+/, `start ${cards.indexOf(player.dealtCorporationCards[0]?.name)}`);
      asked.push({id: player.id, saveId: live.lastSaveId - 1, text, answer, isTurnOfOther: live.phase === Phase.ACTION && live.activePlayer !== player});
      turn.remember(memory);
      player.process(words.response(player, input, answer));
      turn.answered(answer);
    }
    live.phase = Phase.END;
    await live.save();
    const saves = db.games.get(live.id) ?? [];
    // Nobody keeps what people remember
    saves.forEach((save) => save?.players.forEach((player) => delete player.botMemory));
    const game = Game.deserialize(structuredClone(saves[saves.length - 1]!));

    for (const {id, color} of game.players) {
      const walk = new SeatWalk(game, color, words, think);
      const own = asked.filter((one) => one.id === id);
      const found: Array<[string, string]> = [];
      for (const saveId of new Set(own.map((one) => one.saveId))) {
        expect(await walk.visit(saveId, async ({text, played}) => void found.push([text, played]))).is.true;
      }
      expect(found).deep.eq(own.map(({text, answer}) => [text, answer]));
    }
  }).timeout(30_000);
});
