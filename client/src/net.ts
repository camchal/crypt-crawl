import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, GameState, PrivateState, ServerMessage } from "@crypt-crawl/shared";

// Use a secure WebSocket when the page is served over HTTPS, plain otherwise (local dev).
const WS_PROTO = location.protocol === "https:" ? "wss:" : "ws:";
const WS_URL = `${WS_PROTO}//${location.hostname}:8787`;

export interface Game {
  connected: boolean;
  youId: string | null;
  code: string | null;
  state: GameState | null;
  priv: PrivateState | null;
  error: string | null;
  createRoom: (name: string) => void;
  joinRoom: (code: string, name: string) => void;
  startGame: () => void;
  act: (a: "forward" | "back" | "left" | "right" | "stairs") => void;
  endTurn: () => void;
}

export function useGame(): Game {
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [youId, setYouId] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [state, setState] = useState<GameState | null>(null);
  const [priv, setPriv] = useState<PrivateState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;
    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onmessage = (ev) => {
      const msg: ServerMessage = JSON.parse(ev.data);
      switch (msg.t) {
        case "joined":
          setYouId(msg.youId);
          setCode(msg.code);
          setError(null);
          break;
        case "state":
          setState(msg.state);
          break;
        case "private":
          setPriv(msg.priv);
          break;
        case "error":
          setError(msg.message);
          break;
      }
    };
    return () => ws.close();
  }, []);

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }, []);

  return {
    connected,
    youId,
    code,
    state,
    priv,
    error,
    createRoom: (name) => send({ t: "createRoom", name }),
    joinRoom: (code, name) => send({ t: "joinRoom", code, name }),
    startGame: () => send({ t: "startGame" }),
    act: (a) => send({ t: "act", a }),
    endTurn: () => send({ t: "endTurn" }),
  };
}
