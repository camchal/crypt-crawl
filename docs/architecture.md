# Crypt Crawl — v2 Architecture

> The v1.0.0 tag is the working "rushed" baseline. v2 rearchitects it for
> scalability (AI, items, portals, interaction), security (OWASP-aligned), and
> mobile — without a god `GameState` object.

## 1. Principles

1. **Server-authoritative.** The client renders snapshots and sends *intents*; it
   never mutates authoritative state. This is the backbone of the security model.
2. **No god object.** State is decomposed into small aggregates (Party, Dungeon,
   TurnOrder, DreadMeter, HauntDirector). `MatchSnapshot` is a transport DTO
   composed of focused pieces, not a class with behavior.
3. **Contracts first.** `@crypt-crawl/shared` holds pure types, `as const` enums,
   constants, the wire protocol, and zod schemas. Both sides depend only on it.
4. **No magic strings/numbers.** Every literal is a named enum member or a typed
   constant.
5. **Extensible by construction.** Player actions are a `GameCommand` union routed
   through a handler registry — items, portals, and interactions are new cases,
   not rewrites.

### Why `as const` enums over `enum`

TS `enum` emits a runtime reverse-mapping object, isn't tree-shakeable, and its
numeric variant allows invalid values. We use `const X = { ... } as const` plus a
derived union type: readable JSON wire values, zero runtime surprise, and
exhaustiveness checking in `switch`.

## 2. Containers

```mermaid
flowchart LR
  subgraph Browser["Client (Vite + React)"]
    UI["ui/ (React, responsive + touch)"]
    Store["state/ (snapshot reducer + selectors)"]
    Render["render/ (raycaster, sprites)"]
    Net["net/ (GameSocket)"]
  end
  Shared["@crypt-crawl/shared\ntypes · enums · protocol · zod schemas"]
  subgraph Server["Server (Node + ws)"]
    Gate["infrastructure/ (WebSocketGateway)"]
    Sec["security/ (validate · csrf · rate-limit · authz · session)"]
    App["application/ (MatchService, SessionRegistry)"]
    Dom["domain/ (Match, Dungeon, rules, commands, ai)"]
  end

  UI --> Store --> Net
  Render --> Store
  Net <-->|"ClientMessage / ServerMessage (JSON)"| Gate
  Gate --> Sec --> App --> Dom
  Net -. depends on .-> Shared
  Store -. depends on .-> Shared
  Gate -. depends on .-> Shared
  Dom -. depends on .-> Shared
```

## 3. Server layers

```mermaid
flowchart TB
  subgraph infrastructure
    WSG[WebSocketGateway]
    Store[InMemoryMatchStore]
  end
  subgraph security
    V[validateMessage · zod]
    C[csrf · origin check]
    R[rateLimiter · token bucket]
    S[session · HMAC tokens]
    Z[authorize · turn + membership]
  end
  subgraph application
    MS[MatchService]
    SR[SessionRegistry]
  end
  subgraph domain
    M[Match aggregate]
    P[Party]
    D[Dungeon + MazeGenerator]
    T[TurnOrder]
    DR[DreadMeter]
    H[HauntDirector]
    CR[CommandRouter + handlers]
    AI[AiController + Pathfinder]
  end
  WSG --> V --> C --> R --> Z --> MS
  MS --> M
  M --> P & D & T & DR & H
  M --> CR
  CR --> AI
  MS --> Store
  MS --> S
```

Rule of dependency: **domain depends on nothing but `shared`**; application depends
on domain; infrastructure/security wire them together at the composition root
(`server/src/index.ts`). Domain is pure and unit-testable without a socket.

## 4. Domain model (no god object)

```mermaid
classDiagram
  class Match {
    +id: MatchId
    +phase: MatchPhase
    +apply(playerId, GameCommand) Result
    +snapshot() MatchSnapshot
  }
  class Party { +players: Player[] +add() +remove() }
  class Dungeon { +levels: Level[] +portals: Portal[] +tileAt(CellRef) }
  class TurnOrder { +active: PlayerId +advance() }
  class DreadMeter { +value +threshold +rise() }
  class HauntDirector { +maybeTrigger(dread) +reveal() }
  class CommandRouter { +handle(ctx, GameCommand) }
  class AiController { +takeTurn(Match, PlayerId) }
  class Pathfinder { +route(Dungeon, from, to) CellRef[] }

  Match *-- Party
  Match *-- Dungeon
  Match *-- TurnOrder
  Match *-- DreadMeter
  Match *-- HauntDirector
  Match --> CommandRouter
  CommandRouter --> AiController
  AiController --> Pathfinder
  Pathfinder --> Dungeon
```

`Match` orchestrates but delegates: dread lives in `DreadMeter`, turn logic in
`TurnOrder`, the reveal in `HauntDirector`. Each is independently testable.

## 5. A turn, end to end

```mermaid
sequenceDiagram
  participant C as Client
  participant G as Gateway
  participant Sec as Security
  participant M as MatchService
  participant D as Domain(Match)
  C->>G: {type: command, command: {type: move, move: forward}}
  G->>Sec: raw frame
  Sec->>Sec: size cap → zod parse → rate limit → session → authorize(turn owner)
  Sec-->>C: Error(rate_limited|forbidden) on failure
  Sec->>M: ValidatedCommand + PlayerId
  M->>D: match.apply(playerId, command)
  D->>D: movement/collision rules · dread rise · haunt check · win check
  D-->>M: DomainEvents + new snapshot
  M-->>C: Snapshot (broadcast) + Private (to owner)
  M->>D: if next seat is AI → AiController.takeTurn()
```

## 6. Security (defense in depth)

```mermaid
flowchart LR
  A[Origin allow-list<br/>on WS upgrade] --> B[CSRF handshake token]
  B --> C[Message size cap]
  C --> D[zod schema validate]
  D --> E[Per-connection rate limit]
  E --> F[Signed session token]
  F --> G[Authorization:<br/>room membership + turn owner]
  G --> H[Server-authoritative domain]
```

See [`security.md`](./security.md) for the full OWASP Top 10 mapping and the
Cross-Site WebSocket Hijacking (CSWSH) defense.

## 7. Extensibility

- **Items** — `Tile.itemIds` + `PickUpItem`/inventory; new `ItemKind` members.
- **Portals** — `TileKind.Portal` + `Dungeon.portals` + `UsePortal` command.
- **Interaction** — generic `Interact` command keyed by `InteractionKind`.
- **AI** — `AiController` drives an `ControlKind.Ai` seat by emitting the same
  `GameCommand`s a human would, routed to a `Pathfinder` over the `Dungeon`.

Adding an action = add a `CommandType` member, a schema case, and a handler in the
`CommandRouter` registry. No existing code changes.

## 8. Client layers

`net/` (transport + reconnect) → `state/` (pure reducer over `MatchSnapshot` +
selectors) → `render/` (raycaster/sprite classes) and `ui/` (React). UI reads
selectors only; rendering reads the store. Mobile: responsive CSS grid that
collapses the sidebar into a bottom sheet in landscape, plus on-screen touch
controls mapping to the same commands.

## 9. Package map

```
shared/src/{constants, domain/*, protocol/*}     # contracts (done, v2)
server/src/{domain, application, infrastructure, security, index.ts}
client/src/{net, state, render, ui, assets}
docs/{architecture, security, workflow}.{md,html}
```
