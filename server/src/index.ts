import { randomUUID } from "node:crypto";
import { WebSocketServer, type WebSocket } from "ws";
import type { ClientMessage, ServerMessage } from "@crypt-crawl/shared";
import { act, addPlayer, buildPrivate, createRoom, endTurn, startGame, type Room } from "./game.js";

const PORT = Number(process.env.PORT ?? 8787);

const rooms = new Map<string, Room>();
/** code -> (playerId -> socket) */
const sockets = new Map<string, Map<string, WebSocket>>();

interface Session {
  code: string;
  playerId: string;
}

const wss = new WebSocketServer({ port: PORT });
console.log(`crypt-crawl server listening on ws://localhost:${PORT}`);

wss.on("connection", (ws) => {
  let session: Session | null = null;

  ws.on("message", (raw) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return send(ws, { t: "error", message: "Bad message." });
    }

    switch (msg.t) {
      case "createRoom": {
        const code = uniqueCode();
        const room = createRoom(code);
        rooms.set(code, room);
        sockets.set(code, new Map());
        session = join(ws, room, msg.name);
        send(ws, { t: "joined", code, youId: session.playerId });
        broadcast(code);
        break;
      }
      case "joinRoom": {
        const code = msg.code.toUpperCase();
        const room = rooms.get(code);
        if (!room) return send(ws, { t: "error", message: "No such room." });
        if (room.state.phase !== "lobby")
          return send(ws, { t: "error", message: "That game already started." });
        session = join(ws, room, msg.name);
        send(ws, { t: "joined", code, youId: session.playerId });
        broadcast(code);
        break;
      }
      case "startGame": {
        if (!session) return;
        const room = rooms.get(session.code)!;
        const host = room.state.players[0];
        if (host?.id !== session.playerId)
          return send(ws, { t: "error", message: "Only the host can start." });
        const err = startGame(room);
        if (err) return send(ws, { t: "error", message: err });
        broadcast(session.code);
        break;
      }
      case "act": {
        if (!session) return;
        const room = rooms.get(session.code)!;
        const err = act(room, session.playerId, msg.a);
        if (err) return send(ws, { t: "error", message: err });
        broadcast(session.code);
        break;
      }
      case "endTurn": {
        if (!session) return;
        const room = rooms.get(session.code)!;
        const err = endTurn(room, session.playerId);
        if (err) return send(ws, { t: "error", message: err });
        broadcast(session.code);
        break;
      }
    }
  });

  ws.on("close", () => {
    if (!session) return;
    const room = rooms.get(session.code);
    const conns = sockets.get(session.code);
    conns?.delete(session.playerId);
    const p = room?.state.players.find((pl) => pl.id === session!.playerId);
    if (p) p.connected = false;
    if (session) broadcast(session.code);
  });
});

function join(ws: WebSocket, room: Room, name: string): Session {
  const playerId = randomUUID();
  addPlayer(room, playerId, (name || "Adventurer").slice(0, 20));
  sockets.get(room.state.code)!.set(playerId, ws);
  return { code: room.state.code, playerId };
}

function broadcast(code: string) {
  const room = rooms.get(code);
  const conns = sockets.get(code);
  if (!room || !conns) return;
  for (const [playerId, ws] of conns) {
    send(ws, { t: "state", state: room.state });
    send(ws, { t: "private", priv: buildPrivate(room, playerId) });
  }
}

function send(ws: WebSocket, msg: ServerMessage) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function uniqueCode(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let code = "";
  do {
    code = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join("");
  } while (rooms.has(code));
  return code;
}
