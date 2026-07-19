import { MatchPhase } from "@crypt-crawl/shared";
import type { GameActions } from "../state/useGame.js";

interface ControlsProps {
  actions: GameActions;
  yourTurn: boolean;
  phase: MatchPhase;
  stairsDir: "up" | "down" | null;
  /** "sidebar" = desktop cluster with hint; "touch" = on-screen overlay pad. */
  variant?: "sidebar" | "touch";
}

/**
 * Movement + action controls. Buttons emit the same `GameActions` regardless of
 * whether they're clicked (desktop sidebar) or tapped (mobile touch overlay), so
 * keyboard, mouse, and touch all route through one command vocabulary.
 */
export function Controls({
  actions,
  yourTurn,
  phase,
  stairsDir,
  variant = "sidebar",
}: ControlsProps) {
  if (phase === MatchPhase.Ended) return null;
  const dis = !yourTurn;
  const touch = variant === "touch";
  const btn = `btn sm${touch ? " touch" : ""}`;

  return (
    <div className={`controls${touch ? " touch" : ""}`}>
      <div className="dpad">
        <button className={`${btn} fwd`} disabled={dis} onClick={actions.moveForward}>
          ↑
        </button>
        <button className={`${btn} tl`} disabled={dis} onClick={actions.turnLeft} title="turn left">
          ⟲
        </button>
        <button className={`${btn} bk`} disabled={dis} onClick={actions.moveBack}>
          ↓
        </button>
        <button
          className={`${btn} tr`}
          disabled={dis}
          onClick={actions.turnRight}
          title="turn right"
        >
          ⟳
        </button>
      </div>
      {stairsDir && (
        <button
          className={`btn stairs${touch ? " touch" : ""}`}
          disabled={dis}
          onClick={actions.useStairs}
        >
          {stairsDir === "up" ? "▲ Go up (R)" : "▼ Go down (R)"}
        </button>
      )}
      <button className={`btn${touch ? " touch" : ""}`} disabled={dis} onClick={actions.endTurn}>
        End turn (E)
      </button>
      {!touch && <p className="hint">↑↓ step · ⟲⟳ turn (free) · R stairs</p>}
    </div>
  );
}
