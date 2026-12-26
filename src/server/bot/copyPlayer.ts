import {IPlayer} from '@/server/IPlayer';
import {ICorporationCard} from '@/server/cards/corporation/ICorporationCard';
import {PlayedCards} from '@/server/cards/PlayedCards';
import {Units} from '@/common/Units';

type Changeable<T> = {-readonly [K in keyof T]: T[K]};

/** A player whose cards in play, resources, production, terraform rating and tiles can be changed without changing the game. */
export type PlayerCopy = Changeable<IPlayer>;

/** An object with the fields of `original` except for `changes`. What the fields hold is shared. */
function copyWith<T extends object>(original: T, changes: object): T {
  return Object.assign(Object.create(Object.getPrototypeOf(original)), original, changes);
}

/** Copies `player` for asking what a change would bring, on a copy of the map. Everything that `PlayerCopy` doesn't name is shared with the game. */
export function copyPlayer(player: IPlayer): PlayerCopy {
  const {game} = player;
  const copy: PlayerCopy = copyWith(player, {playedCards: new PlayedCards()});
  copy.playedCards.push(...player.playedCards.asArray());
  copy.production = copyWith(player.production, {player: copy});
  copy.stock = copyWith(player.stock, {player: copy});
  copy.tags = copyWith(player.tags, {player: copy});
  const spaces = game.board.spaces.map((space) => ({...space, player: space.player === player ? copy : space.player}));
  copy.game = copyWith(game, {board: copyWith(game.board, {spaces})});
  return copy;
}

/** Copies `player` as they would be with `corporation` in play and what it declares to start with, without its tiles and cards. */
export function copyWithCorporation(player: IPlayer, corporation: ICorporationCard): PlayerCopy {
  const copy = copyPlayer(player);
  const {production, stock, titaniumValue, greeneryDiscount} = corporation.behavior ?? {};
  copy.playedCards.push(corporation);
  for (const unit of Units.keys) {
    const made = production?.[unit];
    const given = stock?.[unit];
    copy.production[unit] += typeof made === 'number' ? made : 0;
    copy.stock[unit] += typeof given === 'number' ? given : 0;
  }
  if (titaniumValue !== undefined) {
    copy.increaseTitaniumValue();
  }
  copy.plantsNeededForGreenery -= greeneryDiscount ?? 0;
  return copy;
}
