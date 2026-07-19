# Textures

Generated art lands here (served by Vite at `/textures/*`):

- `wall.png` — dungeon wall (tiled on wall faces)
- `floor.png` — dungeon floor (once floor-casting lands)
- `hero.png` — character billboard (transparent background)

Generate with `OPENAI_API_KEY=... npm run gen:art`. The client downscales +
palette-quantizes these at load time (`client/src/textures.ts`, `palette.ts`),
so raw full-color PNGs are fine here — they're forced into the game palette on load.
