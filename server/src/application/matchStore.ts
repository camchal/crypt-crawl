/**
 * Storage seam for live matches, keyed by their short room code. Kept behind an
 * interface so the in-memory implementation (v2 has no persistence) can later be
 * swapped for a durable one without touching the service layer.
 */
import { PARTY } from "@crypt-crawl/shared";
import type { Match } from "../domain/match/match.js";

export interface MatchStore {
  get(code: string): Match | undefined;
  has(code: string): boolean;
  set(code: string, match: Match): void;
  delete(code: string): void;
  /** Generate a room code not currently in use. */
  freshCode(): string;
}

// Excludes visually ambiguous characters (0/O, 1/I) from room codes.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export class InMemoryMatchStore implements MatchStore {
  private readonly matches = new Map<string, Match>();

  constructor(private readonly rng: () => number = Math.random) {}

  get(code: string): Match | undefined {
    return this.matches.get(code);
  }

  has(code: string): boolean {
    return this.matches.has(code);
  }

  set(code: string, match: Match): void {
    this.matches.set(code, match);
  }

  delete(code: string): void {
    this.matches.delete(code);
  }

  freshCode(): string {
    let code = "";
    do {
      code = this.randomCode();
    } while (this.matches.has(code));
    return code;
  }

  private randomCode(): string {
    let out = "";
    for (let i = 0; i < PARTY.ROOM_CODE_LENGTH; i++) {
      out += CODE_ALPHABET[Math.floor(this.rng() * CODE_ALPHABET.length)];
    }
    return out;
  }
}
