/**
 * Pure win-condition rules for the haunt phase:
 *   - a survivor standing on the {@link TileKind.Exit} wins for the survivors,
 *   - the traitor standing on the {@link TileKind.Altar} wins for the traitor.
 *
 * Returns the winning {@link Faction} or `null`. No mutation, no side effects —
 * the caller decides what to do with a result.
 */
import {
  Faction,
  Role,
  TileKind,
  type CellRef,
  type Dungeon,
} from "@crypt-crawl/shared";
import { tileAt } from "../dungeon/access.js";

export const winnerFor = (dungeon: Dungeon, role: Role, at: CellRef): Faction | null => {
  const tile = tileAt(dungeon, at);
  if (!tile) return null;
  if (role === Role.Survivor && tile.kind === TileKind.Exit) return Faction.Survivors;
  if (role === Role.Traitor && tile.kind === TileKind.Altar) return Faction.Traitor;
  return null;
};
