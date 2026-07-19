import { MatchPhase, Role, Faction, type MatchSnapshot } from "@crypt-crawl/shared";
import { playerColor } from "../assets/colors.js";
import { activePlayer, discovered, isYourTurn, me, stairsDir } from "../state/selectors.js";
import type { GameStore } from "../state/store.js";
import type { GameActions } from "../state/useGame.js";
import { Automap } from "./Automap.js";
import { Controls } from "./Controls.js";
import { DreadBar } from "./DreadBar.js";

/**
 * The game's information panel: identity/objective, dread meter, turn status,
 * private automap, roster, and controls. Reads exclusively through selectors and
 * dispatches through actions — no direct socket or snapshot mutation.
 */
export function Sidebar({ store, actions }: { store: GameStore; actions: GameActions }) {
  const snapshot = store.snapshot!;
  const yourTurn = isYourTurn(store);
  const priv = store.priv;

  return (
    <>
      <h2>Crypt Crawl</h2>
      <DreadBar dread={snapshot.dread} phase={snapshot.phase} />
      {priv && priv.role !== Role.Unknown && (
        <div className={`objective role-${priv.role}`}>
          <strong>{priv.role === Role.Traitor ? "TRAITOR" : "SURVIVOR"}</strong>
          <p>{priv.objective}</p>
        </div>
      )}
      <TurnStatus store={store} />
      <div className="maplabel">Your map (only where you've walked)</div>
      <Automap snapshot={snapshot} visited={discovered(store)} store={store} />
      <Roster store={store} />
      <Controls
        actions={actions}
        yourTurn={yourTurn}
        phase={snapshot.phase}
        stairsDir={stairsDir(store)}
      />
      {store.error && <p className="error">{store.error}</p>}
    </>
  );
}

function TurnStatus({ store }: { store: GameStore }) {
  const snapshot = store.snapshot!;
  const you = me(store);
  if (snapshot.phase === MatchPhase.Ended) {
    return (
      <div className="turn ended">
        {snapshot.winner === Faction.Traitor
          ? "The traitor wins."
          : "The survivors escaped."}
      </div>
    );
  }
  const yourTurn = isYourTurn(store);
  const current = activePlayer(snapshot);
  return (
    <div className="turn">
      {yourTurn ? (
        <strong>Your turn — {you?.movesLeft} steps left</strong>
      ) : (
        <span>{current?.name}'s turn...</span>
      )}
    </div>
  );
}

function Roster({ store }: { store: GameStore }) {
  const snapshot = store.snapshot!;
  return (
    <ul className="playerlist small">
      {snapshot.players.map((p) => {
        const color = playerColor(p.colorIndex);
        return (
          <li key={p.id} style={{ color }}>
            <span className="token" style={{ background: color }} />
            {p.name}
            {p.id === store.playerId && " (you)"}
            {p.id === snapshot.turn.activePlayerId && snapshot.phase !== MatchPhase.Ended && " ←"}
            {snapshot.phase === MatchPhase.Ended && p.role === Role.Traitor && (
              <span className="reveal"> traitor</span>
            )}
            {!p.connected && <span className="offline"> (offline)</span>}
          </li>
        );
      })}
    </ul>
  );
}
