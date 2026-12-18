# Crypt Crawl

A turn-based, hidden-traitor, **first-person** co-op dungeon crawler for the
browser. Inspired by Betrayal at House on the Hill and Mansions of Madness.

![Crypt Crawl in-game: a first-person raycast view of a stone corridor with another player ahead, next to the dread meter and personal automap.](docs/images/screenshot.png)

Find the exit first! If you take too long, then you are turned and need to look for the altar!

## Controls

- Up / W — step forward, Down / S — step back (costs 1 of your 4 steps)
- Left / A and Right / D — turn 90 degrees (free)
- `E` or Enter — end your turn (Remember to end it for other sake!)

Read your coordinate off the wall ahead (and the bottom-left readout). Use the
personal automap and the coordinates announced in the log to navigate.

## Stack

- `shared/` — TypeScript types + wire messages shared by both sides.
- `server/` — Node + `ws` authoritative server: maze generation, turn/step
  movement, wall collision, per-player visited maps, dread, the haunt.
- `client/` — Vite + React. `raycast.ts` casts the scene (thin-wall maze expanded
  to a 2x occupancy grid, DDA rays, textured walls, depth-buffered player
  billboards); `FirstPerson.tsx` runs the camera loop; `Automap.tsx` draws the
  personal map of only-where-you've-walked.

## Run it

**1. Start the server + client.**

```bash
npm install          # installs all workspaces
npm run dev          # starts server (ws://localhost:8787) + client (http://localhost:5373)
```

**2. Open the first player.** Go to http://localhost:5373 in a browser tab. Enter
a name and **create a room** — you'll get a short room code. This tab is the host.

**3. Add a second player.** Open a **second tab** and go to the same
http://localhost:5373. A private/incognito window works too  but is not neccessary— it just keeps the
two players signed in separately. Enter a different name, **join by code**, and
paste the host's room code.

> Repeat step 3 for each extra player (2-6 total). To play with friends on your
> network, share the room code and your machine's LAN address instead of
> `localhost`.

**4. Start the game.** Back in the host tab, click **Begin the descent**.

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


## Status: first-person slice

Working: lobby + room codes, a single-floor procedural maze, first-person raycast
view, turn/step movement with wall collision, wall-etched coordinates (`D3`), room
reveal + dread meter, the haunt (secret traitor + private objectives),
coordinate-broadcast objectives, personal automap, seeing other players, and
race-to-tile wins.

Not yet: multiple floors, combat, items, event cards, reconnect, sound.
