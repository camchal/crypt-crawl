import {
  ClientMessageType,
  CommandType,
  NETWORK,
  ServerMessageType,
  type ClientMessage,
  type ErrorCode,
  type GameCommand,
  type MatchSnapshot,
  type PlayerId,
  type PrivateState,
  type ServerMessage,
} from "@crypt-crawl/shared";

/** Connection lifecycle, surfaced to the store/UI. */
export const ConnectionStatus = {
  Connecting: "connecting",
  Open: "open",
  Closed: "closed",
} as const;
export type ConnectionStatus = (typeof ConnectionStatus)[keyof typeof ConnectionStatus];

/** Typed events the socket emits upward; the store subscribes to these. */
export interface GameSocketHandlers {
  onStatus?: (status: ConnectionStatus) => void;
  onJoined?: (playerId: PlayerId, code: string) => void;
  onSnapshot?: (snapshot: MatchSnapshot) => void;
  onPrivate?: (priv: PrivateState) => void;
  onError?: (code: ErrorCode, message: string) => void;
}

/** Shape of the same-origin `GET /csrf` response. */
interface CsrfResponse {
  csrfToken: string;
}

/**
 * The client transport. Owns CSRF acquisition, the (auto-selected `ws`/`wss`)
 * socket, the create/join handshake, and token-based reconnect. It never mutates
 * game state — it validates inbound frames and forwards typed events; the store
 * reduces them.
 *
 * CSWSH defense (see docs/security.md): before opening the socket we fetch a
 * short-lived CSRF token from the same-origin `GET /csrf` and include it in
 * CreateRoom/JoinRoom. A cross-site page can open the socket but cannot read the
 * token, so it cannot complete the handshake.
 */
export class GameSocket {
  private ws: WebSocket | null = null;
  private handlers: GameSocketHandlers = {};

  private csrfToken: string | null = null;
  private sessionToken: string | null = null;
  /** Remembered so a dropped connection can silently re-join the same room. */
  private lastJoin: { code: string; name: string } | null = null;
  private closedByUs = false;
  /** In-flight connect, so concurrent callers share one socket. */
  private connecting: Promise<void> | null = null;

  constructor(handlers: GameSocketHandlers = {}) {
    this.handlers = handlers;
  }

  /** Same-origin-scheme flag: secure transport when the page is served over HTTPS. */
  private get secure(): boolean {
    return location.protocol === "https:";
  }

  private httpOrigin(): string {
    const scheme = this.secure ? "https:" : "http:";
    return `${scheme}//${location.hostname}:${NETWORK.SERVER_PORT}`;
  }

  private wsUrl(): string {
    const scheme = this.secure ? "wss:" : "ws:";
    const base = `${scheme}//${location.hostname}:${NETWORK.SERVER_PORT}`;
    // Reconnect authenticates by the signed session token (not a guessable id).
    return this.sessionToken ? `${base}/?session=${encodeURIComponent(this.sessionToken)}` : base;
  }

  /** Fetch (and cache) the same-origin CSRF handshake token. */
  private async fetchCsrf(): Promise<string> {
    if (this.csrfToken) return this.csrfToken;
    const res = await fetch(`${this.httpOrigin()}/csrf`, {
      credentials: "same-origin",
    });
    if (!res.ok) throw new Error(`csrf request failed: ${res.status}`);
    const body = (await res.json()) as CsrfResponse;
    if (!body || typeof body.csrfToken !== "string" || body.csrfToken.length === 0) {
      throw new Error("csrf response malformed");
    }
    this.csrfToken = body.csrfToken;
    return this.csrfToken;
  }

  /**
   * Open the transport (idempotent). Resolves once the socket is open. Safe to
   * call eagerly on mount and again from create/join — an already-open or
   * in-flight socket is reused rather than reopened.
   */
  connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    if (this.connecting) return this.connecting;

    const promise = new Promise<void>((resolve, reject) => {
      this.closedByUs = false;
      this.handlers.onStatus?.(ConnectionStatus.Connecting);
      let ws: WebSocket;
      try {
        ws = new WebSocket(this.wsUrl());
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      this.ws = ws;
      ws.onopen = () => {
        this.handlers.onStatus?.(ConnectionStatus.Open);
        resolve();
      };
      ws.onmessage = (ev) => this.handleFrame(ev.data);
      ws.onerror = () => reject(new Error("socket error"));
      ws.onclose = () => {
        this.handlers.onStatus?.(ConnectionStatus.Closed);
        if (this.closedByUs) return;
        // Unexpected drop: reconnect and re-join with the stored session/code.
        this.reconnect();
      };
    });
    this.connecting = promise;
    promise.catch(() => {}).finally(() => {
      if (this.connecting === promise) this.connecting = null;
    });
    return promise;
  }

  private reconnect(): void {
    const join = this.lastJoin;
    if (!join) return;
    void this.connect()
      .then(() => {
        // With a session token the server rehydrates the seat on upgrade; without
        // one we fall back to a fresh join under the same room code + name.
        void this.rejoin(join.code, join.name);
      })
      .catch(() => {
        /* onclose will retry; nothing else to do here */
      });
  }

  private async rejoin(code: string, name: string): Promise<void> {
    const csrfToken = await this.fetchCsrf();
    this.sendRaw({ type: ClientMessageType.JoinRoom, code, name, csrfToken });
  }

  /** Validate an inbound frame as a well-formed ServerMessage before dispatch. */
  private handleFrame(raw: unknown): void {
    if (typeof raw !== "string") return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return; // ignore non-JSON frames
    }
    const msg = asServerMessage(parsed);
    if (!msg) return; // drop anything not matching the protocol

    switch (msg.type) {
      case ServerMessageType.Joined:
        this.sessionToken = msg.sessionToken;
        this.handlers.onJoined?.(msg.playerId, msg.code);
        break;
      case ServerMessageType.Snapshot:
        this.handlers.onSnapshot?.(msg.snapshot);
        break;
      case ServerMessageType.Private:
        this.handlers.onPrivate?.(msg.private);
        break;
      case ServerMessageType.Error:
        this.handlers.onError?.(msg.code, msg.message);
        break;
    }
  }

  private sendRaw(msg: ClientMessage): void {
    const ws = this.ws;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  // ---- Public API ----

  /** Create a room: fetch CSRF, open the socket, send CreateRoom. */
  async createRoom(name: string): Promise<void> {
    this.lastJoin = { code: "", name };
    const csrfToken = await this.fetchCsrf();
    await this.connect();
    this.sendRaw({ type: ClientMessageType.CreateRoom, name, csrfToken });
  }

  /** Join an existing room by code. */
  async joinRoom(code: string, name: string): Promise<void> {
    this.lastJoin = { code, name };
    const csrfToken = await this.fetchCsrf();
    await this.connect();
    this.sendRaw({ type: ClientMessageType.JoinRoom, code, name, csrfToken });
  }

  startGame(): void {
    this.sendRaw({ type: ClientMessageType.StartGame });
  }

  /** Emit a validated game command (the extensible action vocabulary). */
  command(command: GameCommand): void {
    this.sendRaw({ type: ClientMessageType.Command, command });
  }

  /** Convenience: end the current turn. */
  endTurn(): void {
    this.command({ type: CommandType.EndTurn });
  }

  /** Close the socket intentionally (suppresses auto-reconnect). */
  close(): void {
    this.closedByUs = true;
    this.ws?.close();
    this.ws = null;
  }
}

// ---- Inbound validation ----------------------------------------------------

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;

/**
 * Structural guard: confirm a decoded frame matches the ServerMessage union
 * before we trust it. Server snapshots are the source of truth, but the client
 * still refuses to dispatch anything malformed.
 */
function asServerMessage(v: unknown): ServerMessage | null {
  if (!isObject(v) || typeof v.type !== "string") return null;
  switch (v.type) {
    case ServerMessageType.Joined:
      return typeof v.playerId === "string" &&
        typeof v.code === "string" &&
        typeof v.sessionToken === "string"
        ? (v as unknown as ServerMessage)
        : null;
    case ServerMessageType.Snapshot:
      return isObject(v.snapshot) ? (v as unknown as ServerMessage) : null;
    case ServerMessageType.Private:
      return isObject(v.private) ? (v as unknown as ServerMessage) : null;
    case ServerMessageType.Error:
      return typeof v.code === "string" && typeof v.message === "string"
        ? (v as unknown as ServerMessage)
        : null;
    default:
      return null;
  }
}

// Re-export for the store so it uses one canonical typing for snapshots.
export type { MatchSnapshot, PrivateState };
