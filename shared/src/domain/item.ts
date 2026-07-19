import type { ItemId } from "./ids.js";

export const ItemKind = {
  Key: "key",
  Torch: "torch",
  Relic: "relic",
  Charm: "charm",
} as const;
export type ItemKind = (typeof ItemKind)[keyof typeof ItemKind];

export interface Item {
  readonly id: ItemId;
  readonly kind: ItemKind;
  readonly name: string;
}

export interface Inventory {
  readonly items: readonly ItemId[];
}
