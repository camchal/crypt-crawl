/**
 * The {@link Match} aggregate. It *composes* the focused aggregates — {@link Party},
 * {@link Dungeon}, {@link TurnOrder}, {@link DreadMeter}, {@link HauntDirector} — and a
 * {@link CommandRouter}, and orchestrates a turn without being a god object: dread
 * lives in the meter, turn logic in the order, the reveal in the director. Match
 * only wires arrival consequences (reveal → dread → discovery → haunt → win)
 * together and enforces phase/turn preconditions.
 *
 * `apply` routes a validated {@link GameCommand}; `snapshot` produces the public
 * transport DTO; `privateFor` produces the owner-only view.
 */
import {
  ControlKind,
  DUNGEON,
  Faction,
  MatchPhase,
  Role,
  TileKind,
  cellIndex,
  cellLabel,
  type CellRef,
  type Direction,
  type Dungeon,
  type GameCommand,
  type ItemId,
  type MatchId,
  type MatchSnapshot,
  type PlayerId,
  type PlayerPublic,
  type PrivateState,
  type Tile,
} from "@crypt-crawl/shared";
import { Party } from "./party.js";
import { TurnOrder } from "./turnOrder.js";
import { DreadMeter } from "./dreadMeter.js";
import { HauntDirector } from "./hauntDirector.js";
import { CommandRouter } from "../commands/router.js";
import type { CommandContext } from "../commands/context.js";
import { createDungeon } from "../dungeon/factory.js";
import { findCell, tileAt } from "../dungeon/access.js";
import { winnerFor } from "../rules/win.js";
import { err, ok, type Result } from "../result.js";
import { ErrorCode } from "@crypt-crawl/shared";
import type { Rng } from "../rng.js";

const LOG_LIMIT = 30;

export interface MatchDeps {
  readonly router?: CommandRouter;
  readonly rng?: Rng;
  /** Build the dungeon; injectable for deterministic tests. */
  readonly makeDungeon?: () => Dungeon;
}

export class Match {
  readonly id: MatchId;
  readonly code: string;

  private phaseValue: MatchPhase = MatchPhase.Lobby;
  private dungeon: Dungeon;
  private readonly party = new Party();
  private readonly turnOrder = new TurnOrder();
  private dread: DreadMeter;
  private readonly haunt = new HauntDirector();
  private readonly router: CommandRouter;
  private readonly rng: Rng;
  private readonly makeDungeon: () => Dungeon;

  private winnerValue: Faction | null = null;
  private readonly discovered: { exit?: CellRef; altar?: CellRef } = {};
  private readonly logLines: string[] = ["Waiting for adventurers to gather..."];

  constructor(id: MatchId, code: string, deps: MatchDeps = {}) {
    this.id = id;
    this.code = code;
    this.router = deps.router ?? new CommandRouter();
    this.rng = deps.rng ?? Math.random;
    this.makeDungeon =
      deps.makeDungeon ?? (() => createDungeon(DUNGEON.WIDTH, DUNGEON.HEIGHT, DUNGEON.FLOORS, { rng: this.rng }));
    // A placeholder dungeon exists from construction so snapshots are always well
    // formed; it is replaced with the real one at game start.
    this.dungeon = this.makeDungeon();
    this.dread = new DreadMeter(this.dungeon.floors);
  }

  get phase(): MatchPhase {
    return this.phaseValue;
  }

  get players(): readonly PlayerPublic[] {
    return this.party.players;
  }

  get isFull(): boolean {
    return this.party.isFull;
  }

  hasPlayer(id: PlayerId): boolean {
    return this.party.has(id);
  }

  isHost(id: PlayerId): boolean {
    return this.party.isHost(id);
  }

  activePlayerId(): PlayerId | null {
    return this.turnOrder.activePlayerId;
  }

  controlOf(id: PlayerId): ControlKind | null {
    return this.party.find(id)?.control ?? null;
  }

  playerAt(id: PlayerId): PlayerPublic | undefined {
    return this.party.find(id);
  }

  /** Read-only dungeon handle, e.g. for the AI pathfinder to plan a route. */
  get board(): Dungeon {
    return this.dungeon;
  }

  /**
   * The seat's secret role (server-only). Exposed for the {@link AiController} so
   * it can pick the right objective; never serialized into a public snapshot.
   */
  secretRoleOf(id: PlayerId): Role {
    return this.party.role(id);
  }

  // ---- Lobby lifecycle ----

  addPlayer(id: PlayerId, name: string, control: ControlKind = ControlKind.Human): Result<PlayerPublic> {
    if (this.phaseValue !== MatchPhase.Lobby) return err(ErrorCode.Conflict, "The game has already started.");
    if (this.party.isFull) return err(ErrorCode.RoomFull, "This room is full.");
    if (this.party.has(id)) return err(ErrorCode.Conflict, "Already seated.");
    const player = this.party.add(id, name, control);
    this.log(`${name} entered the building.`);
    return ok(player);
  }

  removePlayer(id: PlayerId): void {
    this.party.remove(id);
    this.turnOrder.remove(id);
  }

  setConnected(id: PlayerId, connected: boolean): void {
    this.party.setConnected(id, connected);
  }

  /** Host-driven transition from lobby into exploration. */
  start(): Result<void> {
    if (this.phaseValue !== MatchPhase.Lobby) return err(ErrorCode.Conflict, "The game has already started.");
    if (!this.party.canStart) return err(ErrorCode.Conflict, "Need at least 2 players to begin.");

    this.dungeon = this.makeDungeon();
    this.dread = new DreadMeter(this.dungeon.floors);

    const entrance = findCell(this.dungeon, (t) => t.kind === TileKind.Entrance) ?? {
      floor: 0,
      position: { x: Math.floor(this.dungeon.width / 2), y: Math.floor(this.dungeon.height / 2) },
    };

    for (const player of this.party.players) {
      player.position = { ...entrance.position };
      player.floor = entrance.floor;
      player.movesLeft = 0;
      player.role = Role.Unknown;
      this.party.markVisited(player.id, this.indexOf({ floor: player.floor, position: player.position }));
    }

    this.turnOrder.begin(this.party.players.map((p) => p.id), this.rng);
    this.phaseValue = MatchPhase.Explore;
    this.logLines.length = 0;
    this.log(
      "The door slams shut behind you. Cold stone rises above and below. You see only what is around you.",
    );
    this.beginActiveTurn();
    return ok(undefined);
  }

  // ---- Command application ----

  apply(playerId: PlayerId, command: GameCommand): Result<void> {
    if (this.phaseValue !== MatchPhase.Explore && this.phaseValue !== MatchPhase.Haunt) {
      return err(ErrorCode.Conflict, "The game is not in progress.");
    }
    if (this.turnOrder.activePlayerId !== playerId) {
      return err(ErrorCode.Forbidden, "It is not your turn.");
    }
    const actor = this.party.find(playerId);
    if (!actor) return err(ErrorCode.NotFound, "You are not in this game.");

    const ctx = this.contextFor(actor);
    return this.router.handle(ctx, command);
  }

  // ---- Snapshots ----

  snapshot(): MatchSnapshot {
    return {
      id: this.id,
      code: this.code,
      phase: this.phaseValue,
      dungeon: this.dungeon,
      players: this.party.players,
      turn: this.turnOrder.snapshot(),
      dread: this.dread.snapshot(),
      haunt: this.haunt.snapshot(),
      discovered: { ...this.discovered },
      winner: this.winnerValue,
      log: [...this.logLines],
    };
  }

  privateFor(playerId: PlayerId): PrivateState {
    return this.party.privateFor(playerId);
  }

  // ---- Internal orchestration ----

  private indexOf(ref: CellRef): number {
    return cellIndex(this.dungeon.width, this.dungeon.height, ref);
  }

  private beginActiveTurn(): void {
    const active = this.turnOrder.activePlayerId;
    if (!active) return;
    const player = this.party.find(active);
    if (player) player.movesLeft = this.turnOrder.moves;
  }

  private advanceTurn(): void {
    this.turnOrder.advance();
    this.beginActiveTurn();
  }

  /**
   * All consequences of an actor arriving at `to`: relocate, mark visited, reveal,
   * raise dread, announce discovered objectives, trigger the haunt at threshold,
   * then check for a win. Used by every movement handler so behaviour is uniform.
   */
  private enter(actor: PlayerPublic, to: CellRef): void {
    actor.position = { ...to.position };
    actor.floor = to.floor;
    this.party.markVisited(actor.id, this.indexOf(to));

    const tile = tileAt(this.dungeon, to);
    if (tile && !tile.revealed) {
      tile.revealed = true;
      const atThreshold = this.dread.rise();
      this.log(
        `${actor.name} steps into an unseen room. Dread rises (${this.dread.value}/${this.dread.threshold}).`,
      );
      this.announceObjective(tile, to);
      if (this.phaseValue === MatchPhase.Explore && atThreshold) this.triggerHaunt();
    }

    this.checkWin(actor);
  }

  private announceObjective(tile: Tile, at: CellRef): void {
    const where = cellLabel(at, this.dungeon.floors);
    if (tile.kind === TileKind.Exit && !this.discovered.exit) {
      this.discovered.exit = { floor: at.floor, position: { ...at.position } };
      this.log(`A way out has been found. The exit lies at ${where}.`);
    } else if (tile.kind === TileKind.Altar && !this.discovered.altar) {
      this.discovered.altar = { floor: at.floor, position: { ...at.position } };
      this.log(`A blood-stained altar looms in the dark. It stands at ${where}.`);
    }
  }

  private triggerHaunt(): void {
    const result = this.haunt.maybeTrigger(this.party, this.dread.atThreshold, this.rng);
    if (!result) return;
    this.phaseValue = MatchPhase.Haunt;
    this.log("The lights die. THE HAUNT BEGINS. One among you is no longer your ally.");
    // A player may already stand on their goal the instant roles are assigned.
    for (const player of this.party.players) {
      if (this.phaseValue === MatchPhase.Haunt) this.checkWin(player);
    }
  }

  private checkWin(actor: PlayerPublic): void {
    if (this.phaseValue !== MatchPhase.Haunt) return;
    const winner = winnerFor(this.dungeon, this.party.role(actor.id), {
      floor: actor.floor,
      position: actor.position,
    });
    if (!winner) return;
    this.endGame(
      winner,
      winner === Faction.Survivors
        ? `${actor.name} escaped into the night. The survivors win!`
        : `${actor.name} completes the ritual at the altar. The traitor wins!`,
    );
  }

  private endGame(winner: Faction, message: string): void {
    this.phaseValue = MatchPhase.Ended;
    this.winnerValue = winner;
    this.turnOrder.clear();
    this.haunt.reveal(this.party);
    this.log(message);
  }

  private log(line: string): void {
    this.logLines.push(line);
    if (this.logLines.length > LOG_LIMIT) this.logLines.shift();
  }

  /** Bind a {@link CommandContext} to a specific actor for one command. */
  private contextFor(actor: PlayerPublic): CommandContext {
    return {
      dungeon: this.dungeon,
      actor,
      currentCell: () => ({ floor: actor.floor, position: actor.position }),
      movesLeft: () => actor.movesLeft,
      spendMove: () => {
        actor.movesLeft = Math.max(0, actor.movesLeft - 1);
      },
      setFacing: (facing: Direction) => {
        actor.facing = facing;
      },
      enterCell: (to: CellRef) => this.enter(actor, to),
      pickUpItem: (itemId: ItemId) => this.takeItem(actor, itemId),
      endTurn: () => this.advanceTurn(),
      log: (line: string) => this.log(line),
      ownerId: () => actor.id,
    };
  }

  private takeItem(actor: PlayerPublic, itemId: ItemId): boolean {
    const tile = tileAt(this.dungeon, { floor: actor.floor, position: actor.position });
    if (!tile) return false;
    const i = tile.itemIds.indexOf(itemId);
    if (i < 0) return false;
    tile.itemIds.splice(i, 1);
    this.party.addItem(actor.id, itemId);
    return true;
  }
}
