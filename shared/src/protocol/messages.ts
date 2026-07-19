import type { InteractionKind } from "../domain/interaction.js";
import type { ItemId, PlayerId } from "../domain/ids.js";
import type { MatchSnapshot } from "../domain/match.js";
import type { PrivateState } from "../domain/player.js";

// ---- Game commands (the extensible action vocabulary) ----

export const CommandType = {
  Move: "move",
  Turn: "turn",
  UseStairs: "use_stairs",
  PickUpItem: "pick_up_item",
  UsePortal: "use_portal",
  Interact: "interact",
  EndTurn: "end_turn",
} as const;
export type CommandType = (typeof CommandType)[keyof typeof CommandType];

export const MoveKind = { Forward: "forward", Back: "back" } as const;
export type MoveKind = (typeof MoveKind)[keyof typeof MoveKind];

export const TurnKind = { Left: "left", Right: "right" } as const;
export type TurnKind = (typeof TurnKind)[keyof typeof TurnKind];

/** Discriminated union of every player action. Add a case here + a handler to extend. */
export type GameCommand =
  | { readonly type: typeof CommandType.Move; readonly move: MoveKind }
  | { readonly type: typeof CommandType.Turn; readonly turn: TurnKind }
  | { readonly type: typeof CommandType.UseStairs }
  | { readonly type: typeof CommandType.PickUpItem; readonly itemId: ItemId }
  | { readonly type: typeof CommandType.UsePortal }
  | { readonly type: typeof CommandType.Interact; readonly interaction: InteractionKind }
  | { readonly type: typeof CommandType.EndTurn };

// ---- Client -> Server ----

export const ClientMessageType = {
  CreateRoom: "create_room",
  JoinRoom: "join_room",
  StartGame: "start_game",
  Command: "command",
} as const;
export type ClientMessageType = (typeof ClientMessageType)[keyof typeof ClientMessageType];

export type ClientMessage =
  | { readonly type: typeof ClientMessageType.CreateRoom; readonly name: string; readonly csrfToken: string }
  | { readonly type: typeof ClientMessageType.JoinRoom; readonly code: string; readonly name: string; readonly csrfToken: string }
  | { readonly type: typeof ClientMessageType.StartGame }
  | { readonly type: typeof ClientMessageType.Command; readonly command: GameCommand };

// ---- Server -> Client ----

export const ServerMessageType = {
  Joined: "joined",
  Snapshot: "snapshot",
  Private: "private",
  Error: "error",
} as const;
export type ServerMessageType = (typeof ServerMessageType)[keyof typeof ServerMessageType];

export const ErrorCode = {
  BadRequest: "bad_request",
  Unauthorized: "unauthorized",
  Forbidden: "forbidden",
  NotFound: "not_found",
  RateLimited: "rate_limited",
  RoomFull: "room_full",
  Conflict: "conflict",
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export type ServerMessage =
  | { readonly type: typeof ServerMessageType.Joined; readonly playerId: PlayerId; readonly code: string; readonly sessionToken: string }
  | { readonly type: typeof ServerMessageType.Snapshot; readonly snapshot: MatchSnapshot }
  | { readonly type: typeof ServerMessageType.Private; readonly private: PrivateState }
  | { readonly type: typeof ServerMessageType.Error; readonly code: ErrorCode; readonly message: string };
