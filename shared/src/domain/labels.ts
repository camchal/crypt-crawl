import { DUNGEON } from "../constants.js";
import type { Vec2 } from "./geometry.js";
import type { CellRef } from "./location.js";

/** Grid coordinate as a human label, e.g. (3, 2) -> "D3". */
export const coordLabel = (p: Vec2): string => `${String.fromCharCode(65 + p.x)}${p.y + 1}`;

/** Full cell label; adds the floor prefix ("F2 D3") only in multi-floor buildings. */
export const cellLabel = (ref: CellRef, floors: number = DUNGEON.FLOORS): string =>
  floors > 1 ? `F${ref.floor + 1} ${coordLabel(ref.position)}` : coordLabel(ref.position);
