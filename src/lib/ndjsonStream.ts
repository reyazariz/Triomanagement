import { StreamEvent, VerifiedEventPlan } from "./schemas";

/**
 * Safely parses an NDJSON stream of TRIAD StreamEvents.
 * Guarantees:
 * - Flushes trailing final lines even without a trailing newline
 * - Rejects malformed NDJSON frames with clear context
 * - Throws immediately on server `error` events
 * - Never treats an interrupted/incomplete stream (missing `plan_complete`) as success
 */
export async function readNdjsonPlanStream(
  body: ReadableStream<Uint8Array>,
  handlers: {
    onEvent: (event: StreamEvent) => void;
    signal?: AbortSignal;
  }
): Promise<VerifiedEventPlan> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completedPlan: VerifiedEventPlan | null = null;
  let streamCompleted = false;

  const processLine = (rawLine: string) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    let event: StreamEvent;
    try {
      event = JSON.parse(trimmed) as StreamEvent;
    } catch {
      throw new Error("Received malformed event frame from planning stream.");
    }

    if (!event || typeof event !== "object" || !("type" in event)) {
      throw new Error("Received unrecognized event payload from planning stream.");
    }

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
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        processLine(line);
      }
    }

    // Flush any remaining decoder bytes and trailing line
    buffer += decoder.decode();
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
