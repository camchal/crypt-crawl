import { PARTY } from "@crypt-crawl/shared";
import { playerColor } from "../assets/colors.js";
import { isHost } from "../state/selectors.js";
import type { GameStore } from "../state/store.js";
import type { GameActions } from "../state/useGame.js";
import { Centered } from "./App.js";

/** Pre-game room: share the code, wait for the party, host starts the descent. */
export function Lobby({ store, actions }: { store: GameStore; actions: GameActions }) {
  const snapshot = store.snapshot!;
  const host = isHost(store);
  const enough = snapshot.players.length >= PARTY.MIN_PLAYERS;
  return (
    <Centered>
      <h1>Room {snapshot.code}</h1>
      <p className="tagline">Share this code with your party.</p>
      <ul className="playerlist">
        {snapshot.players.map((p) => (
          <li key={p.id} style={{ color: playerColor(p.colorIndex) }}>
            {p.name} {p.isHost && <span className="host">(host)</span>}
            {p.id === store.playerId && <span className="you"> — you</span>}
          </li>
        ))}
      </ul>
      {host ? (
        <button className="btn" disabled={!enough} onClick={actions.startGame}>
          {enough ? "Begin the descent" : `Need ${PARTY.MIN_PLAYERS}+ players`}
        </button>
      ) : (
        <p className="tagline">Waiting for the host to start...</p>
      )}
      {store.error && <p className="error">{store.error}</p>}
    </Centered>
  );
}
