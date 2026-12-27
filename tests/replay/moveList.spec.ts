import {expect} from 'chai';
import {LogMessage} from '../../src/common/logs/LogMessage';
import {LogMessageType} from '../../src/common/logs/LogMessageType';
import {BotThought} from '../../src/common/bot/BotThought';
import {CardName} from '../../src/common/cards/CardName';
import {Color} from '../../src/common/Color';
import {PlayerId} from '../../src/common/Types';
import {ReplayMove} from '../../src/common/replay/ReplayModel';
import {buildMoveList, SaveEntry} from '../../src/server/replay/moveList';
import {activeRewinds, isAbandonedSave, isHiddenLogIndex, RewindRecord, visibleLog} from '../../src/server/rewind/RewindRecord';
import {everyHistory, RewindHistory} from '../rewind/RewindHistory';

describe('buildMoveList', () => {
  const log = Array.from({length: 12}, (_, i) => new LogMessage(LogMessageType.DEFAULT, `line ${i}`, []));
  const saves: Array<SaveEntry> = [0, 2, 4, 6, 7, 9, 11].map((logLength, saveId) => ({saveId, logLength}));
  const first: RewindRecord = {saveId: 4, restoredSaveId: 2, logStart: 4, logEnd: 6};

  const runs: Array<{rewinds: Array<RewindRecord>, saveIds: Array<number>}> = [
    {rewinds: [], saveIds: [0, 1, 2, 3, 4, 5, 6]},
    {rewinds: [first], saveIds: [0, 1, 4, 5, 6]},
    // A second rewind, to a move before the first, hides the first one's marker too.
    {rewinds: [first, {saveId: 6, restoredSaveId: 1, logStart: 2, logEnd: 10}], saveIds: [0, 6]},
    // A second rewind, to the save the first one wrote, keeps the first one's marker.
    {rewinds: [first, {saveId: 6, restoredSaveId: 4, logStart: 7, logEnd: 10}], saveIds: [0, 1, 6]},
  ];

  for (const run of runs) {
    it(`lists saves ${run.saveIds}`, () => {
      const moves = buildMoveList(saves, run.rewinds, log);
      expect(moves.map((m) => m.saveId)).deep.eq(run.saveIds);
    });
  }

  it('names the movers of each move from the next save by id, and the newest from the live answer', () => {
    const colors = new Map<PlayerId, Color>([['p-a' as PlayerId, 'red'], ['p-b' as PlayerId, 'blue']]);
    // Save k records who answered first from the state of save k - 1. The rewind's save records no answer.
    const answered = [['p-a'], ['p-b'], ['p-a'], [], ['p-b'], ['p-a'], []] as Array<Array<PlayerId>>;
    const answers = saves.map((save, i) => ({...save, answeredBy: answered[i]}));
    for (const showUndone of [false, true]) {
      const moves = buildMoveList(answers, [first], log, showUndone, {colors, newest: ['p-b' as PlayerId]});

      // Save 1 is followed by save 2 by id, which the rewind abandoned. Save 4 is the rewind's own: its first
      // answer is in save 5. Save 5's next save records none.
      const movers = Object.fromEntries(moves.map((m) => [m.saveId, m.movers]));
      expect(movers[0], String(showUndone)).deep.eq(['blue']);
      expect(movers[1], String(showUndone)).deep.eq(['red']);
      expect(movers[4], String(showUndone)).deep.eq(['red']);
      expect(movers[5], String(showUndone)).is.undefined;
      expect(movers[6], String(showUndone)).deep.eq(['blue']);
    }
    // Without the newest answer, its mover is not known.
    expect(buildMoveList(answers, [], log, false, {colors}).map((m) => m.movers)).deep.eq([['blue'], ['red'], undefined, ['blue'], ['red'], undefined, undefined]);
    expect(buildMoveList(saves, [], log).some((m) => m.movers !== undefined)).is.false;
  });

  it('puts what a bot thought next to the move that it made, and leaves it out with a move that was undone', () => {
    const colors = new Map<PlayerId, Color>([['p-a' as PlayerId, 'red']]);
    // `first` undoes saves 2 and 3
    const thoughtful = saves.map((save, games) => {
      const thought: BotThought = {ended: 'time', games, tried: 2, moves: [{kind: 'pass'}]};
      return {...save, thoughts: [{playerId: 'p-a' as PlayerId, thought}]};
    });
    const games = (showUndone: boolean) => buildMoveList(thoughtful, [first], log, showUndone, {colors})
      .map((move) => [move.saveId, move.undone === true, move.thoughts?.[0].thought.games]);
    expect(games(false)).deep.eq([[0, false, 1], [1, false, 2], [4, false, 5], [5, false, 6], [6, false, undefined]]);
    expect(games(true).filter(([, undone]) => undone)).deep.eq([[2, true, 3]]);
  });

  it('lists a save that logged nothing when the next save recorded an answer, marked silent', () => {
    const colors = new Map<PlayerId, Color>([['p-a' as PlayerId, 'red'], ['p-b' as PlayerId, 'blue']]);
    // Save 1 logs nothing and save 2 records p-b's answer to it, like a draft pick. Save 2 logs nothing either,
    // but nobody answered before save 3, like the save after an action.
    const quiet: Array<SaveEntry> = [
      {saveId: 0, logLength: 0},
      {saveId: 1, logLength: 2, answeredBy: ['p-a' as PlayerId]},
      {saveId: 2, logLength: 2, answeredBy: ['p-b' as PlayerId]},
      {saveId: 3, logLength: 2},
      {saveId: 4, logLength: 4, answeredBy: ['p-a' as PlayerId]},
    ];
    const moves = buildMoveList(quiet, [], log, false, {colors});

    expect(moves.map((m) => m.saveId)).deep.eq([0, 1, 3, 4]);
    expect(moves.map((m) => m.silent)).deep.eq([undefined, true, undefined, undefined]);
    expect(moves[1].messages).is.empty;
    expect(moves[1].movers).deep.eq(['blue']);
  });

  describe('picks and answer times', () => {
    const a = 'p-a' as PlayerId;
    const b = 'p-b' as PlayerId;
    const colors = new Map<PlayerId, Color>([[a, 'red'], [b, 'blue']]);
    const timed = Array.from({length: 6}, (_, i) => {
      const line = new LogMessage(LogMessageType.DEFAULT, `line ${i}`, []);
      line.timestamp = 1000 + i;
      return line;
    });
    // Save k records the answers that were applied to the state of save k - 1.
    const entries: Array<SaveEntry> = [
      {saveId: 0, logLength: 0},
      {saveId: 1, logLength: 2, answeredBy: [a], picks: [{playerId: a, cards: [CardName.FISH]}], at: 5000},
      {saveId: 2, logLength: 2, answeredBy: [b, a], picks: [{playerId: b, cards: [CardName.CAPITAL, CardName.HACKERS]}, {playerId: b, cards: []}, {playerId: a, cards: [CardName.TREES], auto: true}], at: 5600},
      {saveId: 3, logLength: 4},
    ];

    it('gives a move the picks and the time of the answers the next save recorded, as colours', () => {
      const moves = buildMoveList(entries, [], timed, false, {colors});

      expect(moves.map((m) => m.saveId)).deep.eq([0, 1, 2, 3]);
      expect(moves[0].picks).deep.eq([{color: 'red', cards: [CardName.FISH]}]);
      expect(moves[1].picks).deep.eq([
        {color: 'blue', cards: [CardName.CAPITAL, CardName.HACKERS]},
        {color: 'blue', cards: []},
        {color: 'red', cards: [CardName.TREES], auto: true},
      ]);
      expect(moves.map((m) => m.at)).deep.eq([5000, 5600, 1002, 1004]);
      // No answer was recorded after the last two moves, so they take the time of their first line, and have no picks.
      expect(moves[2].picks).is.undefined;
      expect(moves[3].picks).is.undefined;
    });

    it('takes the time of the move\'s first line when the answer recorded none, and has none for a move without lines', () => {
      const old = entries.map(({at: _at, ...entry}) => entry);
      const moves = buildMoveList(old, [], timed, false, {colors});

      // Save 1 logged nothing, so its move has no first line to take the time from.
      expect(moves.map((m) => [m.saveId, m.messages.length, m.at])).deep.eq([[0, 2, 1000], [1, 0, undefined], [2, 2, 1002], [3, 2, 1004]]);
    });

    it('does not copy the picks of the saves into the moves', () => {
      const moves = buildMoveList(entries, [], timed, false, {colors});
      moves[0].picks![0].cards.push(CardName.CAPITAL);
      expect(entries[1].picks![0].cards).deep.eq([CardName.FISH]);
    });

    it('leaves out the picks of a player whose colour is not known', () => {
      const moves = buildMoveList(entries, [], timed, false, {colors: new Map([[b, 'blue']])});
      expect(moves[0].picks).is.undefined;
      expect(moves[1].picks).deep.eq([{color: 'blue', cards: [CardName.CAPITAL, CardName.HACKERS]}, {color: 'blue', cards: []}]);
    });

    it('takes the picks and the time of the newest move from the live answers', () => {
      const live = {colors, newest: [b], newestPicks: [{playerId: b, cards: [CardName.FISH]}], newestAt: 9000};
      const moves = buildMoveList(entries, [], timed, false, live);

      expect(moves[3].picks).deep.eq([{color: 'blue', cards: [CardName.FISH]}]);
      expect(moves[3].at).eq(9000);
      // Without a live answer the newest move has none of its own.
      const quiet = buildMoveList(entries, [], timed, false, {colors});
      expect(quiet[3].picks).is.undefined;
      expect(quiet[3].at).eq(1004);
    });

    it('gives none without movers', () => {
      expect(buildMoveList(entries, [], timed).some((m) => m.picks !== undefined)).is.false;
    });
  });

  it('puts every visible line in exactly one move, in order', () => {
    for (const run of runs) {
      const moves = buildMoveList(saves, run.rewinds, log);
      expect(moves.flatMap((m) => m.messages)).deep.eq(visibleLog(log, run.rewinds));
    }
  });

  it('gives the save a rewind wrote its marker line', () => {
    const moves = buildMoveList(saves, [first], log);
    expect(moves[1].messages).deep.eq(log.slice(2, 4));
    expect(moves[2].messages).deep.eq(log.slice(6, 9));
  });

  it('keeps the first marker with the save of a repeated rewind', () => {
    const moves = buildMoveList(saves, runs[3].rewinds, log);
    expect(moves[2].messages).deep.eq([log[6], log[10], log[11]]);
  });

  describe('with the undone moves shown', () => {
    it('lists the saves of the abandoned line in order, marked undone', () => {
      const moves = buildMoveList(saves, [first], log, true);
      // Save 3 holds no line of its own: the rewind ended at its log length, and the hidden lines are save 2's.
      expect(moves.map((m) => [m.saveId, m.undone])).deep.eq([[0, undefined], [1, undefined], [2, true], [4, undefined], [5, undefined], [6, undefined]]);
    });

    it('ends the last abandoned save where the rewind did, and gives the marker to the rewind\'s save', () => {
      const moves = buildMoveList(saves, [first], log, true);
      expect(moves[2].messages).deep.eq(log.slice(4, 6));
      expect(moves[3].messages).deep.eq(log.slice(6, 9));
      expect(moves[4].messages).deep.eq(log.slice(9, 11));
    });

    it('puts every line in exactly one move, in order unless a later rewind\'s save took an earlier marker', () => {
      for (const [rewinds, inOrder] of [[[first], true], [runs[2].rewinds, true], [runs[3].rewinds, false]] as const) {
        const indexes = buildMoveList(saves, rewinds, log, true).flatMap((m) => m.messages).map((m) => log.indexOf(m));
        const all = log.map((_, idx) => idx);
        expect([...indexes].sort((a, b) => a - b), JSON.stringify(rewinds)).deep.eq(all);
        expect(indexes.join() === all.join(), JSON.stringify(rewinds)).eq(inOrder);
      }
    });

    it('marks the saves of an earlier rewind\'s line too when a later rewind goes further back', () => {
      const moves = buildMoveList(saves, runs[2].rewinds, log, true);
      expect(moves.filter((m) => m.undone).map((m) => m.saveId)).deep.eq([1, 2, 4, 5]);
    });

    it('marks nothing without the switch', () => {
      for (const run of runs) {
        expect(buildMoveList(saves, run.rewinds, log).some((m) => m.undone !== undefined)).is.false;
      }
    });

    it('leaves the marker of a rewind whose save a later rewind restored to the later rewind\'s save alone', () => {
      // Save 4, the first rewind's, is undone. Its marker, line 6, still shows: the second rewind restored it.
      const moves = buildMoveList(saves, runs[3].rewinds, log, true);
      expect(moves.filter((m) => m.messages.includes(log[6])).map((m) => m.saveId)).deep.eq([6]);
      expect(moves.find((m) => m.saveId === 4)?.messages).deep.eq([log[7], log[8]]);
    });
  });

  describe('after rewinds that bring undone moves back', () => {
    // The save a marker belongs to: its rewind's own, or the save of a later rewind that restored that one.
    function holdsMarker(saveId: number, record: RewindRecord, rewinds: ReadonlyArray<RewindRecord>): boolean {
      let r = rewinds.find((x) => x.saveId === saveId);
      while (r !== undefined && r !== record) {
        const restored = r.restoredSaveId;
        r = rewinds.find((x) => x.saveId === restored);
      }
      return r === record;
    }

    function checkInvariants(history: RewindHistory, label: string): Array<ReplayMove> {
      const {saves, rewinds, log} = history;
      const active = activeRewinds(rewinds);
      const indexOf = (m: LogMessage) => log.indexOf(m);

      // The visible saves and lines are the ones that were visible when the save now restored was the newest.
      for (let saveId = 0; saveId <= history.newest; saveId++) {
        expect(isAbandonedSave(saveId, rewinds), `${label} save ${saveId}`).eq(!history.visibleSaves.has(saveId));
      }
      for (let idx = 0; idx < log.length; idx++) {
        expect(isHiddenLogIndex(idx, rewinds), `${label} line ${idx}`).eq(!history.visibleLines.has(idx));
      }

      // The visible saves are the played line: each follows the one before, or is the save of an active rewind that
      // stands for the save that would follow, itself or through the rewind whose save it restored.
      const visible = saves.map((s) => s.saveId).filter((saveId) => !isAbandonedSave(saveId, rewinds));
      for (let i = 1; i < visible.length; i++) {
        const [p, q] = [visible[i - 1], visible[i]];
        let standsFor = q;
        for (let r = active.find((x) => x.saveId === q); r !== undefined; r = active.find((x) => x.saveId === standsFor)) {
          standsFor = r.restoredSaveId;
        }
        expect(q === p + 1 || standsFor === p + 1, `${label} ${p} then ${q}`).is.true;
      }

      // Every visible line is in exactly one move, in order.
      const moves = buildMoveList(saves, rewinds, log);
      expect(moves.flatMap((m) => m.messages), label).deep.eq(visibleLog(log, rewinds));

      // A marker shows exactly when its rewind is active, with that rewind's save or a later rewind's that restored it.
      for (const record of rewinds) {
        const holders = moves.filter((m) => m.messages.includes(log[record.logEnd]));
        expect(holders.length, `${label} marker of ${record.saveId}`).eq(active.includes(record) ? 1 : 0);
        for (const holder of holders) {
          expect(holdsMarker(holder.saveId, record, rewinds), `${label} marker of ${record.saveId} in ${holder.saveId}`).is.true;
        }
      }

      // The switch only adds the undone saves, with lines that are hidden, and every line is then in exactly one move.
      const all = buildMoveList(saves, rewinds, log, true);
      expect(all.filter((m) => m.undone !== true), label).deep.eq(moves);
      for (const move of all.filter((m) => m.undone === true)) {
        expect(isAbandonedSave(move.saveId, rewinds), `${label} undone ${move.saveId}`).is.true;
        expect(move.messages.every((m) => isHiddenLogIndex(indexOf(m), rewinds)), `${label} undone ${move.saveId}`).is.true;
      }
      expect(all.flatMap((m) => m.messages).map(indexOf).sort((a, b) => a - b), label).deep.eq(log.map((_, idx) => idx));
      return moves;
    }

    it('keeps the played line whole when a rewind brings back a stretch an earlier rewind undid, and again after a third', () => {
      // Saves 0 to 9; A restores save 4 and writes save 10; saves 11 and 12; B restores save 7, inside A's stretch, and
      // writes save 13; save 14; C restores save 11, inside B's stretch on A's line, and writes save 15.
      const history = new RewindHistory(9);
      history.rewind(4);
      history.move().move();
      expect(checkInvariants(history, 'A').map((m) => m.saveId)).deep.eq([0, 1, 2, 3, 10, 11, 12]);
      history.rewind(7);
      history.move();
      expect(checkInvariants(history, 'B').map((m) => m.saveId)).deep.eq([0, 1, 2, 3, 4, 5, 6, 13, 14]);
      history.rewind(11);
      expect(checkInvariants(history, 'C').map((m) => m.saveId)).deep.eq([0, 1, 2, 3, 10, 15]);
    });

    it('keeps the played line whole after any three rewinds', () => {
      let bringsBack = 0;
      for (const {history, targets} of everyHistory(6, 3)) {
        checkInvariants(history, String(targets));
        if (!history.everyTargetVisible) {
          bringsBack++;
        }
      }
      expect(bringsBack).gt(100);
    });
  });
});
