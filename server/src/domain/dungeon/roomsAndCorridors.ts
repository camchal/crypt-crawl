/**
 * Rooms-and-corridors dungeon generator (the roguelike hybrid).
 *
 *   1. scatter non-overlapping rectangular rooms (open chambers),
 *   2. flood the leftover space with a maze (recursive backtracker),
 *   3. connect every region with doorways (union-find over regions) + a few extra
 *      doors for loops,
 *   4. prune dead-end corridor stubs (rooms and room doors are preserved).
 *
 * The result is memorable rooms joined by winding, loopy corridors with few
 * dead-ends — far more navigable and atmospheric than a pure maze. Implemented
 * against the same {@link MazeGenerator} contract, so the factory/renderer/rules
 * are untouched.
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
import { defaultRng, shuffle, type Rng } from "../rng.js";
import type { MazeGenerator } from "./maze.js";

type MutableWalls = Record<Direction, boolean>;

interface Room {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface RoomsOptions {
  readonly roomMin?: number;
  readonly roomMax?: number;
  readonly attempts?: number;
  /** Chance to open an *extra* door between already-connected regions (loops). */
  readonly extraConnectorChance?: number;
}

const allWalls = (): MutableWalls => ({
  [Direction.North]: true,
  [Direction.East]: true,
  [Direction.South]: true,
  [Direction.West]: true,
});

const idx = (width: number, x: number, y: number): number => y * width + x;
const within = (width: number, height: number, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < width && y < height;

/** Do two rooms (expanded by `pad`) overlap? Used to keep a gap between rooms. */
const roomsOverlap = (a: Room, b: Room, pad: number): boolean =>
  a.x - pad < b.x + b.w && a.x + a.w + pad > b.x && a.y - pad < b.y + b.h && a.y + a.h + pad > b.y;

export class RoomsAndCorridorsGenerator implements MazeGenerator {
  constructor(private readonly opts: RoomsOptions = {}) {}

  generate(width: number, height: number, rng: Rng = defaultRng): Tile[] {
    const tiles: Tile[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        tiles.push({ position: { x, y }, kind: TileKind.Floor, walls: allWalls(), revealed: false, itemIds: [] });
      }
    }

    /** Region id per cell; -1 = solid (uncarved). */
    const region = new Array<number>(width * height).fill(-1);
    let nextRegion = 0;

    const open = (x: number, y: number, d: Direction): void => {
      const nx = x + DIRECTION_DELTA[d].x;
      const ny = y + DIRECTION_DELTA[d].y;
      (tiles[idx(width, x, y)].walls as MutableWalls)[d] = false;
      (tiles[idx(width, nx, ny)].walls as MutableWalls)[opposite(d)] = false;
    };
    const randInt = (lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));

    // 1. Rooms.
    const roomMin = this.opts.roomMin ?? DUNGEON.ROOM_MIN;
    const roomMax = this.opts.roomMax ?? DUNGEON.ROOM_MAX;
    const attempts = this.opts.attempts ?? DUNGEON.ROOM_ATTEMPTS;
    const rooms: Room[] = [];
    for (let a = 0; a < attempts; a++) {
      const w = randInt(roomMin, Math.min(roomMax, width - 1));
      const h = randInt(roomMin, Math.min(roomMax, height - 1));
      const room: Room = { x: randInt(0, width - w), y: randInt(0, height - h), w, h };
      if (rooms.some((r) => roomsOverlap(room, r, 1))) continue;
      const id = nextRegion++;
      rooms.push(room);
      for (let yy = room.y; yy < room.y + room.h; yy++) {
        for (let xx = room.x; xx < room.x + room.w; xx++) {
          region[idx(width, xx, yy)] = id;
          if (xx + 1 < room.x + room.w) open(xx, yy, Direction.East);
          if (yy + 1 < room.y + room.h) open(xx, yy, Direction.South);
        }
      }
    }

    // 2. Maze-fill every remaining (solid) cell.
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (region[idx(width, x, y)] === -1) this.growMaze(region, width, height, x, y, nextRegion++, open, rng);
      }
    }

    // 3. Connect regions into one, plus a few extra doors for loops.
    this.connectRegions(tiles, region, width, height, open, rng);

    // 4. Prune dead-end corridor stubs (rooms + their doors kept).
    this.pruneDeadEnds(tiles, region, rooms, width, height);

    return tiles;
  }

  private growMaze(
    region: number[],
    width: number,
    height: number,
    sx: number,
    sy: number,
    id: number,
    open: (x: number, y: number, d: Direction) => void,
    rng: Rng,
  ): void {
    const stack: Array<{ x: number; y: number }> = [{ x: sx, y: sy }];
    region[idx(width, sx, sy)] = id;
    while (stack.length > 0) {
      const cur = stack[stack.length - 1];
      const options = DIRECTION_ORDER.filter((d) => {
        const nx = cur.x + DIRECTION_DELTA[d].x;
        const ny = cur.y + DIRECTION_DELTA[d].y;
        return within(width, height, nx, ny) && region[idx(width, nx, ny)] === -1;
      });
      if (options.length === 0) {
        stack.pop();
        continue;
      }
      const d = options[Math.floor(rng() * options.length)];
      const nx = cur.x + DIRECTION_DELTA[d].x;
      const ny = cur.y + DIRECTION_DELTA[d].y;
      open(cur.x, cur.y, d);
      region[idx(width, nx, ny)] = id;
      stack.push({ x: nx, y: ny });
    }
  }

  private connectRegions(
    tiles: Tile[],
    region: number[],
    width: number,
    height: number,
    open: (x: number, y: number, d: Direction) => void,
    rng: Rng,
  ): void {
    const parent = new Map<number, number>();
    const find = (a: number): number => {
      let root = a;
      while (parent.get(root) !== root) root = parent.get(root)!;
      return root;
    };

    interface Connector {
      x: number;
      y: number;
      d: Direction;
      a: number;
      b: number;
    }
    const connectors: Connector[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const a = region[idx(width, x, y)];
        if (a < 0) continue;
        if (!parent.has(a)) parent.set(a, a);
        for (const d of [Direction.East, Direction.South]) {
          const nx = x + DIRECTION_DELTA[d].x;
          const ny = y + DIRECTION_DELTA[d].y;
          if (!within(width, height, nx, ny)) continue;
          const b = region[idx(width, nx, ny)];
          if (b < 0 || b === a || !tiles[idx(width, x, y)].walls[d]) continue;
          if (!parent.has(b)) parent.set(b, b);
          connectors.push({ x, y, d, a, b });
        }
      }
    }

    const extraChance = this.opts.extraConnectorChance ?? DUNGEON.EXTRA_CONNECTOR_CHANCE;
    for (const c of shuffle(connectors, rng)) {
      const ra = find(c.a);
      const rb = find(c.b);
      if (ra !== rb) {
        open(c.x, c.y, c.d);
        parent.set(ra, rb);
      } else if (rng() < extraChance) {
        open(c.x, c.y, c.d); // redundant door -> a loop
      }
    }
  }

  private pruneDeadEnds(tiles: Tile[], region: number[], rooms: readonly Room[], width: number, height: number): void {
    const roomCells = new Set<number>();
    for (const r of rooms) {
      for (let yy = r.y; yy < r.y + r.h; yy++) {
        for (let xx = r.x; xx < r.x + r.w; xx++) roomCells.add(idx(width, xx, yy));
      }
    }

    let changed = true;
    while (changed) {
      changed = false;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = idx(width, x, y);
          if (roomCells.has(i)) continue;
          const openDirs = DIRECTION_ORDER.filter((d) => !tiles[i].walls[d]);
          if (openDirs.length !== 1) continue;
          const d = openDirs[0];
          const nx = x + DIRECTION_DELTA[d].x;
          const ny = y + DIRECTION_DELTA[d].y;
          // Keep the stub if its only opening is a room's door (don't seal rooms).
          if (roomCells.has(idx(width, nx, ny))) continue;
          (tiles[i].walls as MutableWalls)[d] = true;
          (tiles[idx(width, nx, ny)].walls as MutableWalls)[opposite(d)] = true;
          region[i] = -1;
          changed = true;
        }
      }
    }
  }
}
