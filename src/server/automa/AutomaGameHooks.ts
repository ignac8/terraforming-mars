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
  constructor(public readonly marsBot: MarsBot) {}

  // ---- Turn flow ----

  /** Takes MarsBot's turn when `player` is MarsBot. Returns false when it is the human. */
  public handleStartActions(player: IPlayer): boolean {
    if (!player.isMarsBot) {
      return false;
    }
    this.marsBot.takeTurn();
    return true;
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
    if (this.marsBot.game.gameOptions.draftVariant) {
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
   * The last card needs no choice. MarsBot builds its action deck from its cards, and the human buys from theirs.
   */
  private handleDraftResearchPhase(): void {
    const {humanPlayer} = this.marsBot;
    let humanPile = this.marsBot.game.projectDeck.drawN(this.marsBot.game, 4);
    let marsBotPile = this.marsBot.game.projectDeck.drawN(this.marsBot.game, 4);
    const humanKept: Array<IProjectCard> = [];
    const marsBotKept: Array<IProjectCard> = [];

    const runDraftRound = () => {
      if (marsBotPile.length > 0) {
        const picked = marsBotPile[this.marsBot.game.rng.nextInt(marsBotPile.length)];
        inplaceRemove(marsBotPile, picked);
        marsBotKept.push(picked);
      }

      if (humanPile.length <= 1) {
        humanKept.push(...humanPile);
        this.marsBot.actionDeck.buildResearchFromDraft(marsBotKept);
        humanPlayer.draftedCards = humanKept;
        humanPlayer.runResearchPhase();
        return;
      }

      const title = message('Select a card to keep and pass the rest to ${0}', (b) => b.rawString(this.marsBot.player.name));
      humanPlayer.setWaitingFor(new SelectCard(title, 'Keep', humanPile).andThen(([selected]) => {
        humanKept.push(selected);
        inplaceRemove(humanPile, selected);
        [humanPile, marsBotPile] = [marsBotPile, humanPile];
        runDraftRound();
        return undefined;
      }));
    };

    runDraftRound();
  }

  // ---- Save and restore ----

  public serialize(): SerializedAutomaState {
    return this.marsBot.serialize();
  }

  public restoreState(state: SerializedAutomaState): void {
    this.marsBot.restoreState(state);
  }
}
