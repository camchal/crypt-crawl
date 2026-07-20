/**
 * Pure movement rules. Each function takes the current player-relevant state and
 * a dungeon and returns either the resulting {@link CellRef}/facing or a coded
 * error — it does not mutate the player. The {@link CommandRouter} handlers apply
 * successful results. Keeping this pure makes collision/stairs logic unit-testable
 * without a socket or a match.
 */
import {
  ErrorCode,
  MoveKind,
  TileKind,
  TurnKind,
  addDelta,
  opposite,
  turnLeft,
  turnRight,
  type CellRef,
  type Direction,
  type Dungeon,
} from "@crypt-crawl/shared";
import { tileAt } from "../dungeon/access.js";
import { err, ok, type Result } from "../result.js";

/** Turning is free and only reorients the view. */
export const applyTurn = (facing: Direction, turn: TurnKind): Direction =>
  turn === TurnKind.Left ? turnLeft(facing) : turnRight(facing);

/**
 * Step forward/back relative to `facing`, honouring walls. On success returns the
 * destination cell (same floor). Costs a move; the caller checks/spends the budget.
 */
export const stepMove = (
  dungeon: Dungeon,
  at: CellRef,
  facing: Direction,
  move: MoveKind,
): Result<CellRef> => {
  const direction: Direction = move === MoveKind.Forward ? facing : opposite(facing);
  const tile = tileAt(dungeon, at);
  if (!tile) return err(ErrorCode.Conflict, "You are nowhere.");
  if (tile.walls[direction]) return err(ErrorCode.Conflict, "A wall blocks you.");

  const destination: CellRef = { floor: at.floor, position: addDelta(at.position, direction) };
  if (!tileAt(dungeon, destination)) return err(ErrorCode.Conflict, "A wall blocks you.");
  return ok(destination);
};

/**
 * Use the stairs at the current cell. `StairsUp` goes up a floor, `StairsDown`
 * goes down, keeping the same grid position. Costs a move.
 */
export const useStairs = (dungeon: Dungeon, at: CellRef): Result<CellRef> => {
  const tile = tileAt(dungeon, at);
  if (!tile) return err(ErrorCode.Conflict, "You are nowhere.");

  if (tile.kind === TileKind.StairsUp) {
    const dest: CellRef = { floor: at.floor + 1, position: at.position };
    if (!tileAt(dungeon, dest)) return err(ErrorCode.Conflict, "The stairs lead nowhere.");
    return ok(dest);
  }
  if (tile.kind === TileKind.StairsDown) {
    const dest: CellRef = { floor: at.floor - 1, position: at.position };
    if (!tileAt(dungeon, dest)) return err(ErrorCode.Conflict, "The stairs lead nowhere.");
    return ok(dest);
  }
  return err(ErrorCode.Conflict, "There are no stairs here.");
};
