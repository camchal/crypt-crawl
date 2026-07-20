/**
 * CSRF / Cross-Site WebSocket Hijacking defense (A05).
 *
 * Two layers live here:
 *  1. {@link isAllowedOrigin} — the Origin allow-list checked on the WS upgrade and
 *     on the `GET /csrf` request. Browsers cannot forge `Origin`, so a cross-site
 *     page is rejected at the handshake.
 *  2. A short-lived HMAC-SHA256 CSRF token (double-submit). The client fetches it
 *     from the same-origin `GET /csrf` endpoint and includes it in CreateRoom /
 *     JoinRoom; a cross-site attacker can open the socket but cannot read the
 *     same-origin token, so it cannot complete the handshake.
 *
 * The token is stateless (self-verifying) so no server-side store is needed.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { NETWORK, SECURITY } from "@crypt-crawl/shared";

const b64url = (buf: Buffer): string => buf.toString("base64url");
const fromB64url = (s: string): Buffer => Buffer.from(s, "base64url");

/** Origins permitted to open a socket / fetch a CSRF token. */
export const buildAllowedOrigins = (extra: readonly string[] = []): ReadonlySet<string> => {
  const client = `http://localhost:${NETWORK.CLIENT_PORT}`;
  const clientLoopback = `http://127.0.0.1:${NETWORK.CLIENT_PORT}`;
  return new Set<string>([client, clientLoopback, ...extra]);
};

export const isAllowedOrigin = (origin: string | undefined, allowed: ReadonlySet<string>): boolean => {
  // No Origin header (e.g. non-browser clients / same-origin server tools) is not a
  // browser cross-site request; the CSRF token layer still gates room actions.
  if (origin === undefined) return true;
  return allowed.has(origin);
};

export class CsrfTokens {
  private readonly secret: string;

  constructor(secret?: string, private readonly ttlMs: number = SECURITY.CSRF_TTL_MS) {
    this.secret = secret ?? process.env.SESSION_SECRET ?? randomBytes(32).toString("hex");
  }

  /** Mint a fresh, time-boxed token. */
  issue(): string {
    const nonce = randomBytes(12).toString("base64url");
    const exp = Date.now() + this.ttlMs;
    const body = `${nonce}.${exp}`;
    return `${body}.${this.sign(body)}`;
  }

  /** Verify signature + expiry. Returns `true` iff the token is valid and fresh. */
  verify(token: string): boolean {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const [nonce, expRaw, signature] = parts;
    const exp = Number(expRaw);
    if (!Number.isFinite(exp) || Date.now() > exp) return false;
    if (nonce.length === 0) return false;
    return this.signatureMatches(`${nonce}.${expRaw}`, signature);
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
