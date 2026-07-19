import { quantizeRGBA } from "../assets/palette.js";
import type { Tex } from "./raycaster.js";

const WALL_URL = "/textures/wall.png";
const FLOOR_URL = "/textures/floor.png";
const HERO_URL = "/textures/hero.png";

/**
 * Procedural brick fallback, used until (or instead of) the generated wall art.
 * Keeps the app rendering something crypt-like before the PNGs load.
 */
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
        r = 42;
        g = 40;
        b = 48;
      } else {
        r = 96 + jitter;
        g = 70 + jitter;
        b = 78 + jitter;
      }
      const i = (y * w + x) * 3;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
  }
  return { w, h, data };
}

/**
 * Load an image, downscale it to a small power-of-two tile, palette-quantize it,
 * and return it as an RGB `Tex` the raycaster can sample. Returns null on any
 * failure so callers can fall back to a procedural texture.
 */
export async function loadWallTex(url: string, size = 64): Promise<Tex | null> {
  const id = await drawToImageData(url, size, size);
  if (!id) return null;
  quantizeRGBA(id.data);
  // RGBA -> RGB (walls are opaque)
  const data = new Uint8ClampedArray(size * size * 3);
  for (let s = 0, d = 0; d < data.length; s += 4, d += 3) {
    data[d] = id.data[s];
    data[d + 1] = id.data[s + 1];
    data[d + 2] = id.data[s + 2];
  }
  return { w: size, h: size, data };
}

/**
 * Load a character sprite, downscale it (aspect preserved), palette-quantize the
 * opaque pixels, and return a small offscreen canvas ready to blit as a billboard.
 * Returns null on failure so callers can fall back to the vector figure.
 */
export async function loadSprite(url: string, targetH = 96): Promise<HTMLCanvasElement | null> {
  try {
    const img = await loadImage(url);
    const aspect = img.width / img.height;
    const h = targetH;
    const w = Math.max(1, Math.round(h * aspect));
    const cnv = document.createElement("canvas");
    cnv.width = w;
    cnv.height = h;
    const ctx = cnv.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, w, h);
    const id = ctx.getImageData(0, 0, w, h);
    quantizeRGBA(id.data);
    ctx.putImageData(id, 0, 0);
    return cnv;
  } catch {
    return null;
  }
}

async function drawToImageData(url: string, w: number, h: number): Promise<ImageData | null> {
  try {
    const img = await loadImage(url);
    const cnv = document.createElement("canvas");
    cnv.width = w;
    cnv.height = h;
    const ctx = cnv.getContext("2d")!;
    ctx.imageSmoothingEnabled = false; // nearest-neighbor downscale -> crisp pixels
    ctx.drawImage(img, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h);
  } catch {
    return null;
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

/**
 * Holds the wall/floor/hero art for the renderer. Starts with the procedural
 * brick so the scene draws immediately, then swaps in the generated PNGs once
 * they load — silently keeping the fallback if a file is missing.
 */
export class TextureAtlas {
  wall: Tex = makeBrick();
  floor: Tex | null = null;
  hero: HTMLCanvasElement | null = null;

  /** Kick off async loads; the fields update in place as art arrives. */
  load(): void {
    void loadWallTex(WALL_URL).then((t) => {
      if (t) this.wall = t;
    });
    void loadWallTex(FLOOR_URL).then((t) => {
      if (t) this.floor = t;
    });
    void loadSprite(HERO_URL).then((c) => {
      if (c) this.hero = c;
    });
  }
}
