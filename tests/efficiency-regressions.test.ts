import { describe, expect, it } from "vitest";
import { detectScheduleConflicts } from "@/lib/validation";
import { SlidingWindowRateLimiter } from "@/lib/rateLimit";
import { readNdjsonPlanStream } from "@/lib/ndjsonStream";
import { orchestrateEventPlan } from "@/agents/orchestrator";
import { buildDevilsAdvocateUserPrompt } from "@/agents/prompts";

describe("Efficiency Optimization Regression Suite", () => {
  it("sorted schedule conflict sweep detects multi-overlaps and stops cleanly on disjoint slots", () => {
    const res = detectScheduleConflicts([
      {
        id: "S3",
        title: "Afternoon Wrap",
        startTime: "13:00",
        endTime: "14:00",
        durationMinutes: 60,
        location: "Hall",
        owner: "Lead",
        category: "Closing",
        description: "Wrap up session.",
      },
      {
        id: "S1",
        title: "Long Keynote",
        startTime: "09:00",
        endTime: "12:00",
        durationMinutes: 180,
        location: "Hall",
        owner: "Lead",
        category: "Keynote",
        description: "Main keynote block.",
      },
      {
        id: "S2a",
        title: "Track A",
        startTime: "10:00",
        endTime: "11:00",
        durationMinutes: 60,
        location: "Room A",
        owner: "Lead",
        category: "Session",
        description: "Morning breakout A.",
      },
      {
        id: "S2b",
        title: "Track B",
        startTime: "11:00",
        endTime: "11:30",
        durationMinutes: 30,
        location: "Room B",
        owner: "Lead",
        category: "Session",
        description: "Morning breakout B.",
      },
    ]);

    // Long Keynote overlaps both Track A and Track B; Track A & B are disjoint; Wrap is disjoint
    expect(res.conflicts).toHaveLength(2);
    expect(res.conflicts.map((c) => c.activityB)).toEqual(["Track A", "Track B"]);
    expect(res.invalidDurations).toHaveLength(0);
  });

  it("in-place sliding window rate limiter expires old entries and prunes stale buckets", () => {
    const limiter = new SlidingWindowRateLimiter(2);

    // Exhaust key A at t=0..2
    expect(limiter.consume("A", 2, 1000, 100).allowed).toBe(true);
    expect(limiter.consume("A", 2, 1000, 200).allowed).toBe(true);
    expect(limiter.consume("A", 2, 1000, 300).allowed).toBe(false);

    // Advance past window -> A expires in-place and allows again
    expect(limiter.consume("A", 2, 1000, 1250).allowed).toBe(true);

    // Trigger pruning with keys B and C after A & B expire
    expect(limiter.consume("B", 2, 1000, 1300).allowed).toBe(true);
    expect(limiter.consume("C", 2, 1000, 3000).allowed).toBe(true);
    expect(limiter.consume("D", 2, 1000, 3005).allowed).toBe(true);
  });

  it("NDJSON stream skips cancel on natural EOF and cancels on error frame", async () => {
    const future = new Date();
    future.setDate(future.getDate() + 18);
    const plan = await orchestrateEventPlan({
      rawInput: {
        eventType: "workshop",
        eventDate: future.toISOString().slice(0, 10),
        totalBudget: 3500,
        guestCount: 35,
        currency: "USD",
      },
      forceDeterministic: true,
    });

    let cancelOnSuccess = false;
    const encoder = new TextEncoder();
    const okStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(`${JSON.stringify({ type: "plan_complete", plan })}\n`)
        );
        controller.close();
      },
      cancel() {
        cancelOnSuccess = true;
      },
    });

    const parsed = await readNdjsonPlanStream(okStream, { onEvent: () => {} });
    expect(parsed.id).toBe(plan.id);
    expect(cancelOnSuccess).toBe(false);
    expect(okStream.locked).toBe(false);

    let cancelOnError = false;
    const errStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(`${JSON.stringify({ type: "error", message: "Aborted" })}\n`)
        );
        // Keep stream open to ensure reader.cancel() runs on error
      },
      cancel() {
        cancelOnError = true;
      },
    });

    await expect(
      readNdjsonPlanStream(errStream, { onEvent: () => {} })
    ).rejects.toThrow("Aborted");
    expect(cancelOnError).toBe(true);
    expect(errStream.locked).toBe(false);
  });

  it("prompt builders emit compact JSON without indentation bloat", async () => {
    const future = new Date();
    future.setDate(future.getDate() + 18);
    const plan = await orchestrateEventPlan({
      rawInput: {
        eventType: "birthday",
        eventDate: future.toISOString().slice(0, 10),
        totalBudget: 2000,
        guestCount: 25,
        currency: "USD",
      },
      forceDeterministic: true,
    });

    const prompt = buildDevilsAdvocateUserPrompt(
      plan.input,
      18,
      plan.mastermind,
      plan.workhorse,
      plan.deterministicChecks,
      1
    );

    expect(prompt).toContain(JSON.stringify(plan.mastermind));
    expect(prompt).not.toContain(JSON.stringify(plan.mastermind, null, 2));
  });
});
