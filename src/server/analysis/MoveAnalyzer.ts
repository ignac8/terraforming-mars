import {HARDEST_BOT_LEVEL} from '@/common/bot/BotLevel';
import {BotThought} from '@/common/bot/BotThought';
import {MoveAnalysis, MoveAnalysisOffer, MoveAnalysisReply, MoveAnalysisRequest} from '@/common/bot/MoveAnalysis';
import {whyBotsCannotPlay} from '@/common/game/validateNewGameConfig';
import {Message} from '@/common/logs/Message';
import {Phase} from '@/common/Phase';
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

const THREADS = 2;
/** Fewer threads than those of a bot in a game need more time for the same work. */
const MORE_TIME = 2;
/** What the two moves get that are measured again: less than a whole thought, which has more moves to try. */
const WORK_FOR_TWO = 400_000;
/** So many standard errors, and so many points of percent, until a move counts as better. */
const CLEAR_ERRORS = 3;
const CLEAR_POINTS = 1;
/** The measuring of two moves ends early at so many. More than `CLEAR_ERRORS`, as it is checked again and again. */
const SURE_ERRORS = 5;
const MOST_WAITING = 10;
const MOST_FOR_A_GAME = 60;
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
 * It works on one move at a time in threads of its own, and only while no bot of a running game thinks. When one begins, it stops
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

  /**
   * What came out for the answers to this move, or that it isn't ready yet. The first one who asks starts it.
   *
   * `asker`: who asks. Everybody can wait for one move at a time.
   */
  public async ask(game: IGame, request: MoveAnalysisRequest, asker: ParticipantId): Promise<MoveAnalysisReply> {
    // Checked each time: a rewind may have brought the game back
    const offer = await this.offer(game);
    if (offer.status !== 'ready') {
      return offer.status === 'off' ? {status: 'cannot', reason: CANNOT_TELL} : offer;
    }
    if (!offer.movers.includes(request.color)) {
      return {status: 'cannot', reason: CANNOT_TELL};
    }
    const key = `${game.id}/${request.saveId}/${request.color}`;
    if (this.jobs.some((job) => job.key === key)) {
      return {status: 'thinking'};
    }
    const stored = await Database.getInstance().getMoveAnalyses(game.id).catch(() => []);
    const known = stored.find(({saveId, color}) => saveId === request.saveId && color === request.color);
    if (known !== undefined) {
      return {status: 'done', analyses: known.analyses};
    }
    const reply = this.replies.get(key);
    if (reply !== undefined) {
      if (reply.status === 'busy') {
        // Told once. Who asks after that starts it again
        this.replies.delete(key);
      }
      return reply;
    }
    if (stored.length + this.jobs.filter((job) => job.game.id === game.id).length >= MOST_FOR_A_GAME) {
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

  /** Resolves when nothing is left to do. */
  public async whenDone(): Promise<void> {
    while (this.jobs.length > 0) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  }

  public resetForTesting(): void {
    this.jobs.length = 0;
    this.replies.clear();
    this.walks.clear();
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
    for (let job = this.jobs[0]; job !== undefined; job = this.jobs[0]) {
      const reply = await this.analyse(job);
      if (this.replies.size >= MOST_REPLIES) {
        this.replies.clear();
      }
      this.replies.set(job.key, reply);
      this.jobs.splice(this.jobs.indexOf(job), 1);
    }
    this.isWorking = false;
    this.rustBot.stop();
  }

  private async analyse({game, request}: Job): Promise<MoveAnalysisReply> {
    this.until = Date.now() + this.giveUpMs;
    const analyses: Array<MoveAnalysis> = [];
    try {
      const isThere = await this.walk(game, request).visit(request.saveId, async (question) => {
        analyses.push(await this.compare(question));
      });
      if (!isThere) {
        return {status: 'cannot', reason: CANNOT_TELL};
      }
      if (game.phase === Phase.END && !game.retired) {
        await Database.getInstance().saveMoveAnalysis({gameId: game.id, ...request, analyses})
          .catch((e) => console.warn(`analysis: unable to store save ${request.saveId} of ${game.id}`, e));
      }
      return {status: 'done', analyses};
    } catch (e) {
      if (e instanceof Busy) {
        return {status: 'busy', reason: 'Computer players in running games need all the time now. Try again later.'};
      }
      console.warn(`analysis: nothing to tell about save ${request.saveId} of ${game.id}`, e);
      return {status: 'cannot', reason: CANNOT_TELL};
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
    const {player, text, played} = question;
    const program = BotWords.program(player.game);
    const {plan, ms} = this.thinking.at(HARDEST_BOT_LEVEL);
    const think = (more: string, seed: number) => this.think({program, text: `${plan} why=1 ${more}\n${text}`, ms: ms * MORE_TIME, seed});
    const given = (answer: string) => 'given=' + answer.replaceAll(' ', ':');

    const first = await think(given(played), 1);
    const chosen = first.split('\n')[0];
    const thought = this.read(question, first);
    if (chosen === played) {
      return {verdict: 'same', played: 0, thought};
    }
    const work = Math.min(WORK_FOR_TWO, Number(/ work=(\d+)/.exec(plan)?.[1]));
    const second = await think(`work=${work} ideas=0 drop=${SURE_ERRORS} ${given(chosen)} ${given(played)}`, 2);
    const again = this.read(question, second);
    const [, other] = again.moves;
    if (other?.odds === undefined) {
      throw new Error('the two moves could not be compared');
    }
    const [, , , , ahead, error] = other.odds;
    const isPlayedFirst = second.split('\n')[0] === played;
    return {
      verdict: !isPlayedFirst && ahead >= CLEAR_POINTS && ahead >= CLEAR_ERRORS * error ? 'better' : 'equal',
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
