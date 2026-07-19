/**
 * Pure read helpers over the {@link Dungeon} data structure. Every module that
 * needs to look up a tile goes through here so the row-major indexing lives in
 * exactly one place.
 */
import { addDelta, type CellRef, type Dungeon, type Tile, type Vec2, type Direction } from "@crypt-crawl/shared";

export const tileIndex = (dungeon: Dungeon, position: Vec2): number =>
  position.y * dungeon.width + position.x;

export const inBounds = (dungeon: Dungeon, position: Vec2): boolean =>
  position.x >= 0 &&
  position.y >= 0 &&
  position.x < dungeon.width &&
  position.y < dungeon.height;

export const floorInBounds = (dungeon: Dungeon, floor: number): boolean =>
  floor >= 0 && floor < dungeon.floors;

/** Tile at a whole-building cell reference, or `undefined` if out of bounds. */
export const tileAt = (dungeon: Dungeon, ref: CellRef): Tile | undefined => {
  if (!floorInBounds(dungeon, ref.floor) || !inBounds(dungeon, ref.position)) return undefined;
  return dungeon.levels[ref.floor].tiles[tileIndex(dungeon, ref.position)];
};

/** Whether one can step from `ref` in direction `d` (in-bounds and no wall). */
export const canStep = (dungeon: Dungeon, ref: CellRef, d: Direction): boolean => {
  const tile = tileAt(dungeon, ref);
  if (!tile || tile.walls[d]) return false;
  return inBounds(dungeon, addDelta(ref.position, d));
};

export const cellRefEquals = (a: CellRef, b: CellRef): boolean =>
  a.floor === b.floor && a.position.x === b.position.x && a.position.y === b.position.y;

/** First cell of a given kind anywhere in the building, if present. */
export const findCell = (dungeon: Dungeon, predicate: (tile: Tile) => boolean): CellRef | undefined => {
  for (let floor = 0; floor < dungeon.floors; floor++) {
    const tiles = dungeon.levels[floor].tiles;
    for (const tile of tiles) {
      if (predicate(tile)) return { floor, position: tile.position };
    }
  }
  return undefined;
};
