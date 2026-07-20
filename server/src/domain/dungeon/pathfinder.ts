/**
 * Whole-building pathfinder over maze cells. Movement graph edges are:
 *   - the four cardinal neighbours reachable through an open wall,
 *   - stairs (a `StairsUp` cell connects to the aligned `StairsDown` cell above,
 *     and vice versa),
 *   - portals from the dungeon registry (one- or two-way).
 *
 * Returns the sequence of {@link CellRef}s from `from` to `to` inclusive, or an
 * empty array when unreachable. BFS gives the fewest-steps route, which is what
 * the AI needs to spend its limited moves efficiently. The graph is small
 * (cells across a handful of floors), so BFS is more than adequate; an A* swap
 * would only change this file.
 */
import {
  DIRECTION_ORDER,
  addDelta,
  cellIndex,
  type CellRef,
  type Dungeon,
  type Portal,
} from "@crypt-crawl/shared";
import { canStep, cellRefEquals, tileAt } from "./access.js";
import { TileKind } from "@crypt-crawl/shared";

const key = (dungeon: Dungeon, ref: CellRef): number =>
  cellIndex(dungeon.width, dungeon.height, ref);

/** All cells directly reachable from `ref` in one move. */
const neighbours = (dungeon: Dungeon, ref: CellRef): CellRef[] => {
  const out: CellRef[] = [];

  for (const d of DIRECTION_ORDER) {
    if (canStep(dungeon, ref, d)) {
      out.push({ floor: ref.floor, position: addDelta(ref.position, d) });
    }
  }

  const tile = tileAt(dungeon, ref);
  if (tile) {
    if (tile.kind === TileKind.StairsUp && ref.floor + 1 < dungeon.floors) {
      out.push({ floor: ref.floor + 1, position: ref.position });
    }
    if (tile.kind === TileKind.StairsDown && ref.floor - 1 >= 0) {
      out.push({ floor: ref.floor - 1, position: ref.position });
    }
  }

  for (const portal of dungeon.portals) {
    const exit = portalExit(portal, ref);
    if (exit) out.push(exit);
  }

  return out;
};

/** The far end of `portal` if `ref` sits on a mouth we can travel through. */
const portalExit = (portal: Portal, ref: CellRef): CellRef | undefined => {
  if (cellRefEquals(portal.from, ref)) return portal.to;
  if (portal.bidirectional && cellRefEquals(portal.to, ref)) return portal.from;
  return undefined;
};

export class Pathfinder {
  /** Fewest-steps route from `from` to `to` inclusive, or `[]` if unreachable. */
  route(dungeon: Dungeon, from: CellRef, to: CellRef): CellRef[] {
    if (cellRefEquals(from, to)) return [from];

    const startKey = key(dungeon, from);
    const goalKey = key(dungeon, to);
    const cameFrom = new Map<number, number>();
    const nodes = new Map<number, CellRef>();
    const queue: CellRef[] = [from];
    nodes.set(startKey, from);
    const seen = new Set<number>([startKey]);

    while (queue.length > 0) {
      const current = queue.shift() as CellRef;
      const currentKey = key(dungeon, current);
      if (currentKey === goalKey) return this.reconstruct(cameFrom, nodes, startKey, goalKey);

      for (const next of neighbours(dungeon, current)) {
        const nextKey = key(dungeon, next);
        if (seen.has(nextKey)) continue;
        seen.add(nextKey);
        nodes.set(nextKey, next);
        cameFrom.set(nextKey, currentKey);
        queue.push(next);
      }
    }

    return [];
  }

  /** Convenience: `true` when a route exists. */
  reachable(dungeon: Dungeon, from: CellRef, to: CellRef): boolean {
    return this.route(dungeon, from, to).length > 0;
  }

  private reconstruct(
    cameFrom: Map<number, number>,
    nodes: Map<number, CellRef>,
    startKey: number,
    goalKey: number,
  ): CellRef[] {
    const path: CellRef[] = [];
    let cursor: number | undefined = goalKey;
    while (cursor !== undefined) {
      const ref = nodes.get(cursor);
      if (ref) path.push(ref);
      if (cursor === startKey) break;
      cursor = cameFrom.get(cursor);
    }
    return path.reverse();
  }
}
