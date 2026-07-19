import type { Direction, Vec2 } from "./geometry.js";
import type { ItemId } from "./ids.js";
import type { PortalId } from "./ids.js";

export const TileKind = {
  Floor: "floor",
  Entrance: "entrance",
  Exit: "exit",
  Altar: "altar",
  StairsUp: "stairs_up",
  StairsDown: "stairs_down",
  Portal: "portal",
} as const;
export type TileKind = (typeof TileKind)[keyof typeof TileKind];

/** Which sides of a cell are blocked, keyed by direction (no "n"/"e" strings). */
export type Walls = Readonly<Record<Direction, boolean>>;

export interface Tile {
  readonly position: Vec2;
  kind: TileKind;
  walls: Walls;
  revealed: boolean;
  /** Items resting on this tile, picked up on entry or via interaction. */
  itemIds: ItemId[];
  /** Set when `kind === TileKind.Portal`; links into the dungeon portal registry. */
  portalId?: PortalId;
}
