import type { MatchId, PlayerId } from "./ids.js";
import type { CellRef } from "./location.js";
import type { Dungeon } from "./dungeon.js";
import type { PlayerPublic } from "./player.js";

export const MatchPhase = {
  Lobby: "lobby",
  Explore: "explore",
  Haunt: "haunt",
  Ended: "ended",
} as const;
export type MatchPhase = (typeof MatchPhase)[keyof typeof MatchPhase];

/** Winning side once the match ends. */
export const Faction = {
  Survivors: "survivors",
  Traitor: "traitor",
} as const;
export type Faction = (typeof Faction)[keyof typeof Faction];

// ---- Composed sub-states (deliberately NOT one god object) ----

export interface DreadMeter {
  readonly value: number;
  readonly threshold: number;
}

export interface TurnState {
  readonly order: readonly PlayerId[];
  readonly activePlayerId: PlayerId | null;
  readonly movesPerTurn: number;
}

/** Public view of the haunt — never leaks the traitor's identity mid-game. */
export interface HauntView {
  readonly triggered: boolean;
}

/** Objective coordinates that have been announced to the party. */
export interface DiscoveredObjectives {
  exit?: CellRef;
  altar?: CellRef;
}

/**
 * The authoritative public snapshot broadcast to every client. Assembled by the
 * server from its internal aggregates; the client renders it read-only. There is
 * no behavior here — it is a transport DTO composed of focused pieces.
 */
export interface MatchSnapshot {
  readonly id: MatchId;
  readonly code: string;
  readonly phase: MatchPhase;
  readonly dungeon: Dungeon;
  readonly players: readonly PlayerPublic[];
  readonly turn: TurnState;
  readonly dread: DreadMeter;
  readonly haunt: HauntView;
  readonly discovered: DiscoveredObjectives;
  readonly winner: Faction | null;
  readonly log: readonly string[];
}
