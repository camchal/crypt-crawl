/**
 * The surface a {@link CommandRouter} handler is given. `Match` implements it so
 * handlers can read/mutate authoritative state through a narrow, intention-
 * revealing seam instead of reaching into the aggregate directly.
 *
 * Handlers stay small: they validate the command against the rules, then call the
 * context to spend a move, relocate the player, pick up an item, etc. Cross-
 * cutting consequences of *arriving* somewhere (reveal, dread, discovery, haunt,
 * win) are centralised in {@link CommandContext.enterCell} so every movement path
 * behaves identically.
 */
import type {
  CellRef,
  Direction,
  Dungeon,
  ItemId,
  PlayerId,
  PlayerPublic,
} from "@crypt-crawl/shared";

export interface CommandContext {
  readonly dungeon: Dungeon;

  /** The player whose turn it is / who issued the command. */
  readonly actor: PlayerPublic;

  /** The actor's current whole-building location. */
  currentCell(): CellRef;

  /** Remaining moves this turn for the actor. */
  movesLeft(): number;

  /** Spend one move. Precondition: `movesLeft() > 0`. */
  spendMove(): void;

  /** Update the actor's facing (free, no move spent). */
  setFacing(facing: Direction): void;

  /**
   * Relocate the actor to `to` and run all arrival consequences: mark visited,
   * reveal, raise dread, announce discovered objectives, trigger the haunt at
   * threshold, and check win conditions.
   */
  enterCell(to: CellRef): void;

  /** Move the actor's item from the tile into their inventory. */
  pickUpItem(itemId: ItemId): boolean;

  /** End the actor's turn and pass to the next seat. */
  endTurn(): void;

  /** Append a narrative line to the public log. */
  log(line: string): void;

  ownerId(): PlayerId;
}
