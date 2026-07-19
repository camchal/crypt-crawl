import { DIR_DELTA, DIR_NAMES, opposite, type Dir, type Level, type Tile } from "@crypt-crawl/shared";

const idx = (w: number, x: number, y: number) => y * w + x;

/**
 * Build a multi-floor building. Each floor is its own maze (recursive-backtracker
 * carve + light braid so it has loops, not just dead-ends). The entrance is on the
 * ground floor center; the exit (survivor goal) is a ground-floor corner and the
 * altar (traitor goal) is a top-floor corner, so the haunt forces vertical travel.
 * Adjacent floors are joined by stairs: a stairsUp cell lines up with a stairsDown
 * cell at the same coordinate on the floor above.
 */
export function createLevels(w: number, h: number, floors: number): Level[] {
  const levels: Level[] = [];
  for (let f = 0; f < floors; f++) levels.push({ tiles: createMaze(w, h) });

  const used: Set<number>[] = levels.map(() => new Set<number>());
  const mark = (f: number, x: number, y: number, kind: Tile["kind"], reveal = false) => {
    const t = levels[f].tiles[idx(w, x, y)];
    t.kind = kind;
    if (reveal) t.revealed = true;
    used[f].add(idx(w, x, y));
  };

  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  const corners: [number, number][] = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ];
  const cShuffle = shuffle([...corners]);

  // Entrance on the ground floor; exit a ground corner; altar a top-floor corner.
  mark(0, cx, cy, "entrance", true);
  const exit = cShuffle[0];
  mark(0, exit[0], exit[1], "exit");
  const altar = cShuffle[1];
  mark(floors - 1, altar[0], altar[1], "altar");

  // Stair connectors between each adjacent pair of floors.
  for (let f = 0; f < floors - 1; f++) {
    const cell = pickFreeCell(w, h, used[f], used[f + 1]);
    mark(f, cell.x, cell.y, "stairsUp");
    mark(f + 1, cell.x, cell.y, "stairsDown");
  }

  return levels;
}

function pickFreeCell(w: number, h: number, a: Set<number>, b: Set<number>): { x: number; y: number } {
  for (let tries = 0; tries < 500; tries++) {
    const x = Math.floor(Math.random() * w);
    const y = Math.floor(Math.random() * h);
    const i = idx(w, x, y);
    if (!a.has(i) && !b.has(i)) return { x, y };
  }
  // Fallback: first cell free on both.
  for (let i = 0; i < w * h; i++) if (!a.has(i) && !b.has(i)) return { x: i % w, y: Math.floor(i / w) };
  return { x: 0, y: 0 };
}

function createMaze(w: number, h: number): Tile[] {
  const tiles: Tile[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      tiles.push({ x, y, revealed: false, walls: { n: true, e: true, s: true, w: true }, kind: "normal" });
    }
  }
  carveMaze(tiles, w, h);
  braid(tiles, w, h, 0.35);
  return tiles;
}

function carveMaze(tiles: Tile[], w: number, h: number) {
  const start = Math.floor(Math.random() * tiles.length);
  const visited = new Array(tiles.length).fill(false);
  const stack = [start];
  visited[start] = true;

  while (stack.length) {
    const cur = stack[stack.length - 1];
    const cx = cur % w;
    const cy = Math.floor(cur / w);

    const options: Dir[] = [];
    for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
      const nx = cx + DIR_DELTA[d].x;
      const ny = cy + DIR_DELTA[d].y;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (!visited[idx(w, nx, ny)]) options.push(d);
    }

    if (options.length === 0) {
      stack.pop();
      continue;
    }

    const d = options[Math.floor(Math.random() * options.length)];
    const nx = cx + DIR_DELTA[d].x;
    const ny = cy + DIR_DELTA[d].y;
    removeWall(tiles, w, cx, cy, d);
    visited[idx(w, nx, ny)] = true;
    stack.push(idx(w, nx, ny));
  }
}

/** Remove some dead-ends (cells with three walls) to create loops. */
function braid(tiles: Tile[], w: number, h: number, chance: number) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = tiles[idx(w, x, y)];
      const wallCount = DIR_NAMES.filter((n) => t.walls[n]).length;
      if (wallCount < 3 || Math.random() > chance) continue;

      const dirs: Dir[] = [0, 1, 2, 3];
      shuffle(dirs);
      for (const d of dirs) {
        if (!t.walls[DIR_NAMES[d]]) continue;
        const nx = x + DIR_DELTA[d].x;
        const ny = y + DIR_DELTA[d].y;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        removeWall(tiles, w, x, y, d);
        break;
      }
    }
  }
}

function removeWall(tiles: Tile[], w: number, x: number, y: number, d: Dir) {
  const nx = x + DIR_DELTA[d].x;
  const ny = y + DIR_DELTA[d].y;
  tiles[idx(w, x, y)].walls[DIR_NAMES[d]] = false;
  tiles[idx(w, nx, ny)].walls[DIR_NAMES[opposite(d)]] = false;
}

export function tileAt(tiles: Tile[], w: number, x: number, y: number): Tile | undefined {
  return tiles[y * w + x];
}

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
