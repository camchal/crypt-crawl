/**
 * Central, typed game + protocol constants. No magic numbers scattered through
 * the code — every tunable lives here behind a named, readonly value.
 */

export const DUNGEON = {
  WIDTH: 13,
  HEIGHT: 13,
  /** v1 is single-floor; the model supports N floors joined by stairs. */
  FLOORS: 1,
  /** Braid chance for the legacy recursive-backtracker maze generator. */
  BRAID_CHANCE: 0.35,
  /** Rooms-and-corridors generator tuning. */
  ROOM_MIN: 2,
  ROOM_MAX: 4,
  ROOM_ATTEMPTS: 40,
  /** Chance of an extra door between already-connected regions (loops). */
  EXTRA_CONNECTOR_CHANCE: 0.08,
} as const;

export const TURN = {
  MOVES_PER_TURN: 5,
} as const;

export const DREAD = {
  /** Fraction of the building's cells that must be newly explored to trigger the haunt. */
  EXPLORE_FRACTION: 0.18,
  /** Dread needed to trigger the haunt; scales with building size so it lands
   * partway through exploration regardless of map dimensions. */
  threshold(floors: number): number {
    return Math.round(DUNGEON.WIDTH * DUNGEON.HEIGHT * floors * this.EXPLORE_FRACTION);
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
