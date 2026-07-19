/**
 * Signed session tokens (A02, A07). A token binds a `playerId` to a `code` and an
 * expiry, HMAC-SHA256-signed with a server secret so a client can neither forge
 * nor tamper with it. The secret is read from `SESSION_SECRET`; in development we
 * fall back to a random ephemeral secret and warn loudly (tokens then die on
 * restart, which is fine for local dev but must never happen in production).
 *
 * Tokens are opaque to the client — it just echoes them back to reconnect. No PII
 * or secret material is placed in the payload beyond ids the client already knows.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { SECURITY, PlayerId, type PlayerId as PlayerIdType } from "@crypt-crawl/shared";

interface SessionPayload {
  readonly pid: string;
  readonly code: string;
  /** Expiry, epoch ms. */
  readonly exp: number;
}

export interface SessionClaims {
  readonly playerId: PlayerIdType;
  readonly code: string;
}

const b64url = (buf: Buffer): string => buf.toString("base64url");
const fromB64url = (s: string): Buffer => Buffer.from(s, "base64url");

const resolveSecret = (): string => {
  const fromEnv = process.env.SESSION_SECRET;
  if (fromEnv && fromEnv.length > 0) return fromEnv;
  const ephemeral = randomBytes(32).toString("hex");
  // eslint-disable-next-line no-console
  console.warn(
    "[security] SESSION_SECRET is not set — using an ephemeral dev secret. " +
      "Sessions will not survive a restart. Set SESSION_SECRET in production.",
  );
  return ephemeral;
};

export class SessionAuthority {
  private readonly secret: string;

  constructor(secret: string = resolveSecret(), private readonly ttlMs: number = SECURITY.SESSION_TTL_MS) {
    this.secret = secret;
  }

  /** Mint a signed token for `playerId` in room `code`. */
  issue(playerId: PlayerIdType, code: string): string {
    const payload: SessionPayload = { pid: playerId, code, exp: Date.now() + this.ttlMs };
    const body = b64url(Buffer.from(JSON.stringify(payload), "utf8"));
    return `${body}.${this.sign(body)}`;
  }

  /** Verify signature + expiry and return the claims, or `null` if invalid. */
  verify(token: string): SessionClaims | null {
    const dot = token.indexOf(".");
    if (dot <= 0) return null;
    const body = token.slice(0, dot);
    const signature = token.slice(dot + 1);
    if (!this.signatureMatches(body, signature)) return null;

    let payload: SessionPayload;
    try {
      payload = JSON.parse(fromB64url(body).toString("utf8")) as SessionPayload;
    } catch {
      return null;
    }
    if (typeof payload.exp !== "number" || Date.now() > payload.exp) return null;
    if (typeof payload.pid !== "string" || typeof payload.code !== "string") return null;
    return { playerId: PlayerId(payload.pid), code: payload.code };
  }

  private sign(body: string): string {
    return b64url(createHmac("sha256", this.secret).update(body).digest());
  }

  private signatureMatches(body: string, signature: string): boolean {
    const expected = fromB64url(this.sign(body));
    let actual: Buffer;
    try {
      actual = fromB64url(signature);
    } catch {
      return false;
    }
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(expected, actual);
  }
}
