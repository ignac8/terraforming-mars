import {MarsBot} from '@/server/automa/MarsBot';
import {Random} from '@/common/utils/Random';

/** Replaces the random source that `marsBot` shuffles and inserts cards with, its game's included. */
export function setMarsBotRandom(marsBot: MarsBot, random: Random): void {
  Reflect.set(marsBot, 'random', random);
  Reflect.set(marsBot.game, 'rng', random);
  Reflect.set(marsBot.bonusDeck, 'random', random);
}
