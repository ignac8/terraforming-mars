import {CardName} from '@/common/cards/CardName';
import {Tag} from '@/common/cards/Tag';
import {Resource} from '@/common/Resource';
import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {SerializedAutomaState} from '@/server/SerializedGame';
import {MarsBot} from '@/server/automa/MarsBot';

/**
 * The hooks that let MarsBot into the `Game` lifecycle.
 *
 * `Game` holds them as `automaHooks`, which is undefined in a game without MarsBot. A hook that can
 * decline returns whether it handled the call.
 */
export class AutomaGameHooks {
  constructor(
    private readonly game: IGame,
    public readonly marsBot: MarsBot,
  ) {}

  // ---- Turn flow ----

  /** Takes MarsBot's turn when `player` is MarsBot. Returns false when it is the human. */
  public handleStartActions(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    this.marsBot.takeTurn();
    return true;
  }

  /**
   * Gets the player who takes the next turn. The two alternate until one passes, and the other goes on alone.
   *
   * Returns undefined when both have passed.
   */
  public getNextPlayer(): IPlayer | undefined {
    const {player, humanPlayer} = this.marsBot;
    const order = this.game.activePlayer === humanPlayer ? [player, humanPlayer] : [humanPlayer, player];
    return order.find((next) => !this.game.hasPassedThisActionPhase(next));
  }

  /** True when MarsBot, the human's only opponent, has passed. */
  public allOtherPlayersHavePassed(): boolean {
    return this.game.hasPassedThisActionPhase(this.marsBot.player);
  }

  /** Gets the player who starts the action phase. */
  public getFirstPlayerForActionPhase(): IPlayer {
    return this.marsBot.goesFirst ? this.marsBot.player : this.marsBot.humanPlayer;
  }

  // ---- Phases ----

  /**
   * Runs MarsBot's research phase, from generation 2 on.
   *
   * The human goes first in generation 1, and the first turn then alternates (rulebook A, p.4).
   */
  public handleResearchPhase(): void {
    this.marsBot.goesFirst = !this.marsBot.goesFirst;
    this.marsBot.actionDeck.buildResearch();
  }

  // ---- Cards ----

  /**
   * Has MarsBot pay 2 M€ for a St. Joseph cathedral on its city, and advance its least advanced track.
   *
   * Returns false when `cityOwner` is the human.
   */
  public handleStJosephCathedral(cityOwner: IPlayer): boolean {
    if (!cityOwner.isMarsBot) {
      return false;
    }
    if (this.marsBot.megacredits >= 2) {
      this.marsBot.loseMc(2);
      this.marsBot.advanceTrack(this.marsBot.marsBotBoard.getLeastAdvancedTrackIndex());
      this.game.log('MarsBot pays 2 M€ and advances its least advanced track (${0})', (b) => b.cardName(CardName.ST_JOSEPH_OF_CUPERTINO_MISSION));
    } else {
      this.game.log('MarsBot cannot afford 2 M€ (${0})', (b) => b.cardName(CardName.ST_JOSEPH_OF_CUPERTINO_MISSION));
    }
    return true;
  }

  /**
   * Pays MarsBot 1 M€ instead of the card Sponsored Academies deals an opponent.
   *
   * Returns false when `opponent` is the human.
   */
  public handleOpponentCardDraw(opponent: IPlayer): boolean {
    if (!opponent.isMarsBot) {
      return false;
    }
    this.marsBot.gainMc(1);
    this.game.log('MarsBot gains 1 M€ (${0})', (b) => b.cardName(CardName.SPONSORED_ACADEMIES));
    return true;
  }

  /** Corrects `player`'s Galilean Waystation production to count half of MarsBot's Jovian track position, rounded down. */
  public adjustGalileanWaystation(player: IPlayer): void {
    const position = this.marsBot.marsBotBoard.trackPosition(Tag.JOVIAN);
    // The card counted the whole position if MarsBot is among the opponents whose tags it reads.
    const counted = player.opponents.includes(this.marsBot.player) ? position : 0;
    player.production.add(Resource.MEGACREDITS, Math.floor(position / 2) - counted, {log: false});
  }

  // ---- Save and restore ----

  public serialize(): SerializedAutomaState {
    return this.marsBot.serialize();
  }

  public restoreState(state: SerializedAutomaState): void {
    this.marsBot.restoreState(state);
  }
}
