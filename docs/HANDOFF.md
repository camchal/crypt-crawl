# Where we left off (resume guide)

_Last updated: 2026-07-20._

## TL;DR

- **`main`** = **v1.0.0** (tagged): the working art-MVP baseline.
- **`v2-rearchitecture`** = **PR #6** (open, all CI green): the full layered
  rearchitecture + the new rooms-and-corridors map generator. **This is the
  active branch.** Nothing here is merged to `main` yet.
- Everything type-checks and the last end-to-end smoke test was 10/10. The one
  thing **not** yet done is playtesting the new 13×13 map in the running app.

## Run it

```bash
npm install                 # if node_modules is missing
npm run dev                 # client http://localhost:5373  +  server ws://localhost:8787
# two browser tabs: create a room in one, join by code in the other

# LAN / phone (landscape) testing:
EXTRA_ALLOWED_ORIGINS=http://<your-mac-ip>:5373 npm run dev
#   then open http://<your-mac-ip>:5373 on the phone

npm run map:preview           # ASCII preview of generated dungeons (seeds 1,7,42)
npm run map:preview -- 5 99   # specific seeds

# type-check everything
npx tsc -p shared/tsconfig.json && \
npx tsc -p server/tsconfig.json --noEmit && \
npx tsc -p client/tsconfig.json --noEmit
```

## First things to do when resuming (in order)

1. **Playtest the new map.** `npm run dev`, play a full match. The grid is now
   13×13 with rooms — confirm it plays well and the haunt/dread timing feels right.
2. **Check the automap fits.** The sidebar is 300px; the automap draws at
   `CS = 22px` per cell → ~286px + labels, which may overflow at 13×13. If so,
   shrink `CS` or make `client/src/ui/Automap.tsx` size-aware.
3. **Tune balance.** `MOVES_PER_TURN = 5` and `DREAD.EXPLORE_FRACTION = 0.18`
   (both in `shared/src/constants.ts`) are first guesses. Altar distance also
   varies a lot by seed (saw 11–39 steps) — may want a floor on it.
4. **Merge PR #6** once you're happy → that becomes v2.0.0 on `main`.

## Open follow-ups (not blocking)

- **Reconnect** rides a `?session=<token>` WS query param; the `.strict()`
  `JoinRoom` schema has no token field. Tighten to true per-frame token resume.
- **Items / portals / interaction**: server handlers + `GameCommand` cases exist,
  but there's no content, no UI, and the wire `MatchSnapshot` doesn't yet carry
  item definitions. Adding items = extend the protocol so the client can render them.
- **Seeded matches**: `makeSeededRng` exists but `MatchService` still uses
  `Math.random`. Wire a per-match seed (log it) for reproducible debugging.
- **Landscape**: works in the layout but untested on a real device. Consider a
  Playwright test at an 844×390 viewport asserting the touch overlay renders.

## Map map (where things live)

- Contracts: `shared/src/{constants.ts, domain/*, protocol/*}` (enums, types, zod).
- Generation: `server/src/domain/dungeon/` — `roomsAndCorridors.ts` (default),
  `maze.ts` (legacy), `factory.ts` (objective placement), `pathfinder.ts`,
  `occupancy.ts`, `access.ts`.
- Match logic: `server/src/domain/match/` (Match, Party, TurnOrder, DreadMeter,
  HauntDirector), `rules/`, `commands/`, `ai/`.
- Server plumbing: `server/src/{application, security, infrastructure}/`, `index.ts`.
- Client: `client/src/{net, state, render, ui, assets}/`.
- Design docs: `docs/{architecture,security,workflow}.md` + `architecture.html`.
