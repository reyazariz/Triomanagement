import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { callGeminiStructured } from "@/agents/geminiClient";
import { readNdjsonPlanStream } from "@/lib/ndjsonStream";
import { orchestrateEventPlan } from "@/agents/orchestrator";

const TestSchema = z.object({ ok: z.boolean() });

function makeStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe("Gemini Cancellation & NDJSON Streaming Reliability", () => {
  const originalKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }
  });

  it("aborts underlying Gemini transport signal on timeout and returns timedOut reason", async () => {
    process.env.GEMINI_API_KEY = "AIzaSyTestFakeKeyForUnitTest12345";
    let observedAbort = false;

    const result = await callGeminiStructured({
      systemPrompt: "sys",
      userPrompt: "usr",
      schema: TestSchema,
      timeoutMs: 30,
      generateFn: ({ abortSignal }) =>
        new Promise((resolve) => {
          abortSignal.addEventListener("abort", () => {
            observedAbort = true;
          });
          setTimeout(() => resolve({ text: '{"ok":true}' }), 500);
        }),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.timedOut).toBe(true);
      expect(result.reason).toContain("timed out");
    }
    expect(observedAbort).toBe(true);
  });

  it("propagates caller AbortSignal immediately to cancel in-flight Gemini request", async () => {
    process.env.GEMINI_API_KEY = "AIzaSyTestFakeKeyForUnitTest12345";
    const callerController = new AbortController();
    let observedAbort = false;

    setTimeout(() => callerController.abort(), 20);

    const result = await callGeminiStructured({
      systemPrompt: "sys",
      userPrompt: "usr",
      schema: TestSchema,
      timeoutMs: 5000,
      signal: callerController.signal,
      generateFn: ({ abortSignal }) =>
        new Promise((resolve) => {
          abortSignal.addEventListener("abort", () => {
            observedAbort = true;
          });
          setTimeout(() => resolve({ text: '{"ok":true}' }), 1000);
        }),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.aborted).toBe(true);
    }
    expect(observedAbort).toBe(true);
  });

  it("throws when NDJSON stream ends prematurely without plan_complete", async () => {
    const incompleteStream = makeStream([
      JSON.stringify({
        type: "agent_update",
        entry: {
          id: "LOG-1",
          timestamp: new Date().toISOString(),
          cycle: 1,
          agent: "mastermind",
          status: "started",
          message: "Started",
          source: "system",
        },
        progressPercent: 10,
        currentTask: "Running",
        agentStates: {
          mastermind: { status: "working", currentTask: "Running", progress: 40 },
          workhorse: { status: "idle", currentTask: "Waiting", progress: 0 },
          "devils-advocate": { status: "idle", currentTask: "Waiting", progress: 0 },
        },
      }) + "\n",
    ]);

    await expect(
      readNdjsonPlanStream(incompleteStream, { onEvent: () => {} })
    ).rejects.toThrow("ended unexpectedly");
  });

  it("throws immediately when NDJSON stream delivers an error event", async () => {
    const errorStream = makeStream([
      JSON.stringify({ type: "error", message: "Upstream service failed cleanly." }) + "\n",
    ]);

    await expect(
      readNdjsonPlanStream(errorStream, { onEvent: () => {} })
    ).rejects.toThrow("Upstream service failed cleanly.");
  });

  it("throws on malformed NDJSON frames and flushes trailing plan_complete without newline", async () => {
    const badStream = makeStream(["{corrupted-json\n"]);
    await expect(
      readNdjsonPlanStream(badStream, { onEvent: () => {} })
    ).rejects.toThrow("malformed event frame");

    const future = new Date();
    future.setDate(future.getDate() + 15);
    const plan = await orchestrateEventPlan({
      rawInput: {
        eventType: "birthday",
        eventDate: future.toISOString().slice(0, 10),
        totalBudget: 1500,
        guestCount: 20,
        currency: "USD",
      },
      forceDeterministic: true,
    });

    // No trailing newline at the end of stream
    const validStreamNoNewline = makeStream([
      JSON.stringify({ type: "plan_complete", plan }),
    ]);

    const parsedPlan = await readNdjsonPlanStream(validStreamNoNewline, {
      onEvent: () => {},
    });
    expect(parsedPlan.id).toBe(plan.id);
    expect(parsedPlan.verificationStatus).toBe("verified");
  });

  it("rejects structurally invalid StreamEvent frames via Zod runtime validation", async () => {
    const invalidAgentUpdate = makeStream([
      JSON.stringify({
        type: "agent_update",
        progressPercent: "not-a-number",
      }) + "\n",
    ]);

    await expect(
      readNdjsonPlanStream(invalidAgentUpdate, { onEvent: () => {} })
    ).rejects.toThrow("unrecognized or invalid event payload");

    const invalidPlanComplete = makeStream([
      JSON.stringify({
        type: "plan_complete",
        plan: { id: "BAD-PLAN" },
      }) + "\n",
    ]);

    await expect(
      readNdjsonPlanStream(invalidPlanComplete, { onEvent: () => {} })
    ).rejects.toThrow("unrecognized or invalid event payload");
  });

  it("rejects duplicate plan_complete events and frames exceeding maxBufferBytes", async () => {
    const future = new Date();
    future.setDate(future.getDate() + 15);
    const plan = await orchestrateEventPlan({
      rawInput: {
        eventType: "birthday",
        eventDate: future.toISOString().slice(0, 10),
        totalBudget: 1500,
        guestCount: 20,
        currency: "USD",
      },
      forceDeterministic: true,
    });

    const duplicateTerminalStream = makeStream([
      JSON.stringify({ type: "plan_complete", plan }) + "\n",
      JSON.stringify({ type: "plan_complete", plan }) + "\n",
    ]);

    await expect(
      readNdjsonPlanStream(duplicateTerminalStream, { onEvent: () => {} })
    ).rejects.toThrow("after terminal stream completion");

    const oversizedFrame = makeStream(["A".repeat(2048)]);
    await expect(
      readNdjsonPlanStream(oversizedFrame, {
        onEvent: () => {},
        maxBufferBytes: 1024,
      })
    ).rejects.toThrow("exceeded maximum allowed buffer");
  });
});
