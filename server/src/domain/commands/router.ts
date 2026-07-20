/**
 * The extensible action vocabulary. Every {@link GameCommand} maps to a handler in
 * a `Record<CommandType, Handler>` registry; `handle` dispatches on the command's
 * discriminant. Adding an action is: add a `CommandType` member (shared), a schema
 * case (shared), and a handler here — no existing handler changes.
 *
 * Handlers are pure w.r.t. their own module: they read the rules and drive the
 * {@link CommandContext}, returning a coded {@link Result} rather than throwing.
 */
import {
  CommandType,
  InteractionKind,
  MoveKind,
  TileKind,
  ErrorCode,
  type GameCommand,
} from "@crypt-crawl/shared";
import { err, ok, type Result } from "../result.js";
import { applyTurn, stepMove, useStairs } from "../rules/movement.js";
import { tileAt, cellRefEquals } from "../dungeon/access.js";
import type { CommandContext } from "./context.js";

export type CommandHandler = (ctx: CommandContext, command: GameCommand) => Result<void>;

/** Guard: the actor has at least one move to spend. */
const requireMove = (ctx: CommandContext): Result<void> =>
  ctx.movesLeft() > 0 ? ok(undefined) : err(ErrorCode.Conflict, "No moves left this turn.");

const handleMove: CommandHandler = (ctx, command) => {
  if (command.type !== CommandType.Move) return err(ErrorCode.BadRequest, "Wrong handler.");
  const budget = requireMove(ctx);
  if (!budget.ok) return budget;

  const result = stepMove(ctx.dungeon, ctx.currentCell(), ctx.actor.facing, command.move as MoveKind);
  if (!result.ok) return result;

  ctx.spendMove();
  ctx.enterCell(result.value);
  return ok(undefined);
};

const handleTurn: CommandHandler = (ctx, command) => {
  if (command.type !== CommandType.Turn) return err(ErrorCode.BadRequest, "Wrong handler.");
  ctx.setFacing(applyTurn(ctx.actor.facing, command.turn));
  return ok(undefined);
};

const handleUseStairs: CommandHandler = (ctx, command) => {
  if (command.type !== CommandType.UseStairs) return err(ErrorCode.BadRequest, "Wrong handler.");
  const budget = requireMove(ctx);
  if (!budget.ok) return budget;

  const result = useStairs(ctx.dungeon, ctx.currentCell());
  if (!result.ok) return result;

  ctx.spendMove();
  ctx.log(`${ctx.actor.name} takes the stairs to floor ${result.value.floor + 1}.`);
  ctx.enterCell(result.value);
  return ok(undefined);
};

const handlePickUpItem: CommandHandler = (ctx, command) => {
  if (command.type !== CommandType.PickUpItem) return err(ErrorCode.BadRequest, "Wrong handler.");
  const tile = tileAt(ctx.dungeon, ctx.currentCell());
  if (!tile || !tile.itemIds.includes(command.itemId)) {
    return err(ErrorCode.NotFound, "There is nothing like that to pick up here.");
  }
  if (!ctx.pickUpItem(command.itemId)) {
    return err(ErrorCode.Conflict, "You could not pick that up.");
  }
  ctx.log(`${ctx.actor.name} pockets something from the floor.`);
  return ok(undefined);
};

const handleUsePortal: CommandHandler = (ctx, command) => {
  if (command.type !== CommandType.UsePortal) return err(ErrorCode.BadRequest, "Wrong handler.");
  const budget = requireMove(ctx);
  if (!budget.ok) return budget;

  const here = ctx.currentCell();
  const tile = tileAt(ctx.dungeon, here);
  if (!tile || tile.kind !== TileKind.Portal || tile.portalId === undefined) {
    return err(ErrorCode.Conflict, "There is no portal here.");
  }

  const portal = ctx.dungeon.portals.find((p) => p.id === tile.portalId);
  if (!portal) return err(ErrorCode.NotFound, "The portal leads nowhere.");

  // Determine the destination mouth relative to where we stand.
  let destination: typeof portal.to | null = null;
  if (cellRefEquals(portal.from, here)) {
    destination = portal.to;
  } else if (portal.bidirectional && cellRefEquals(portal.to, here)) {
    destination = portal.from;
  }

  if (!destination || !tileAt(ctx.dungeon, destination)) {
    return err(ErrorCode.Conflict, "The portal will not take you.");
  }

  ctx.spendMove();
  ctx.log(`${ctx.actor.name} steps through a shimmering portal.`);
  ctx.enterCell(destination);
  return ok(undefined);
};

/**
 * Contextual interaction, dispatched by {@link InteractionKind}. Each sub-kind is
 * a small, independently extensible branch; unknown kinds are rejected rather than
 * silently ignored.
 */
const handleInteract: CommandHandler = (ctx, command) => {
  if (command.type !== CommandType.Interact) return err(ErrorCode.BadRequest, "Wrong handler.");
  const tile = tileAt(ctx.dungeon, ctx.currentCell());
  if (!tile) return err(ErrorCode.Conflict, "You are nowhere.");

  switch (command.interaction) {
    case InteractionKind.Search: {
      if (tile.itemIds.length === 0) {
        ctx.log(`${ctx.actor.name} searches, but finds nothing.`);
      } else {
        ctx.log(`${ctx.actor.name} searches and spots something on the floor.`);
      }
      return ok(undefined);
    }
    case InteractionKind.OpenDoor: {
      ctx.log(`${ctx.actor.name} tries a door.`);
      return ok(undefined);
    }
    case InteractionKind.ActivateAltar: {
      if (tile.kind !== TileKind.Altar) {
        return err(ErrorCode.Conflict, "There is no altar to activate here.");
      }
      ctx.log(`${ctx.actor.name} lays hands on the altar.`);
      // Standing on the altar is already the traitor win condition; re-run arrival
      // consequences so the win check fires on an explicit activation too.
      ctx.enterCell(ctx.currentCell());
      return ok(undefined);
    }
    case InteractionKind.ReadInscription: {
      ctx.log(`${ctx.actor.name} reads an inscription on the wall.`);
      return ok(undefined);
    }
    default: {
      // Exhaustiveness: a new InteractionKind must add a branch above.
      const exhaustive: never = command.interaction;
      void exhaustive;
      return err(ErrorCode.BadRequest, "Unknown interaction.");
    }
  }
};

const handleEndTurn: CommandHandler = (ctx, command) => {
  if (command.type !== CommandType.EndTurn) return err(ErrorCode.BadRequest, "Wrong handler.");
  ctx.endTurn();
  return ok(undefined);
};

export class CommandRouter {
  private readonly registry: Record<CommandType, CommandHandler> = {
    [CommandType.Move]: handleMove,
    [CommandType.Turn]: handleTurn,
    [CommandType.UseStairs]: handleUseStairs,
    [CommandType.PickUpItem]: handlePickUpItem,
    [CommandType.UsePortal]: handleUsePortal,
    [CommandType.Interact]: handleInteract,
    [CommandType.EndTurn]: handleEndTurn,
  };

  handle(ctx: CommandContext, command: GameCommand): Result<void> {
    const handler = this.registry[command.type];
    if (!handler) return err(ErrorCode.BadRequest, "Unknown command.");
    return handler(ctx, command);
  }
}
