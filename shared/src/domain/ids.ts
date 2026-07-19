/**
 * Branded primitive ids. Prevents accidentally passing a raw string where a
 * specific id is expected (e.g. an ItemId where a PlayerId is required) without
 * any runtime cost — the brand exists only in the type system.
 */
declare const __brand: unique symbol;
export type Brand<T, B extends string> = T & { readonly [__brand]: B };

export type PlayerId = Brand<string, "PlayerId">;
export type MatchId = Brand<string, "MatchId">;
export type ItemId = Brand<string, "ItemId">;
export type PortalId = Brand<string, "PortalId">;

export const PlayerId = (value: string): PlayerId => value as PlayerId;
export const MatchId = (value: string): MatchId => value as MatchId;
export const ItemId = (value: string): ItemId => value as ItemId;
export const PortalId = (value: string): PortalId => value as PortalId;
