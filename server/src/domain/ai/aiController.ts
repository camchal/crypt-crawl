/**
 * Server-side driver for {@link ControlKind.Ai} seats. An AI seat plays by emitting
 * the *same* {@link GameCommand}s a human would, routed through {@link Match.apply}
 * — no privileged mutation path — so the rules, dread, haunt and win checks all
 * apply identically. It plans with the {@link Pathfinder} toward the seat's current
 * objective and spends its move budget one step at a time, then ends the turn.
 */
import {
  CommandType,
  DIRECTION_ORDER,
  MatchPhase,
  MoveKind,
  Role,
  TileKind,
  TurnKind,
  addDelta,
  directionIndex,
  type CellRef,
  type Direction,
  type Dungeon,
  type GameCommand,
  type PlayerId,
  type PlayerPublic,
} from "@crypt-crawl/shared";
import type { Match } from "../match/match.js";
import { Pathfinder } from "../dungeon/pathfinder.js";
import { cellRefEquals, findCell, tileAt } from "../dungeon/access.js";

/** Upper bound on commands per AI turn — a safety valve against any planning loop. */
const MAX_ACTIONS_PER_TURN = 64;

export class AiController {
  constructor(private readonly pathfinder: Pathfinder = new Pathfinder()) {}

  /**
   * Play out `playerId`'s whole turn. Assumes it is genuinely this seat's turn and
   * that it is AI-controlled; the caller (MatchService) checks that first.
   */
  takeTurn(match: Match, playerId: PlayerId): void {
    let guard = 0;
    while (guard++ < MAX_ACTIONS_PER_TURN) {
      const player = match.playerAt(playerId);
      if (!player || match.activePlayerId() !== playerId) return;
      if (match.phase !== MatchPhase.Explore && match.phase !== MatchPhase.Haunt) return;
      if (player.movesLeft <= 0) break;

      const command = this.nextCommand(match, player);
      if (!command) break;

      const result = match.apply(playerId, command);
      // If the domain rejected the plan (e.g. blocked), stop advancing to avoid a
      // spin; end the turn cleanly below.
      if (!result.ok) break;
    }

    if (match.activePlayerId() === playerId && match.phase !== MatchPhase.Ended) {
      match.apply(playerId, { type: CommandType.EndTurn });
    }
  }

  /** Choose the next single command that advances the seat toward its objective. */
  private nextCommand(match: Match, player: PlayerPublic): GameCommand | null {
    const dungeon = match.board;
    const from: CellRef = { floor: player.floor, position: player.position };
    const target = this.objective(match, player);
    if (!target) return null;

    const route = this.pathfinder.route(dungeon, from, target);
    // route[0] is the current cell; the first real step is route[1].
    if (route.length < 2) return null;
    const step = route[1];

    return this.stepToCommand(dungeon, player, from, step);
  }

  /** Turn one route step into a concrete command (turn-to-face, move, stairs, portal). */
  private stepToCommand(
    dungeon: Dungeon,
    player: PlayerPublic,
    from: CellRef,
    step: CellRef,
  ): GameCommand | null {
    // Floor change at the same position => stairs.
    if (step.floor !== from.floor && cellRefEquals({ ...step, floor: from.floor }, { ...from })) {
      return { type: CommandType.UseStairs };
    }
    if (step.floor !== from.floor) {
      // A floor change that is not aligned must be a portal jump.
      return { type: CommandType.UsePortal };
    }

    const needed = this.directionBetween(from.position, step.position);
    if (needed === null) {
      // Not an orthogonal neighbour on this floor: only reachable via a portal.
      return { type: CommandType.UsePortal };
    }

    if (player.facing !== needed) {
      return { type: CommandType.Turn, turn: this.turnToward(player.facing, needed) };
    }
    return { type: CommandType.Move, move: MoveKind.Forward };
  }

  /** The cardinal direction from `a` to an orthogonally-adjacent `b`, or null. */
  private directionBetween(
    a: { x: number; y: number },
    b: { x: number; y: number },
  ): Direction | null {
    for (const d of DIRECTION_ORDER) {
      const n = addDelta(a, d);
      if (n.x === b.x && n.y === b.y) return d;
    }
    return null;
  }

  /** Shortest turn (left/right) to rotate from `facing` toward `target`. */
  private turnToward(facing: Direction, target: Direction): TurnKind {
    const diff = (directionIndex(target) - directionIndex(facing) + 4) % 4;
    return diff === 3 ? TurnKind.Left : TurnKind.Right;
  }

  /**
   * The cell this seat is trying to reach:
   *  - haunt traitor  -> the altar,
   *  - haunt survivor -> the exit,
   *  - exploring      -> the nearest unrevealed cell (progresses toward the haunt).
   */
  private objective(match: Match, player: PlayerPublic): CellRef | null {
    const dungeon = match.board;

    if (match.phase === MatchPhase.Haunt) {
      const role = match.secretRoleOf(player.id);
      const goalKind = role === Role.Traitor ? TileKind.Altar : TileKind.Exit;
      const goal = findCell(dungeon, (t) => t.kind === goalKind);
      if (goal) return goal;
    }

    return this.nearestUnrevealed(dungeon, { floor: player.floor, position: player.position });
  }

  /** BFS-nearest unrevealed, reachable cell — the exploration frontier. */
  private nearestUnrevealed(dungeon: Dungeon, from: CellRef): CellRef | null {
    let best: CellRef | null = null;
    let bestLen = Infinity;
    for (let floor = 0; floor < dungeon.floors; floor++) {
      for (const tile of dungeon.levels[floor].tiles) {
        if (tile.revealed) continue;
        const candidate: CellRef = { floor, position: tile.position };
        const route = this.pathfinder.route(dungeon, from, candidate);
        if (route.length >= 2 && route.length < bestLen) {
          bestLen = route.length;
          best = candidate;
        }
      }
    }
    // If everything reachable is revealed, fall back to any non-current reachable
    // tile so the Ai keeps moving rather than stalling.
    if (best) return best;
    for (let floor = 0; floor < dungeon.floors; floor++) {
      for (const tile of dungeon.levels[floor].tiles) {
        const candidate: CellRef = { floor, position: tile.position };
        if (cellRefEquals(candidate, from)) continue;
        if (tileAt(dungeon, candidate) && this.pathfinder.route(dungeon, from, candidate).length >= 2) {
          return candidate;
        }
      }
    }
    return null;
  }
}
