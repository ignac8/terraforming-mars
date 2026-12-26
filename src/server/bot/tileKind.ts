/* Taken from the wrybit fork of this repo (GPL-3.0). */
import {SelectSpace} from '@/server/inputs/SelectSpace';
import {PlayerInput} from '@/server/PlayerInput';
import {ICard} from '@/server/cards/ICard';
import {newCard} from '@/server/createCard';
import {CardName} from '@/common/cards/CardName';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {SpaceType} from '@/common/boards/SpaceType';
import {TileType} from '@/common/TileType';
import {TileKind} from './View';

/** The card named in a title like "Select space for Commercial District tile", if any. */
function cardOfTitle(title: PlayerInput['title']): ICard | undefined {
  const named = typeof title === 'string' ? undefined : title.data.find((data) => data.type === LogMessageDataType.CARD);
  return named === undefined ? undefined : newCard(named.value as CardName);
}

/** Which tile the question is about. The game doesn't say it, so it is read from the title and the spaces. */
export function tileKindOf(input: SelectSpace): TileKind {
  if (input.spaces.length > 0 && input.spaces.every((space) => space.spaceType === SpaceType.OCEAN)) {
    return 'ocean';
  }
  const {title} = input;
  const data = typeof title === 'string' ? [] : title.data.map((one) => String(one.value));
  const card = cardOfTitle(title);
  const points = card?.victoryPoints;
  if (typeof points === 'object' && points.cities !== undefined && points.nextToThis !== undefined) {
    return 'cityNeighbour';
  }
  if (card?.tilesBuilt.some((tile) => tile === TileType.CITY || tile === TileType.CAPITAL)) {
    return 'city';
  }
  const text = `${typeof title === 'string' ? title : title.message} ${data.join(' ')}`.toLowerCase();
  // Ecological Zone and Industrial Center ask for a neighbour, not for that kind of tile
  if (text.includes('special tile') || text.includes('adjacent to a city tile')) {
    return 'other';
  }
  return (['greenery', 'city', 'ocean'] as const).find((kind) => text.includes(kind)) ?? 'other';
}
