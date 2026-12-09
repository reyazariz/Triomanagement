import { calculateCostPerGuestCents, toCents } from "./currency";
import {
  ChecklistItem,
  ScheduleActivity,
  VerifiedEventPlan,
  WorkhorseOutput,
} from "./schemas";
import { runDeterministicValidation, timeToMinutes } from "./validation";

function finalizeMaterialEdit(
  prev: VerifiedEventPlan,
  nextWorkhorse: WorkhorseOutput,
  area: "budget" | "schedule" | "checklist",
  referenceDate: Date = new Date()
): VerifiedEventPlan {
  const nextChecks = runDeterministicValidation(
    prev.input,
    prev.mastermind,
    nextWorkhorse,
    referenceDate
  );

  const editedAreas = Array.from(new Set([...(prev.editedAreas ?? []), area]));

  // Material edits invalidate prior Devil's Advocate approval until re-audited:
  // - If deterministic checks fail -> "unverified"
  // - If deterministic checks pass -> "needs-re-audit" (never remains "verified")
  const nextStatus: VerifiedEventPlan["verificationStatus"] = nextChecks.passed
    ? "needs-re-audit"
    : "unverified";

  return {
    ...prev,
    verificationStatus: nextStatus,
    editedAt: new Date().toISOString(),
    editedAreas,
    workhorse: nextWorkhorse,
    deterministicChecks: nextChecks,
  };
}

export function applyBudgetEdit(
  prev: VerifiedEventPlan,
  id: string,
  allocatedCents: number,
  estimatedCents?: number,
  referenceDate: Date = new Date()
): VerifiedEventPlan {
  const safeAllocated = Math.max(0, Math.round(allocatedCents));
  const availableCents = toCents(prev.input.totalBudget);
  const updatedBreakdown = prev.workhorse.budgetBreakdown.map((item) => {
    if (item.id !== id) return item;
    const nextEstimated =
      estimatedCents !== undefined
        ? Math.max(0, Math.round(estimatedCents))
        : item.estimatedCents;
    return {
      ...item,
      allocatedCents: safeAllocated,
      estimatedCents: nextEstimated,
      percentage:
        availableCents > 0
          ? Math.round((safeAllocated / availableCents) * 1000) / 10
          : 0,
    };
  });

  const totalAllocated = updatedBreakdown.reduce((s, b) => s + b.allocatedCents, 0);
  const nextCostPerGuest = calculateCostPerGuestCents(
    totalAllocated,
    prev.input.guestCount
  );

  return finalizeMaterialEdit(
    prev,
    {
      ...prev.workhorse,
      budgetBreakdown: updatedBreakdown,
      costPerGuestCents: nextCostPerGuest,
    },
    "budget",
    referenceDate
  );
}

export function applyScheduleEdit(
  prev: VerifiedEventPlan,
  id: string,
  patch: Partial<ScheduleActivity>,
  referenceDate: Date = new Date()
): VerifiedEventPlan {
  const nextSchedule = prev.workhorse.schedule.map((act) => {
    if (act.id !== id) return act;
    const updated = { ...act, ...patch };
    const s = timeToMinutes(updated.startTime);
    const e = timeToMinutes(updated.endTime);
    if (s >= 0 && e > s) {
      updated.durationMinutes = e - s;
    }
    return updated;
  });

  return finalizeMaterialEdit(
    prev,
    {
      ...prev.workhorse,
      schedule: nextSchedule,
    },
    "schedule",
    referenceDate
  );
}

export function applyChecklistToggle(
  prev: VerifiedEventPlan,
  id: string
): VerifiedEventPlan {
  return {
    ...prev,
    workhorse: {
      ...prev.workhorse,
      checklist: prev.workhorse.checklist.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item
      ),
    },
  };
}

export function applyChecklistUpdate(
  prev: VerifiedEventPlan,
  id: string,
  patch: Partial<ChecklistItem>,
  referenceDate: Date = new Date()
): VerifiedEventPlan {
  const nextChecklist = prev.workhorse.checklist.map((item) =>
    item.id === id ? { ...item, ...patch } : item
  );

  return finalizeMaterialEdit(
    prev,
    {
      ...prev.workhorse,
      checklist: nextChecklist,
    },
    "checklist",
    referenceDate
  );
}

export function applyChecklistAdd(
  prev: VerifiedEventPlan,
  item: Omit<ChecklistItem, "id">,
  referenceDate: Date = new Date()
): VerifiedEventPlan {
  const newItem: ChecklistItem = {
    ...item,
    id: `C-${Date.now().toString(36)}`,
  };
  return finalizeMaterialEdit(
    prev,
    {
      ...prev.workhorse,
      checklist: [...prev.workhorse.checklist, newItem],
    },
    "checklist",
    referenceDate
  );
}

export function applyChecklistDelete(
  prev: VerifiedEventPlan,
  id: string,
  referenceDate: Date = new Date()
): VerifiedEventPlan {
  const nextChecklist = prev.workhorse.checklist.filter((item) => item.id !== id);
  return finalizeMaterialEdit(
    prev,
    {
      ...prev.workhorse,
      checklist: nextChecklist,
    },
    "checklist",
    referenceDate
  );
}
