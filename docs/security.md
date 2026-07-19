# Crypt Crawl — Security Model

Security is a cross-cutting layer, not an afterthought. Every inbound frame
passes the same pipeline before any domain code runs:

```
size cap → Origin allow-list → CSRF token → zod validate → rate limit → session → authorize
```

## OWASP Top 10 (2021) mapping

| # | Category | Control in Crypt Crawl |
|---|----------|------------------------|
| A01 | Broken Access Control | Server-authoritative domain. `authorize()` checks room membership and that the acting `PlayerId` owns the current turn — a client can never move another player or act out of turn. |
| A02 | Cryptographic Failures | Session + CSRF tokens are HMAC-SHA256 signed with a server secret (`SESSION_SECRET`), time-boxed (`SECURITY.SESSION_TTL_MS`). No secrets shipped to the client. `wss://` in production (client auto-selects). |
| A03 | Injection | All inbound messages parsed by `clientMessageSchema` (zod, `.strict()`), every field length/charset-bounded. No `eval`, no string-built queries. Names sanitized. |
| A04 | Insecure Design | Threat-modeled: intent-based protocol, command allow-list, rate limits, server authority. Clients hold no trusted state. |
| A05 | Security Misconfiguration | WS `upgrade` rejected unless `Origin` is in the allow-list; HTTP responses carry security headers; errors returned to clients are coded (`ErrorCode`) and non-verbose (no stack traces). |
| A06 | Vulnerable/Outdated Components | Dependabot (npm + actions, weekly, cooldown) + `npm audit` gate in CI; GitHub Actions pinned to commit SHAs. |
| A07 | Identification & Auth Failures | Per-player signed session token issued on join; reconnect authenticates by token, not by guessable id. Room codes are short-lived join secrets, not auth. |
| A08 | Software & Data Integrity | SHA-pinned actions, gitleaks pre-commit + CI; protocol is versioned; snapshots are server-produced only. |
| A09 | Logging & Monitoring | Structured server logs for security events (auth failures, rate-limit trips, schema rejects) — without logging PII or token contents. |
| A10 | SSRF | N/A today (no server-side outbound fetch of user input); documented as a rule so it stays that way. |

## CSRF / Cross-Site WebSocket Hijacking (CSWSH)

WebSockets are **not** protected by the same-origin policy the way `fetch` is, and
they don't send/enforce CORS. A malicious page can open a WebSocket to your host
from the victim's browser. Two layers defend against this:

1. **Origin allow-list on upgrade.** The `WebSocketGateway` inspects the `Origin`
   header on the HTTP `Upgrade` request and rejects anything not explicitly
   allowed. Browsers cannot forge `Origin`.
2. **CSRF handshake token (double-submit).** The client first calls a same-origin
   HTTP endpoint (`GET /csrf`) that returns a short-lived HMAC token. That token is
   included in `CreateRoom` / `JoinRoom` and verified server-side. A cross-site
   attacker can open the socket but cannot read the same-origin token, so it cannot
   complete the handshake.

## Boundary limits (from `SECURITY` constants)

- `MAX_MESSAGE_BYTES` — frames larger are dropped pre-parse (DoS guard).
- Token-bucket rate limit per connection (`RATE_LIMIT_*`).
- Session/CSRF TTLs bound token replay windows.

## Non-goals (v2)

No accounts/passwords (ephemeral rooms), no persistence yet. When persistence
lands, add: parameterized queries, encryption at rest, and per-row access checks
(the access-control seam already exists in `authorize()`).
