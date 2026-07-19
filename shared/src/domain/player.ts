import type { Direction, Vec2 } from "./geometry.js";
import type { PlayerId } from "./ids.js";
import type { Inventory } from "./item.js";

/** Hidden-traitor role. Public snapshots report `Unknown` until the reveal. */
export const Role = {
  Unknown: "unknown",
  Survivor: "survivor",
  Traitor: "traitor",
} as const;
export type Role = (typeof Role)[keyof typeof Role];

/** Whether a seat is driven by a human client or the server-side AI. */
export const ControlKind = {
  Human: "human",
  Ai: "ai",
} as const;
export type ControlKind = (typeof ControlKind)[keyof typeof ControlKind];

/** Everything about a player that is safe to broadcast to the whole party. */
export interface PlayerPublic {
  readonly id: PlayerId;
  name: string;
  /** Index into the shared color palette. */
  colorIndex: number;
  position: Vec2;
  floor: number;
  facing: Direction;
  connected: boolean;
  isHost: boolean;
  control: ControlKind;
  movesLeft: number;
  /** Public role — `Unknown` until the haunt reveals the traitor at the end. */
  role: Role;
}

/** Per-player secret state, sent only to the owning client. */
export interface PrivateState {
  readonly playerId: PlayerId;
  role: Role;
  objective: string;
  inventory: Inventory;
  /** Composite cell indices this player has visited (for their automap). */
  visited: readonly number[];
}
