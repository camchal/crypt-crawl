/**
 * The application service that orchestrates room lifecycle and command
 * application on behalf of the transport. It owns no transport concerns (no
 * sockets, no serialization) and no domain rules — it wires the domain
 * {@link Match} to the {@link MatchStore}, {@link SessionRegistry} and the signed
 * {@link SessionAuthority}, and drives {@link AiController} turns after a human ends
 * their turn.
 *
 * Every method returns a coded {@link Result} so the gateway can translate failures
 * into `ErrorCode` server messages without ever seeing an exception or stack.
 */
import {
  ControlKind,
  ErrorCode,
  PlayerId,
  type GameCommand,
  type MatchSnapshot,
  type PrivateState,
} from "@crypt-crawl/shared";
import { randomUUID } from "node:crypto";
import { Match } from "../domain/match/match.js";
import { MatchId } from "@crypt-crawl/shared";
import { AiController } from "../domain/ai/aiController.js";
import { err, ok, type Result } from "../domain/result.js";
import type { MatchStore } from "./matchStore.js";
import type { SessionRegistry } from "./sessionRegistry.js";
import type { SessionAuthority } from "../security/session.js";

const MAX_NAME = 20;

const sanitizeName = (name: string): string => name.trim().slice(0, MAX_NAME) || "Adventurer";

export interface JoinResult {
  readonly playerId: PlayerId;
  readonly code: string;
  readonly sessionToken: string;
}

export class MatchService {
  private readonly ai: AiController;

  constructor(
    private readonly store: MatchStore,
    private readonly sessions: SessionRegistry,
    private readonly sessionAuthority: SessionAuthority,
    ai: AiController = new AiController(),
  ) {
    this.ai = ai;
  }

  // ---- Room lifecycle ----

  createRoom(name: string): Result<JoinResult> {
    const code = this.store.freshCode();
    const match = new Match(MatchId(randomUUID()), code);
    this.store.set(code, match);
    return this.seat(match, code, name);
  }

  joinRoom(code: string, name: string): Result<JoinResult> {
    const match = this.store.get(code);
    if (!match) return err(ErrorCode.NotFound, "No such room.");
    return this.seat(match, code, name);
  }

  startGame(code: string, playerId: PlayerId): Result<void> {
    const match = this.store.get(code);
    if (!match) return err(ErrorCode.NotFound, "No such room.");
    if (!match.isHost(playerId)) return err(ErrorCode.Forbidden, "Only the host can start.");
    const started = match.start();
    if (!started.ok) return started;
    // The opening seat may be AI-controlled.
    this.driveAiTurns(match);
    return ok(undefined);
  }

  applyCommand(code: string, playerId: PlayerId, command: GameCommand): Result<void> {
    const match = this.store.get(code);
    if (!match) return err(ErrorCode.NotFound, "No such room.");
    const applied = match.apply(playerId, command);
    if (!applied.ok) return applied;
    // After a human hands off (EndTurn), let any AI seats that now hold the turn play.
    this.driveAiTurns(match);
    return ok(undefined);
  }

  // ---- Disconnect handling ----

  disconnect(playerId: PlayerId): string | null {
    const session = this.sessions.get(playerId);
    if (!session) return null;
    const match = this.store.get(session.code);
    match?.setConnected(playerId, false);
    return session.code;
  }

  // ---- Views ----

  snapshotFor(code: string): MatchSnapshot | null {
    return this.store.get(code)?.snapshot() ?? null;
  }

  privateFor(code: string, playerId: PlayerId): PrivateState | null {
    const match = this.store.get(code);
    if (!match || !match.hasPlayer(playerId)) return null;
    return match.privateFor(playerId);
  }

  membersOf(code: string): readonly PlayerId[] {
    return this.sessions.members(code);
  }

  // ---- Internals ----

  private seat(match: Match, code: string, name: string): Result<JoinResult> {
    const playerId = PlayerId(randomUUID());
    const added = match.addPlayer(playerId, sanitizeName(name), ControlKind.Human);
    if (!added.ok) return added;
    this.sessions.register(playerId, code);
    const sessionToken = this.sessionAuthority.issue(playerId, code);
    return ok({ playerId, code, sessionToken });
  }

  /**
   * Play out consecutive AI-controlled turns until a human seat is active or the
   * match ends. Bounded by seat count so a table of all-AI seats cannot loop
   * forever — after one full lap it stops even if no human is present.
   */
  private driveAiTurns(match: Match): void {
    const seatCount = match.players.length;
    let laps = 0;
    while (laps++ <= seatCount) {
      const active = match.activePlayerId();
      if (!active) return;
      if (match.controlOf(active) !== ControlKind.Ai) return;
      this.ai.takeTurn(match, active);
      // If takeTurn failed to advance (shouldn't happen), bail to avoid a spin.
      if (match.activePlayerId() === active) return;
    }
  }
}
