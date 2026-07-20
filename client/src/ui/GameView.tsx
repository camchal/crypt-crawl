import { useEffect } from "react";
import { isYourTurn, log, me, stairsDir } from "../state/selectors.js";
import type { GameStore } from "../state/store.js";
import type { GameActions } from "../state/useGame.js";
import { Controls } from "./Controls.js";
import { FirstPersonView } from "./FirstPersonView.js";
import { Log } from "./Log.js";
import { Sidebar } from "./Sidebar.js";

/**
 * The in-match screen. Desktop: sidebar + stage side by side. Mobile landscape:
 * the sidebar collapses into a bottom sheet and an on-screen touch pad overlays
 * the viewport — both drive the same `GameActions` as the keyboard.
 */
export function GameView({ store, actions }: { store: GameStore; actions: GameActions }) {
  const snapshot = store.snapshot!;
  const you = me(store);
  const yourTurn = isYourTurn(store);

  useKeyboard(actions, yourTurn);

  return (
    <div className="game">
      <aside className="sidebar">
        <Sidebar store={store} actions={actions} />
      </aside>
      <main className="stage">
        <div className="stage-view">
          {you && <FirstPersonView snapshot={snapshot} me={you} />}
          {/* On-screen touch pad — hidden on desktop via CSS, same actions. */}
          <div className="touch-overlay" aria-hidden={false}>
            <Controls
              actions={actions}
              yourTurn={yourTurn}
              phase={snapshot.phase}
              stairsDir={stairsDir(store)}
              variant="touch"
            />
          </div>
        </div>
        <Log log={log(snapshot)} />
      </main>
    </div>
  );
}

/** Keyboard controls: WASD/arrows to move+turn, E/Enter to end turn, R for stairs. */
function useKeyboard(actions: GameActions, yourTurn: boolean) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "e" || e.key === "Enter") {
        if (yourTurn) actions.endTurn();
        return;
      }
      if (e.key === "r" || e.key === "R") {
        if (yourTurn) actions.useStairs();
        return;
      }
      if (!yourTurn) return;
      switch (e.key) {
        case "ArrowUp":
        case "w":
          e.preventDefault();
          actions.moveForward();
          break;
        case "ArrowDown":
        case "s":
          e.preventDefault();
          actions.moveBack();
          break;
        case "ArrowLeft":
        case "a":
          e.preventDefault();
          actions.turnLeft();
          break;
        case "ArrowRight":
        case "d":
          e.preventDefault();
          actions.turnRight();
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actions, yourTurn]);
}
