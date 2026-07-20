/**
 * @crypt-crawl/shared — the contract layer.
 *
 * Pure types, `as const` enums, constants, the wire protocol, and zod validation
 * schemas shared by the server and client. No behavior, no god objects: each
 * concern lives in its own module and is re-exported here.
 */
export * from "./constants.js";

// Domain
export * from "./domain/ids.js";
export * from "./domain/geometry.js";
export * from "./domain/location.js";
export * from "./domain/labels.js";
export * from "./domain/tile.js";
export * from "./domain/item.js";
export * from "./domain/portal.js";
export * from "./domain/interaction.js";
export * from "./domain/player.js";
export * from "./domain/dungeon.js";
export * from "./domain/match.js";

// Protocol
export * from "./protocol/messages.js";
export * from "./protocol/schemas.js";
