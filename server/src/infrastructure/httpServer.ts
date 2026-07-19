/**
 * The HTTP surface. It exists mainly to host `GET /csrf`, the same-origin endpoint
 * that hands the client a short-lived CSRF token for the WebSocket handshake, and
 * to be the server the {@link WebSocketGateway} attaches its `upgrade` handler to.
 *
 * Every response carries conservative security headers (A05). Unknown routes get a
 * bare, non-verbose 404. Errors never leak internals.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { CsrfTokens } from "../security/csrf.js";
import { isAllowedOrigin } from "../security/csrf.js";

/** Headers applied to every HTTP response. */
const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Cache-Control": "no-store",
};

const applySecurityHeaders = (res: ServerResponse): void => {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(key, value);
};

export interface HttpServerDeps {
  readonly csrf: CsrfTokens;
  readonly allowedOrigins: ReadonlySet<string>;
}

export const createHttpServer = (deps: HttpServerDeps): Server => {
  return createServer((req: IncomingMessage, res: ServerResponse) => {
    applySecurityHeaders(res);

    const method = req.method ?? "GET";
    const url = req.url ?? "/";

    if (method === "GET" && url.startsWith("/csrf")) {
      // Same-origin guard: reject a cross-site page trying to read the token.
      if (!isAllowedOrigin(req.headers.origin, deps.allowedOrigins)) {
        res.writeHead(403, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "forbidden" }));
        return;
      }
      // Echo back only an origin taken from our own allow-list (never the raw
      // request header), so the token stays readable only by vetted origins.
      const requestOrigin = req.headers.origin;
      const allowedOrigin = requestOrigin
        ? [...deps.allowedOrigins].find((o) => o === requestOrigin)
        : undefined;
      if (allowedOrigin) res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
      res.setHeader("Vary", "Origin");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ csrfToken: deps.csrf.issue() }));
      return;
    }

    if (method === "GET" && (url === "/health" || url === "/")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok" }));
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "not_found" }));
  });
};
