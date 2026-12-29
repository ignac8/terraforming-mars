import {BonusCardName} from '@/common/automa/BonusCardName';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';
import {GlobalParameter} from '@/common/GlobalParameter';
import {SpaceId} from '@/common/Types';
import {SerializedDeck} from '@/server/cards/SerializedDeck';

export type SerializedMarsBot = {
  /** How far each track has advanced, in board order. */
  trackPositions: Array<number>;
  /** The spaces each track regressed from and has not advanced back onto, in board order. */
  trackRegressedPositions: Array<Array<number>>;
  megacredits: number;
  floaters: number;
  actionDeckCardNames: Array<BonusCardName | CardName>;
  destroyedBonusCards: number;
  bonusDeck: SerializedDeck<BonusCardName | CardName>;
  playedProjectCardNames: Array<CardName>;
  /** The terraform rating of MarsBot's player, which isn't serialized with the other players. */
  terraformRating: number;
  /** The global parameter steps of MarsBot's player. */
  globalParameterSteps: Record<GlobalParameter, number>;
  corpSpecificState: Record<string, number>;
  hasSecondTradeFleet: boolean;
  markerSpaceIds: Array<SpaceId>;
  neuralInstanceSpaceId: SpaceId | undefined;
  shippingBoard: Partial<Record<ColonyName, number>>;
  temperatureRaises: number;
  firstTurnCheckedGeneration: number;
  corpId: CardName | undefined;
  /** The cubes the tracks have reached, by `MarsBotCorpTrackCubes.key`. */
  triggeredCubePositions: Array<string>;
  /** The VP of MarsBot's player at the end of each generation. */
  vpByGeneration: Array<number>;
  /** The hand MarsBot passes on next in a draft. Empty outside of one. */
  draftHand: Array<CardName>;
  /** The cards MarsBot has drafted so far. Empty once its action deck is built from them. */
  draftedCards: Array<CardName>;
  beforeActionPhasePending: boolean;
  /** The corporation MarsBot will play, during the initial draft and until the player has played theirs. */
  revealedCorpId: CardName | undefined;
  firstTurnCheckedGeneration: number;
  /** The colony cubes the tracks haven't reached, by `MarsBotCorpTrackCubes.key`. */
  colonyCubePositions: Array<string>;
};
