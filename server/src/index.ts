/**
 * Composition root. The only place that constructs concrete implementations and
 * wires them together; every other module depends on interfaces/abstractions. It
 * assembles the security primitives, the application service, and the HTTP + WS
 * infrastructure, then starts listening.
 *
 * Dependency direction (see docs/architecture.md §3): domain ← application ←
 * infrastructure/security. Nothing below reaches back up.
 */
import { NETWORK } from "@crypt-crawl/shared";
import { InMemoryMatchStore } from "./application/matchStore.js";
import { SessionRegistry } from "./application/sessionRegistry.js";
import { MatchService } from "./application/matchService.js";
import { AiController } from "./domain/ai/aiController.js";
import { SessionAuthority } from "./security/session.js";
import { CsrfTokens, buildAllowedOrigins } from "./security/csrf.js";
import { createHttpServer } from "./infrastructure/httpServer.js";
import { WebSocketGateway } from "./infrastructure/webSocketGateway.js";

const port = Number(process.env.PORT ?? NETWORK.SERVER_PORT);

// --- Security primitives ---
const sessionAuthority = new SessionAuthority();
const csrf = new CsrfTokens();
const allowedOrigins = buildAllowedOrigins(
  process.env.EXTRA_ALLOWED_ORIGINS?.split(",").map((o) => o.trim()).filter(Boolean) ?? [],
);

// --- Application ---
const store = new InMemoryMatchStore();
const sessions = new SessionRegistry();
const service = new MatchService(store, sessions, sessionAuthority, new AiController());

// --- Infrastructure ---
const httpServer = createHttpServer({ csrf, allowedOrigins });
new WebSocketGateway({ httpServer, service, sessions, csrf, allowedOrigins });

httpServer.listen(port, () => {
  console.log(`crypt-crawl server listening on ws://localhost:${port}`);
});
