import {BotThought} from '@/common/bot/BotThought';
import {KnownMoves, MoveAnalysis, MoveAnalysisOffer, MoveAnalysisReply, MoveAnalysisRequest, OpenedAnalysis, WholeGameReply} from '@/common/bot/MoveAnalysis';
import {MoveGrader} from '@/common/bot/MoveGrader';
import {whyBotsCannotPlay} from '@/common/game/validateNewGameConfig';
import {Message} from '@/common/logs/Message';
import {Phase} from '@/common/Phase';
import {Color} from '@/common/Color';
import {GameId, isGameId, ParticipantId} from '@/common/Types';
import {botRunner} from '@/server/bot/BotRunner';
import {BotThoughts} from '@/server/bot/BotThoughts';
import {BotWords} from '@/server/bot/BotWords';
import {Question, RustBot} from '@/server/bot/RustBot';
import {Thinking} from '@/server/bot/Thinking';
import cards from '@/server/bot/cards.json';
import {Database} from '@/server/database/Database';
import {GameLoader} from '@/server/database/GameLoader';
import {IGame} from '@/server/IGame';
import {isFinished} from '@/server/replay/ReplayService';
import {AnsweredQuestion, Busy, SeatWalk} from './SeatWalk';
import {StoredAnalysis} from './StoredAnalysis';
import {WholeGame} from './WholeGame';

const THREADS = 2;
/** Fewer threads than those of a bot in a game need more time for the same work. */
const MORE_TIME = 2;
/** What the two moves get that are measured again: less than a whole thought, which has more moves to try. */
const WORK_FOR_TWO = 400_000;
/** The measuring of two moves ends early at so many. More than `MoveGrader` needs, as it is checked again and again. */
const SURE_ERRORS = 5;
/** So many, and it never ends early. */
const NEVER_SURE = 100;
const MOST_WAITING = 10;
const MOST_FOR_A_GAME = 60;
const MOST_WHOLE_GAMES = 3;
/** Results of whole games that are kept for those who ask again. */
const MOST_WHOLE_REPLIES = 20;
const MOST_WALKS = 8;
/** Replies that are kept for those who ask again, such as why something can't be told. */
const MOST_REPLIES = 100;
/** While bots of running games think. */
const PAUSE_MS = 250;
/** A server on which bots always think has no time for this. */
const GIVE_UP_MS = 10 * 60_000;
/** Copies of copies are followed so far. */
const MOST_COPIES = 20;

const CANNOT_TELL = 'The computer player cannot judge this move.';

type Job = {key: string, game: IGame, request: MoveAnalysisRequest, asker: ParticipantId};

/**
 * Tells what the computer player would have done in the seat of a person, for moves of games that have ended.
 *
 * It works on one move at a time in threads of its own, single ones before those of whole games, and only while no bot of a running game thinks. When one begins, it stops
 * and starts the same thought again later.
 */
export class MoveAnalyzer {
  public static readonly INSTANCE = new MoveAnalyzer();

  /** What a person can't see is left out, see `BotWords`. */
  private readonly words = new BotWords(cards, {picksOfBots: false});
  private readonly thoughts = new BotThoughts(this.words);
  private readonly jobs: Array<Job> = [];
  private readonly replies = new Map<string, MoveAnalysisReply>();
  private readonly walks = new Map<string, SeatWalk>();
  /** Gone through when no single move waits. */
  private readonly wholeGames: Array<WholeGame> = [];
  private readonly wholeReplies = new Map<string, {game: IGame, reply: WholeGameReply}>();
  private isWorking = false;
  /** How often it had to stop for a bot of a running game. */
  private stops = 0;
  /** When it gives up the job that it works on. */
  private until = 0;

  constructor(
    public thinking = new Thinking(process.env.BOT_THINKING ?? ''),
    public rustBot: Pick<RustBot, 'answer' | 'stop'> = new RustBot(THREADS, undefined, undefined, () => {}),
    private readonly isOn: () => boolean = () => process.env.MOVE_ANALYSIS !== 'off',
    private readonly giveUpMs = GIVE_UP_MS) {
    botRunner.onThinking = () => this.makeWay();
  }

  /** Whether the moves of this game can be analysed. */
  public async offer(game: IGame): Promise<MoveAnalysisOffer> {
    if (!this.isOn()) {
      return {status: 'off'};
    }
    const reason = await this.whyNot(game);
    return reason !== undefined ? {status: 'cannot', reason} :
      {status: 'ready', movers: game.players.filter((player) => !player.isBot).map(({color}) => color)};
  }

  /** The offer for a game, with what is known already. Starts nothing. */
  public async open(game: IGame): Promise<OpenedAnalysis> {
    const offer = await this.offer(game);
    if (offer.status !== 'ready') {
      return offer;
    }
    const known: Array<KnownMoves> = [];
    for (const color of offer.movers) {
      const wholeGame = this.running(game, color) ?? await this.stored(game, color);
      const summary = wholeGame.summary();
      if (summary.seen > 0 || wholeGame.asker !== undefined) {
        known.push({color, reply: {status: wholeGame.next === undefined ? 'done' : wholeGame.asker === undefined ? 'partial' : 'thinking', summary}});
      }
    }
    return {...offer, known};
  }

  /**
   * What came out for the answers to this move, or that it isn't ready yet. The first one who asks starts it.
   *
   * `asker`: who asks. Everybody can wait for one move at a time.
   */
  public async ask(game: IGame, request: MoveAnalysisRequest, asker: ParticipantId): Promise<MoveAnalysisReply> {
    const refusal = await this.refusal(game, request.color);
    if (refusal !== undefined) {
      return refusal;
    }
    const key = `${game.id}/${request.saveId}/${request.color}`;
    if (this.jobs.some((job) => job.key === key)) {
      return {status: 'thinking'};
    }
    const stored = await Database.getInstance().getMoveAnalyses(game.id).catch(() => []);
    const known = stored.find(({saveId, color}) => saveId === request.saveId && color === request.color);
    if (known !== undefined) {
      return known.analyses.length === 0 ? {status: 'cannot', reason: CANNOT_TELL} :
        {status: 'done', analyses: await this.asRead(game, request.color, request.saveId, known.analyses)};
    }
    const reply = this.replies.get(key);
    if (reply !== undefined) {
      if (reply.status === 'busy') {
        // Told once. Who asks after that starts it again
        this.replies.delete(key);
      }
      return reply;
    }
    if (stored.filter(({whole}) => !whole).length + this.jobs.filter((job) => job.game.id === game.id).length >= MOST_FOR_A_GAME) {
      return {status: 'cannot', reason: 'No more moves of this game can be analysed.'};
    }
    if (this.jobs.some((job) => job.asker === asker)) {
      return {status: 'busy', reason: 'The computer player is still thinking about another move. Ask again when it has finished.'};
    }
    if (this.jobs.length >= MOST_WAITING) {
      return {status: 'busy', reason: 'Many moves are waiting for the computer player. Try again later.'};
    }
    // Somebody else may have asked for the same while the database was read
    if (!this.jobs.some((job) => job.key === key)) {
      this.jobs.push({key, game, request, asker});
      void this.work();
    }
    return {status: 'thinking'};
  }

  /**
   * What came out for all moves of the player of this color. The first one who asks starts it.
   *
   * What is stored isn't worked out again, so that a restart of the server costs one move at most.
   */
  public async askWholeGame(game: IGame, color: Color, asker: ParticipantId): Promise<WholeGameReply> {
    const refusal = await this.refusal(game, color);
    if (refusal !== undefined) {
      return refusal;
    }
    const key = `${game.id}/${color}`;
    const ended = this.wholeReplies.get(key);
    // Another object of the same game may come from a rewind
    if (ended?.game === game) {
      if (ended.reply.status === 'busy') {
        this.wholeReplies.delete(key);
      }
      return ended.reply;
    }
    const wholeGame = await this.stored(game, color, asker);
    const running = this.running(game, color);
    if (running !== undefined) {
      return {status: 'thinking', summary: running.summary()};
    }
    if (wholeGame.next === undefined) {
      return {status: 'done', summary: wholeGame.summary()};
    }
    if (this.wholeGames.length >= MOST_WHOLE_GAMES || this.wholeGames.some((one) => one.asker === asker)) {
      return {status: 'busy', reason: 'The computer player is still going through another game. Try again later.', summary: wholeGame.summary()};
    }
    this.wholeGames.push(wholeGame);
    void this.work();
    return {status: 'thinking', summary: wholeGame.summary()};
  }

  private running(game: IGame, color: Color): WholeGame | undefined {
    return this.wholeGames.find((one) => one.game === game && one.color === color);
  }

  private async stored(game: IGame, color: Color, asker?: ParticipantId): Promise<WholeGame> {
    const wholeGame = new WholeGame(game, color, await SeatWalk.generations(game, color), asker);
    const stored = await Database.getInstance().getMoveAnalyses(game.id).catch(() => []);
    for (const {saveId, analyses} of stored.filter((one) => one.color === color)) {
      wholeGame.add(saveId, await this.asRead(game, color, saveId, analyses));
    }
    return wholeGame;
  }

  /** The analyses of one save as they count, whenever they were made. */
  private async asRead(game: IGame, color: Color, saveId: number, analyses: ReadonlyArray<MoveAnalysis>): Promise<ReadonlyArray<MoveAnalysis>> {
    const read: Array<MoveAnalysis> = [];
    for (const analysis of analyses.map((one) => MoveGrader.asRead(one))) {
      const other = analysis.thought.moves[1 - analysis.played];
      const after = analysis.verdict !== 'better' || !MoveGrader.canWait(other) ? [] : await this.walk(game, {saveId, color}).turnsAfter(saveId).catch((e) => {
        console.warn(`analysis: unable to read what came after save ${saveId} of ${game.id}`, e);
        return [];
      });
      read.push(after.some((turn) => MoveGrader.isSameTurn(turn, other)) ? {...analysis, later: true} : analysis);
    }
    return read;
  }

  /** Resolves when nothing is left to do. */
  public async whenDone(): Promise<void> {
    while (this.jobs.length > 0 || this.wholeGames.length > 0) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  }

  public resetForTesting(): void {
    this.jobs.length = 0;
    this.wholeGames.length = 0;
    this.wholeReplies.clear();
    this.replies.clear();
    this.walks.clear();
  }

  /** Why nothing is told about the moves of this color. Checked each time: a rewind may have brought the game back. */
  private async refusal(game: IGame, color: Color): Promise<Extract<MoveAnalysisReply, {status: 'cannot'}> | undefined> {
    const offer = await this.offer(game);
    if (offer.status === 'cannot') {
      return offer;
    }
    return offer.status === 'off' || !offer.movers.includes(color) ? {status: 'cannot', reason: CANNOT_TELL} : undefined;
  }

  private async whyNot(game: IGame): Promise<string | Message | undefined> {
    if (!await isFinished(game)) {
      return 'The game has not ended.';
    }
    const {gameOptions, players} = game;
    if (players.length === 1) {
      return 'Computer players can only join games of 2 to 5 players.';
    }
    // Would a bot be able to sit here?
    const problem = whyBotsCannotPlay({
      ...gameOptions,
      boards: [gameOptions.boardName],
      initialDraft: gameOptions.initialDraftVariant,
      players: players.map((_, i) => ({bot: i === 0, beginner: i > 0 && players.some(({beginner}) => beginner)})),
    });
    if (problem !== '') {
      return problem;
    }
    return await MoveAnalyzer.isOriginalRunning(game.id) ? 'The game that this one was copied from is still running.' : undefined;
  }

  /** Whether a game that this one is a copy of, directly or through other copies, still runs. Copies have the same cards. */
  private static async isOriginalRunning(id: GameId): Promise<boolean> {
    let copy = id;
    for (let i = 0; i < MOST_COPIES; i++) {
      const original = await Database.getInstance().getGameVersion(copy, 0).then(({clonedGamedId}) => clonedGamedId?.replace('#', ''), () => undefined);
      if (original === undefined || !isGameId(original)) {
        return false;
      }
      const game = await GameLoader.getInstance().getGame(original).catch(() => undefined);
      if (game !== undefined && game.phase !== Phase.END) {
        return true;
      }
      copy = original;
    }
    return true;
  }

  private async work(): Promise<void> {
    if (this.isWorking) {
      return;
    }
    this.isWorking = true;
    while (this.jobs.length > 0 || this.wholeGames.length > 0) {
      const [job] = this.jobs;
      if (job === undefined) {
        await this.goOn(this.wholeGames[0]);
        continue;
      }
      let reply = await this.analyse(job.game, job.request);
      if (reply.status === 'done') {
        await MoveAnalyzer.store(job.game, {gameId: job.game.id, ...job.request, analyses: reply.analyses});
        reply = {status: 'done', analyses: await this.asRead(job.game, job.request.color, job.request.saveId, reply.analyses)};
        this.running(job.game, job.request.color)?.add(job.request.saveId, reply.analyses);
      }
      if (this.replies.size >= MOST_REPLIES) {
        this.replies.clear();
      }
      this.replies.set(job.key, reply);
      this.jobs.shift();
    }
    this.isWorking = false;
    this.rustBot.stop();
  }

  /** Looks at the next move of the game, or ends it when there is none or something is in the way. */
  private async goOn(wholeGame: WholeGame): Promise<void> {
    const {game, color, next} = wholeGame;
    const ended = await this.refusal(game, color) ??
      (next === undefined ? {status: 'done', summary: wholeGame.summary()} as const : await this.look(wholeGame, next));
    if (ended === undefined) {
      return;
    }
    if (this.wholeReplies.size >= MOST_WHOLE_REPLIES) {
      this.wholeReplies.clear();
    }
    this.wholeReplies.set(`${game.id}/${color}`, {game, reply: ended});
    this.wholeGames.shift();
  }

  /** Returns a reply only if there is no time for the move. */
  private async look(wholeGame: WholeGame, saveId: number): Promise<WholeGameReply | undefined> {
    const {game, color} = wholeGame;
    const reply = await this.analyse(game, {saveId, color});
    if (reply.status === 'busy') {
      return {
        status: 'busy',
        reason: 'The computer player had to stop, because games that are being played need all the time. What it has done is kept, and asking again goes on from there.',
        summary: wholeGame.summary(),
      };
    }
    const analyses = reply.status === 'done' ? reply.analyses : [];
    wholeGame.add(saveId, await this.asRead(game, color, saveId, analyses));
    await MoveAnalyzer.store(game, {gameId: game.id, saveId, color, analyses, whole: true});
    return undefined;
  }

  private async analyse(game: IGame, request: MoveAnalysisRequest): Promise<Exclude<MoveAnalysisReply, {status: 'thinking'}>> {
    this.until = Date.now() + this.giveUpMs;
    const analyses: Array<MoveAnalysis> = [];
    try {
      const isThere = await this.walk(game, request).visit(request.saveId, async (question) => {
        analyses.push(await this.compare(question));
      });
      return isThere ? {status: 'done', analyses} : {status: 'cannot', reason: CANNOT_TELL};
    } catch (e) {
      if (e instanceof Busy) {
        return {status: 'busy', reason: 'Computer players in running games need all the time now. Try again later.'};
      }
      console.warn(`analysis: nothing to tell about save ${request.saveId} of ${game.id}`, e);
      return {status: 'cannot', reason: CANNOT_TELL};
    }
  }

  /** Keeps what came out, unless the game has been taken back meanwhile. */
  private static async store(game: IGame, analysis: StoredAnalysis): Promise<void> {
    if (game.phase === Phase.END && !game.retired) {
      await Database.getInstance().saveMoveAnalysis(analysis)
        .catch((e) => console.warn(`analysis: unable to store save ${analysis.saveId} of ${game.id}`, e));
    }
  }

  private walk(game: IGame, {color}: MoveAnalysisRequest): SeatWalk {
    const key = `${game.id}/${color}`;
    const known = this.walks.get(key);
    // Another object of the same game may come from a rewind
    const walk = known?.game === game ? known :
      new SeatWalk(game, color, this.words, (text) => this.think({program: BotWords.program(game), text: 'plan work=0\n' + text, ms: 0, seed: 0}));
    this.walks.delete(key);
    this.walks.set(key, walk);
    if (this.walks.size > MOST_WALKS) {
      this.walks.delete(Array.from(this.walks.keys())[0]);
    }
    return walk;
  }

  /** Lets the bot think, and when it prefers another move, measures the two again: the best of many looks better than it is. */
  private async compare(question: AnsweredQuestion): Promise<MoveAnalysis> {
    const {player: {game}, text, played} = question;
    const program = BotWords.program(game);
    const {plan, ms} = this.thinking.at(game.players.length);
    const think = (more: string, seed: number) => this.think({program, text: `${plan} why=1 ${more}\n${text}`, ms: ms * MORE_TIME, seed});
    const given = (answer: string) => 'given=' + answer.replaceAll(' ', ':');

    const first = await think(given(played), 1);
    const chosen = first.split('\n')[0];
    const thought = this.read(question, first);
    if (chosen === played) {
      return {verdict: 'same', played: 0, thought};
    }
    const work = Math.min(WORK_FOR_TWO, Number(/ work=(\d+)/.exec(plan)?.[1]));
    const measure = async (drop: number) => {
      const reply = await think(`work=${work} ideas=0 drop=${drop} ${given(chosen)} ${given(played)}`, 2);
      return {reply, thought: this.read(question, reply)};
    };
    let {reply: second, thought: again} = await measure(SURE_ERRORS);
    // Clear after a few games can be luck: then it is measured on all that there is time for
    const [, early] = again.moves;
    if (early?.odds !== undefined && MoveGrader.hasFewGames(again) && MoveGrader.isClear(early.odds[4], early.odds[5])) {
      ({reply: second, thought: again} = await measure(NEVER_SURE));
    }
    const [, other] = again.moves;
    if (other?.odds === undefined) {
      throw new Error('the two moves could not be compared');
    }
    const [, , , , ahead, error] = other.odds;
    const isPlayedFirst = second.split('\n')[0] === played;
    return {
      verdict: !isPlayedFirst && !MoveGrader.hasFewGames(again) && MoveGrader.isClear(ahead, error) ? 'better' : 'equal',
      played: isPlayedFirst ? 0 : 1,
      thought: {...again, tried: thought.tried, games: thought.games + again.games},
    };
  }

  private read({player, input}: AnsweredQuestion, reply: string): BotThought {
    const lines = reply.split('\n');
    const answer = this.words.response(player, input, lines[0]);
    const thought = this.thoughts.of(player, input, answer, lines.slice(lines.findIndex((line) => line.startsWith('thought '))));
    if (thought === undefined) {
      throw new Error('there is no thought');
    }
    return thought;
  }

  /** Asks the bot once no bot of a running game thinks, and again if one begins before the answer is there. */
  private async think(question: Question): Promise<string> {
    for (;;) {
      while (botRunner.isThinking) {
        if (Date.now() > this.until) {
          throw new Busy('bots of running games take all the time');
        }
        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
      }
      const {stops} = this;
      try {
        return await this.rustBot.answer(question);
      } catch (e) {
        if (this.stops === stops) {
          throw e;
        }
      }
    }
  }

  private makeWay(): void {
    if (this.isWorking) {
      this.stops++;
      this.rustBot.stop();
    }
  }
}
