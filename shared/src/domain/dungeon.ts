import type { Portal } from "./portal.js";
import type { Tile } from "./tile.js";

/** One floor's grid of tiles (row-major, length = width * height). */
export interface Level {
  tiles: Tile[];
}

/**
 * The whole building. Kept as data (not a class) so it can travel over the wire
 * and be reasoned about by the server domain, the client renderer, and the AI
 * pathfinder alike.
 */
export interface Dungeon {
  readonly width: number;
  readonly height: number;
  readonly floors: number;
  levels: Level[];
  /** Portal registry, referenced from tiles by `Tile.portalId`. */
  portals: Portal[];
}
