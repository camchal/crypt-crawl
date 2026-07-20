/**
 * Maze generation for a single floor. Produces a `Tile[]` (row-major) whose
 * `walls` are keyed by {@link Direction}. The default generator is a recursive
 * backtracker with a light braid pass (controlled by {@link DUNGEON.BRAID_CHANCE})
 * to introduce loops rather than a pure tree of dead-ends.
 *
 * Kept behind an interface so alternative generators (rooms, cellular automata,
 * prefab-stitching) can be swapped in without touching the factory or the rules.
 */
import {
  DIRECTION_DELTA,
  DIRECTION_ORDER,
  Direction,
  DUNGEON,
  opposite,
  TileKind,
  type Tile,
} from "@crypt-crawl/shared";

/** A mutable wall map used during carving; assignable to the readonly `Walls`. */
type MutableWalls = Record<Direction, boolean>;

/** A source of randomness, injectable for deterministic tests. */
export type Rng = () => number;

const defaultRng: Rng = Math.random;

/** Contract every floor generator satisfies. */
export interface MazeGenerator {
  /** Generate one floor as a row-major `Tile[]` of length `width * height`. */
  generate(width: number, height: number, rng?: Rng): Tile[];
}

const index = (width: number, x: number, y: number): number => y * width + x;

const allWalls = (): MutableWalls => ({
  [Direction.North]: true,
  [Direction.East]: true,
  [Direction.South]: true,
  [Direction.West]: true,
});

const inBounds = (width: number, height: number, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < width && y < height;

const shuffle = <T>(items: readonly T[], rng: Rng): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** Knock down the wall between (x,y) and its neighbour in direction `d` (both sides). */
const openWall = (tiles: Tile[], width: number, x: number, y: number, d: Direction): void => {
  const delta = DIRECTION_DELTA[d];
  const nx = x + delta.x;
  const ny = y + delta.y;
  (tiles[index(width, x, y)].walls as MutableWalls)[d] = false;
  (tiles[index(width, nx, ny)].walls as MutableWalls)[opposite(d)] = false;
};

/**
 * Recursive-backtracker (a.k.a. depth-first) maze carver, plus a braid pass that
 * opens a fraction of dead-ends to create loops. Uses an explicit stack (no
 * recursion) so it is safe for arbitrarily large floors.
 */
export class RecursiveBacktrackerGenerator implements MazeGenerator {
  constructor(private readonly braidChance: number = DUNGEON.BRAID_CHANCE) {}

  generate(width: number, height: number, rng: Rng = defaultRng): Tile[] {
    const tiles: Tile[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        tiles.push({
          position: { x, y },
          kind: TileKind.Floor,
          walls: allWalls(),
          revealed: false,
          itemIds: [],
        });
      }
    }

    this.carve(tiles, width, height, rng);
    this.braid(tiles, width, height, rng);
    return tiles;
  }

  private carve(tiles: Tile[], width: number, height: number, rng: Rng): void {
    const start = Math.floor(rng() * tiles.length);
    const visited = new Array<boolean>(tiles.length).fill(false);
    const stack: number[] = [start];
    visited[start] = true;

    while (stack.length > 0) {
      const current = stack[stack.length - 1];
      const cx = current % width;
      const cy = Math.floor(current / width);

      const options: Direction[] = [];
      for (const d of DIRECTION_ORDER) {
        const delta = DIRECTION_DELTA[d];
        const nx = cx + delta.x;
        const ny = cy + delta.y;
        if (inBounds(width, height, nx, ny) && !visited[index(width, nx, ny)]) {
          options.push(d);
        }
      }

      if (options.length === 0) {
        stack.pop();
        continue;
      }

      const d = options[Math.floor(rng() * options.length)];
      const delta = DIRECTION_DELTA[d];
      const next = index(width, cx + delta.x, cy + delta.y);
      openWall(tiles, width, cx, cy, d);
      visited[next] = true;
      stack.push(next);
    }
  }

  /** Open one wall of some dead-end cells (3 walls) to weave in loops. */
  private braid(tiles: Tile[], width: number, height: number, rng: Rng): void {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const tile = tiles[index(width, x, y)];
        const wallCount = DIRECTION_ORDER.filter((d) => tile.walls[d]).length;
        if (wallCount < 3 || rng() > this.braidChance) continue;

        for (const d of shuffle(DIRECTION_ORDER, rng)) {
          if (!tile.walls[d]) continue;
          const delta = DIRECTION_DELTA[d];
          const nx = x + delta.x;
          const ny = y + delta.y;
          if (!inBounds(width, height, nx, ny)) continue;
          openWall(tiles, width, x, y, d);
          break;
        }
      }
    }
  }
}
