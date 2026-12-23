import {ALL_RESOURCES, Resource} from '@/common/Resource';
import {IMarsBot} from '@/server/automa/IMarsBot';
import {MarsBotTrack} from '@/server/automa/MarsBotBoard';
import {Production} from '@/server/player/Production';

/**
 * The production of MarsBot's player, which is how far its tracks have advanced (rulebook A, p.4-5).
 *
 * Each resource reads as the position of the track that carries it. MarsBot produces nothing, so a gain does nothing.
 */
export class MarsBotProduction extends Production {
  constructor(private readonly marsBot: IMarsBot) {
    super(marsBot.player);
    // `BaseStock` declares the resources as fields, which a subclass can't override with getters.
    for (const resource of ALL_RESOURCES) {
      Object.defineProperty(this, resource, {
        get: () => this.trackOf(resource)?.position ?? 0,
        set: () => {},
      });
    }
  }

  /**
   * Moves the track that carries `resource` back, stopping at its start.
   *
   * The rulebook says one space, but a decrease of several steps moves it that many (BGG 3355768).
   */
  public override add(resource: Resource, amount: number): void {
    const track = this.trackOf(resource);
    if (track === undefined) {
      return;
    }
    for (let steps = 0; steps < -amount && track.regress(); steps++) {
      this.player.game.log('MarsBot\'s ${0} track regressed (${1} production decreased)',
        (b) => b.string(track.definition.tags[0]).resource(resource));
    }
  }

  private trackOf(resource: Resource): MarsBotTrack | undefined {
    return this.marsBot.marsBotBoard.tracks.find((track) => track.definition.productions.includes(resource));
  }
}
