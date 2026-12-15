import {IGame} from '@/server/IGame';
import {getAutomaMaxGeneration} from '@/common/automa/AutomaTypes';
import {BoardName} from '@/common/boards/BoardName';
import {IMarsBot} from '@/server/automa/IMarsBot';
import {CardName} from '@/common/cards/CardName';
import {VictoryPointsBreakdown} from '@/common/game/VictoryPointsBreakdown';
import {Board} from '@/server/boards/Board';
import {VictoryPointsBreakdownBuilder} from '@/server/game/VictoryPointsBreakdownBuilder';
import {MarsBotTags} from '@/server/automa/MarsBotTags';
import {sum} from '@/common/utils/utils';

/** The calculation of MarsBot's final score, with its automa-specific rules. */
export class MarsBotScoring {
  constructor(
    private readonly marsBot: IMarsBot,
  ) {}

  /** Calculates MarsBot's VP, with what only MarsBot scores listed next to the cards. */
  public calculate(): VictoryPointsBreakdown {
    const builder = new VictoryPointsBreakdownBuilder();
    const board = this.marsBot.game.board;
    const cities = board.getCities(this.marsBot.player);

    builder.setVictoryPoints('terraformRating', this.marsBot.player.terraformRating);
    this.scoreMilestones(builder);
    this.scoreAwards(builder);
    builder.setVictoryPoints('greenery', board.getGreeneries(this.marsBot.player).length);
    for (const city of cities) {
      builder.setVictoryPoints('city', board.getAdjacentSpaces(city).filter(Board.isGreenerySpace).length);
    }

    const others: ReadonlyArray<[name: string, vp: number]> = [
      ['Neural Instance', this.neuralInstanceVP()],
      ['MC to VP', this.megacreditsVP()],
      ['Card VP (hard mode)', this.cardVP()],
      [CardName.VERMIN, this.marsBot.game.verminInEffect ? -cities.length : 0],
      ['Leftover resources', this.leftoverResourcesVP()],
      ['Turmoil Points', this.turmoilVP()],
      ['Corporation', this.marsBot.corpVictoryPoints()],
    ];
    for (const [name, vp] of others) {
      if (vp !== 0) {
        builder.setVictoryPoints('victoryPoints', vp, name);
      }
    }
    return builder.build();
  }

  private scoreMilestones(builder: VictoryPointsBreakdownBuilder): void {
    for (const claimed of this.marsBot.game.claimedMilestones) {
      if (claimed.player === this.marsBot.player) {
        builder.setVictoryPoints('milestones', 5, 'Claimed ${0} milestone', [claimed.milestone.name]);
      }
    }
  }

  /** Scores 5 VP for each funded award where MarsBot ties or beats the player. */
  private scoreAwards(builder: VictoryPointsBreakdownBuilder): void {
    for (const {award, player} of this.marsBot.game.fundedAwards) {
      if (this.marsBot.awardValue(award) >= award.getScore(this.marsBot.humanPlayer)) {
        builder.setVictoryPoints('awards', 5, '${0} place for ${1} award (funded by ${2})', ['1st', award.name, player.name]);
      }
    }
  }

  /** 1 VP for each space next to the Neural Instance that the human doesn't occupy, empty or MarsBot's. */
  private neuralInstanceVP(): number {
    if (this.marsBot.neuralInstanceSpace === undefined) {
      return 0;
    }
    const adjacent = this.marsBot.game.board.getAdjacentSpaces(this.marsBot.neuralInstanceSpace);
    return adjacent.filter((space) => space.player !== this.marsBot.humanPlayer).length;
  }

  private megacreditsVP(): number {
    const mcPerVP = MarsBotScoring.currentMcPerVP(this.marsBot.game);
    return mcPerVP === undefined ? 0 : Math.floor(this.marsBot.megacredits / mcPerVP);
  }

  /** 1 VP for each Party Leader or Chairman position MarsBot holds (rulebook C, p.7). */
  private turmoilVP(): number {
    return this.marsBot.game.turmoil?.getVictoryPoints(this.marsBot.player) ?? 0;
  }

  /** On Hard and Brutal, scores 1 VP for each played project card whose printed VP icon isn't negative. */
  private cardVP(): number {
    if (this.marsBot.difficulty !== 'hard' && this.marsBot.difficulty !== 'brutal') {
      return 0;
    }
    // Designer ruling, BGG thread 3386410 (TDaver): a card with no VP icon doesn't count, one
    // with a conditional or per-resource icon does, and a negative icon doesn't.
    return this.marsBot.playedProjectCards.filter((card) => {
      const vp = MarsBotTags.printedVictoryPoints(card);
      return vp !== undefined && vp >= 0;
    }).length;
  }

  /**
   * With the `automaColonyVP` option, scores 1 VP for each 2 resources MarsBot has left on its Colonies
   * shipping board and floaters on the Venus board, rounded down.
   *
   * The rulebook doesn't score them; it is the designer's intent (TDaver, BGG 3408751, 3373832).
   */
  private leftoverResourcesVP(): number {
    if (!this.marsBot.game.gameOptions.automaColonyVP || !this.marsBot.game.gameOptions.expansions.colonies) {
      return 0;
    }
    return Math.floor((sum(Array.from(this.marsBot.shippingBoard.storage.values())) + this.marsBot.floaters) / 2);
  }

  private static buildMcToVpTable(maxGen: number): ReadonlyArray<{maxGeneration: number, mcPerVP: number}> {
    const table: Array<{maxGeneration: number, mcPerVP: number}> = [];
    for (let mcPerVP = 8; mcPerVP >= 1; mcPerVP--) {
      table.push({maxGeneration: maxGen - mcPerVP, mcPerVP});
    }
    return table;
  }

  /** M€ per VP in `generation` on `boardName`, or undefined from the generation limit on. */
  public static getMcPerVP(generation: number, preludeExtension: boolean, boardName: BoardName): number | undefined {
    const table = MarsBotScoring.buildMcToVpTable(getAutomaMaxGeneration(preludeExtension, boardName));
    const entry = table.find((e) => generation <= e.maxGeneration);
    return entry?.mcPerVP;
  }

  /**
   * M€ per VP for the generation the game is in, or undefined once the generation limit is reached.
   *
   * Without a generation limit the table's last row (1 M€ per VP) applies from then on.
   */
  public static currentMcPerVP(game: IGame): number | undefined {
    const opts = game.gameOptions;
    const maxGeneration = getAutomaMaxGeneration(opts.expansions.prelude, opts.boardName);
    let generation = game.generation;
    if (opts.automaNoGenerationLimit) {
      generation = Math.min(generation, maxGeneration - 1);
    } else if (generation >= maxGeneration) {
      return undefined;
    }
    return MarsBotScoring.getMcPerVP(generation, opts.expansions.prelude, opts.boardName);
  }
}
