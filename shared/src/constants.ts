/**
 * Central, typed game + protocol constants. No magic numbers scattered through
 * the code — every tunable lives here behind a named, readonly value.
 */

export const DUNGEON = {
  WIDTH: 7,
  HEIGHT: 7,
  /** v1 is single-floor; the model supports N floors joined by stairs. */
  FLOORS: 1,
  /** Braid chance when carving loops into the recursive-backtracker maze. */
  BRAID_CHANCE: 0.35,
} as const;

export const TURN = {
  MOVES_PER_TURN: 4,
} as const;

export const DREAD = {
  BASE_THRESHOLD: 8,
  PER_EXTRA_FLOOR: 3,
  /** Dread needed to trigger the haunt, scaled by building height. */
  threshold(floors: number): number {
    return this.BASE_THRESHOLD + (floors - 1) * this.PER_EXTRA_FLOOR;
  },
} as const;

export const PARTY = {
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 6,
  NAME_MAX_LENGTH: 20,
  ROOM_CODE_LENGTH: 4,
} as const;

/** Security limits enforced at the transport boundary. */
export const SECURITY = {
  /** Reject any inbound frame larger than this (bytes) before parsing. */
  MAX_MESSAGE_BYTES: 4 * 1024,
  /** Token-bucket rate limit per connection. */
  RATE_LIMIT_CAPACITY: 30,
  RATE_LIMIT_REFILL_PER_SEC: 15,
  /** Signed session/CSRF token lifetime (ms). */
  SESSION_TTL_MS: 6 * 60 * 60 * 1000,
  CSRF_TTL_MS: 30 * 60 * 1000,
} as const;

export const NETWORK = {
  SERVER_PORT: 8787,
  CLIENT_PORT: 5373,
} as const;
