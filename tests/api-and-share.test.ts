import { beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST as planPost } from "@/app/api/plan/route";
import { GET as healthGet } from "@/app/api/health/route";
import { orchestrateEventPlan } from "@/agents/orchestrator";
import { decodeShareToken, encodeShareToken } from "@/lib/sharePlan";
import {
  DETERMINISTIC_RATE_LIMIT,
  planRateLimiter,
  SlidingWindowRateLimiter,
} from "@/lib/rateLimit";
import { sanitizeErrorMessage } from "@/lib/security";

function futureDate(days = 25): string {
  const future = new Date();
  future.setDate(future.getDate() + days);
  return future.toISOString().slice(0, 10);
}

describe("API Route Handlers, Security & Share Privacy", () => {
  beforeEach(() => {
    planRateLimiter.clear();
  });

  it("health endpoint responds cleanly without leaking credentials", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const json = (await res.json()) as { status: string; geminiConfigured: boolean };
    expect(json.status).toBe("ok");
    expect(typeof json.geminiConfigured).toBe("boolean");
    expect(JSON.stringify(json)).not.toContain("GEMINI_API_KEY");
  });

  it("rejects malformed JSON, non-object JSON arrays, unknown fields, and bad types", async () => {
    const malformedReq = new NextRequest("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    expect((await planPost(malformedReq)).status).toBe(400);

    const arrayReq = new NextRequest("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(["conference"]),
    });
    expect((await planPost(arrayReq)).status).toBe(400);

    const unknownFieldReq = new NextRequest("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType: "conference",
        eventDate: futureDate(),
        totalBudget: 5000,
        guestCount: 50,
        currency: "USD",
        adminOverride: true,
      }),
    });
    expect((await planPost(unknownFieldReq)).status).toBe(400);

    const badBoolReq = new NextRequest("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType: "conference",
        eventDate: futureDate(),
        totalBudget: 5000,
        guestCount: 50,
        currency: "USD",
        forceDeterministic: "yes",
      }),
    });
    expect((await planPost(badBoolReq)).status).toBe(400);

    const wrongTypeHeaderReq = new NextRequest("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "plain text",
    });
    expect((await planPost(wrongTypeHeaderReq)).status).toBe(415);
  });

  it("enforces request payload size limits with HTTP 413", async () => {
    const oversizedNotes = "A".repeat(20 * 1024);
    const req = new NextRequest("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType: "conference",
        eventDate: futureDate(),
        totalBudget: 5000,
        guestCount: 50,
        currency: "USD",
        notes: oversizedNotes,
      }),
    });

    const res = await planPost(req);
    expect(res.status).toBe(413);
  });

  it("enforces sliding-window rate limits and returns HTTP 429 with Retry-After", async () => {
    const limiter = new SlidingWindowRateLimiter();
    for (let i = 0; i < 3; i += 1) {
      expect(limiter.consume("ip-1", 3, 60_000, 1000 + i).allowed).toBe(true);
    }
    const blocked = limiter.consume("ip-1", 3, 60_000, 1005);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Also verify POST /api/plan triggers 429 once limit is exhausted
    const validBody = JSON.stringify({
      eventType: "workshop",
      eventDate: futureDate(),
      totalBudget: 2500,
      guestCount: 25,
      currency: "USD",
      forceDeterministic: true,
    });

    for (let i = 0; i < DETERMINISTIC_RATE_LIMIT.limit; i += 1) {
      const r = await planPost(
        new NextRequest("http://localhost:3000/api/plan", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "203.0.113.99",
          },
          body: validBody,
        })
      );
      expect(r.status).toBe(200);
    }

    const rateLimitedRes = await planPost(
      new NextRequest("http://localhost:3000/api/plan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "203.0.113.99",
        },
        body: validBody,
      })
    );
    expect(rateLimitedRes.status).toBe(429);
    expect(rateLimitedRes.headers.get("Retry-After")).toBeTruthy();
  });

  it("sanitizes error messages so keys, tokens, and local paths are not disclosed", () => {
    const leaked = new Error(
      "Failed with AIzaSyDummySecretKey1234567890 at C:\\Users\\USER\\secret\\file.ts\nstack line 2"
    );
    const sanitized = sanitizeErrorMessage(leaked, "Safe fallback");
    expect(sanitized).not.toContain("AIzaSyDummySecretKey");
    expect(sanitized).not.toContain("C:\\Users");
    expect(sanitized).not.toContain("stack line 2");
  });

  it("POST /api/plan rejects invalid inputs with HTTP 400 and field errors", async () => {
    const req = new NextRequest("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType: "conference",
        eventDate: "2020-01-01",
        totalBudget: -50,
        guestCount: 0,
        currency: "USD",
      }),
    });

    const res = await planPost(req);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; fieldErrors: Record<string, string> };
    expect(body.fieldErrors).toBeDefined();
  });

  it("POST /api/plan returns verified JSON plan for valid requests", async () => {
    const req = new NextRequest("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType: "college-fest",
        eventDate: futureDate(),
        totalBudget: 8000,
        guestCount: 250,
        currency: "USD",
        forceDeterministic: true,
      }),
    });

    const res = await planPost(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { plan: { verificationStatus: string } };
    expect(body.plan.verificationStatus).toBe("verified");
  });

  it("Share Bloom token strips private organizer notes", async () => {
    const plan = await orchestrateEventPlan({
      rawInput: {
        eventType: "wedding",
        eventDate: futureDate(20),
        totalBudget: 15000,
        guestCount: 100,
        currency: "USD",
        notes: "CONFIDENTIAL_VIP_DOOR_CODE_9981",
      },
      forceDeterministic: true,
    });

    const token = encodeShareToken(plan);
    const decoded = decodeShareToken(token);
    expect(decoded).not.toBeNull();
    expect(JSON.stringify(decoded)).not.toContain("CONFIDENTIAL_VIP_DOOR_CODE_9981");
  });
});
