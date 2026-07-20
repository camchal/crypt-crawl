// Preview generated dungeons as ASCII + a connectivity/objective report.
//   npm run map:preview            # seeds 1, 7, 42
//   npm run map:preview -- 5 99    # specific seeds
import { DIRECTION_DELTA, DIRECTION_ORDER, TileKind, DUNGEON } from "@crypt-crawl/shared";
import { createDungeon } from "../server/src/domain/dungeon/factory.ts";
import { makeSeededRng } from "../server/src/domain/rng.ts";

const W = DUNGEON.WIDTH;
const H = DUNGEON.HEIGHT;
const idx = (x, y) => y * W + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

function bfs(tiles, start) {
  const dist = new Array(W * H).fill(Infinity);
  dist[idx(start.x, start.y)] = 0;
  const q = [idx(start.x, start.y)];
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    const x = i % W;
    const y = Math.floor(i / W);
    for (const d of DIRECTION_ORDER) {
      if (tiles[i].walls[d]) continue;
      const nx = x + DIRECTION_DELTA[d].x;
      const ny = y + DIRECTION_DELTA[d].y;
      if (!inb(nx, ny)) continue;
      const ni = idx(nx, ny);
      if (dist[ni] === Infinity) {
        dist[ni] = dist[i] + 1;
        q.push(ni);
      }
    }
  }
  return dist;
}

function draw(tiles) {
  const GW = 2 * W + 1;
  const GH = 2 * H + 1;
  const g = Array.from({ length: GH }, () => Array(GW).fill("#"));
  const special = { [TileKind.Entrance]: "E", [TileKind.Exit]: "X", [TileKind.Altar]: "A" };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = tiles[idx(x, y)];
      const carved = DIRECTION_ORDER.some((d) => !t.walls[d]);
      g[2 * y + 1][2 * x + 1] = special[t.kind] ?? (carved ? " " : "#");
      if (!t.walls.east && x + 1 < W) g[2 * y + 1][2 * x + 2] = " ";
      if (!t.walls.south && y + 1 < H) g[2 * y + 2][2 * x + 1] = " ";
    }
  }
  // Open interior posts so rooms read as open space.
  for (let gy = 2; gy < GH - 1; gy += 2) {
    for (let gx = 2; gx < GW - 1; gx += 2) {
      if (g[gy - 1][gx] !== "#" && g[gy + 1][gx] !== "#" && g[gy][gx - 1] !== "#" && g[gy][gx + 1] !== "#") g[gy][gx] = " ";
    }
  }
  return g.map((r) => r.join("")).join("\n");
}

function report(tiles) {
  const find = (k) => tiles.find((t) => t.kind === k)?.position;
  const entrance = find(TileKind.Entrance);
  const exit = find(TileKind.Exit);
  const altar = find(TileKind.Altar);
  const carved = tiles.filter((t) => DIRECTION_ORDER.some((d) => !t.walls[d])).length;
  const dead = tiles.filter((t) => DIRECTION_ORDER.filter((d) => !t.walls[d]).length === 1).length;
  const d = bfs(tiles, entrance);
  const reachable = d.filter((v) => Number.isFinite(v)).length;
  return `cells=${W * H} carved=${carved} reachable=${reachable} dead-ends=${dead} | entrance→exit=${d[idx(exit.x, exit.y)]} entrance→altar=${d[idx(altar.x, altar.y)]}`;
}

const seeds = process.argv.slice(2).map(Number).filter((n) => Number.isFinite(n));
for (const seed of seeds.length ? seeds : [1, 7, 42]) {
  const dungeon = createDungeon(W, H, 1, { rng: makeSeededRng(seed) });
  const tiles = dungeon.levels[0].tiles;
  console.log(`\n===== seed ${seed} =====`);
  console.log(draw(tiles));
  console.log(report(tiles));
}
