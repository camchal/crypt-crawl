/**
 * A tiny `Result` type so the domain can signal failure across layer boundaries
 * without throwing. Errors carry an {@link ErrorCode} from the shared protocol so
 * the transport layer can serialize them directly to the client — no leaking of
 * internal messages or stack traces.
 */
import type { ErrorCode } from "@crypt-crawl/shared";

export interface Ok<T> {
  readonly ok: true;
  readonly value: T;
}

export interface Err {
  readonly ok: false;
  readonly code: ErrorCode;
  /** Short, non-sensitive, client-safe explanation. */
  readonly message: string;
}

export type Result<T> = Ok<T> | Err;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });

export const err = (code: ErrorCode, message: string): Err => ({ ok: false, code, message });

export const isOk = <T>(result: Result<T>): result is Ok<T> => result.ok;
export const isErr = <T>(result: Result<T>): result is Err => !result.ok;
