#!/usr/bin/env node
// Generate the MVP art (wall, floor, character) via the OpenAI Images API and
// save raw PNGs into client/public/textures/. The client then downscales +
// palette-quantizes them at load time (see client/src/textures.ts), so this
// script stays dependency-free — just Node 18+ global fetch.
//
// Usage:
//   OPENAI_API_KEY=sk-... node scripts/gen-art.mjs           # all assets
//   OPENAI_API_KEY=sk-... node scripts/gen-art.mjs wall      # one asset
//
// Cost: a handful of images. Verify current OpenAI image pricing before big runs.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// Raw 1024px generations land here (gitignored); `bake-art.mjs` downscales +
// palette-quantizes them into the small committed assets under client/public/textures/.
const OUT_DIR = join(ROOT, "art", "raw");

// Shared style so every asset shares the "DOS blood" 90s low-color horror look.
const STYLE =
  "1990s DOS VGA pixel art, low-color limited palette, warm browns and blood red, " +
  "gritty survival-horror dungeon, dithered shading, chunky pixels, flat lighting, " +
  "no text, no watermark, no border";

const TILE_STYLE = STYLE + ", seamless tileable texture, edges wrap perfectly, orthographic flat-on view";

const ASSETS = {
  wall: {
    prompt: `Grimy cracked stone dungeon wall, mossy crumbling mortar, faint blood stains. ${TILE_STYLE}`,
    size: "1024x1024",
    background: "opaque",
  },
  floor: {
    prompt:
      `Dungeon floor of large flat cold grey flagstone slabs, full-bleed edge to edge, ` +
      `absolutely NO border, NO frame, NO brick trim or edging of any kind, ` +
      `seen straight from directly above, wet muddy cold grey stone, mossy seams, ` +
      `desaturated, low contrast, worn smooth. ${TILE_STYLE}`,
    size: "1024x1024",
    background: "opaque",
  },
  hero: {
    prompt:
      `Full-body pixel-art character sprite of a lone explorer in a tattered coat holding a dim lantern, ` +
      `front view, standing, centered, full transparent background. ${STYLE}`,
    size: "1024x1536",
    background: "transparent",
  },
};

async function generate(name, cfg) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("Set OPENAI_API_KEY in your environment (or a gitignored .env).");

  process.stdout.write(`• ${name} … `);
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: "gpt-image-1",
      prompt: cfg.prompt,
      size: cfg.size,
      quality: "medium",
      background: cfg.background,
      output_format: "png",
      n: 1,
    }),
  });

  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
  const json = await res.json();
  const b64 = json.data?.[0]?.b64_json;
  if (!b64) throw new Error(`No image in response: ${JSON.stringify(json).slice(0, 200)}`);

  const file = join(OUT_DIR, `${name}.png`);
  await writeFile(file, Buffer.from(b64, "base64"));
  console.log(`saved ${file}`);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const only = process.argv.slice(2);
  const names = only.length ? only : Object.keys(ASSETS);
  for (const name of names) {
    const cfg = ASSETS[name];
    if (!cfg) {
      console.error(`Unknown asset "${name}". Options: ${Object.keys(ASSETS).join(", ")}`);
      process.exitCode = 1;
      continue;
    }
    await generate(name, cfg);
  }
}

main().catch((err) => {
  console.error("\n" + err.message);
  process.exit(1);
});
