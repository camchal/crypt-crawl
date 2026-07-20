/**
 * Assembles a whole {@link Dungeon} from per-floor generators and places the
 * special tiles that give the match its shape. Objective placement is
 * distance-aware (BFS over the walkable graph), so the race is always fair and
 * exploration-worthy:
 *
 * - entrance: the walkable cell nearest the ground-floor centre (everyone spawns here),
 * - exit (survivor goal): the ground-floor cell *farthest* from the entrance,
 * - altar (traitor goal): the top-floor cell far from both the entrance and the exit,
 * - stairsUp/stairsDown: aligned, walkable connectors between adjacent floors.
 *
 * `portals` starts empty; the portal registry is populated by content, not by the
 * base geometry.
 */
import {
  DIRECTION_DELTA,
  DIRECTION_ORDER,
  DUNGEON,
  TileKind,
  type Dungeon,
  type Level,
  type Tile,
  type Vec2,
} from "@crypt-crawl/shared";
import { defaultRng, type Rng } from "../rng.js";
import type { MazeGenerator } from "./maze.js";
import { RoomsAndCorridorsGenerator } from "./roomsAndCorridors.js";

const idx = (width: number, x: number, y: number): number => y * width + x;
const within = (w: number, h: number, x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h;

/** A cell is part of the walkable dungeon iff it has at least one open side. */
const isCarved = (tile: Tile): boolean => DIRECTION_ORDER.some((d) => !tile.walls[d]);

/** BFS step-distances from `start` over one floor's tiles (walls respected). */
const bfsDistances = (tiles: readonly Tile[], width: number, height: number, start: Vec2): number[] => {
  const dist = new Array<number>(tiles.length).fill(Number.POSITIVE_INFINITY);
  const startI = idx(width, start.x, start.y);
  dist[startI] = 0;
  const queue: number[] = [startI];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    const x = i % width;
    const y = Math.floor(i / width);
    for (const d of DIRECTION_ORDER) {
      if (tiles[i].walls[d]) continue;
      const nx = x + DIRECTION_DELTA[d].x;
      const ny = y + DIRECTION_DELTA[d].y;
      if (!within(width, height, nx, ny)) continue;
      const ni = idx(width, nx, ny);
      if (dist[ni] === Number.POSITIVE_INFINITY) {
        dist[ni] = dist[i] + 1;
        queue.push(ni);
      }
    }
  }
  return dist;
};

/** Walkable cell nearest a target point (Euclidean) — used for the entrance. */
const nearestCarved = (tiles: readonly Tile[], width: number, height: number, target: Vec2): Vec2 => {
  let best: Vec2 = { x: target.x, y: target.y };
  let bestScore = Number.POSITIVE_INFINITY;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!isCarved(tiles[idx(width, x, y)])) continue;
      const dd = (x - target.x) ** 2 + (y - target.y) ** 2;
      if (dd < bestScore) {
        bestScore = dd;
        best = { x, y };
      }
    }
  }
  return best;
};

/** Reachable cell maximizing `score`, excluding some indices. */
const pickBest = (
  width: number,
  size: number,
  reachable: (i: number) => boolean,
  score: (i: number) => number,
  exclude: ReadonlySet<number>,
): Vec2 => {
  let bestI = 0;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < size; i++) {
    if (!reachable(i) || exclude.has(i)) continue;
    const s = score(i);
    if (s > bestScore) {
      bestScore = s;
      bestI = i;
    }
  }
  return { x: bestI % width, y: Math.floor(bestI / width) };
};

const findKindOnFloor = (tiles: readonly Tile[], kind: TileKind): Vec2 | undefined =>
  tiles.find((t) => t.kind === kind)?.position;

export interface DungeonFactoryOptions {
  readonly generator?: MazeGenerator;
  readonly rng?: Rng;
}

export const createDungeon = (
  width: number,
  height: number,
  floors: number,
  options: DungeonFactoryOptions = {},
): Dungeon => {
  const rng: Rng = options.rng ?? defaultRng;
  const generator = options.generator ?? new RoomsAndCorridorsGenerator();

  const levels: Level[] = [];
  for (let f = 0; f < floors; f++) levels.push({ tiles: generator.generate(width, height, rng) });

  const used: Set<number>[] = levels.map(() => new Set<number>());
  const mark = (floor: number, cell: Vec2, kind: TileKind, reveal = false): void => {
    const i = idx(width, cell.x, cell.y);
    levels[floor].tiles[i].kind = kind;
    if (reveal) levels[floor].tiles[i].revealed = true;
    used[floor].add(i);
  };

  const center: Vec2 = { x: Math.floor(width / 2), y: Math.floor(height / 2) };
  const ground = levels[0].tiles;

  // Entrance: walkable cell nearest the centre.
  const entrance = nearestCarved(ground, width, height, center);
  mark(0, entrance, TileKind.Entrance, true);
  const entranceI = idx(width, entrance.x, entrance.y);
  const distFromEntrance = bfsDistances(ground, width, height, entrance);
  const reachableGround = (i: number): boolean => Number.isFinite(distFromEntrance[i]);

  // Exit: farthest reachable ground-floor cell from the entrance.
  const exit = pickBest(width, ground.length, reachableGround, (i) => distFromEntrance[i], new Set([entranceI]));
  mark(0, exit, TileKind.Exit);
  const exitI = idx(width, exit.x, exit.y);

  // Stairs between adjacent floors, on cells walkable on both.
  for (let f = 0; f < floors - 1; f++) {
    const a = levels[f].tiles;
    const b = levels[f + 1].tiles;
    const candidates: number[] = [];
    for (let i = 0; i < a.length; i++) {
      if (!used[f].has(i) && !used[f + 1].has(i) && isCarved(a[i]) && isCarved(b[i])) candidates.push(i);
    }
    const chosen = candidates.length > 0 ? candidates[Math.floor(rng() * candidates.length)] : 0;
    const cell: Vec2 = { x: chosen % width, y: Math.floor(chosen / width) };
    mark(f, cell, TileKind.StairsUp);
    mark(f + 1, cell, TileKind.StairsDown);
  }

  // Altar on the top floor, far from where players arrive there and from the exit.
  const topFloor = floors - 1;
  const top = levels[topFloor].tiles;
  const altarStart =
    topFloor === 0 ? entrance : findKindOnFloor(top, TileKind.StairsDown) ?? nearestCarved(top, width, height, center);
  const distFromStart = bfsDistances(top, width, height, altarStart);
  const reachableTop = (i: number): boolean => Number.isFinite(distFromStart[i]);
  const exclude = new Set<number>(topFloor === 0 ? [entranceI, exitI] : [...used[topFloor]]);

  let altar: Vec2;
  if (floors === 1) {
    // Far from the entrance AND from the exit: a distinct, comparably-distant goal
    // so the two sides race across different regions of the floor.
    const distFromExit = bfsDistances(ground, width, height, exit);
    altar = pickBest(
      width,
      top.length,
      reachableTop,
      (i) => distFromStart[i] + (Number.isFinite(distFromExit[i]) ? distFromExit[i] : 0),
      exclude,
    );
  } else {
    altar = pickBest(width, top.length, reachableTop, (i) => distFromStart[i], exclude);
  }
  mark(topFloor, altar, TileKind.Altar);

  return { width, height, floors, levels, portals: [] };
};

/** Convenience for the common single-config match dungeon. */
export const createDefaultDungeon = (options: DungeonFactoryOptions = {}): Dungeon =>
  createDungeon(DUNGEON.WIDTH, DUNGEON.HEIGHT, DUNGEON.FLOORS, options);
