import type { CellRef } from "./location.js";

/** Kinds of contextual interaction a player can perform on their cell. */
export const InteractionKind = {
  Search: "search",
  OpenDoor: "open_door",
  ActivateAltar: "activate_altar",
  ReadInscription: "read_inscription",
} as const;
export type InteractionKind = (typeof InteractionKind)[keyof typeof InteractionKind];

/** Something the current cell offers to interact with. */
export interface Interactable {
  readonly kind: InteractionKind;
  readonly at: CellRef;
  readonly label: string;
}
