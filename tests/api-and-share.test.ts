import { beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST as planPost } from "@/app/api/plan/route";
import { GET as healthGet } from "@/app/api/health/route";
import { orchestrateEventPlan } from "@/agents/orchestrator";
import {
  decodeShareToken,
  encodeShareToken,
  MAX_SHARE_TOKEN_LENGTH,
} from "@/lib/sharePlan";
import {
  DETERMINISTIC_RATE_LIMIT,
  getClientIdentifier,
  planRateLimiter,
  SlidingWindowRateLimiter,
} from "@/lib/rateLimit";
import {
  MAX_PLAN_REQUEST_BYTES,
  readBoundedJsonRequest,
  sanitizeErrorMessage,
} from "@/lib/security";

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

  it("rejects malformed JSON, missing bodies, invalid UTF-8, non-object JSON arrays, unknown fields, and bad types", async () => {
    const malformedReq = new NextRequest("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    expect((await planPost(malformedReq)).status).toBe(400);

    const emptyBodyReq = new NextRequest("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    expect((await planPost(emptyBodyReq)).status).toBe(400);

    const invalidUtf8Stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([0xff, 0xfe, 0xfd]));
        controller.close();
      },
    });
    const invalidUtf8Req = new Request("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: invalidUtf8Stream,
      duplex: "half",
    } as RequestInit);
    const utf8Res = await readBoundedJsonRequest(invalidUtf8Req);
    expect(utf8Res.ok).toBe(false);
    if (!utf8Res.ok) expect(utf8Res.status).toBe(400);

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

  it("incrementally cancels oversized streams without buffering entire payload", async () => {
    let chunksPulled = 0;
    let streamCancelled = false;

    const oversizedStream = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunksPulled += 1;
        // Each chunk is 6 KB; by chunk 3 (18 KB > 16 KB) the reader must cancel immediately
        controller.enqueue(new Uint8Array(6 * 1024).fill(65));
      },
      cancel() {
        streamCancelled = true;
      },
    });

    const req = new Request("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: oversizedStream,
      duplex: "half",
    } as RequestInit);

    const result = await readBoundedJsonRequest(req, MAX_PLAN_REQUEST_BYTES);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(413);
    }
    expect(streamCancelled).toBe(true);
    expect(chunksPulled).toBeLessThanOrEqual(4);

    // Also test via POST /api/plan route with oversized JSON body
    const oversizedNotes = "A".repeat(20 * 1024);
    const routeReq = new NextRequest("http://localhost:3000/api/plan", {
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
    expect((await planPost(routeReq)).status).toBe(413);
  });

  it("ignores spoofed proxy headers by default and honors rightmost valid IP when trusted", () => {
    const spoofedHeaders = new Headers({
      "x-forwarded-for": "198.51.100.1, 203.0.113.50",
      "x-real-ip": "192.0.2.10",
    });

    // Untrusted proxy mode must ignore spoofable headers
    expect(getClientIdentifier(spoofedHeaders, { trustProxyHeaders: false })).toBe(
      "direct-client"
    );

    // Trusted proxy mode uses rightmost proxy-appended IP (ignoring left-hand spoof)
    expect(getClientIdentifier(spoofedHeaders, { trustProxyHeaders: true })).toBe(
      "192.0.2.10"
    );

    const xffOnlyHeaders = new Headers({
      "x-forwarded-for": "1.2.3.4, 203.0.113.77",
    });
    expect(getClientIdentifier(xffOnlyHeaders, { trustProxyHeaders: true })).toBe(
      "203.0.113.77"
    );

    const invalidIpHeaders = new Headers({
      "x-forwarded-for": "not-an-ip-injection;drop",
    });
    expect(getClientIdentifier(invalidIpHeaders, { trustProxyHeaders: true })).toBe(
      "direct-client"
    );
  });

  it("enforces sliding-window rate limits and returns HTTP 429 with Retry-After", async () => {
    const limiter = new SlidingWindowRateLimiter();
    for (let i = 0; i < 3; i += 1) {
      expect(limiter.consume("ip-1", 3, 60_000, 1000 + i).allowed).toBe(true);
    }
    const blocked = limiter.consume("ip-1", 3, 60_000, 1005);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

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
            "x-forwarded-for": `203.0.113.${i}`, // Rotating header cannot bypass when proxy headers untrusted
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
          "x-forwarded-for": "198.51.100.254",
        },
        body: validBody,
      })
    );
    expect(rateLimitedRes.status).toBe(429);
    expect(rateLimitedRes.headers.get("Retry-After")).toBeTruthy();
    expect(rateLimitedRes.headers.get("X-RateLimit-Strategy")).toBe(
      "in-memory-single-instance"
    );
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

  it("Share Bloom token strips private notes and rejects malformed, oversized, or schema-invalid tokens", async () => {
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

    // Malformed / invalid base64url
    expect(decodeShareToken("")).toBeNull();
    expect(decodeShareToken("not!valid!base64")).toBeNull();
    expect(decodeShareToken("A".repeat(MAX_SHARE_TOKEN_LENGTH + 1))).toBeNull();

    // Structurally invalid payload (negative guestCount, extra field, invalid calendar date)
    const badPayload = btoa(
      JSON.stringify({
        v: 1,
        id: "X",
        eventType: "wedding",
        eventDate: "2026-02-30",
        totalBudget: 5000,
        guestCount: -5,
        currency: "USD",
        verificationStatus: "verified",
        costPerGuestCents: 100,
        schedule: [{ title: "A", startTime: "09:00", endTime: "10:00", location: "Hall" }],
        budget: [{ category: "Venue", allocatedCents: 5000, percentage: 100 }],
        injectedAdmin: true,
      })
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

    expect(decodeShareToken(badPayload)).toBeNull();
  });
});
