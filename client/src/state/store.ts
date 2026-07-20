import type { ErrorCode, MatchSnapshot, PlayerId, PrivateState } from "@crypt-crawl/shared";
import { ConnectionStatus } from "../net/gameSocket.js";

/**
 * The client's read-only view of the world. Deliberately flat and composed of
 * focused fields — the server-authoritative `MatchSnapshot`, the owner-only
 * `PrivateState`, our own `PlayerId`, connection status, and the last error.
 * There is no behavior here; updates are pure functions returning a new state.
 */
export interface GameStore {
  readonly status: ConnectionStatus;
  readonly playerId: PlayerId | null;
  readonly code: string | null;
  readonly snapshot: MatchSnapshot | null;
  readonly priv: PrivateState | null;
  readonly error: string | null;
}

export const initialStore: GameStore = {
  status: ConnectionStatus.Connecting,
  playerId: null,
  code: null,
  snapshot: null,
  priv: null,
  error: null,
};

// ---- Pure updates ----------------------------------------------------------

export const withStatus = (s: GameStore, status: ConnectionStatus): GameStore => ({
  ...s,
  status,
});

export const withJoined = (s: GameStore, playerId: PlayerId, code: string): GameStore => ({
  ...s,
  playerId,
  code,
  error: null,
});

export const withSnapshot = (s: GameStore, snapshot: MatchSnapshot): GameStore => ({
  ...s,
  snapshot,
});

export const withPrivate = (s: GameStore, priv: PrivateState): GameStore => ({
  ...s,
  priv,
});

/** We only surface the human-readable message to the UI; the code stays typed. */
export const withError = (s: GameStore, _code: ErrorCode, message: string): GameStore => ({
  ...s,
  error: message,
});

export const clearError = (s: GameStore): GameStore => ({ ...s, error: null });
