/**
 * Expands one floor's thin-wall maze into a dense "occupancy" grid, the standard
 * representation for collision and grid AI.
 *
 * A `W x H` maze of cells with walls between them becomes a `(2W+1) x (2H+1)`
 * grid where:
 *   - odd/odd coordinates are cell centres (always open),
 *   - a shared edge between two cells is open iff that wall is knocked down,
 *   - even/even coordinates (pillars) and the border are always solid.
 *
 * This is a pure transform — no game state, just geometry — so it is trivially
 * unit-testable and reusable by any pathfinder or renderer that wants a bitmap.
 */
import { Direction, type Level } from "@crypt-crawl/shared";

export interface OccupancyGrid {
  readonly width: number;
  readonly height: number;
  /** Row-major; `true` = solid (blocked), `false` = open. */
  readonly solid: readonly boolean[];
}

export const occupancyDimensions = (
  mazeWidth: number,
  mazeHeight: number,
): { width: number; height: number } => ({
  width: mazeWidth * 2 + 1,
  height: mazeHeight * 2 + 1,
});

const at = (grid: boolean[], width: number, x: number, y: number): number => y * width + x;

/**
 * Build the occupancy grid for one `level`. `mazeWidth`/`mazeHeight` are the
 * logical cell dimensions (the level's `tiles` are row-major of that size).
 */
export const toOccupancyGrid = (level: Level, mazeWidth: number, mazeHeight: number): OccupancyGrid => {
  const { width, height } = occupancyDimensions(mazeWidth, mazeHeight);
  const solid = new Array<boolean>(width * height).fill(true);

  const open = (x: number, y: number): void => {
    solid[at(solid, width, x, y)] = false;
  };

  for (let cy = 0; cy < mazeHeight; cy++) {
    for (let cx = 0; cx < mazeWidth; cx++) {
      const tile = level.tiles[cy * mazeWidth + cx];
      const gx = cx * 2 + 1;
      const gy = cy * 2 + 1;

      // Cell centre is always open.
      open(gx, gy);

      // Open the edge toward a neighbour when the wall between them is gone.
      if (!tile.walls[Direction.North]) open(gx, gy - 1);
      if (!tile.walls[Direction.South]) open(gx, gy + 1);
      if (!tile.walls[Direction.West]) open(gx - 1, gy);
      if (!tile.walls[Direction.East]) open(gx + 1, gy);
    }
  }

  return { width, height, solid };
};

/** Convert a maze cell coordinate to its centre in the occupancy grid. */
export const cellToOccupancy = (x: number, y: number): { x: number; y: number } => ({
  x: x * 2 + 1,
  y: y * 2 + 1,
});

export const isSolid = (grid: OccupancyGrid, x: number, y: number): boolean => {
  if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return true;
  return grid.solid[at(grid.solid as boolean[], grid.width, x, y)];
};
