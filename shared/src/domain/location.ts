import type { Vec2 } from "./geometry.js";

/** A cell addressed across the whole building: which floor + grid position. */
export interface CellRef {
  readonly floor: number;
  readonly position: Vec2;
}

/** Stable composite index for a cell, e.g. for per-player "visited" sets. */
export const cellIndex = (width: number, height: number, ref: CellRef): number =>
  ref.floor * width * height + ref.position.y * width + ref.position.x;
