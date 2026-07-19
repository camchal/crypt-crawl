/**
 * Per-connection token-bucket rate limiter (A04/DoS guard). Each connection gets
 * its own {@link TokenBucket}; every inbound message spends one token. Tokens
 * refill continuously at {@link SECURITY.RATE_LIMIT_REFILL_PER_SEC} up to
 * {@link SECURITY.RATE_LIMIT_CAPACITY}, so short bursts are allowed but sustained
 * floods are throttled.
 */
import { SECURITY } from "@crypt-crawl/shared";

export class TokenBucket {
  private tokens: number;
  private lastRefillMs: number;

  constructor(
    private readonly capacity: number = SECURITY.RATE_LIMIT_CAPACITY,
    private readonly refillPerSec: number = SECURITY.RATE_LIMIT_REFILL_PER_SEC,
    private readonly now: () => number = Date.now,
  ) {
    this.tokens = capacity;
    this.lastRefillMs = now();
  }

  /** Attempt to spend one token. Returns `true` if allowed, `false` if throttled. */
  tryConsume(cost = 1): boolean {
    this.refill();
    if (this.tokens < cost) return false;
    this.tokens -= cost;
    return true;
  }

  private refill(): void {
    const nowMs = this.now();
    const elapsedSec = (nowMs - this.lastRefillMs) / 1000;
    if (elapsedSec <= 0) return;
    this.tokens = Math.min(this.capacity, this.tokens + elapsedSec * this.refillPerSec);
    this.lastRefillMs = nowMs;
  }
}
