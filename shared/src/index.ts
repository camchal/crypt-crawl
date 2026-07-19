// Shared contract between client and server.
// Both sides import from "@crypt-crawl/shared" so the wire format cannot drift.

export type Phase = "lobby" | "exploring" | "haunt" | "ended";

export type Role = "unknown" | "survivor" | "traitor";

/** Facing: 0=North, 1=East, 2=South, 3=West. */
export type Dir = 0 | 1 | 2 | 3;

export interface Vec2 {
  x: number;
  y: number;
}

/** Walls on each edge of a cell. Adjacent cells always agree on the shared edge. */
export interface Walls {
  n: boolean;
  e: boolean;
  s: boolean;
  w: boolean;
}

export type TileKind = "normal" | "entrance" | "exit" | "altar" | "stairsUp" | "stairsDown";

/** A single dungeon room on one floor. */
export interface Tile {
  x: number;
  y: number;
  revealed: boolean;
  walls: Walls;
  kind: TileKind;
}

/** One floor of the building: a grid of rooms. */
export interface Level {
  tiles: Tile[];
}

/** A cell in the building: grid position plus which floor. */
export interface Loc {
  x: number;
  y: number;
  floor: number;
}

/** Public view of a player, safe to broadcast to everyone. */
export interface PlayerPublic {
  id: string;
  name: string;
  isHost: boolean;
  pos: Vec2;
  floor: number;
  facing: Dir;
  movesLeft: number;
  connected: boolean;
  /** "unknown" until the haunt reveals allegiances at game end. */
  role: Role;
}

/** A location a player has discovered and announced to the party by coordinate. */
export interface Discovered {
  exit: Loc | null;
  altar: Loc | null;
}

/** Full game state, broadcast to every client in a room. */
export interface GameState {
  code: string;
  phase: Phase;
  width: number;
  height: number;
  floors: number;
  levels: Level[];
  players: PlayerPublic[];
  dread: number;
  dreadThreshold: number;
  turnOrder: string[];
  currentTurnPlayerId: string | null;
  winner: "survivors" | "traitor" | null;
  discovered: Discovered;
  log: string[];
}

/** Private, per-player info the server sends only to the owning client. */
export interface PrivateState {
  role: Role;
  objective: string;
  /** Composite cell indices (floor*w*h + y*w + x) this player has visited, for their automap. */
  visited: number[];
}

// ---- Messages: client -> server ----

export type ClientMessage =
  | { t: "createRoom"; name: string }
  | { t: "joinRoom"; code: string; name: string }
  | { t: "startGame" }
  | { t: "act"; a: "forward" | "back" | "left" | "right" | "stairs" }
  | { t: "endTurn" };

// ---- Messages: server -> client ----

export type ServerMessage =
  | { t: "joined"; code: string; youId: string }
  | { t: "state"; state: GameState }
  | { t: "private"; priv: PrivateState }
  | { t: "error"; message: string };

// ---- Constants + helpers ----

export const MOVES_PER_TURN = 4;
export const GRID_W = 7;
export const GRID_H = 7;
export const FLOORS = 1;
/** Dread needed to trigger the haunt; scales so exploration spans the building. */
export const DREAD_THRESHOLD = 8 + (FLOORS - 1) * 3;

export const DIR_NAMES = ["n", "e", "s", "w"] as const;
export const DIR_LABELS = ["N", "E", "S", "W"] as const;
export const DIR_DELTA: Record<Dir, Vec2> = {
  0: { x: 0, y: -1 },
  1: { x: 1, y: 0 },
  2: { x: 0, y: 1 },
  3: { x: -1, y: 0 },
};

export const turnLeft = (d: Dir): Dir => (((d + 3) % 4) as Dir);
export const turnRight = (d: Dir): Dir => (((d + 1) % 4) as Dir);
export const opposite = (d: Dir): Dir => (((d + 2) % 4) as Dir);

/** Grid coordinate as a human label, e.g. (3, 2) -> "D3". */
export function coordLabel(x: number, y: number): string {
  return `${String.fromCharCode(65 + x)}${y + 1}`;
}

/**
 * Full location label. Single-floor buildings just read "D3"; multi-floor ones
 * prefix the human-1-indexed floor, e.g. "F3 D3".
 */
export function locLabel(x: number, y: number, floor: number): string {
  return FLOORS > 1 ? `F${floor + 1} ${coordLabel(x, y)}` : coordLabel(x, y);
}

/** Composite index for a cell across floors. */
export function cellIndex(w: number, h: number, floor: number, x: number, y: number): number {
  return floor * w * h + y * w + x;
}
