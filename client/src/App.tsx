import { useEffect, useState } from "react";
import type { GameState, PlayerPublic } from "@crypt-crawl/shared";
import { useGame, type Game } from "./net.js";
import { COLORS } from "./colors.js";
import { FirstPerson } from "./FirstPerson.js";
import { Automap } from "./Automap.js";

export function App() {
  const g = useGame();

  if (!g.connected) return <Centered>Connecting to the crypt...</Centered>;
  if (!g.code || !g.state) return <Entry g={g} />;
  if (g.state.phase === "lobby") return <Lobby g={g} />;
  return <GameView g={g} />;
}

function Entry({ g }: { g: Game }) {
  const [name, setName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  return (
    <Centered>
      <h1>Crypt Crawl</h1>
      <p className="tagline">A haunted first-person crypt. One of you will turn.</p>
      <input
        className="field"
        placeholder="Your name"
        value={name}
        maxLength={20}
        onChange={(e) => setName(e.target.value)}
      />
      <button className="btn" disabled={!name.trim()} onClick={() => g.createRoom(name.trim())}>
        Create room
      </button>
      <div className="divider">or</div>
      <input
        className="field"
        placeholder="Room code"
        value={joinCode}
        maxLength={4}
        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
      />
      <button
        className="btn"
        disabled={!name.trim() || joinCode.length !== 4}
        onClick={() => g.joinRoom(joinCode, name.trim())}
      >
        Join room
      </button>
      {g.error && <p className="error">{g.error}</p>}
    </Centered>
  );
}

function Lobby({ g }: { g: Game }) {
  const s = g.state!;
  const isHost = s.players[0]?.id === g.youId;
  return (
    <Centered>
      <h1>Room {s.code}</h1>
      <p className="tagline">Share this code with your party.</p>
      <ul className="playerlist">
        {s.players.map((p, i) => (
          <li key={p.id} style={{ color: COLORS[i % COLORS.length] }}>
            {p.name} {p.isHost && <span className="host">(host)</span>}
            {p.id === g.youId && <span className="you"> — you</span>}
          </li>
        ))}
      </ul>
      {isHost ? (
        <button className="btn" disabled={s.players.length < 2} onClick={g.startGame}>
          {s.players.length < 2 ? "Need 2+ players" : "Begin the descent"}
        </button>
      ) : (
        <p className="tagline">Waiting for the host to start...</p>
      )}
      {g.error && <p className="error">{g.error}</p>}
    </Centered>
  );
}

function GameView({ g }: { g: Game }) {
  const s = g.state!;
  const you = s.players.find((p) => p.id === g.youId);
  const yourTurn = s.currentTurnPlayerId === g.youId && s.phase !== "ended";
  const youTile = you && s.levels[you.floor]?.tiles[you.pos.y * s.width + you.pos.x];
  const stairDir =
    youTile?.kind === "stairsUp" ? "up" : youTile?.kind === "stairsDown" ? "down" : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "e" || e.key === "Enter") {
        if (yourTurn) g.endTurn();
        return;
      }
      if (e.key === "r" || e.key === "R") {
        if (yourTurn) g.act("stairs");
        return;
      }
      if (!yourTurn) return;
      const map: Record<string, "forward" | "back" | "left" | "right"> = {
        ArrowUp: "forward", w: "forward",
        ArrowDown: "back", s: "back",
        ArrowLeft: "left", a: "left",
        ArrowRight: "right", d: "right",
      };
      const act = map[e.key];
      if (act) {
        e.preventDefault();
        g.act(act);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [yourTurn, g]);

  return (
    <div className="game">
      <aside className="sidebar">
        <h2>Crypt Crawl</h2>
        <DreadBar dread={s.dread} max={s.dreadThreshold} phase={s.phase} />
        {g.priv && g.priv.role !== "unknown" && (
          <div className={`objective role-${g.priv.role}`}>
            <strong>{g.priv.role === "traitor" ? "TRAITOR" : "SURVIVOR"}</strong>
            <p>{g.priv.objective}</p>
          </div>
        )}
        <Turn s={s} you={you} yourTurn={yourTurn} />
        <div className="maplabel">Your map (only where you've walked)</div>
        <Automap state={s} visited={g.priv?.visited ?? []} youId={g.youId} />
        <Roster s={s} youId={g.youId} />
        <Controls g={g} yourTurn={yourTurn} phase={s.phase} stairDir={stairDir} />
        {g.error && <p className="error">{g.error}</p>}
      </aside>
      <main className="stage">
        <FirstPerson state={s} youId={g.youId} />
        <Log log={s.log} />
      </main>
    </div>
  );
}

function DreadBar({ dread, max, phase }: { dread: number; max: number; phase: string }) {
  const pct = Math.min(100, (dread / max) * 100);
  return (
    <div className="dread">
      <div className="dread-label">
        {phase === "haunt" || phase === "ended" ? "THE HAUNT HAS BEGUN" : `Dread ${dread}/${max}`}
      </div>
      <div className="dread-track">
        <div className="dread-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Turn({ s, you, yourTurn }: { s: GameState; you?: PlayerPublic; yourTurn: boolean }) {
  if (s.phase === "ended") {
    return (
      <div className="turn ended">
        {s.winner === "traitor" ? "The traitor wins." : "The survivors escaped."}
      </div>
    );
  }
  const current = s.players.find((p) => p.id === s.currentTurnPlayerId);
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

function Roster({ s, youId }: { s: GameState; youId: string | null }) {
  return (
    <ul className="playerlist small">
      {s.players.map((p, i) => (
        <li key={p.id} style={{ color: COLORS[i % COLORS.length] }}>
          <span className="token" style={{ background: COLORS[i % COLORS.length] }} />
          {p.name}
          {p.id === youId && " (you)"}
          {p.id === s.currentTurnPlayerId && s.phase !== "ended" && " ←"}
          {s.phase === "ended" && p.role === "traitor" && <span className="reveal"> traitor</span>}
          {!p.connected && <span className="offline"> (offline)</span>}
        </li>
      ))}
    </ul>
  );
}

function Controls({
  g,
  yourTurn,
  phase,
  stairDir,
}: {
  g: Game;
  yourTurn: boolean;
  phase: string;
  stairDir: "up" | "down" | null;
}) {
  if (phase === "ended") return null;
  const dis = !yourTurn;
  return (
    <div className="controls">
      <div className="dpad">
        <button className="btn sm fwd" disabled={dis} onClick={() => g.act("forward")}>↑</button>
        <button className="btn sm tl" disabled={dis} onClick={() => g.act("left")} title="turn left">⟲</button>
        <button className="btn sm bk" disabled={dis} onClick={() => g.act("back")}>↓</button>
        <button className="btn sm tr" disabled={dis} onClick={() => g.act("right")} title="turn right">⟳</button>
      </div>
      {stairDir && (
        <button className="btn stairs" disabled={dis} onClick={() => g.act("stairs")}>
          {stairDir === "up" ? "▲ Go up (R)" : "▼ Go down (R)"}
        </button>
      )}
      <button className="btn" disabled={dis} onClick={g.endTurn}>End turn (E)</button>
      <p className="hint">↑↓ step · ⟲⟳ turn (free) · R stairs</p>
    </div>
  );
}

function Log({ log }: { log: string[] }) {
  return (
    <div className="log">
      {log.slice(-8).map((line, i) => (
        <div key={i} className="log-line">{line}</div>
      ))}
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="centered">
      <div className="card">{children}</div>
    </div>
  );
}
