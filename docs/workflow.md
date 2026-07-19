# v2 Rearchitecture — Multi-Agent Workflow

The rearchitecture is parallelized across agents that own **disjoint directories**
and build against the frozen `@crypt-crawl/shared` contract layer, so their work
composes without conflicts.

## Phases

```mermaid
flowchart LR
  P0["Phase 0 — Foundation<br/>(orchestrator)"] --> P1
  subgraph P1["Phase 1 — Parallel build (isolated worktrees)"]
    A["Agent: server<br/>domain·app·infra·security"]
    B["Agent: client-core<br/>net·state·render"]
    C["Agent: client-ui<br/>components·mobile"]
  end
  P1 --> P2["Phase 2 — Integration<br/>(orchestrator)<br/>wire · typecheck · verify · PR"]
```

- **Phase 0 (done):** `shared/` contracts (enums, interfaces, constants, protocol,
  zod schemas — typechecks green), architecture + security docs. This is the
  spec every agent codes against.
- **Phase 1 (parallel):** each agent works in its own git worktree off
  `v2-rearchitecture`, touching only its directories.
- **Phase 2:** the orchestrator merges the branches, writes the composition root
  (`server/src/index.ts` DI wiring), runs typecheck + tests + the running-app
  verification, and opens the v2 PR.

## Ownership matrix (no overlap)

| Agent | Owns | Depends on |
|-------|------|-----------|
| `server` | `server/src/{domain,application,infrastructure,security}` | `shared` |
| `client-core` | `client/src/{net,state,render}` | `shared` |
| `client-ui` | `client/src/{ui,styles}` , `client/index.html` | `shared`, `state/store.types` seam |

Cross-agent seams are pre-defined interfaces (e.g. the client store shape), so
`client-ui` can build against a stable contract while `client-core` implements it.

## Rules for every agent

1. Import domain/enum/protocol types from `@crypt-crawl/shared` — never redefine.
2. No magic strings/numbers — use the enums/constants.
3. Keep the orchestrator's layer boundaries (domain depends only on `shared`).
4. `npx tsc --noEmit` must pass for your package before you're done.
5. Do not touch files outside your ownership set.

## Integration & merge

Worktree branches merge cleanly because ownership is disjoint. The orchestrator
resolves the composition root, runs full typecheck + `security` + `ci` workflows
on the PR, and only then requests review/merge as **v2.0.0**.
