/**
 * The WebSocket gateway: the single door between untrusted clients and the
 * server. It attaches to an existing HTTP server in `noServer` mode so it can
 * inspect and reject the `upgrade` on a disallowed `Origin` (CSWSH defense),
 * then runs every inbound frame through the security pipeline before it reaches
 * the {@link MatchService}:
 *
 *   size cap → zod validate → rate limit → session/CSRF → authorize → domain
 *
 * It also owns socket bookkeeping and fan-out: broadcasting the public
 * {@link MatchSnapshot} to every seat in a room and the owner-only
 * {@link PrivateState} to each individual seat. Errors are coded
 * ({@link ErrorCode}) — never a stack trace or internal message.
 */
import type { Server as HttpServer, IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, WebSocket, type RawData } from "ws";
import {
  ClientMessageType,
  CommandType,
  ErrorCode,
  ItemId,
  ServerMessageType,
  type GameCommand,
  type PlayerId,
  type ServerMessage,
  type ValidatedClientMessage,
} from "@crypt-crawl/shared";
import type { MatchService } from "../application/matchService.js";
import type { SessionRegistry } from "../application/sessionRegistry.js";
import type { CsrfTokens } from "../security/csrf.js";
import { isAllowedOrigin } from "../security/csrf.js";
import { TokenBucket } from "../security/rateLimiter.js";
import { validateFrame } from "../security/validate.js";
import { authorizeMembership } from "../security/authorize.js";
import { isErr, type Result } from "../domain/result.js";

/**
 * The command shape zod produces (`itemId` is a validated `string`) vs the domain
 * `GameCommand` (branded `ItemId`). They are structurally identical apart from the
 * brand, which is a compile-time-only marker; {@link toGameCommand} applies it at
 * the transport boundary after validation.
 */
type ValidatedCommand = Extract<
  ValidatedClientMessage,
  { type: typeof ClientMessageType.Command }
>["command"];

/** Brand the already-validated wire command into a domain {@link GameCommand}. */
const toGameCommand = (command: ValidatedCommand): GameCommand => {
  if (command.type === CommandType.PickUpItem) {
    return { type: CommandType.PickUpItem, itemId: ItemId(command.itemId) };
  }
  return command;
};

/** Per-connection state the gateway tracks for the life of a socket. */
interface Connection {
  readonly socket: WebSocket;
  readonly bucket: TokenBucket;
  playerId: PlayerId | null;
  code: string | null;
}

export interface GatewayDeps {
  readonly httpServer: HttpServer;
  readonly service: MatchService;
  readonly sessions: SessionRegistry;
  readonly csrf: CsrfTokens;
  readonly allowedOrigins: ReadonlySet<string>;
}

export class WebSocketGateway {
  private readonly wss: WebSocketServer;
  private readonly connections = new Map<WebSocket, Connection>();
  /** code -> set of sockets, for room broadcast. */
  private readonly roomSockets = new Map<string, Set<WebSocket>>();

  constructor(private readonly deps: GatewayDeps) {
    this.wss = new WebSocketServer({ noServer: true });
    this.deps.httpServer.on("upgrade", (req, socket, head) => this.onUpgrade(req, socket, head));
    this.wss.on("connection", (socket) => this.onConnection(socket));
  }

  /** Reject the upgrade on a disallowed Origin; otherwise complete the handshake. */
  private onUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    if (!isAllowedOrigin(req.headers.origin, this.deps.allowedOrigins)) {
      socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    this.wss.handleUpgrade(req, socket, head, (client) => {
      this.wss.emit("connection", client, req);
    });
  }

  private onConnection(socket: WebSocket): void {
    const connection: Connection = { socket, bucket: new TokenBucket(), playerId: null, code: null };
    this.connections.set(socket, connection);

    socket.on("message", (raw: RawData) => this.onMessage(connection, raw));
    socket.on("close", () => this.onClose(connection));
    socket.on("error", () => this.onClose(connection));
  }

  private onMessage(connection: Connection, raw: RawData): void {
    // 1. Size cap + zod validation (validateFrame enforces the byte cap first).
    const validated = validateFrame(this.toBuffer(raw));
    if (isErr(validated)) return this.sendError(connection.socket, validated.code, validated.message);
    const message = validated.value;

    // 2. Rate limit (token bucket, per connection).
    if (!connection.bucket.tryConsume()) {
      return this.sendError(connection.socket, ErrorCode.RateLimited, "Slow down.");
    }

    // 3. Dispatch by message type through the security + application layers.
    switch (message.type) {
      case ClientMessageType.CreateRoom:
        return this.handleCreateRoom(connection, message.name, message.csrfToken);
      case ClientMessageType.JoinRoom:
        return this.handleJoinRoom(connection, message.code, message.name, message.csrfToken);
      case ClientMessageType.StartGame:
        return this.handleStartGame(connection);
      case ClientMessageType.Command:
        return this.handleCommand(connection, message.command);
      default: {
        const exhaustive: never = message;
        void exhaustive;
        return this.sendError(connection.socket, ErrorCode.BadRequest, "Unknown message.");
      }
    }
  }

  // ---- Handlers ----

  private handleCreateRoom(connection: Connection, name: string, csrfToken: string): void {
    if (!this.deps.csrf.verify(csrfToken)) {
      return this.sendError(connection.socket, ErrorCode.Forbidden, "Invalid or expired CSRF token.");
    }
    const result = this.deps.service.createRoom(name);
    this.completeJoin(connection, result);
  }

  private handleJoinRoom(connection: Connection, code: string, name: string, csrfToken: string): void {
    if (!this.deps.csrf.verify(csrfToken)) {
      return this.sendError(connection.socket, ErrorCode.Forbidden, "Invalid or expired CSRF token.");
    }
    const result = this.deps.service.joinRoom(code, name);
    this.completeJoin(connection, result);
  }

  private handleStartGame(connection: Connection): void {
    const auth = this.requireSession(connection);
    if (!auth) return;
    const result = this.deps.service.startGame(auth.code, auth.playerId);
    if (isErr(result)) return this.sendError(connection.socket, result.code, result.message);
    this.broadcast(auth.code);
  }

  private handleCommand(connection: Connection, command: ValidatedCommand): void {
    const auth = this.requireSession(connection);
    if (!auth) return;

    // Membership is enforced here; turn ownership is enforced inside the domain.
    const membership = authorizeMembership(this.deps.sessions, auth.playerId, auth.code);
    if (isErr(membership)) return this.sendError(connection.socket, membership.code, membership.message);

    const result = this.deps.service.applyCommand(auth.code, auth.playerId, toGameCommand(command));
    if (isErr(result)) return this.sendError(connection.socket, result.code, result.message);
    this.broadcast(auth.code);
  }

  // ---- Session / membership ----

  /** Resolve the connection's authenticated identity, erroring if unauthenticated. */
  private requireSession(connection: Connection): { playerId: PlayerId; code: string } | null {
    if (connection.playerId && connection.code) {
      return { playerId: connection.playerId, code: connection.code };
    }
    this.sendError(connection.socket, ErrorCode.Unauthorized, "Join a room first.");
    return null;
  }

  private completeJoin(
    connection: Connection,
    result: Result<{ playerId: PlayerId; code: string; sessionToken: string }>,
  ): void {
    if (isErr(result)) return this.sendError(connection.socket, result.code, result.message);
    const { playerId, code, sessionToken } = result.value;

    connection.playerId = playerId;
    connection.code = code;
    this.attachToRoom(connection.socket, code);

    this.send(connection.socket, {
      type: ServerMessageType.Joined,
      playerId,
      code,
      sessionToken,
    });
    this.broadcast(code);
  }

  // ---- Socket bookkeeping ----

  private attachToRoom(socket: WebSocket, code: string): void {
    let set = this.roomSockets.get(code);
    if (!set) {
      set = new Set<WebSocket>();
      this.roomSockets.set(code, set);
    }
    set.add(socket);
  }

  private onClose(connection: Connection): void {
    if (!this.connections.has(connection.socket)) return;
    this.connections.delete(connection.socket);

    if (connection.code) {
      this.roomSockets.get(connection.code)?.delete(connection.socket);
      if (connection.playerId) {
        const code = this.deps.service.disconnect(connection.playerId);
        if (code) this.broadcast(code);
      }
    }
  }

  // ---- Fan-out ----

  /** Broadcast the public snapshot to every seat and the private view to each owner. */
  private broadcast(code: string): void {
    const snapshot = this.deps.service.snapshotFor(code);
    if (!snapshot) return;
    const sockets = this.roomSockets.get(code);
    if (!sockets) return;

    for (const socket of sockets) {
      const connection = this.connections.get(socket);
      this.send(socket, { type: ServerMessageType.Snapshot, snapshot });
      if (connection?.playerId) {
        const priv = this.deps.service.privateFor(code, connection.playerId);
        if (priv) this.send(socket, { type: ServerMessageType.Private, private: priv });
      }
    }
  }

  // ---- Low-level send ----

  private send(socket: WebSocket, message: ServerMessage): void {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(message));
  }

  private sendError(socket: WebSocket, code: ErrorCode, message: string): void {
    this.send(socket, { type: ServerMessageType.Error, code, message });
  }

  private toBuffer(raw: RawData): Buffer {
    if (Buffer.isBuffer(raw)) return raw;
    if (Array.isArray(raw)) return Buffer.concat(raw);
    return Buffer.from(raw as ArrayBuffer);
  }
}
