/**
 * Authorization gate (A01, broken access control). A connection that has joined a
 * room carries a validated {@link SessionClaims}. Before any command reaches the
 * domain we check, in order:
 *   1. the session is valid (already verified upstream and passed in),
 *   2. the player is a member of the room they claim,
 *   3. for a game command, the player owns the current turn.
 *
 * This is what stops a client moving another player or acting out of turn —
 * server authority, enforced.
 */
import { ErrorCode, type PlayerId } from "@crypt-crawl/shared";
import { err, ok, type Result } from "../domain/result.js";
import type { SessionRegistry } from "../application/sessionRegistry.js";
import type { Match } from "../domain/match/match.js";

export interface Authorized {
  readonly playerId: PlayerId;
  readonly code: string;
}

/** Membership check: the player belongs to the room. */
export const authorizeMembership = (
  registry: SessionRegistry,
  playerId: PlayerId,
  code: string,
): Result<Authorized> => {
  if (!registry.isMember(code, playerId)) {
    return err(ErrorCode.Forbidden, "You are not a member of this room.");
  }
  return ok({ playerId, code });
};

/** Turn-ownership check for a game command: it must be this player's turn. */
export const authorizeTurn = (match: Match, playerId: PlayerId): Result<void> => {
  if (!match.hasPlayer(playerId)) {
    return err(ErrorCode.Forbidden, "You are not in this game.");
  }
  if (match.activePlayerId() !== playerId) {
    return err(ErrorCode.Forbidden, "It is not your turn.");
  }
  return ok(undefined);
};
