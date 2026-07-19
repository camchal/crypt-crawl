# Crypt Crawl

A turn-based, hidden-traitor, **first-person** co-op dungeon crawler for the
browser. Inspired by Betrayal at House on the Hill and Mansions of Madness.

You never see the whole map. Each player stands **inside** a raycast maze and
knows only two things: where they are (a coordinate like `A2` etched on the wall)
and where the objective is (announced to the party by coordinate in the event
log — *"the altar stands at D3"*). Getting there is a shared spatial puzzle, and
the traitor can lie about where they are.

The building is a **single floor**. You enter at the center; the exit (survivor
goal) is one corner and the altar (traitor goal) is another, so the two sides pull
across the maze in opposite directions. A party of 2-6 explores. As new rooms are
entered, **dread** rises. When it crosses the threshold **the haunt begins**: one
player is secretly turned into the traitor. Survivors race to the exit; the
traitor races to the altar.

## Stack

- `shared/` — TypeScript types + wire messages shared by both sides.
- `server/` — Node + `ws` authoritative server: maze generation, turn/step
  movement, wall collision, per-player visited maps, dread, the haunt.
- `client/` — Vite + React. `raycast.ts` casts the scene (thin-wall maze expanded
  to a 2x occupancy grid, DDA rays, textured walls, depth-buffered player
  billboards); `FirstPerson.tsx` runs the camera loop; `Automap.tsx` draws the
  personal map of only-where-you've-walked.

## Run it

```bash
npm install          # installs all workspaces
npm run dev          # starts server (ws://localhost:8787) + client (http://localhost:5373)
```

Then open http://localhost:5373 in a couple of browser tabs (or share the room
code with friends on your network). One tab creates a room, the others join by
code. Host clicks **Begin the descent**.

Or run the halves separately:

```bash
npm run dev:server
npm run dev:client
```

## Art

The 90s VGA survival-horror look ("DOS blood") comes from generating textures with
the OpenAI Images API and forcing them into a fixed low-color palette.

```bash
cp .env.example .env   # add your OPENAI_API_KEY (gitignored)
npm run gen:art        # generate 1024px into art/raw/ (gitignored), then bake the
                       # small committed assets in client/public/textures/
npm run bake:art       # re-bake from art/raw/ without re-calling the API
```

`client/src/palette.ts` defines the palette + quantizer; `scripts/bake-art.mjs`
downscales the raw generations into the tiny assets we ship (~KB each); the client
(`textures.ts`, `raycast.ts` floor-casting, `FirstPerson.tsx` billboards) loads
them at runtime and falls back to procedural textures when none are present — so
the game runs with or without generated art.

## Controls

- Up / W — step forward, Down / S — step back (costs 1 of your 4 steps)
- Left / A and Right / D — turn 90 degrees (free)
- `E` or Enter — end your turn

Read your coordinate off the wall ahead (and the bottom-left readout). Use the
personal automap and the coordinates announced in the log to navigate.

## Status: first-person slice

Working: lobby + room codes, a single-floor procedural maze, first-person raycast
view, turn/step movement with wall collision, wall-etched coordinates (`D3`), room
reveal + dread meter, the haunt (secret traitor + private objectives),
coordinate-broadcast objectives, personal automap, seeing other players, and
race-to-tile wins.

Not yet: multiple floors, combat, items, event cards, reconnect, sound.
