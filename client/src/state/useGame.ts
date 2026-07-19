import { useEffect, useMemo, useRef, useState } from "react";
import { CommandType, MoveKind, TurnKind, type InteractionKind } from "@crypt-crawl/shared";
import { GameSocket } from "../net/gameSocket.js";
import {
  clearError,
  initialStore,
  withError,
  withJoined,
  withPrivate,
  withSnapshot,
  withStatus,
  type GameStore,
} from "./store.js";

/** Action creators the UI dispatches; each emits a GameCommand via the socket. */
export interface GameActions {
  createRoom: (name: string) => void;
  joinRoom: (code: string, name: string) => void;
  startGame: () => void;
  moveForward: () => void;
  moveBack: () => void;
  turnLeft: () => void;
  turnRight: () => void;
  useStairs: () => void;
  interact: (kind: InteractionKind) => void;
  endTurn: () => void;
}

export interface UseGame {
  state: GameStore;
  actions: GameActions;
}

/**
 * Owns the `GameSocket` for the app's lifetime, reduces its typed events into the
 * store, and exposes action creators. Components read `state` via selectors and
 * dispatch through `actions`; neither touches the socket directly.
 */
export function useGame(): UseGame {
  const [state, setState] = useState<GameStore>(initialStore);
  const socketRef = useRef<GameSocket | null>(null);

  useEffect(() => {
    const socket = new GameSocket({
      onStatus: (status) => setState((s) => withStatus(s, status)),
      onJoined: (playerId, code) => setState((s) => withJoined(s, playerId, code)),
      onSnapshot: (snapshot) => setState((s) => withSnapshot(s, snapshot)),
      onPrivate: (priv) => setState((s) => withPrivate(s, priv)),
      onError: (code, message) => setState((s) => withError(s, code, message)),
    });
    socketRef.current = socket;
    // Connect up front so the entry screen is reachable; create/join reuse it.
    void socket.connect().catch(() => {});
    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, []);

  const actions = useMemo<GameActions>(() => {
    const s = () => socketRef.current;
    return {
      createRoom: (name) => {
        setState((st) => clearError(st));
        void s()?.createRoom(name);
      },
      joinRoom: (code, name) => {
        setState((st) => clearError(st));
        void s()?.joinRoom(code, name);
      },
      startGame: () => s()?.startGame(),
      moveForward: () => s()?.command({ type: CommandType.Move, move: MoveKind.Forward }),
      moveBack: () => s()?.command({ type: CommandType.Move, move: MoveKind.Back }),
      turnLeft: () => s()?.command({ type: CommandType.Turn, turn: TurnKind.Left }),
      turnRight: () => s()?.command({ type: CommandType.Turn, turn: TurnKind.Right }),
      useStairs: () => s()?.command({ type: CommandType.UseStairs }),
      interact: (kind) => s()?.command({ type: CommandType.Interact, interaction: kind }),
      endTurn: () => s()?.endTurn(),
    };
  }, []);

  return useMemo(() => ({ state, actions }), [state, actions]);
}
