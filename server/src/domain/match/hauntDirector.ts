/**
 * The {@link HauntDirector} orchestrates the mid-game twist. While dread climbs it
 * does nothing; once dread has reached its threshold, {@link maybeTrigger} fires
 * the haunt exactly once: it picks a random player to become the traitor and
 * assigns everyone their secret {@link Role} and objective. {@link reveal} exposes
 * every player's true role at the end of the match.
 *
 * It mutates roles through the {@link Party} aggregate so secret state stays in one
 * place; it never leaks the traitor's identity into any public view.
 */
import { Role, type HauntView, type PlayerId } from "@crypt-crawl/shared";
import type { Party } from "./party.js";
import { pick, type Rng } from "../rng.js";

const TRAITOR_OBJECTIVE =
  "You have turned. Climb to the altar and complete the ritual. Tell no one.";
const SURVIVOR_OBJECTIVE = "One of you has turned. Reach the exit and escape the building.";

export interface HauntResult {
  readonly traitorId: PlayerId;
}

export class HauntDirector {
  private triggered = false;

  get isTriggered(): boolean {
    return this.triggered;
  }

  /**
   * Trigger the haunt if the dread threshold is met and it has not already fired.
   * Assigns roles/objectives via `party`. Returns the result on the transition,
   * or `null` if nothing happened this call.
   */
  maybeTrigger(party: Party, dreadAtThreshold: boolean, rng?: Rng): HauntResult | null {
    if (this.triggered || !dreadAtThreshold) return null;
    if (party.size === 0) return null;

    this.triggered = true;
    const traitor = pick(party.players, rng);
    for (const player of party.players) {
      if (player.id === traitor.id) {
        party.setRole(player.id, Role.Traitor, TRAITOR_OBJECTIVE);
      } else {
        party.setRole(player.id, Role.Survivor, SURVIVOR_OBJECTIVE);
      }
    }
    return { traitorId: traitor.id };
  }

  /** Copy every player's secret role onto their public record. */
  reveal(party: Party): void {
    party.revealAllRoles();
  }

  snapshot(): HauntView {
    return { triggered: this.triggered };
  }
}
