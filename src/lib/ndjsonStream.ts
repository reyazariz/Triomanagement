import { StreamEvent, StreamEventSchema, VerifiedEventPlan } from "./schemas";

export const MAX_NDJSON_BUFFER_BYTES = 512 * 1024; // 512 KB ceiling per buffered frame

/**
 * Safely parses and Zod-validates an NDJSON stream of TRIAD StreamEvents.
 * Guarantees:
 * - Runtime validation of every event frame and final VerifiedEventPlan via StreamEventSchema
 * - Enforces bounded buffer size (MAX_NDJSON_BUFFER_BYTES) to prevent unbounded memory growth
 * - Enforces terminal-state invariants: rejects duplicate `plan_complete` or trailing events after completion
 * - Flushes trailing final lines even without a trailing newline
 * - Never treats an interrupted/incomplete stream (missing `plan_complete`) as success
 */
export async function readNdjsonPlanStream(
  body: ReadableStream<Uint8Array>,
  handlers: {
    onEvent: (event: StreamEvent) => void;
    signal?: AbortSignal;
    maxBufferBytes?: number;
  }
): Promise<VerifiedEventPlan> {
  const maxBufferBytes = handlers.maxBufferBytes ?? MAX_NDJSON_BUFFER_BYTES;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completedPlan: VerifiedEventPlan | null = null;
  let streamCompleted = false;

  const processLine = (rawLine: string) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    if (completedPlan !== null) {
      throw new Error(
        "Received unexpected event frame after terminal stream completion."
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(trimmed);
    } catch {
      throw new Error("Received malformed event frame from planning stream.");
    }

    const validated = StreamEventSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new Error(
        "Received unrecognized or invalid event payload from planning stream."
      );
    }

    const event = validated.data;

    if (event.type === "error") {
      throw new Error(event.message || "Planning stream reported an error.");
    }

    handlers.onEvent(event);

    if (event.type === "plan_complete") {
      completedPlan = event.plan;
    }
  };

  try {
    while (true) {
      if (handlers.signal?.aborted) {
        const abortErr = new Error("Planning request was aborted.");
        abortErr.name = "AbortError";
        throw abortErr;
      }

      const { done, value } = await reader.read();
      if (done) {
        streamCompleted = true;
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      if (buffer.length > maxBufferBytes) {
        throw new Error(
          `Planning stream frame exceeded maximum allowed buffer of ${maxBufferBytes} bytes.`
        );
      }

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        processLine(line);
      }
    }

    // Flush any remaining decoder bytes and trailing line
    buffer += decoder.decode();
    if (buffer.length > maxBufferBytes) {
      throw new Error(
        `Planning stream frame exceeded maximum allowed buffer of ${maxBufferBytes} bytes.`
      );
    }
    if (buffer.trim().length > 0) {
      processLine(buffer);
    }

    if (!completedPlan) {
      throw new Error(
        "Planning stream ended unexpectedly before delivering a verified plan."
      );
    }

    return completedPlan;
  } finally {
    if (!streamCompleted) {
      try {
        await reader.cancel();
      } catch {
        // Reader already closed or errored
      }
    }
    try {
      reader.releaseLock();
    } catch {
      // Lock already released
    }
  }
}
