import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { executeAgentWithFallback } from "@/agents/agentRunner";
import { orchestrateEventPlan } from "@/agents/orchestrator";
import { loadStoredEventInput, loadStoredVerifiedPlan } from "@/lib/storage";

const SampleSchema = z.object({ label: z.string() });

describe("Shared Agent Runner & Zod Storage Hydration", () => {
  const originalKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }
  });

  it("uses deterministic fallback when forceDeterministic is enabled even if key is set", async () => {
    process.env.GEMINI_API_KEY = "AIzaSyTestFakeKeyForUnitTest12345";
    const res = await executeAgentWithFallback({
      systemPrompt: "sys",
      userPrompt: "usr",
      schema: SampleSchema,
      temperature: 0.2,
      forceDeterministic: true,
      runFallback: () => ({ label: "deterministic-ok" }),
    });

    expect(res.source).toBe("deterministic-fallback");
    expect(res.output.label).toBe("deterministic-ok");
    expect(res.fallbackReason).toBe("Deterministic mode selected.");
  });

  it("propagates AbortError instead of swallowing cancellation into fallback", async () => {
    process.env.GEMINI_API_KEY = "AIzaSyTestFakeKeyForUnitTest12345";
    const controller = new AbortController();
    controller.abort();

    await expect(
      executeAgentWithFallback({
        systemPrompt: "sys",
        userPrompt: "usr",
        schema: SampleSchema,
        temperature: 0.2,
        signal: controller.signal,
        runFallback: () => ({ label: "should-not-run" }),
      })
    ).rejects.toMatchObject({ name: "AbortError" });
  });

  it("validates stored EventInput and rejects corrupt or stale localStorage payloads", () => {
    expect(loadStoredEventInput(null)).toBeNull();
    expect(loadStoredEventInput("{bad-json")).toBeNull();
    expect(
      loadStoredEventInput(
        JSON.stringify({
          eventType: "conference",
          eventDate: "2027-01-10",
          totalBudget: -100,
          guestCount: 50,
          currency: "USD",
        })
      )
    ).toBeNull();

    const valid = loadStoredEventInput(
      JSON.stringify({
        eventType: "conference",
        eventDate: "2027-01-10",
        totalBudget: 5000,
        guestCount: 50,
        currency: "USD",
      })
    );
    expect(valid?.totalBudget).toBe(5000);
  });

  it("validates stored VerifiedEventPlan via VerifiedEventPlanSchema", async () => {
    const future = new Date();
    future.setDate(future.getDate() + 20);

    const plan = await orchestrateEventPlan({
      rawInput: {
        eventType: "workshop",
        eventDate: future.toISOString().slice(0, 10),
        totalBudget: 3000,
        guestCount: 30,
        currency: "USD",
      },
      forceDeterministic: true,
    });

    const roundTripped = loadStoredVerifiedPlan(JSON.stringify(plan));
    expect(roundTripped?.id).toBe(plan.id);
    expect(roundTripped?.verificationStatus).toBe("verified");

    // Corrupt verificationStatus or missing workhorse must be rejected safely
    expect(loadStoredVerifiedPlan(JSON.stringify({ id: "BAD" }))).toBeNull();
    expect(
      loadStoredVerifiedPlan(
        JSON.stringify({ ...plan, verificationStatus: "hacked-status" })
      )
    ).toBeNull();
  });
});
