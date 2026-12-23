import {SerializedGame} from '../SerializedGame';
import {Random, StrongRandom} from '../../common/utils/Random';
import {inplaceShuffle} from '../utils/shuffle';
import {shuffleMarsBotHiddenPiles} from '../automa/shuffleMarsBotHiddenPiles';
import {Phase} from '../../common/Phase';

/**
 * Reorders every pile no player has seen, in a serialized game, and gives the game a new
 * random generator. Face-up information (hands, discards, the visible global events) is unchanged,
 * except for a MarsBot draft that nobody has picked in: its cards go back to be dealt again.
 *
 * It shuffles the draw piles alone. `Deck.shuffle()` also merges the discards back in.
 */
export function shuffleHiddenPiles(d: SerializedGame, random: Random): void {
  returnMarsBotDraftDeal(d);
  inplaceShuffle(d.projectDeck.drawPile, random);
  inplaceShuffle(d.corporationDeck.drawPile, random);
  inplaceShuffle(d.preludeDeck.drawPile, random);
  inplaceShuffle(d.ceoDeck.drawPile, random);
  if (d.turmoil !== undefined) {
    const dealer = d.turmoil.globalEventDealer;
    inplaceShuffle('drawPile' in dealer ? dealer.drawPile : dealer.deck, random);
  }
  if (d.underworldData !== undefined) {
    inplaceShuffle(d.underworldData.tokens, random);
  }
  if (d.automaState !== undefined) {
    shuffleMarsBotHiddenPiles(d.automaState, random);
  }

  // Continue on a fresh, strong generator so the reshuffled piles stay unpredictable.
  d.rng = StrongRandom.newInstance().serialize();
  delete d.seed;
  delete d.currentSeed;
}

/**
 * Puts the hands of a MarsBot draft's first round back into the project deck, with MarsBot's pick.
 *
 * Loading the game then deals them again. Once the player has picked, the hands stay.
 */
function returnMarsBotDraftDeal(d: SerializedGame): void {
  const state = d.automaState;
  if (state === undefined || d.phase !== Phase.DRAFTING || d.draftRound !== 1) {
    return;
  }
  const human = d.players[0];
  d.projectDeck.drawPile.push(...human.draftHand, ...state.draftHand ?? [], ...state.draftedCards ?? []);
  human.draftHand = [];
  delete human.needsToDraft;
  delete state.draftHand;
  delete state.draftedCards;
}
