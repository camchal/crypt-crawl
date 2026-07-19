import { z } from "zod";
import { PARTY } from "../constants.js";
import { InteractionKind } from "../domain/interaction.js";
import {
  ClientMessageType,
  CommandType,
  MoveKind,
  TurnKind,
} from "./messages.js";

/** Turn an `as const` enum object into a zod-friendly non-empty tuple of values. */
const values = <T extends Record<string, string>>(e: T): [T[keyof T], ...T[keyof T][]] =>
  Object.values(e) as [T[keyof T], ...T[keyof T][]];

const name = z.string().trim().min(1).max(PARTY.NAME_MAX_LENGTH);
const code = z
  .string()
  .trim()
  .length(PARTY.ROOM_CODE_LENGTH)
  .regex(/^[A-Z0-9]+$/, "room code must be A–Z / 0–9");
const token = z.string().min(1).max(512);
const itemId = z.string().min(1).max(64);

/** Every game command, validated as a discriminated union on `type`. */
export const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal(CommandType.Move), move: z.enum([MoveKind.Forward, MoveKind.Back]) }).strict(),
  z.object({ type: z.literal(CommandType.Turn), turn: z.enum([TurnKind.Left, TurnKind.Right]) }).strict(),
  z.object({ type: z.literal(CommandType.UseStairs) }).strict(),
  z.object({ type: z.literal(CommandType.PickUpItem), itemId }).strict(),
  z.object({ type: z.literal(CommandType.UsePortal) }).strict(),
  z.object({ type: z.literal(CommandType.Interact), interaction: z.enum(values(InteractionKind)) }).strict(),
  z.object({ type: z.literal(CommandType.EndTurn) }).strict(),
]);

/**
 * The single source of truth for what a client may send. `.strict()` rejects
 * unexpected fields; every leaf is bounded (length/charset) so nothing
 * unvalidated reaches the domain layer.
 */
export const clientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal(ClientMessageType.CreateRoom), name, csrfToken: token }).strict(),
  z.object({ type: z.literal(ClientMessageType.JoinRoom), code, name, csrfToken: token }).strict(),
  z.object({ type: z.literal(ClientMessageType.StartGame) }).strict(),
  z.object({ type: z.literal(ClientMessageType.Command), command: commandSchema }).strict(),
]);

export type ValidatedClientMessage = z.infer<typeof clientMessageSchema>;

export const parseClientMessage = (raw: unknown): z.ZodSafeParseResult<ValidatedClientMessage> =>
  clientMessageSchema.safeParse(raw);
