import type { PortalId } from "./ids.js";
import type { CellRef } from "./location.js";

/** A one- or two-way link between two cells (possibly on different floors). */
export interface Portal {
  readonly id: PortalId;
  readonly from: CellRef;
  readonly to: CellRef;
  readonly bidirectional: boolean;
}
