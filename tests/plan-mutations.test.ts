import { describe, expect, it } from "vitest";
import { orchestrateEventPlan } from "@/agents/orchestrator";
import {
  applyBudgetEdit,
  applyChecklistAdd,
  applyChecklistDelete,
  applyChecklistToggle,
  applyChecklistUpdate,
  applyScheduleEdit,
} from "@/lib/planMutations";
import { toCents } from "@/lib/currency";

const REF_DATE = new Date("2026-06-01T10:00:00Z");

async function buildVerifiedPlan() {
  return orchestrateEventPlan({
    rawInput: {
      eventType: "conference",
      eventDate: "2026-07-01",
      totalBudget: 15000,
      guestCount: 150,
      currency: "USD",
    },
    referenceDate: REF_DATE,
    forceDeterministic: true,
  });
}

describe("Plan Mutation Verification Integrity", () => {
  it("invalidates prior Devil's Advocate approval on compliant budget edits while preserving audit history", async () => {
    const original = await buildVerifiedPlan();
    expect(original.verificationStatus).toBe("verified");
    const originalCyclesCount = original.cycles.length;

    const firstBudgetId = original.workhorse.budgetBreakdown[0].id;
    const lowerCents = Math.max(1000, original.workhorse.budgetBreakdown[0].allocatedCents - 5000);
    const edited = applyBudgetEdit(original, firstBudgetId, lowerCents, undefined, REF_DATE);

    expect(edited.deterministicChecks.passed).toBe(true);
    expect(edited.verificationStatus).toBe("needs-re-audit");
    expect(edited.editedAreas).toContain("budget");
    expect(edited.cycles).toHaveLength(originalCyclesCount);
    expect(edited.audit.verdict).toBe("APPROVED"); // original audit record preserved
  });

  it("marks plan unverified when budget edit exceeds available ceiling or estimated ceiling", async () => {
    const original = await buildVerifiedPlan();
    const firstBudgetId = original.workhorse.budgetBreakdown[0].id;

    const overAllocated = applyBudgetEdit(
      original,
      firstBudgetId,
      toCents(20000),
      undefined,
      REF_DATE
    );
    expect(overAllocated.deterministicChecks.passed).toBe(false);
    expect(overAllocated.verificationStatus).toBe("unverified");

    const overEstimated = applyBudgetEdit(
      original,
      firstBudgetId,
      original.workhorse.budgetBreakdown[0].allocatedCents,
      toCents(20000),
      REF_DATE
    );
    expect(overEstimated.deterministicChecks.passed).toBe(false);
    expect(overEstimated.verificationStatus).toBe("unverified");
  });

  it("invalidates approval on schedule edits and marks unverified if edit introduces overlap", async () => {
    const original = await buildVerifiedPlan();
    const slot0 = original.workhorse.schedule[0];
    const slot1 = original.workhorse.schedule[1];

    // Valid non-overlapping shift -> needs-re-audit
    const shifted = applyScheduleEdit(
      original,
      slot0.id,
      { startTime: "07:00", endTime: "07:45" },
      REF_DATE
    );
    expect(shifted.deterministicChecks.passed).toBe(true);
    expect(shifted.verificationStatus).toBe("needs-re-audit");
    expect(shifted.editedAreas).toContain("schedule");

    // Overlapping edit -> unverified
    const conflicted = applyScheduleEdit(
      original,
      slot0.id,
      { startTime: slot1.startTime, endTime: slot1.endTime },
      REF_DATE
    );
    expect(conflicted.deterministicChecks.passed).toBe(false);
    expect(conflicted.deterministicChecks.scheduleConflicts.length).toBeGreaterThan(0);
    expect(conflicted.verificationStatus).toBe("unverified");
  });

  it("invalidates approval on checklist add/update/delete and validates invariants, while toggle preserves verified progress", async () => {
    const original = await buildVerifiedPlan();

    // Toggling completion status is progress tracking, not a plan edit
    const toggled = applyChecklistToggle(original, original.workhorse.checklist[0].id);
    expect(toggled.verificationStatus).toBe("verified");
    expect(toggled.workhorse.checklist[0].completed).toBe(true);

    // Valid add -> needs-re-audit
    const added = applyChecklistAdd(
      original,
      {
        taskId: "T-EXTRA",
        title: "Verify VIP Seating",
        description: "Confirm reserved front-row seats for keynote panelists.",
        priority: "medium",
        owner: "Operations Lead",
        dueDate: "2026-06-28",
        completed: false,
        dependencies: [],
        category: "Operations",
      },
      REF_DATE
    );
    expect(added.deterministicChecks.passed).toBe(true);
    expect(added.verificationStatus).toBe("needs-re-audit");
    expect(added.editedAreas).toContain("checklist");

    // Invalid dueDate after eventDate -> unverified
    const badUpdate = applyChecklistUpdate(
      original,
      original.workhorse.checklist[0].id,
      { dueDate: "2026-07-10" },
      REF_DATE
    );
    expect(badUpdate.deterministicChecks.passed).toBe(false);
    expect(badUpdate.verificationStatus).toBe("unverified");

    // Deleting tasks below minimum threshold (4) -> unverified
    let trimmed = original;
    while (trimmed.workhorse.checklist.length >= 4) {
      trimmed = applyChecklistDelete(
        trimmed,
        trimmed.workhorse.checklist[trimmed.workhorse.checklist.length - 1].id,
        REF_DATE
      );
    }
    expect(trimmed.deterministicChecks.passed).toBe(false);
    expect(trimmed.verificationStatus).toBe("unverified");
  });
});
