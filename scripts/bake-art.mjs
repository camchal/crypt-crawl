#!/usr/bin/env node
// Bake raw generations (art/raw/*.png) into the small, palette-quantized assets we
// actually ship (client/public/textures/*.png). Box-averages the downscale for a
// cleaner result than the browser's nearest-neighbor, then remaps to the game
// palette. Run under tsx so it can share the single palette source of truth.
//   node --import tsx scripts/bake-art.mjs
import { deflateSync, inflateSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { quantizeRGBA } from "../client/src/palette.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = join(ROOT, "art", "raw");
const OUT = join(ROOT, "client", "public", "textures");

// name -> shipped spec. Tiles: fixed w/h. Sprites: crop to the opaque figure
// (so it isn't floating on empty pixels), then fit to height h with derived width.
const TARGETS = {
  wall: { w: 64, h: 64, alpha: false },
  floor: { w: 64, h: 64, alpha: false },
  hero: { h: 96, alpha: true, crop: true },
};

// Tight bounding box of pixels with meaningful alpha (RGBA sources only).
function opaqueBBox(im, thresh = 128) {
  let minx = im.w, miny = im.h, maxx = -1, maxy = -1;
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
    if (im.data[(y * im.w + x) * im.ch + 3] > thresh) {
      if (x < minx) minx = x; if (x > maxx) maxx = x;
      if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
  }
  if (maxx < 0) return { sx: 0, sy: 0, sw: im.w, sh: im.h };
  return { sx: minx, sy: miny, sw: maxx - minx + 1, sh: maxy - miny + 1 };
}

function decodePNG(buf) {
  let p = 8, w = 0, h = 0, ch = 4;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString("ascii", p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ch = data[9] === 6 ? 4 : 3; }
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const out = Buffer.alloc(stride * h);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const ft = raw[pos++];
    for (let i = 0; i < stride; i++) {
      const x = raw[pos++];
      const a = i >= ch ? out[y * stride + i - ch] : 0;
      const b = y > 0 ? out[(y - 1) * stride + i] : 0;
      const c = y > 0 && i >= ch ? out[(y - 1) * stride + i - ch] : 0;
      let v;
      if (ft === 1) v = x + a; else if (ft === 2) v = x + b; else if (ft === 3) v = x + ((a + b) >> 1);
      else if (ft === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      else v = x;
      out[y * stride + i] = v & 0xff;
    }
  }
  return { w, h, ch, data: out };
}

// Box-average downscale of source rect r to w x h RGBA.
function downscale(im, w, h, rect) {
  const r = rect || { sx: 0, sy: 0, sw: im.w, sh: im.h };
  const dst = new Uint8ClampedArray(w * h * 4);
  for (let ty = 0; ty < h; ty++) {
    const sy0 = r.sy + Math.floor((ty * r.sh) / h), sy1 = Math.max(sy0 + 1, r.sy + Math.floor(((ty + 1) * r.sh) / h));
    for (let tx = 0; tx < w; tx++) {
      const sx0 = r.sx + Math.floor((tx * r.sw) / w), sx1 = Math.max(sx0 + 1, r.sx + Math.floor(((tx + 1) * r.sw) / w));
      let rr = 0, g = 0, b = 0, a = 0, n = 0;
      for (let sy = sy0; sy < sy1; sy++) for (let sx = sx0; sx < sx1; sx++) {
        const si = (sy * im.w + sx) * im.ch;
        rr += im.data[si]; g += im.data[si + 1]; b += im.data[si + 2];
        a += im.ch === 4 ? im.data[si + 3] : 255; n++;
      }
      const di = (ty * w + tx) * 4;
      dst[di] = rr / n; dst[di + 1] = g / n; dst[di + 2] = b / n; dst[di + 3] = a / n;
    }
  }
  return dst;
}

function encodePNG(w, h, rgba) {
  const crc32 = (bb) => { let c = ~0; for (let i = 0; i < bb.length; i++) { c ^= bb[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, cr]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const rows = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { rows[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(rows, y * (w * 4 + 1) + 1); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

let ok = 0;
for (const [name, t] of Object.entries(TARGETS)) {
  const src = join(RAW, `${name}.png`);
  let im;
  try { im = decodePNG(readFileSync(src)); }
  catch { console.log(`• ${name}: no raw at ${src} — skipped`); continue; }
  const rect = t.crop && im.ch === 4 ? opaqueBBox(im) : { sx: 0, sy: 0, sw: im.w, sh: im.h };
  const h = t.h;
  const w = t.w ?? Math.max(1, Math.round((h * rect.sw) / rect.sh));
  const rgba = downscale(im, w, h, rect);
  if (!t.alpha) for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
  else for (let i = 3; i < rgba.length; i += 4) rgba[i] = rgba[i] < 128 ? 0 : 255; // crisp sprite edges
  quantizeRGBA(rgba);
  writeFileSync(join(OUT, `${name}.png`), encodePNG(w, h, rgba));
  console.log(`• ${name}: ${im.w}x${im.h} -> ${w}x${h} baked`);
  ok++;
}
console.log(ok ? `baked ${ok} asset(s) into client/public/textures/` : "nothing baked — run `npm run gen:art` first");
