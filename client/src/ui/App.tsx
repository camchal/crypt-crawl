import type { ReactNode } from "react";
import { MatchPhase } from "@crypt-crawl/shared";
import { ConnectionStatus } from "../net/gameSocket.js";
import { useGame } from "../state/useGame.js";
import { Entry } from "./Entry.js";
import { GameView } from "./GameView.js";
import { Lobby } from "./Lobby.js";

/**
 * Root of the client. Owns the game hook and routes between the connection,
 * entry, lobby, and in-match screens based on the store — no game logic here.
 */
export function App() {
  const { state, actions } = useGame();

  if (state.status === ConnectionStatus.Connecting && !state.snapshot) {
    return <Centered>Connecting to the crypt...</Centered>;
  }
  if (!state.code || !state.snapshot) return <Entry store={state} actions={actions} />;
  if (state.snapshot.phase === MatchPhase.Lobby) return <Lobby store={state} actions={actions} />;
  return <GameView store={state} actions={actions} />;
}

/** Centered card layout shared by the entry and lobby screens. */
export function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="centered">
      <div className="card">{children}</div>
    </div>
  );
}
