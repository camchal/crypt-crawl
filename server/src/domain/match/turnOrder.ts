/**
 * The {@link TurnOrder} aggregate: whose turn it is and how many moves that seat
 * gets. It is deliberately ignorant of players' identities beyond their ids and
 * of the dungeon — it just cycles a fixed order. `movesPerTurn` comes from
 * {@link TURN.MOVES_PER_TURN}.
 */
import { TURN, type PlayerId, type TurnState } from "@crypt-crawl/shared";
import { shuffle, type Rng } from "../rng.js";

export class TurnOrder {
  private orderList: PlayerId[] = [];
  private active: PlayerId | null = null;

  constructor(private readonly movesPerTurn: number = TURN.MOVES_PER_TURN) {}

  get order(): readonly PlayerId[] {
    return this.orderList;
  }

  get activePlayerId(): PlayerId | null {
    return this.active;
  }

  get moves(): number {
    return this.movesPerTurn;
  }

  isActive(id: PlayerId): boolean {
    return this.active === id;
  }

  /** Seed the round-robin order (shuffled) and open the first seat's turn. */
  begin(ids: readonly PlayerId[], rng?: Rng): void {
    this.orderList = shuffle(ids, rng);
    this.active = this.orderList[0] ?? null;
  }

  /** Advance to the next seat in cyclic order and return it (or `null`). */
  advance(): PlayerId | null {
    if (this.orderList.length === 0) {
      this.active = null;
      return null;
    }
    const i = this.active === null ? -1 : this.orderList.indexOf(this.active);
    this.active = this.orderList[(i + 1) % this.orderList.length];
    return this.active;
  }

  /** Remove a departed player from the rotation, fixing up the active seat. */
  remove(id: PlayerId): void {
    const wasActive = this.active === id;
    const i = this.orderList.indexOf(id);
    if (i < 0) return;
    this.orderList.splice(i, 1);
    if (this.orderList.length === 0) {
      this.active = null;
    } else if (wasActive) {
      this.active = this.orderList[i % this.orderList.length];
    }
  }

  clear(): void {
    this.orderList = [];
    this.active = null;
  }

  snapshot(): TurnState {
    return {
      order: [...this.orderList],
      activePlayerId: this.active,
      movesPerTurn: this.movesPerTurn,
    };
  }
}
