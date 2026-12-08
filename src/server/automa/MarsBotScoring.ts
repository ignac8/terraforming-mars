import {IGame} from '@/server/IGame';
import {getAutomaMaxGeneration} from '@/common/automa/AutomaTypes';
import {BoardName} from '@/common/boards/BoardName';
import {IMarsBot} from '@/server/automa/IMarsBot';
import {Space} from '@/server/boards/Space';
import {Board} from '@/server/boards/Board';
import {MADetail} from '@/common/game/VictoryPointsBreakdown';
import {Turmoil} from '@/server/turmoil/Turmoil';
import {MarsBotTags} from '@/server/automa/MarsBotTags';
import {sum} from '@/common/utils/utils';

export interface MarsBotVPBreakdown {
  terraformRating: number;
  milestones: number;
  awards: number;
  greenery: number;
  cityAdjacentGreenery: number;
  neuralInstance: number;
  mcToVP: number;
  cardVP: number; // Only in Hard/Brutal mode
  vermin: number;
  leftoverResourcesVP: number; // With automaColonyVP: 1 VP per 2 resources left on the shipping board and Venus floaters
  turmoilVP: number; // 1 VP per party leader or chairman position (rulebook C, p.7)
  corpVP: number; // VP the corporation adds at the end (Viron)
  total: number;
  detailsMilestones: Array<MADetail>;
  detailsAwards: Array<MADetail>;
}

/** Calculates MarsBot's final score with its automa-specific rules. */
export class MarsBotScoring {
  constructor(
    private readonly marsBot: IMarsBot,
  ) {}

  /** Calculates MarsBot's complete VP breakdown. */
  public calculate(): MarsBotVPBreakdown {
    const tr = this.marsBot.player.terraformRating;
    const milestoneResult = this.calculateMilestoneVP();
    const awardResult = this.calculateAwardVP();
    const greenery = this.countGreeneryVP();
    const cities = this.marsBot.game.board.getCities(this.marsBot.player);
    const cityAdjacentGreenery = this.countCityAdjacentGreeneryVP(cities);
    const neuralInstance = this.calculateNeuralInstanceVP();
    const mcToVP = this.calculateMCtoVP();
    const cardVP = this.calculateCardVP();
    const vermin = this.calculateVerminPenalty(cities);
    const leftoverResourcesVP = this.calculateLeftoverResourcesVP();
    const turmoilVP = this.calculateTurmoilVP();
    const corpVP = this.marsBot.corpVictoryPoints();

    return {
      terraformRating: tr,
      milestones: milestoneResult.total,
      awards: awardResult.total,
      greenery,
      cityAdjacentGreenery,
      neuralInstance,
      mcToVP,
      cardVP,
      vermin,
      leftoverResourcesVP,
      turmoilVP,
      corpVP,
      total: tr + milestoneResult.total + awardResult.total + greenery + cityAdjacentGreenery + neuralInstance + mcToVP + cardVP + vermin + leftoverResourcesVP + turmoilVP + corpVP,
      detailsMilestones: milestoneResult.details,
      detailsAwards: awardResult.details,
    };
  }

  private calculateMilestoneVP(): {total: number, details: Array<MADetail>} {
    const details: Array<MADetail> = [];
    let total = 0;
    for (const cm of this.marsBot.game.claimedMilestones) {
      if (cm.player === this.marsBot.player) {
        total += 5;
        details.push({message: 'Claimed ${0} milestone', messageArgs: [cm.milestone.name], victoryPoint: 5});
      }
    }
    return {total, details};
  }

  private calculateAwardVP(): {total: number, details: Array<MADetail>} {
    const details: Array<MADetail> = [];
    let total = 0;
    for (const fa of this.marsBot.game.fundedAwards) {
      const award = fa.award;
      const marsBotScore = this.marsBot.awardValue(award);
      const humanScore = award.getScore(this.marsBot.humanPlayer);

      if (marsBotScore >= humanScore) {
        total += 5;
        details.push({message: '${0} place for ${1} award (funded by ${2})', messageArgs: ['1st', award.name, fa.player.name], victoryPoint: 5});
      }
    }
    return {total, details};
  }

  private countGreeneryVP(): number {
    return this.marsBot.game.board.getGreeneries(this.marsBot.player).length;
  }

  private countCityAdjacentGreeneryVP(cities: ReadonlyArray<Space>): number {
    let vp = 0;
    for (const space of cities) {
      const adj = this.marsBot.game.board.getAdjacentSpaces(space);
      vp += adj.filter((s) => Board.isGreenerySpace(s)).length;
    }
    return vp;
  }

  /** Scores 1 VP for each space next to the Neural Instance that the human doesn't occupy, empty or MarsBot's. */
  private calculateNeuralInstanceVP(): number {
    if (this.marsBot.neuralInstanceSpace === undefined) {
      return 0;
    }
    const adj = this.marsBot.game.board.getAdjacentSpaces(this.marsBot.neuralInstanceSpace);
    return adj.filter((s) => s.player !== this.marsBot.humanPlayer).length;
  }

  private calculateMCtoVP(): number {
    const mcPerVP = MarsBotScoring.currentMcPerVP(this.marsBot.game);
    if (mcPerVP === undefined) {
      return 0;
    }
    return Math.floor(this.marsBot.megacredits / mcPerVP);
  }

  /** Scores -1 VP for each of MarsBot's cities while Vermin is in effect, with 10 or more animals on its card. */
  private calculateVerminPenalty(cities: ReadonlyArray<Space>): number {
    if (!this.marsBot.game.verminInEffect) {
      return 0;
    }
    return -1 * cities.length;
  }

  /** On Hard and Brutal, scores 1 VP for each played project card whose printed VP icon isn't negative. */
  private calculateCardVP(): number {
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
  private calculateLeftoverResourcesVP(): number {
    if (!this.marsBot.game.gameOptions.automaColonyVP || !this.marsBot.game.gameOptions.expansions.colonies) {
      return 0;
    }
    return Math.floor((sum(Array.from(this.marsBot.shippingBoard.storage.values())) + this.marsBot.floaters) / 2);
  }

  /** Scores 1 VP for each Party Leader or Chairman position MarsBot holds (rulebook C, p.7). */
  private calculateTurmoilVP(): number {
    if (!this.marsBot.game.gameOptions.expansions.turmoil || this.marsBot.game.turmoil === undefined) {
      return 0;
    }
    return Turmoil.getTurmoil(this.marsBot.game).getVictoryPoints(this.marsBot.player);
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
