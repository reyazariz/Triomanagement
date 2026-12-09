import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST as planPost } from "@/app/api/plan/route";
import { GET as healthGet } from "@/app/api/health/route";
import { orchestrateEventPlan } from "@/agents/orchestrator";
import { decodeShareToken, encodeShareToken } from "@/lib/sharePlan";

describe("API Route Handlers & Share Privacy", () => {
  it("health endpoint responds cleanly without leaking credentials", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const json = (await res.json()) as { status: string; geminiConfigured: boolean };
    expect(json.status).toBe("ok");
    expect(typeof json.geminiConfigured).toBe("boolean");
    expect(JSON.stringify(json)).not.toContain("GEMINI_API_KEY");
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
    const future = new Date();
    future.setDate(future.getDate() + 25);
    const futureStr = future.toISOString().slice(0, 10);

    const req = new NextRequest("http://localhost:3000/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType: "college-fest",
        eventDate: futureStr,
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
    const future = new Date();
    future.setDate(future.getDate() + 20);
    const futureStr = future.toISOString().slice(0, 10);

    const plan = await orchestrateEventPlan({
      rawInput: {
        eventType: "wedding",
        eventDate: futureStr,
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
