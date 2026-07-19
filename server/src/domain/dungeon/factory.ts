/**
 * Assembles a whole {@link Dungeon} from per-floor mazes and places the special
 * tiles that give the match its shape:
 *
 * - entrance: ground-floor centre (everyone spawns here),
 * - exit (survivor goal): a ground-floor corner,
 * - altar (traitor goal): a top-floor corner,
 * - stairsUp/stairsDown: aligned connectors between each adjacent pair of floors.
 *
 * This forces vertical travel during the haunt when there is more than one floor.
 * `portals` starts empty; the portal registry is populated by content, not by the
 * base geometry.
 */
import {
  DUNGEON,
  TileKind,
  type Dungeon,
  type Level,
  type Tile,
  type Vec2,
} from "@crypt-crawl/shared";
import { RecursiveBacktrackerGenerator, type MazeGenerator, type Rng } from "./maze.js";

const index = (width: number, x: number, y: number): number => y * width + x;

const shuffle = <T>(items: readonly T[], rng: Rng): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const cornersOf = (width: number, height: number): readonly Vec2[] => [
  { x: 0, y: 0 },
  { x: width - 1, y: 0 },
  { x: 0, y: height - 1 },
  { x: width - 1, y: height - 1 },
];

/**
 * Pick a cell free (not yet special) on both `a` and `b` so a stair connector can
 * occupy the same coordinate on adjacent floors without clobbering a goal tile.
 */
const pickFreeCell = (
  width: number,
  height: number,
  a: ReadonlySet<number>,
  b: ReadonlySet<number>,
  rng: Rng,
): Vec2 => {
  for (let tries = 0; tries < 500; tries++) {
    const x = Math.floor(rng() * width);
    const y = Math.floor(rng() * height);
    const i = index(width, x, y);
    if (!a.has(i) && !b.has(i)) return { x, y };
  }
  for (let i = 0; i < width * height; i++) {
    if (!a.has(i) && !b.has(i)) return { x: i % width, y: Math.floor(i / width) };
  }
  return { x: 0, y: 0 };
};

export interface DungeonFactoryOptions {
  readonly generator?: MazeGenerator;
  readonly rng?: Rng;
}

/**
 * Build a `floors`-high building of `width x height` mazes with entrance, exit,
 * altar and stair connectors placed.
 */
export const createDungeon = (
  width: number,
  height: number,
  floors: number,
  options: DungeonFactoryOptions = {},
): Dungeon => {
  const rng: Rng = options.rng ?? Math.random;
  const generator = options.generator ?? new RecursiveBacktrackerGenerator();

  const levels: Level[] = [];
  for (let f = 0; f < floors; f++) {
    levels.push({ tiles: generator.generate(width, height, rng) });
  }

  const used: Set<number>[] = levels.map(() => new Set<number>());
  const mark = (floor: number, cell: Vec2, kind: TileKind, reveal = false): void => {
    const i = index(width, cell.x, cell.y);
    const tile: Tile = levels[floor].tiles[i];
    tile.kind = kind;
    if (reveal) tile.revealed = true;
    used[floor].add(i);
  };

  const center: Vec2 = { x: Math.floor(width / 2), y: Math.floor(height / 2) };
  const shuffledCorners = shuffle(cornersOf(width, height), rng);

  // Entrance is revealed from the start; goals stay hidden until discovered.
  mark(0, center, TileKind.Entrance, true);
  mark(0, shuffledCorners[0], TileKind.Exit);
  mark(floors - 1, shuffledCorners[1], TileKind.Altar);

  for (let f = 0; f < floors - 1; f++) {
    const cell = pickFreeCell(width, height, used[f], used[f + 1], rng);
    mark(f, cell, TileKind.StairsUp);
    mark(f + 1, cell, TileKind.StairsDown);
  }

  return { width, height, floors, levels, portals: [] };
};

/** Convenience for the common single-config match dungeon. */
export const createDefaultDungeon = (options: DungeonFactoryOptions = {}): Dungeon =>
  createDungeon(DUNGEON.WIDTH, DUNGEON.HEIGHT, DUNGEON.FLOORS, options);
