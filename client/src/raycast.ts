import type { Dir, Tile } from "@crypt-crawl/shared";

// Internal render resolution; the canvas is CSS-scaled up for a crisp retro look.
export const RENDER_W = 360;
export const RENDER_H = 240;

const FOV = 0.66; // camera-plane half-length ~ 66 degree field of view
const MAX_DIST = 20; // occupancy units before a ray gives up

export interface Occ {
  w: number;
  h: number;
  cells: Uint8Array; // 1 = wall, 0 = floor
}

export interface Cam {
  x: number;
  y: number;
  angle: number;
}

export interface Tex {
  w: number;
  h: number;
  data: Uint8ClampedArray; // rgb
}

/**
 * Expand the thin-wall maze into a (2W+1)x(2H+1) occupancy grid: odd cells are
 * floor, even rows/cols are walls/posts. Standard DDA raycasting then works
 * directly on it.
 */
export function buildOccupancy(tiles: Tile[], W: number, H: number): Occ {
  const ow = 2 * W + 1;
  const oh = 2 * H + 1;
  const cells = new Uint8Array(ow * oh).fill(1);
  const set = (x: number, y: number, v: number) => {
    cells[y * ow + x] = v;
  };
  for (const t of tiles) {
    const ox = 2 * t.x + 1;
    const oy = 2 * t.y + 1;
    set(ox, oy, 0); // floor
    if (!t.walls.e && t.x < W - 1) set(ox + 1, oy, 0);
    if (!t.walls.s && t.y < H - 1) set(ox, oy + 1, 0);
  }
  return { w: ow, h: oh, cells };
}

/** World-space center of a grid cell in occupancy coordinates. */
export function cellCenter(cx: number, cy: number): { x: number; y: number } {
  return { x: 2 * cx + 1.5, y: 2 * cy + 1.5 };
}

/** North faces -y. Angles: N=-pi/2, E=0, S=pi/2, W=pi. */
export function facingToAngle(dir: Dir): number {
  return [-Math.PI / 2, 0, Math.PI / 2, Math.PI][dir];
}

export function makeBrick(): Tex {
  const w = 64;
  const h = 64;
  const data = new Uint8ClampedArray(w * h * 3);
  const brickH = 16;
  const brickW = 32;
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / brickH);
    const offset = row % 2 ? brickW / 2 : 0;
    for (let x = 0; x < w; x++) {
      const mortar =
        y % brickH === 0 || y % brickH === brickH - 1 || (x + offset) % brickW === 0;
      const jitter = ((x * 13 + y * 7) % 11) - 5;
      let r: number, g: number, b: number;
      if (mortar) {
        r = 42; g = 40; b = 48;
      } else {
        r = 96 + jitter; g = 70 + jitter; b = 78 + jitter;
      }
      const i = (y * w + x) * 3;
      data[i] = r; data[i + 1] = g; data[i + 2] = b;
    }
  }
  return { w, h, data };
}

/**
 * Cast the whole scene into `img` and return the per-column wall distance
 * (z-buffer) so sprites can be depth-tested afterward.
 */
// One floor texture repeat spans this many occupancy units (2 = one maze cell).
const FLOOR_TILE = 2;

export function renderScene(
  img: ImageData,
  occ: Occ,
  cam: Cam,
  tex: Tex,
  floorTex?: Tex | null
): Float32Array {
  const W = RENDER_W;
  const H = RENDER_H;
  const buf = img.data;
  const z = new Float32Array(W);

  const dirX = Math.cos(cam.angle);
  const dirY = Math.sin(cam.angle);
  const planeX = -dirY * FOV;
  const planeY = dirX * FOV;
  const half = H / 2;

  // Ceiling stays a dark gradient; the floor is texture-cast when art is present,
  // else it falls back to the original gradient.
  for (let y = 0; y < H; y++) {
    const isFloor = y >= half;
    if (isFloor && floorTex) {
      const p = y - half; // rows below the horizon
      const rowDist = half / p; // camera height = half
      const rayX0 = dirX - planeX;
      const rayY0 = dirY - planeY;
      const stepX = (rowDist * 2 * planeX) / W; // (rayX1 - rayX0) = 2*planeX
      const stepY = (rowDist * 2 * planeY) / W;
      let fx = cam.x + rowDist * rayX0;
      let fy = cam.y + rowDist * rayY0;
      const fog = Math.max(0.15, 1 - rowDist / 12);
      for (let x = 0; x < W; x++) {
        let u = fx / FLOOR_TILE; u -= Math.floor(u);
        let v = fy / FLOOR_TILE; v -= Math.floor(v);
        const tx = Math.min(floorTex.w - 1, (u * floorTex.w) | 0);
        const ty = Math.min(floorTex.h - 1, (v * floorTex.h) | 0);
        const ti = (ty * floorTex.w + tx) * 3;
        const i = (y * W + x) * 4;
        buf[i] = floorTex.data[ti] * fog;
        buf[i + 1] = floorTex.data[ti + 1] * fog;
        buf[i + 2] = floorTex.data[ti + 2] * fog;
        buf[i + 3] = 255;
        fx += stepX;
        fy += stepY;
      }
    } else {
      const t = isFloor ? (y - half) / half : y / half;
      const base = isFloor ? 30 : 16;
      const shade = Math.floor(base + t * 22);
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        buf[i] = shade; buf[i + 1] = shade - 4; buf[i + 2] = shade + 6; buf[i + 3] = 255;
      }
    }
  }

  for (let x = 0; x < W; x++) {
    const cameraX = (2 * x) / W - 1;
    const rayX = dirX + planeX * cameraX;
    const rayY = dirY + planeY * cameraX;

    let mapX = Math.floor(cam.x);
    let mapY = Math.floor(cam.y);
    const deltaX = Math.abs(1 / rayX);
    const deltaY = Math.abs(1 / rayY);

    let stepX: number, stepY: number, sideDistX: number, sideDistY: number;
    if (rayX < 0) { stepX = -1; sideDistX = (cam.x - mapX) * deltaX; }
    else { stepX = 1; sideDistX = (mapX + 1 - cam.x) * deltaX; }
    if (rayY < 0) { stepY = -1; sideDistY = (cam.y - mapY) * deltaY; }
    else { stepY = 1; sideDistY = (mapY + 1 - cam.y) * deltaY; }

    let side = 0;
    let hit = false;
    let dist = MAX_DIST;
    for (let steps = 0; steps < 128; steps++) {
      if (sideDistX < sideDistY) { sideDistX += deltaX; mapX += stepX; side = 0; }
      else { sideDistY += deltaY; mapY += stepY; side = 1; }
      if (mapX < 0 || mapY < 0 || mapX >= occ.w || mapY >= occ.h) break;
      if (occ.cells[mapY * occ.w + mapX] === 1) { hit = true; break; }
    }
    if (hit) {
      dist = side === 0 ? sideDistX - deltaX : sideDistY - deltaY;
    }
    z[x] = dist;

    const lineH = Math.min(H * 4, Math.floor(H / Math.max(dist, 0.05)));
    const top = Math.max(0, Math.floor(H / 2 - lineH / 2));
    const bottom = Math.min(H - 1, Math.floor(H / 2 + lineH / 2));

    // Where along the wall did we hit, for texture x.
    let wallX = side === 0 ? cam.y + dist * rayY : cam.x + dist * rayX;
    wallX -= Math.floor(wallX);
    let texX = Math.floor(wallX * tex.w);
    if ((side === 0 && rayX > 0) || (side === 1 && rayY < 0)) texX = tex.w - texX - 1;

    const fog = Math.max(0.15, 1 - dist / 12);
    const sideShade = side === 1 ? 0.72 : 1;
    const fullH = H / Math.max(dist, 0.05);
    for (let y = top; y <= bottom; y++) {
      const d = y - H / 2 + lineH / 2;
      const texY = Math.min(tex.h - 1, Math.max(0, Math.floor((d * tex.h) / fullH)));
      const ti = (texY * tex.w + texX) * 3;
      const shade = fog * sideShade;
      const i = (y * W + x) * 4;
      buf[i] = tex.data[ti] * shade;
      buf[i + 1] = tex.data[ti + 1] * shade;
      buf[i + 2] = tex.data[ti + 2] * shade;
      buf[i + 3] = 255;
    }
  }
  return z;
}

/** Project a world point to screen; returns null if behind the camera. */
export function projectSprite(cam: Cam, wx: number, wy: number) {
  const dirX = Math.cos(cam.angle);
  const dirY = Math.sin(cam.angle);
  const planeX = -dirY * FOV;
  const planeY = dirX * FOV;
  const sx = wx - cam.x;
  const sy = wy - cam.y;
  const inv = 1 / (planeX * dirY - dirX * planeY);
  const transformX = inv * (dirY * sx - dirX * sy);
  const depth = inv * (-planeY * sx + planeX * sy);
  if (depth <= 0.05) return null;
  const screenXFrac = 0.5 * (1 + transformX / depth); // 0..1 across the view
  return { screenXFrac, depth };
}
