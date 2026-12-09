import { z } from "zod";
import { EventInputSchema } from "./schemas";

export const MAX_PLAN_REQUEST_BYTES = 16 * 1024; // 16 KB strict payload ceiling

/**
 * Strict top-level request schema rejecting unexpected properties
 * and non-boolean forceDeterministic values.
 */
export const PlanRequestPayloadSchema = EventInputSchema.and(
  z
    .object({
      forceDeterministic: z.boolean().optional(),
    })
    .strict()
);

const ALLOWED_PLAN_KEYS = new Set([
  "eventType",
  "customEventName",
  "eventDate",
  "totalBudget",
  "guestCount",
  "currency",
  "notes",
  "forceDeterministic",
]);

export function validatePlanRequestShape(
  rawBody: unknown
):
  | { ok: true; forceDeterministic: boolean; rawEventInput: Record<string, unknown> }
  | { ok: false; error: string; fieldErrors?: Record<string, string> } {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const record = rawBody as Record<string, unknown>;
  const unknownKeys = Object.keys(record).filter((k) => !ALLOWED_PLAN_KEYS.has(k));
  if (unknownKeys.length > 0) {
    return {
      ok: false,
      error: `Unexpected request field(s): ${unknownKeys.slice(0, 5).join(", ")}.`,
    };
  }

  if (
    record.forceDeterministic !== undefined &&
    typeof record.forceDeterministic !== "boolean"
  ) {
    return {
      ok: false,
      error: "Validation failed for event configuration.",
      fieldErrors: {
        forceDeterministic: "forceDeterministic must be a boolean.",
      },
    };
  }

  const { forceDeterministic, ...rest } = record;
  return {
    ok: true,
    forceDeterministic: Boolean(forceDeterministic),
    rawEventInput: rest,
  };
}

/**
 * Incrementally reads and parses a bounded JSON request body from req.body
 * without buffering unbounded payloads into memory. Cancels the stream reader
 * immediately if total bytes exceed `maxBytes`.
 */
export async function readBoundedJsonRequest(
  req: Request,
  maxBytes: number = MAX_PLAN_REQUEST_BYTES
): Promise<
  | { ok: true; data: unknown }
  | { ok: false; status: 400 | 413 | 415; error: string }
> {
  const contentType = req.headers.get("content-type");
  if (contentType && !contentType.toLowerCase().includes("application/json")) {
    return {
      ok: false,
      status: 415,
      error: "Content-Type must be application/json.",
    };
  }

  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      if (req.body) {
        await req.body.cancel().catch(() => {});
      }
      return {
        ok: false,
        status: 413,
        error: `Request payload exceeds maximum allowed size of ${maxBytes} bytes.`,
      };
    }
  }

  if (!req.body) {
    return {
      ok: false,
      status: 400,
      error: "Request body cannot be empty.",
    };
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let exceeded = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        exceeded = true;
        await reader.cancel("Payload size limit exceeded").catch(() => {});
        return {
          ok: false,
          status: 413,
          error: `Request payload exceeds maximum allowed size of ${maxBytes} bytes.`,
        };
      }

      chunks.push(value);
    }
  } catch {
    if (!exceeded) {
      await reader.cancel().catch(() => {});
    }
    return {
      ok: false,
      status: 400,
      error: "Unable to read request body.",
    };
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Lock already released
    }
  }

  if (totalBytes === 0) {
    return {
      ok: false,
      status: 400,
      error: "Request body cannot be empty.",
    };
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let rawText: string;
  try {
    rawText = new TextDecoder("utf-8", { fatal: true }).decode(combined);
  } catch {
    return {
      ok: false,
      status: 400,
      error: "Request body contains invalid UTF-8 bytes.",
    };
  }

  if (rawText.trim().length === 0) {
    return {
      ok: false,
      status: 400,
      error: "Request body cannot be empty.",
    };
  }

  try {
    const parsed: unknown = JSON.parse(rawText);
    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      status: 400,
      error: "Invalid JSON request body.",
    };
  }
}

/**
 * Sanitizes error strings before returning to external clients so API keys,
 * file system paths, and stack traces are never disclosed.
 */
export function sanitizeErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  let msg = err.message.split("\n")[0]?.trim() || fallback;
  msg = msg
    .replace(/AIza[0-9A-Za-z-_]{20,}/g, "[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/[A-Za-z]:\\[^\s"']+/g, "[PATH]")
    .replace(/\/(?:Users|home|var|app|srv|etc)\/[^\s"']+/g, "[PATH]");
  if (msg.length > 180) {
    msg = `${msg.slice(0, 177)}...`;
  }
  return msg || fallback;
}
