import {
  DIR_DELTA,
  DIR_NAMES,
  DREAD_THRESHOLD,
  FLOORS,
  GRID_H,
  GRID_W,
  MOVES_PER_TURN,
  cellIndex,
  locLabel,
  opposite,
  turnLeft,
  turnRight,
  type GameState,
  type PlayerPublic,
  type PrivateState,
  type Role,
  type Tile,
} from "@crypt-crawl/shared";
import { createLevels, tileAt } from "./dungeon.js";

interface Meta {
  role: Role;
  objective: string;
}

export interface Room {
  state: GameState;
  /** Per-player role + objective, revealed only to the owning client. */
  meta: Map<string, Meta>;
  /** Per-player set of visited composite cell indices, for their personal automap. */
  visited: Map<string, Set<number>>;
}

const DEFAULT_OBJECTIVE = "Explore the building. Read the walls to learn where you are.";

export function createRoom(code: string): Room {
  return {
    state: {
      code,
      phase: "lobby",
      width: GRID_W,
      height: GRID_H,
      floors: FLOORS,
      levels: [],
      players: [],
      dread: 0,
      dreadThreshold: DREAD_THRESHOLD,
      turnOrder: [],
      currentTurnPlayerId: null,
      winner: null,
      discovered: { exit: null, altar: null },
      log: ["Waiting for adventurers to gather..."],
    },
    meta: new Map(),
    visited: new Map(),
  };
}

export function addPlayer(room: Room, id: string, name: string): PlayerPublic {
  const isHost = room.state.players.length === 0;
  const player: PlayerPublic = {
    id,
    name,
    isHost,
    pos: { x: 0, y: 0 },
    floor: 0,
    facing: 0,
    movesLeft: 0,
    connected: true,
    role: "unknown",
  };
  room.state.players.push(player);
  room.meta.set(id, { role: "unknown", objective: DEFAULT_OBJECTIVE });
  room.visited.set(id, new Set());
  log(room, `${name} entered the building.`);
  return player;
}

export function buildPrivate(room: Room, id: string): PrivateState {
  const meta = room.meta.get(id) ?? { role: "unknown", objective: DEFAULT_OBJECTIVE };
  const visited = room.visited.get(id) ?? new Set<number>();
  return { role: meta.role, objective: meta.objective, visited: [...visited] };
}

const curTile = (room: Room, p: PlayerPublic): Tile =>
  tileAt(room.state.levels[p.floor].tiles, room.state.width, p.pos.x, p.pos.y)!;

export function startGame(room: Room): string | null {
  const s = room.state;
  if (s.phase !== "lobby") return "Game already started.";
  if (s.players.length < 2) return "Need at least 2 players to begin.";

  s.levels = createLevels(s.width, s.height, s.floors);
  const entrance = s.levels[0].tiles.find((t) => t.kind === "entrance")!;
  for (const p of s.players) {
    p.pos = { x: entrance.x, y: entrance.y };
    p.floor = 0;
    p.facing = 0;
    p.movesLeft = 0;
    p.role = "unknown";
    room.visited.get(p.id)!.add(cellIndex(s.width, s.height, 0, entrance.x, entrance.y));
  }

  s.turnOrder = shuffle(s.players.map((p) => p.id));
  s.currentTurnPlayerId = s.turnOrder[0];
  s.dread = 0;
  s.phase = "exploring";
  s.log = ["The door slams shut behind you. Cold stone rises above and below. You see only what is around you."];
  beginTurn(room, s.currentTurnPlayerId);
  return null;
}

export function act(
  room: Room,
  playerId: string,
  a: "forward" | "back" | "left" | "right" | "stairs"
): string | null {
  const s = room.state;
  if (s.phase !== "exploring" && s.phase !== "haunt") return "Not exploring.";
  if (s.currentTurnPlayerId !== playerId) return "Not your turn.";
  const p = s.players.find((pl) => pl.id === playerId)!;

  // Turning is free; it only reorients your view.
  if (a === "left") {
    p.facing = turnLeft(p.facing);
    return null;
  }
  if (a === "right") {
    p.facing = turnRight(p.facing);
    return null;
  }

  if (p.movesLeft <= 0) return "No moves left this turn.";

  if (a === "stairs") {
    const tile = curTile(room, p);
    if (tile.kind === "stairsUp") p.floor += 1;
    else if (tile.kind === "stairsDown") p.floor -= 1;
    else return "There are no stairs here.";
    p.movesLeft--;
    log(room, `${p.name} takes the stairs to floor ${p.floor + 1}.`);
    enter(room, p);
    return null;
  }

  const dir = a === "forward" ? p.facing : opposite(p.facing);
  const tile = curTile(room, p);
  if (tile.walls[DIR_NAMES[dir]]) return "A wall blocks you.";

  p.pos = { x: p.pos.x + DIR_DELTA[dir].x, y: p.pos.y + DIR_DELTA[dir].y };
  p.movesLeft--;
  enter(room, p);
  return null;
}

/** Handle arriving in a cell: personal-map, reveal, dread, discovery, win. */
function enter(room: Room, p: PlayerPublic) {
  const s = room.state;
  room.visited.get(p.id)!.add(cellIndex(s.width, s.height, p.floor, p.pos.x, p.pos.y));
  const dest = curTile(room, p);
  if (!dest.revealed) {
    dest.revealed = true;
    s.dread++;
    log(room, `${p.name} steps into an unseen room. Dread rises (${s.dread}/${s.dreadThreshold}).`);
    announceIfObjective(room, dest, p.floor);
    if (s.phase === "exploring" && s.dread >= s.dreadThreshold) triggerHaunt(room);
  }
  checkWin(room, p);
}

function announceIfObjective(room: Room, tile: Tile, floor: number) {
  const s = room.state;
  const where = locLabel(tile.x, tile.y, floor);
  if (tile.kind === "exit" && !s.discovered.exit) {
    s.discovered.exit = { x: tile.x, y: tile.y, floor };
    log(room, `A way out has been found. The exit lies at ${where}.`);
  } else if (tile.kind === "altar" && !s.discovered.altar) {
    s.discovered.altar = { x: tile.x, y: tile.y, floor };
    log(room, `A blood-stained altar looms in the dark. It stands at ${where}.`);
  }
}

export function endTurn(room: Room, playerId: string): string | null {
  const s = room.state;
  if (s.currentTurnPlayerId !== playerId) return "Not your turn.";
  const i = s.turnOrder.indexOf(playerId);
  const next = s.turnOrder[(i + 1) % s.turnOrder.length];
  s.currentTurnPlayerId = next;
  beginTurn(room, next);
  return null;
}

function beginTurn(room: Room, playerId: string) {
  const p = room.state.players.find((pl) => pl.id === playerId);
  if (p) p.movesLeft = MOVES_PER_TURN;
}

function triggerHaunt(room: Room) {
  const s = room.state;
  s.phase = "haunt";
  const traitor = s.players[Math.floor(Math.random() * s.players.length)];
  for (const p of s.players) {
    if (p.id === traitor.id) {
      room.meta.set(p.id, {
        role: "traitor",
        objective: "You have turned. Climb to the altar and complete the ritual. Tell no one.",
      });
    } else {
      room.meta.set(p.id, {
        role: "survivor",
        objective: "One of you has turned. Reach the exit and escape the building.",
      });
    }
  }
  log(room, "The lights die. THE HAUNT BEGINS. One among you is no longer your ally.");
  // A player may already be standing on their goal the instant roles are assigned.
  for (const p of s.players) {
    if (s.phase === "haunt") checkWin(room, p);
  }
}

function checkWin(room: Room, p: PlayerPublic) {
  const s = room.state;
  if (s.phase !== "haunt") return;
  const role = room.meta.get(p.id)?.role;
  const tile = curTile(room, p);
  if (role === "survivor" && tile.kind === "exit") {
    endGame(room, "survivors", `${p.name} escaped into the night. The survivors win!`);
  } else if (role === "traitor" && tile.kind === "altar") {
    endGame(room, "traitor", `${p.name} completes the ritual at the altar. The traitor wins!`);
  }
}

function endGame(room: Room, winner: "survivors" | "traitor", message: string) {
  const s = room.state;
  s.phase = "ended";
  s.winner = winner;
  s.currentTurnPlayerId = null;
  for (const p of s.players) p.role = room.meta.get(p.id)?.role ?? "survivor";
  log(room, message);
}

function log(room: Room, line: string) {
  room.state.log.push(line);
  if (room.state.log.length > 30) room.state.log.shift();
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
