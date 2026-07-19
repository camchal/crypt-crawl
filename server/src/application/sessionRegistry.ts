/**
 * Tracks the live binding between a player and the room they belong to. This is
 * the authoritative membership record the authorization layer consults ("is this
 * PlayerId a member of this room?") and that the gateway uses to route a
 * connection's messages to the right match.
 *
 * It holds no sockets (the gateway owns those) and no secrets (the signed session
 * token does) — just the id↔room mapping and the set of members per room.
 */
import type { PlayerId } from "@crypt-crawl/shared";

export interface Session {
  readonly playerId: PlayerId;
  readonly code: string;
}

export class SessionRegistry {
  private readonly byPlayer = new Map<PlayerId, Session>();
  private readonly membersByRoom = new Map<string, Set<PlayerId>>();

  register(playerId: PlayerId, code: string): Session {
    const session: Session = { playerId, code };
    this.byPlayer.set(playerId, session);
    let members = this.membersByRoom.get(code);
    if (!members) {
      members = new Set<PlayerId>();
      this.membersByRoom.set(code, members);
    }
    members.add(playerId);
    return session;
  }

  get(playerId: PlayerId): Session | undefined {
    return this.byPlayer.get(playerId);
  }

  isMember(code: string, playerId: PlayerId): boolean {
    return this.membersByRoom.get(code)?.has(playerId) ?? false;
  }

  members(code: string): readonly PlayerId[] {
    return [...(this.membersByRoom.get(code) ?? [])];
  }

  unregister(playerId: PlayerId): void {
    const session = this.byPlayer.get(playerId);
    if (!session) return;
    this.byPlayer.delete(playerId);
    const members = this.membersByRoom.get(session.code);
    members?.delete(playerId);
    if (members && members.size === 0) this.membersByRoom.delete(session.code);
  }
}
