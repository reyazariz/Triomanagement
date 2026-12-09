import { describe, expect, it } from "vitest";
import { MAX_REVISION_CYCLES, orchestrateEventPlan } from "@/agents/orchestrator";
import { DevilsAdvocateOutput } from "@/lib/schemas";

const REF_DATE = new Date("2026-06-01T10:00:00Z");

describe("Three-Agent Orchestrator & Revision Loop", () => {
  it("runs a real Cycle 1 rejection -> Cycle 2 revision -> Cycle 2 approval for large events", async () => {
    const plan = await orchestrateEventPlan({
      rawInput: {
        eventType: "conference",
        eventDate: "2026-07-01",
        totalBudget: 15000,
        guestCount: 180,
        currency: "USD",
      },
      referenceDate: REF_DATE,
      forceDeterministic: true,
    });

    // Cycle 1 detects 0-minute turnaround buffers for >= 50 guests and rejects;
    // Cycle 2 adds 15-minute turnaround gaps and passes cleanly!
    expect(plan.cyclesRun).toBe(2);
    expect(plan.cycles[0].audit.verdict).toBe("REJECTED");
    expect(plan.cycles[0].audit.correctionRequests.length).toBeGreaterThan(0);
    expect(plan.cycles[1].audit.verdict).toBe("APPROVED");
    expect(plan.verificationStatus).toBe("verified");
    expect(plan.deterministicChecks.passed).toBe(true);
    expect(plan.deterministicChecks.budgetSummary.remainingCents).toBeGreaterThanOrEqual(0);
    expect(plan.executionMode).toBe("deterministic-fallback");
  });

  it("enforces MAX_REVISION_CYCLES = 3 and never labels unapproved plan as verified", async () => {
    const alwaysRejectAudit: DevilsAdvocateOutput = {
      verdict: "REJECTED",
      overallRiskScore: 80,
      issues: [
        {
          id: "MOCK-1",
          severity: "high",
          category: "logistics",
          description: "Simulated persistent logistical objection to test loop cap.",
          affectedAgent: "workhorse",
          recommendation: "Re-evaluate vendor load-in window.",
        },
      ],
      correctionRequests: [
        {
          targetAgent: "workhorse",
          issueId: "MOCK-1",
          instruction: "Adjust vendor schedule buffer.",
        },
      ],
      risks: [
        {
          id: "R1",
          description: "Simulated venue constraint risk for loop bound verification.",
          severity: "high",
          probability: "medium",
          mitigation: "Keep alternate room on standby.",
          owner: "Producer",
        },
        {
          id: "R2",
          description: "Simulated vendor delay risk for schema compliance.",
          severity: "medium",
          probability: "low",
          mitigation: "Confirm arrival 60m early.",
          owner: "Producer",
        },
      ],
      verificationReport: {
        budgetCompliant: true,
        scheduleConflictFree: true,
        dependenciesValid: true,
        preparationSufficient: false,
        checklistComplete: true,
        summary: "Rejected for loop bound verification.",
      },
    };

    const plan = await orchestrateEventPlan({
      rawInput: {
        eventType: "workshop",
        eventDate: "2026-07-01",
        totalBudget: 4000,
        guestCount: 30,
        currency: "USD",
      },
      referenceDate: REF_DATE,
      forceDeterministic: true,
      runners: {
        devilsAdvocate: async () => ({
          output: alwaysRejectAudit,
          source: "deterministic-fallback",
        }),
      },
    });

    expect(plan.cyclesRun).toBe(MAX_REVISION_CYCLES);
    expect(plan.audit.verdict).toBe("REJECTED");
    expect(plan.verificationStatus).not.toBe("verified");
  });

  it("overrides an erroneous APPROVED verdict if deterministic validation fails", async () => {
    const blindApproval: DevilsAdvocateOutput = {
      verdict: "APPROVED",
      overallRiskScore: 10,
      issues: [],
      correctionRequests: [],
      risks: [
        {
          id: "R1",
          description: "Minimal baseline operational risk.",
          severity: "low",
          probability: "low",
          mitigation: "Standard crew briefing.",
          owner: "Producer",
        },
        {
          id: "R2",
          description: "Minor schedule buffer variance.",
          severity: "low",
          probability: "low",
          mitigation: "Monitor stage cues.",
          owner: "Producer",
        },
      ],
      verificationReport: {
        budgetCompliant: true,
        scheduleConflictFree: true,
        dependenciesValid: true,
        preparationSufficient: true,
        checklistComplete: true,
        summary: "Falsely approved without checking deterministic overrun.",
      },
    };

    const plan = await orchestrateEventPlan({
      rawInput: {
        eventType: "birthday",
        eventDate: "2026-07-01",
        totalBudget: 1000,
        guestCount: 20,
        currency: "USD",
      },
      referenceDate: REF_DATE,
      forceDeterministic: true,
      runners: {
        workhorse: async (opts) => {
          const { runWorkhorseAgent } = await import("@/agents/workhorse");
          const real = await runWorkhorseAgent(opts);
          // Inject budget overrun
          real.output.budgetBreakdown[0].allocatedCents = 999_999;
          return real;
        },
        devilsAdvocate: async () => ({
          output: blindApproval,
          source: "deterministic-fallback",
        }),
      },
    });

    expect(plan.deterministicChecks.passed).toBe(false);
    expect(plan.audit.verdict).toBe("REJECTED");
    expect(plan.audit.issues.length).toBeGreaterThan(0);
    expect(plan.audit.correctionRequests.length).toBeGreaterThan(0);
    expect(plan.audit.verificationReport.summary).toContain("OVERRIDDEN to REJECTED");
    expect(plan.verificationStatus).toBe("unverified");
  });

  it("detects 0-minute turnaround gaps even when Workhorse schedule activities arrive out of chronological order", async () => {
    const plan = await orchestrateEventPlan({
      rawInput: {
        eventType: "conference",
        eventDate: "2026-07-01",
        totalBudget: 15000,
        guestCount: 150,
        currency: "USD",
      },
      referenceDate: REF_DATE,
      forceDeterministic: true,
      runners: {
        workhorse: async (opts) => {
          const { runWorkhorseAgent } = await import("@/agents/workhorse");
          const res = await runWorkhorseAgent(opts);
          // Reverse schedule order on Cycle 1 to simulate out-of-order LLM array
          if (opts.corrections?.length === 0) {
            return {
              ...res,
              output: {
                ...res.output,
                schedule: [...res.output.schedule].reverse(),
              },
            };
          }
          return res;
        },
      },
    });

    expect(plan.cycles[0].audit.verdict).toBe("REJECTED");
    expect(
      plan.cycles[0].audit.issues.some((i) => i.id.includes("TURNOVER"))
    ).toBe(true);
    expect(plan.cycles[1].audit.verdict).toBe("APPROVED");
    expect(plan.verificationStatus).toBe("verified");
  });
});
