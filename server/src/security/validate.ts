/**
 * The transport validation gate (A03). Enforces the byte cap *before* parsing
 * (DoS guard), then JSON-parses and runs the frozen `clientMessageSchema` from
 * shared (`.strict()`, every leaf bounded). Nothing unvalidated reaches the
 * application or domain layers. Failures are coded, never verbose.
 */
import {
  ErrorCode,
  SECURITY,
  parseClientMessage,
  type ValidatedClientMessage,
} from "@crypt-crawl/shared";
import { err, ok, type Result } from "../domain/result.js";

/** Byte length of a raw frame (string or binary), for the size cap. */
export const frameByteLength = (raw: string | Buffer): number =>
  typeof raw === "string" ? Buffer.byteLength(raw, "utf8") : raw.byteLength;

/**
 * Size-cap → JSON parse → zod validate. Returns the strongly-typed validated
 * message or a coded error.
 */
export const validateFrame = (raw: string | Buffer): Result<ValidatedClientMessage> => {
  if (frameByteLength(raw) > SECURITY.MAX_MESSAGE_BYTES) {
    return err(ErrorCode.BadRequest, "Message too large.");
  }

  let json: unknown;
  try {
    json = JSON.parse(typeof raw === "string" ? raw : raw.toString("utf8"));
  } catch {
    return err(ErrorCode.BadRequest, "Malformed message.");
  }

  const parsed = parseClientMessage(json);
  if (!parsed.success) {
    return err(ErrorCode.BadRequest, "Message failed validation.");
  }
  return ok(parsed.data);
};
