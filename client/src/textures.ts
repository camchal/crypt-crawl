import type { Tex } from "./raycast.js";
import { quantizeRGBA } from "./palette.js";

/**
 * Load an image, downscale it to a small power-of-two tile, palette-quantize it,
 * and return it as an RGB `Tex` the raycaster can sample. Returns null on any
 * failure so callers can fall back to a procedural texture. This runs entirely in
 * the browser (canvas), so the generator script only has to save raw PNGs.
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
