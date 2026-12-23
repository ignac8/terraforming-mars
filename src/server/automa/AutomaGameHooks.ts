import {IGame} from '@/server/IGame';
import {IPlayer} from '@/server/IPlayer';
import {SerializedAutomaState} from '@/server/SerializedGame';
import {IProjectCard} from '@/server/cards/IProjectCard';
import {SelectCard} from '@/server/inputs/SelectCard';
import {message} from '@/server/logs/MessageBuilder';
import {inplaceRemove} from '@/common/utils/utils';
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
   * Returns true with the draft variant, which runs the human's research too.
   */
  public handleResearchPhase(): boolean {
    this.marsBot.goesFirst = !this.marsBot.goesFirst;
    if (this.game.gameOptions.draftVariant) {
      this.handleDraftResearchPhase();
      return true;
    }
    this.marsBot.actionDeck.buildResearch();
    return false;
  }

  /**
   * Drafts the research phase between the human and MarsBot (rulebook A, p.4).
   *
   * Each takes 1 card from their pile of 4, MarsBot at random, and they swap piles until both have 4.
   * MarsBot builds its action deck from its cards, and the human buys from theirs.
   */
  private handleDraftResearchPhase(): void {
    const {humanPlayer} = this.marsBot;
    let humanPile = this.game.projectDeck.drawN(this.game, 4);
    let marsBotPile = this.game.projectDeck.drawN(this.game, 4);
    const humanKept: Array<IProjectCard> = [];
    const marsBotKept: Array<IProjectCard> = [];

    const runDraftRound = (round: number) => {
      if (round > 4) {
        this.marsBot.actionDeck.buildResearchFromDraft(marsBotKept);
        humanPlayer.draftedCards = humanKept;
        humanPlayer.runResearchPhase();
        return;
      }

      if (marsBotPile.length > 0) {
        const picked = marsBotPile[this.game.rng.nextInt(marsBotPile.length)];
        inplaceRemove(marsBotPile, picked);
        marsBotKept.push(picked);
      }

      const title = message('Draft round ${0}/4: Pick 1 card to keep', (b) => b.number(round));
      humanPlayer.setWaitingFor(new SelectCard(title, 'Keep', humanPile).andThen(([selected]) => {
        humanKept.push(selected);
        inplaceRemove(humanPile, selected);
        [humanPile, marsBotPile] = [marsBotPile, humanPile];
        runDraftRound(round + 1);
        return undefined;
      }));
    };

    runDraftRound(1);
  }

  // ---- Save and restore ----

  public serialize(): SerializedAutomaState {
    return this.marsBot.serialize();
  }

  public restoreState(state: SerializedAutomaState): void {
    this.marsBot.restoreState(state);
  }
}
