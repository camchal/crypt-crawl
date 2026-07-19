// "DOS blood" — a warm, low-color VGA-era palette for the 90s survival-horror look.
// Every generated texture is remapped to these colors so the art stays cohesive
// and genuinely "low color", regardless of what the image model returns.
export const PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [0x0d, 0x0a, 0x08], // near-black
  [0x1a, 0x14, 0x10], // shadow
  [0x2a, 0x20, 0x18], // dark stone
  [0x3a, 0x2c, 0x20], // stone
  [0x5a, 0x46, 0x36], // stone lit
  [0x7a, 0x5c, 0x42], // stone highlight
  [0x3f, 0x3d, 0x39], // cold stone dark (floor)
  [0x6b, 0x66, 0x5d], // cold stone (floor)
  [0x99, 0x88, 0x77], // grey-brown
  [0xc8, 0xb0, 0x90], // bone
  [0xe8, 0xd8, 0xb0], // light
  [0x8a, 0x4a, 0x1e], // rust dark
  [0xb5, 0x64, 0x2a], // rust
  [0xd9, 0x8a, 0x3a], // amber (torchlight)
  [0x6a, 0x14, 0x14], // dried blood
  [0xa0, 0x1e, 0x1e], // blood
  [0xd1, 0x3a, 0x2a], // fresh blood
  [0x6a, 0x7a, 0x30], // sickly green (rare accent)
];

/**
 * Remap every opaque pixel of an RGBA buffer to its nearest palette color
 * (squared-distance in RGB), in place. Transparent pixels are left untouched so
 * character sprites keep clean edges.
 */
export function quantizeRGBA(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue; // skip (near-)transparent pixels
    let best = 0;
    let bestDist = Infinity;
    for (let p = 0; p < PALETTE.length; p++) {
      const dr = data[i] - PALETTE[p][0];
      const dg = data[i + 1] - PALETTE[p][1];
      const db = data[i + 2] - PALETTE[p][2];
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        best = p;
      }
    }
    data[i] = PALETTE[best][0];
    data[i + 1] = PALETTE[best][1];
    data[i + 2] = PALETTE[best][2];
  }
}
