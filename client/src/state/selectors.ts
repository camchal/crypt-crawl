import {
  MatchPhase,
  TileKind,
  type CellRef,
  type DiscoveredObjectives,
  type MatchSnapshot,
  type PlayerId,
  type PlayerPublic,
  type Tile,
} from "@crypt-crawl/shared";
import type { GameStore } from "./store.js";

/** The local player's public record, or undefined if not yet resolved. */
export const me = (s: GameStore): PlayerPublic | undefined => {
  if (!s.snapshot || !s.playerId) return undefined;
  return s.snapshot.players.find((p) => p.id === s.playerId);
};

/** The player whose turn it currently is. */
export const activePlayer = (snapshot: MatchSnapshot): PlayerPublic | undefined => {
  const id = snapshot.turn.activePlayerId;
  if (!id) return undefined;
  return snapshot.players.find((p) => p.id === id);
};

/** True when it is the local player's turn and the match is still in progress. */
export const isYourTurn = (s: GameStore): boolean => {
  if (!s.snapshot || !s.playerId) return false;
  return (
    s.snapshot.turn.activePlayerId === s.playerId &&
    s.snapshot.phase !== MatchPhase.Ended
  );
};

/** Look up a tile on a given floor by grid position (bounds-checked). */
export const tileAt = (
  snapshot: MatchSnapshot,
  floor: number,
  x: number,
  y: number
): Tile | undefined => {
  const level = snapshot.dungeon.levels[floor];
  if (!level) return undefined;
  const { width, height } = snapshot.dungeon;
  if (x < 0 || y < 0 || x >= width || y >= height) return undefined;
  return level.tiles[y * width + x];
};

/** The tile the local player currently stands on. */
export const tileUnderMe = (s: GameStore): Tile | undefined => {
  const p = me(s);
  if (!s.snapshot || !p) return undefined;
  return tileAt(s.snapshot, p.floor, p.position.x, p.position.y);
};

/** Stairs direction offered by the local player's tile, if any. */
export const stairsDir = (s: GameStore): "up" | "down" | null => {
  const t = tileUnderMe(s);
  if (t?.kind === TileKind.StairsUp) return "up";
  if (t?.kind === TileKind.StairsDown) return "down";
  return null;
};

/** Composite cell indices this player has walked (for their private automap). */
export const discovered = (s: GameStore): readonly number[] => s.priv?.visited ?? [];

/** Reported objective coordinates (exit/altar), announced to the party. */
export const objectives = (snapshot: MatchSnapshot): DiscoveredObjectives =>
  snapshot.discovered;

/** Whether the local player is the host (owns the room / can start). */
export const isHost = (s: GameStore): boolean => me(s)?.isHost ?? false;

/** The recent event log (server-produced), for the on-screen ticker. */
export const log = (snapshot: MatchSnapshot): readonly string[] => snapshot.log;

/** Convenience: is a cell reference on the given floor. */
export const onFloor = (ref: CellRef | undefined, floor: number): boolean =>
  ref?.floor === floor;
