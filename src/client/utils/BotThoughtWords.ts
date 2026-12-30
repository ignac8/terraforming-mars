import {translateMessage, translateText} from '@/client/directives/i18n';
import {latestLoggedGeneration} from '@/client/utils/generationLog';
import {HonestChance} from '@/client/utils/HonestChance';
import {gameLocaleToIntlLocale} from '@/client/utils/LocaleUtils';
import {getPlayerName} from '@/client/utils/modelUtils';
import {getPreferences} from '@/client/utils/PreferencesManager';
import {spacesById} from '@/client/utils/spacesById';
import {BotLevel} from '@/common/bot/BotLevel';
import {BOT_FACTS, BotFact, BotMove, BotPart, BotThought} from '@/common/bot/BotThought';
import {MoveAnalysis, WholeGameSummary} from '@/common/bot/MoveAnalysis';
import {MoveGrader} from '@/common/bot/MoveGrader';
import {CardName} from '@/common/cards/CardName';
import {printedCardName} from '@/common/cards/CardRebalance';
import {Payment} from '@/common/inputs/Payment';
import {Log} from '@/common/logs/Log';
import {LogMessage} from '@/common/logs/LogMessage';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {Message} from '@/common/logs/Message';
import {ViewModel} from '@/common/models/PlayerModel';
import {ReplayMove} from '@/common/replay/ReplayModel';
import {SpaceId} from '@/common/Types';

const ENDED: Record<BotThought['ended'], string> = {
  alone: 'There was no other move to try.',
  sure: 'It stopped because the other moves fell behind or changed nothing.',
  work: 'It stopped after enough games.',
  time: 'It stopped because the time ran out.',
  quick: 'It answered at once, without imagined games.',
  plain: 'The computer player had no answer of its own here, so a simple rule moved for it.',
  untold: 'The first attempt to think failed. What the second one thought is not known.',
};

const FACTS: Record<BotFact, string> = {
  rating: 'points from terraforming: ${0}',
  milestones: 'points from milestones: ${0}',
  awards: 'points from awards: ${0}',
  greeneries: 'points from greeneries: ${0}',
  cities: 'points from cities: ${0}',
  cards: 'points from cards: ${0}',
  opponent: 'points of the best opponent: ${0}',
  generations: 'length of the game in generations: ${0}',
  income: 'M€ production at the end: ${0}',
};

const PARTS: Record<BotPart, string> = {
  points: 'points on the card: ${0}',
  production: 'production: ${0}',
  terraforming: 'terraforming: ${0}',
  tiles: 'tiles: ${0}',
  resources: 'resources and cards: ${0}',
  action: 'its action: ${0}',
  effects: 'effects with other cards: ${0}',
  tags: 'tags: ${0}',
  goals: 'milestones and awards: ${0}',
  learned: 'experience from many games: ${0}',
  misjudged: 'overrated on purpose at this level: ${0}',
  draft: 'experience from drafts: ${0}',
  other: 'its special effect: ${0}',
};

const UNITS: ReadonlyArray<[keyof Payment, string]> = [['steel', 'Steel'], ['titanium', 'Titanium'], ['heat', 'Heat'], ['plants', 'Plants']];

/** Translates `text` and puts `params` in. Unlike `translateTextWithParams` it leaves them as they are: they are in the right language already. */
function say(text: string, params: ReadonlyArray<string>): string {
  const data = params.map((value) => ({type: LogMessageDataType.RAW_STRING, value} as const));
  return Log.applyData({message: translateText(text), data}, (datum) => String(datum.value));
}

/** A lead of so many standard errors is more than luck. */
const CLEAR = 2;

export type ThoughtRow = {move: string, win?: string, points?: string, place?: string, games?: string};

/** Tells people in their language what bots thought. */
export class BotThoughtWords {
  private readonly numbers: Intl.NumberFormat;
  private readonly changes: Intl.NumberFormat;
  /** For means over many moves, which are small. */
  private readonly means: Intl.NumberFormat;

  /**
   * `view`: the replayed game, for the names of players and spaces.
   * `levels`: those of the bots that thought, if they aren't the ones at the table.
   */
  constructor(private readonly view: ViewModel, private readonly levels?: ReadonlyArray<BotLevel>) {
    const locale = gameLocaleToIntlLocale(getPreferences().lang || 'en');
    this.numbers = new Intl.NumberFormat(locale, {maximumFractionDigits: 1});
    this.changes = new Intl.NumberFormat(locale, {maximumFractionDigits: 1, signDisplay: 'exceptZero'});
    this.means = new Intl.NumberFormat(locale, {maximumFractionDigits: 2, signDisplay: 'exceptZero'});
  }

  /** How much the bot has tried and why it stopped. */
  public effort({games, tried, ended}: BotThought): string {
    const counts = games === 0 ? [] : [say('Moves tried: ${0}. Imagined games: ${1}.', [String(tried), String(games)])];
    return [...counts, translateText(ENDED[ended])].join(' ');
  }

  /** The moves, the bot's own first. */
  public rows({moves, bot}: BotThought): Array<ThoughtRow> {
    const honest = this.honest(bot);
    return moves.map((move) => {
      if (move.odds === undefined) {
        return {move: this.move(move)};
      }
      const [win, points, place, games] = move.odds;
      const chance = this.showsChance ? {win: this.numbers.format(honest?.of(win) ?? win) + '%'} : {};
      return {move: this.move(move), ...chance, points: this.numbers.format(points), place: this.numbers.format(place), games: String(games)};
    });
  }

  /** Why it was this move, as far as the numbers tell. */
  public reasons({moves, apart, card, bot}: BotThought): Array<string> {
    const [first, second] = moves;
    const reasons: Array<string> = [];
    if (second?.odds !== undefined) {
      const [win, , , , ahead, error] = second.odds;
      const stretch = this.honest(bot)?.stretch(first.odds?.[0] ?? win, win) ?? 1;
      if (ahead === 0 && error === 0) {
        reasons.push(translateText('The closest other move came out the same, so the numbers give no reason for one of them.'));
      } else {
        if (this.showsChance) {
          reasons.push(say('Lead over the closest other move: ${0} ± ${1} percentage points.', [this.numbers.format(ahead * stretch), this.numbers.format(error * stretch)]) + ' ' +
            translateText(ahead > CLEAR * error ? 'That is more than luck.' : ahead >= 0 ? 'That could be luck.' :
              'So the other one looked better, but too uncertain to count.'));
        }
        const facts = BOT_FACTS.filter((fact) => apart?.[fact] !== undefined);
        if (facts.length > 0) {
          reasons.push(say('What this move changes, compared with the closest other one: ${0}.', [this.changed(facts, FACTS, apart ?? {})]));
        } else if (this.showsChance) {
          reasons.push(translateText('Nothing else in the imagined games differs enough to name a reason.'));
        }
      }
    }
    if (card !== undefined && first.cards?.length === 1) {
      const worth = say('At first sight ${0} is worth ${1} M€ to the computer player and costs ${2} M€.',
        [this.cards(first.cards), this.numbers.format(card.worth), this.numbers.format(card.price)]);
      const parts = Object.keys(card.parts) as Array<BotPart>;
      reasons.push(parts.length === 0 ? worth : worth + ' ' + say('Largest parts in M€: ${0}.', [this.changed(parts, PARTS, card.parts)]));
    }
    return reasons;
  }

  private changed<T extends string>(names: ReadonlyArray<T>, words: Record<T, string>, values: Partial<Record<T, number>>): string {
    return names.map((name) => say(words[name], [this.changes.format(values[name] ?? 0)])).join('; ');
  }

  /** False on a map without test games, where people read no chance to win at all. */
  public get showsChance(): boolean {
    return HonestChance.knows(this.view.game.gameOptions.boardName);
  }

  /** The stored thought keeps the chance as the bot told it. Only what people read is corrected. */
  private honest(bot: number | undefined): HonestChance | undefined {
    const {players, game} = this.view;
    return !this.showsChance ? undefined : HonestChance.for(bot, players.length, this.levels ?? game.gameOptions.botLevels?.map(({level}) => level) ?? []);
  }

  /** Whether it was measured how often a bot really wins where it tells a chance. */
  public knowsChance({bot}: BotThought): boolean {
    return this.honest(bot) !== undefined;
  }

  /** Whether the computer player would have done what a person did. */
  public verdict({verdict, played, thought}: MoveAnalysis): string {
    if (verdict === 'same') {
      return say('The computer player would have done the same: ${0}.', [this.move(thought.moves[0])]);
    }
    const other = this.move(thought.moves[1 - played]);
    if (MoveGrader.grade({verdict, played, thought}) === 'beats') {
      return say('This move is clearly better than what the computer player would have chosen: ${0}.', [other]);
    }
    return verdict === 'better' ?
      say('The computer player would have chosen this instead: ${0}.', [other]) :
      say('About equal. The computer player leaned towards this, but cannot tell which move is better: ${0}.', [other]);
  }

  /** How far the computer player has come with the moves of a game. `isRunning`: it goes on with the others. */
  public progress({seen, moves}: WholeGameSummary, isRunning: boolean): string {
    const text = isRunning ? 'Looked at ${0} of ${1} moves. This takes many minutes and goes on when you leave the page.' : 'Looked at ${0} of ${1} moves.';
    return say(text, [String(seen), String(moves)]);
  }

  /** What a move gained or cost. Undefined where its mark has no plus or minus. */
  public value(analysis: MoveAnalysis): string | undefined {
    const grade = MoveGrader.grade(analysis);
    // A move that only came in another order has no number of its own
    return grade === 'best' || grade === 'good' || analysis.later === true ? undefined : say('${0} points of lead', [this.means.format(MoveGrader.value(analysis))]);
  }

  /** The mean value of the moves of a game, and how many of them have none. */
  public average({average, unread}: WholeGameSummary): string {
    const text = say('On average per move: ${0} points of lead.', [this.means.format(average)]);
    return unread === 0 ? text : text + ' ' + say('Moves that it cannot judge: ${0}.', [String(unread)]);
  }

  /** What the computer player would have done instead of a move, which has this number in the replay, and at `more` moves of the generation. */
  public instead(number: number, {played, thought}: MoveAnalysis, more: number): string {
    const [own, other] = [thought.moves[played], thought.moves[1 - played]].map((move) => this.move(move));
    const words = say('Move ${0}: ${1} instead of ${2}.', [String(number), other, own]);
    const lead = this.lead(thought);
    return [
      words,
      ...(lead === undefined ? [] : [say('Lead: ${0} ± ${1} percentage points.', lead)]),
      ...(more === 0 ? [] : [say('Also at other moves of this generation: ${0}.', [String(more)])]),
    ].join(' ');
  }

  /** The lead of the first move over the second and its standard error, where it is known what a chance means. */
  private lead(thought: BotThought): [string, string] | undefined {
    const {moves, bot} = thought;
    const honest = MoveGrader.hasFewGames(thought) ? undefined : this.honest(bot);
    const [win, , , , ahead, error] = moves[1]?.odds ?? [];
    if (honest === undefined || win === undefined || ahead === undefined || error === undefined) {
      return undefined;
    }
    const stretch = honest.stretch(moves[0].odds?.[0] ?? win, win);
    return [this.numbers.format(ahead * stretch), this.numbers.format(error * stretch)];
  }

  /** How far the first move is ahead of the second, and what it changes. Undefined when there is nothing to tell. */
  public difference(thought: BotThought): string | undefined {
    const {moves, apart} = thought;
    const ahead = moves[1]?.odds?.[4];
    if (ahead === undefined) {
      return undefined;
    }
    const lead = this.lead(thought);
    const facts = BOT_FACTS.filter((fact) => apart?.[fact] !== undefined);
    const parts = [
      ...(lead === undefined ? [] : [say('Lead of the first move over the second: ${0} ± ${1} percentage points.', lead)]),
      ...(lead === undefined || ahead >= 0 ? [] : [translateText('So the other one looked better, but too uncertain to count.')]),
      ...(facts.length === 0 ? [] : [say('What the first move changes: ${0}.', [this.changed(facts, FACTS, apart ?? {})])]),
    ];
    return parts.length === 0 ? undefined : parts.join(' ');
  }

  /** What the chance to win means. */
  public chance({bot}: BotThought): string {
    return translateText(this.honest(bot) === undefined ?
      'The chance to win is counted from the lead at the end of these games: no lead counts as 50%, 8 points ahead as 73%, 8 points behind as 27%.' :
      'The chance to win comes from the lead at the end of these games and is corrected by how often such computer players really won against each other in test games. Points and place are not corrected, so they look a little too good.');
  }

  /** The question that the bot answered, unless its move says that already. */
  public question({about}: BotThought): string | undefined {
    return about === undefined || about === '' ? undefined : this.text(about);
  }

  public move(move: BotMove): string {
    const {kind, name, space, color, amount} = move;
    const cards = this.cards(move.cards ?? []);
    const named = name === undefined ? '' : this.text(name);
    const where = space === undefined ? '' : this.space(space);
    const paid = this.paid(move.paid ?? {});
    switch (kind) {
    case 'start': return say('Start with ${0}', [cards]);
    case 'draft': return say('Draft ${0}', [cards]);
    case 'buy': return cards === '' ? translateText('Buy no card') : say('Buy ${0}', [cards]);
    case 'claim': return say('Claim the milestone ${0}', [named]);
    case 'award': return say('Fund the award ${0}', [named]);
    case 'greenery': return say('Plants into a greenery on space ${0}', [where]);
    case 'heat': return translateText('Heat into temperature');
    case 'policy': return translateText('Use the policy of the ruling party');
    case 'action': return say('Use the action of ${0}', [cards]);
    case 'play': return say('Play ${0} for ${1}', [cards, paid]);
    case 'delegate': return say('Send a delegate to ${0}', [named]);
    case 'project': return say('Standard project ${0} for ${1}', [cards, paid]);
    case 'trade': return say('Trade with ${0}', [named]);
    case 'colony': return say('Colony tile: ${0}', [named]);
    case 'sell': return say('Sell patents: ${0}', [cards]);
    case 'pass': return translateText('Pass for this generation');
    case 'end': return translateText('End Turn');
    case 'pay': return say('Pay ${0}', [paid]);
    default: {
      const details = [cards, where === '' ? '' : say('Space ${0}', [where]), color === undefined ? '' : getPlayerName(this.view, color) ?? color,
        amount === undefined ? '' : String(amount)].filter((text) => text !== '');
      return [...(named === '' ? [] : [named]), ...details].join(': ') || translateText('No card');
    }
    }
  }

  private cards(cards: ReadonlyArray<CardName>): string {
    return cards.map((card) => translateText(printedCardName(card).split(':')[0])).join(', ');
  }

  private text(text: string | Message): string {
    // `translateMessage` changes what it gets
    return typeof text === 'string' ? translateText(text) : translateMessage({...text});
  }

  private space(id: SpaceId): string {
    return spacesById(this.view.game.spaces).get(id)?.a9 ?? id;
  }

  private paid(payment: Partial<Payment>): string {
    const units = UNITS.filter(([unit]) => payment[unit] !== undefined).map(([unit, name]) => `${translateText(name)}: ${payment[unit]}`);
    const {megacredits} = payment;
    return [...(megacredits !== undefined || units.length === 0 ? [`${megacredits ?? 0} M€`] : []), ...units].join(', ');
  }

  /** All thoughts of the game as text, one paragraph for each. The numbers of the moves are those of the list. */
  public wholeGame(moves: ReadonlyArray<ReplayMove>): string {
    const imagined = moves.flatMap(({thoughts}) => thoughts ?? []).filter(({thought}) => thought.games > 0);
    const paragraphs = imagined.length > 0 ? [this.notes(imagined[imagined.length - 1].thought).join('\n')] : [];
    const messages: Array<LogMessage> = [];
    moves.forEach(({thoughts, undone, messages: more}, i) => {
      for (const {color, thought} of thoughts ?? []) {
        const [own, ...others] = this.rows(thought);
        const question = this.question(thought);
        paragraphs.push([
          `${i + 1}. ` + say('Generation ${0}', [String(latestLoggedGeneration(messages))]) + `, ${getPlayerName(this.view, color) ?? color}` +
            (undone ? ` (${translateText('undone')})` : ''),
          ...(question === undefined ? [] : [question]),
          '> ' + BotThoughtWords.line(own),
          ...others.map((row) => '  ' + BotThoughtWords.line(row)),
          this.effort(thought),
          ...this.reasons(thought),
        ].join('\n'));
      }
      messages.push(...(undone ? [] : more));
    });
    return paragraphs.join('\n\n') + '\n';
  }

  private static line({move, win, points, place, games}: ThoughtRow): string {
    if (games === undefined) {
      return move;
    }
    const numbers = [points ?? '', place ?? '', games];
    return `${move} | ` + (win === undefined ? say('points ${0}, place ${1}, games ${2}', numbers) :
      say('chance to win ${0}, points ${1}, place ${2}, games ${3}', [win, ...numbers]));
  }

  /** What the numbers mean. */
  private notes(thought: BotThought): ReadonlyArray<string> {
    return [
      translateText('Before a move the computer player plays the rest of the game many times in its head. It does not know the hidden cards, so it deals them anew each time.'),
      ...(this.showsChance ? [this.chance(thought)] : []),
      translateText('The first move is the one that it made. The others are measured on the imagined games that they have in common with it.'),
    ];
  }
}
