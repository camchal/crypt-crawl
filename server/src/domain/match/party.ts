/**
 * The {@link Party} aggregate: the set of seated players and their public state.
 * It owns membership (add/remove/find), seat control (human vs AI), and the
 * per-player secret {@link PrivateState} (role, objective, inventory, personal
 * automap) — but knows nothing about the dungeon, turns or dread. Those live in
 * their own aggregates and are composed by {@link Match}.
 */
import {
  ControlKind,
  Direction,
  PARTY,
  Role,
  type Inventory,
  type ItemId,
  type PlayerId,
  type PlayerPublic,
  type PrivateState,
  type Vec2,
} from "@crypt-crawl/shared";

/** Server-only per-player secrets, projected into `PrivateState` for the owner. */
interface Secret {
  role: Role;
  objective: string;
  inventory: { items: ItemId[] };
  visited: Set<number>;
}

const DEFAULT_OBJECTIVE = "Explore the building. Read the walls to learn where you are.";
const SPAWN: Vec2 = { x: 0, y: 0 };

export class Party {
  private readonly playerList: PlayerPublic[] = [];
  private readonly secrets = new Map<string, Secret>();

  get players(): readonly PlayerPublic[] {
    return this.playerList;
  }

  get size(): number {
    return this.playerList.length;
  }

  get isFull(): boolean {
    return this.playerList.length >= PARTY.MAX_PLAYERS;
  }

  get canStart(): boolean {
    return this.playerList.length >= PARTY.MIN_PLAYERS;
  }

  has(id: PlayerId): boolean {
    return this.secrets.has(id);
  }

  find(id: PlayerId): PlayerPublic | undefined {
    return this.playerList.find((p) => p.id === id);
  }

  get host(): PlayerPublic | undefined {
    return this.playerList[0];
  }

  isHost(id: PlayerId): boolean {
    return this.host?.id === id;
  }

  /** Seat a new player. The first player becomes the host. */
  add(id: PlayerId, name: string, control: ControlKind = ControlKind.Human): PlayerPublic {
    const isHost = this.playerList.length === 0;
    const player: PlayerPublic = {
      id,
      name,
      colorIndex: this.playerList.length,
      position: { ...SPAWN },
      floor: 0,
      facing: Direction.North,
      connected: true,
      isHost,
      control,
      movesLeft: 0,
      role: Role.Unknown,
    };
    this.playerList.push(player);
    this.secrets.set(id, {
      role: Role.Unknown,
      objective: DEFAULT_OBJECTIVE,
      inventory: { items: [] },
      visited: new Set<number>(),
    });
    return player;
  }

  remove(id: PlayerId): void {
    const i = this.playerList.findIndex((p) => p.id === id);
    if (i >= 0) this.playerList.splice(i, 1);
    this.secrets.delete(id);
  }

  setConnected(id: PlayerId, connected: boolean): void {
    const player = this.find(id);
    if (player) player.connected = connected;
  }

  // ---- Secret state (server-only) ----

  setRole(id: PlayerId, role: Role, objective: string): void {
    const secret = this.secrets.get(id);
    if (secret) {
      secret.role = role;
      secret.objective = objective;
    }
  }

  role(id: PlayerId): Role {
    return this.secrets.get(id)?.role ?? Role.Unknown;
  }

  markVisited(id: PlayerId, cellIndexValue: number): void {
    this.secrets.get(id)?.visited.add(cellIndexValue);
  }

  addItem(id: PlayerId, itemId: ItemId): void {
    this.secrets.get(id)?.inventory.items.push(itemId);
  }

  /** Copy each player's secret role onto their public record (used at game end). */
  revealAllRoles(): void {
    for (const player of this.playerList) {
      player.role = this.role(player.id);
    }
  }

  /** Project the owner-only view of a player's secret state. */
  privateFor(id: PlayerId): PrivateState {
    const secret = this.secrets.get(id) ?? {
      role: Role.Unknown,
      objective: DEFAULT_OBJECTIVE,
      inventory: { items: [] },
      visited: new Set<number>(),
    };
    const inventory: Inventory = { items: [...secret.inventory.items] };
    return {
      playerId: id,
      role: secret.role,
      objective: secret.objective,
      inventory,
      visited: [...secret.visited],
    };
  }
}
