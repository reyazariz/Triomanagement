import { toCents } from "./currency";
import {
  DeterministicCheckResult,
  EventInput,
  EventInputSchema,
  MastermindOutput,
  ScheduleActivity,
  WorkhorseOutput,
} from "./schemas";

export const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses HH:MM into minutes from midnight (0..1439). */
export function timeToMinutes(hhmm: string): number {
  const match = HHMM_REGEX.exec(hhmm);
  if (!match) return -1;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Formats minutes from midnight into HH:MM. */
export function minutesToTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, "0");
  const mm = String(clamped % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

/**
 * Validates an event date string (YYYY-MM-DD) against calendar correctness
 * and ensures it is today or in the future (within 10 years).
 */
export function validateEventDate(
  dateStr: string,
  referenceDate: Date = new Date()
): { valid: boolean; daysUntilEvent: number; error?: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    return { valid: false, daysUntilEvent: -1, error: "Date must use YYYY-MM-DD format." };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return { valid: false, daysUntilEvent: -1, error: "Invalid calendar date." };
  }

  const refUtcMidnight = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const diffDays = Math.round((parsed.getTime() - refUtcMidnight) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      valid: false,
      daysUntilEvent: diffDays,
      error: "Event date cannot be in the past.",
    };
  }

  if (diffDays > 3650) {
    return {
      valid: false,
      daysUntilEvent: diffDays,
      error: "Event date must be within the next 10 years.",
    };
  }

  return { valid: true, daysUntilEvent: diffDays };
}

/** Validates complete EventInput including calendar date rules. */
export function validateEventInput(
  rawInput: unknown,
  referenceDate: Date = new Date()
): { valid: true; data: EventInput; daysUntilEvent: number } | { valid: false; errors: Record<string, string> } {
  const parsed = EventInputSchema.safeParse(rawInput);
  const errors: Record<string, string> = {};

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] ? String(issue.path[0]) : "form";
      if (!errors[key]) {
        errors[key] = issue.message;
      }
    }
    return { valid: false, errors };
  }

  const dateCheck = validateEventDate(parsed.data.eventDate, referenceDate);
  if (!dateCheck.valid) {
    errors.eventDate = dateCheck.error ?? "Invalid event date.";
    return { valid: false, errors };
  }

  return { valid: true, data: parsed.data, daysUntilEvent: dateCheck.daysUntilEvent };
}

/**
 * Detects overlapping schedule windows [startTime, endTime) and invalid durations.
 */
export function detectScheduleConflicts(schedule: ScheduleActivity[]): {
  conflicts: { activityA: string; activityB: string; overlapWindow: string }[];
  invalidDurations: string[];
} {
  const conflicts: { activityA: string; activityB: string; overlapWindow: string }[] = [];
  const invalidDurations: string[] = [];

  const normalized = schedule.map((item) => {
    const start = timeToMinutes(item.startTime);
    const end = timeToMinutes(item.endTime);
    if (start < 0 || end < 0 || end <= start || item.durationMinutes <= 0) {
      invalidDurations.push(
        `Activity "${item.title}" has invalid time window ${item.startTime}-${item.endTime} (${item.durationMinutes}m).`
      );
    } else if (end - start !== item.durationMinutes) {
      invalidDurations.push(
        `Activity "${item.title}" duration (${item.durationMinutes}m) does not match ${item.startTime}-${item.endTime} (${end - start}m).`
      );
    }
    return { item, start, end };
  });

  const sorted = [...normalized].sort((a, b) => a.start - b.start);
  for (let i = 0; i < sorted.length; i += 1) {
    const a = sorted[i];
    if (a.start < 0 || a.end < 0) continue;
    for (let j = i + 1; j < sorted.length; j += 1) {
      const b = sorted[j];
      if (b.start < 0 || b.end < 0) continue;
      if (b.start >= a.end) {
        // Array is sorted by start time; no subsequent interval can overlap `a`
        break;
      }
      const overlapStart = minutesToTime(Math.max(a.start, b.start));
      const overlapEnd = minutesToTime(Math.min(a.end, b.end));
      conflicts.push({
        activityA: a.item.title,
        activityB: b.item.title,
        overlapWindow: `${overlapStart}–${overlapEnd}`,
      });
    }
  }

  return { conflicts, invalidDurations };
}

/** Validates calendar correctness of YYYY-MM-DD without constraining to future-only. */
export function isValidCalendarDate(dateStr: string): boolean {
  const match = ISO_DATE_REGEX.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Validates task dependency graphs:
 * - No duplicate task IDs
 * - No unknown dependency IDs
 * - No self-dependencies or cycles (DFS)
 * - Dependent checklist items do not have due dates earlier than their prerequisites
 * - Checklist due dates are valid calendar dates and not after eventDate
 */
export function validateTaskDependencies(
  mastermind: MastermindOutput,
  workhorse: WorkhorseOutput,
  eventDate?: string
): string[] {
  const errors: string[] = [];
  const taskMap = new Map<string, MastermindOutput["tasks"][number]>();
  for (const task of mastermind.tasks) {
    if (taskMap.has(task.id)) {
      errors.push(`Duplicate task ID "${task.id}" found in Mastermind plan.`);
    } else {
      taskMap.set(task.id, task);
    }
  }

  const checklistByTaskId = new Map<string, WorkhorseOutput["checklist"][number]>();
  for (const item of workhorse.checklist) {
    if (!checklistByTaskId.has(item.taskId)) {
      checklistByTaskId.set(item.taskId, item);
    }
  }

  // 1. Check unknown IDs & self-dependencies
  for (const task of mastermind.tasks) {
    for (const depId of task.dependencies) {
      if (depId === task.id) {
        errors.push(`Task "${task.title}" (${task.id}) cannot depend on itself.`);
      } else if (!taskMap.has(depId)) {
        errors.push(`Task "${task.title}" (${task.id}) depends on unknown task "${depId}".`);
      }
    }
  }

  // 2. Iterative 3-color DFS cycle detection (0=unvisited, 1=visiting, 2=visited)
  // Avoids call-stack overflow on deep graphs and eliminates per-edge array allocations.
  const state = new Map<string, 0 | 1 | 2>();
  const path: string[] = [];
  const stack: { id: string; deps: string[]; depIdx: number }[] = [];

  for (const rootTask of mastermind.tasks) {
    if ((state.get(rootTask.id) ?? 0) !== 0) continue;

    state.set(rootTask.id, 1);
    path.push(rootTask.id);
    stack.push({ id: rootTask.id, deps: rootTask.dependencies, depIdx: 0 });

    let cycleFound = false;
    while (stack.length > 0 && !cycleFound) {
      const frame = stack[stack.length - 1];
      if (frame.depIdx >= frame.deps.length) {
        state.set(frame.id, 2);
        path.pop();
        stack.pop();
        continue;
      }

      const depId = frame.deps[frame.depIdx];
      frame.depIdx += 1;
      const depTask = taskMap.get(depId);
      if (!depTask) continue;

      const depState = state.get(depId) ?? 0;
      if (depState === 1) {
        const cycleStart = path.indexOf(depId);
        const cycleTrail = cycleStart >= 0 ? path.slice(cycleStart) : path;
        errors.push(
          `Circular task dependency detected: ${[...cycleTrail, depId].join(" -> ")}.`
        );
        cycleFound = true;
      } else if (depState === 0) {
        state.set(depId, 1);
        path.push(depId);
        stack.push({ id: depId, deps: depTask.dependencies, depIdx: 0 });
      }
    }

    // Reset transient stack/path state if exited early on cycle detection
    path.length = 0;
    stack.length = 0;
  }

  // 3. Checklist due date validity, eventDate ceiling, and chronological prerequisite respect
  for (const item of workhorse.checklist) {
    if (!isValidCalendarDate(item.dueDate)) {
      errors.push(`Checklist item "${item.title}" has invalid due date "${item.dueDate}".`);
      continue;
    }
    if (eventDate && item.dueDate > eventDate) {
      errors.push(
        `Checklist item "${item.title}" due date (${item.dueDate}) is after event date (${eventDate}).`
      );
    }
    for (const depId of item.dependencies) {
      const prereq = checklistByTaskId.get(depId);
      if (prereq && prereq.dueDate > item.dueDate) {
        errors.push(
          `Checklist item "${item.title}" (${item.dueDate}) is due before prerequisite "${prereq.title}" (${prereq.dueDate}).`
        );
      }
    }
  }

  return errors;
}

/**
 * Runs all mandatory deterministic validation checks independently of AI agents.
 */
export function runDeterministicValidation(
  input: EventInput,
  mastermind: MastermindOutput,
  workhorse: WorkhorseOutput,
  referenceDate: Date = new Date()
): DeterministicCheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const availableCents = toCents(input.totalBudget);
  let hasNegativeBudget = false;
  let allocatedCents = 0;
  let estimatedCents = 0;
  let overEstimatedCount = 0;

  for (const item of workhorse.budgetBreakdown) {
    if (item.allocatedCents < 0 || item.estimatedCents < 0) {
      hasNegativeBudget = true;
    }
    allocatedCents += Math.round(item.allocatedCents);
    estimatedCents += Math.round(item.estimatedCents);
    if (item.estimatedCents > item.allocatedCents) {
      overEstimatedCount += 1;
    }
  }

  const remainingCents = availableCents - allocatedCents;
  const estimatedRemainingCents = availableCents - estimatedCents;

  // Check 1: Allocated and Estimated Budget compliance
  if (hasNegativeBudget) {
    errors.push("Budget categories cannot contain negative allocated or estimated amounts.");
  }

  const allocatedBudgetCompliant =
    !hasNegativeBudget && allocatedCents <= availableCents && allocatedCents > 0;
  if (allocatedCents > availableCents) {
    errors.push(
      `Allocated budget (${allocatedCents} cents) exceeds available budget (${availableCents} cents) by ${allocatedCents - availableCents} cents.`
    );
  } else if (allocatedCents <= 0) {
    errors.push("Allocated budget must be greater than zero.");
  }

  const estimatedBudgetCompliant = !hasNegativeBudget && estimatedCents <= availableCents;
  if (estimatedCents > availableCents) {
    errors.push(
      `Estimated expenses (${estimatedCents} cents) exceed available budget (${availableCents} cents) by ${estimatedCents - availableCents} cents.`
    );
  }

  if (overEstimatedCount > 0) {
    warnings.push(
      `${overEstimatedCount} budget category(s) have estimated costs exceeding their category allocation.`
    );
  }

  // Check 2 & 3: Schedule durations & conflicts
  const { conflicts, invalidDurations } = detectScheduleConflicts(workhorse.schedule);
  for (const d of invalidDurations) errors.push(d);
  for (const c of conflicts) {
    errors.push(
      `Schedule conflict between "${c.activityA}" and "${c.activityB}" during ${c.overlapWindow}.`
    );
  }

  // Check 4: Task dependencies & checklist due dates
  const dependencyErrors = validateTaskDependencies(
    mastermind,
    workhorse,
    input.eventDate
  );
  for (const depErr of dependencyErrors) {
    errors.push(depErr);
  }

  // Check 5 & 6: Date & positive budget/guest count
  const dateCheck = validateEventDate(input.eventDate, referenceDate);
  const inputValid =
    dateCheck.valid && input.guestCount > 0 && Number.isInteger(input.guestCount) && input.totalBudget > 0;
  if (!dateCheck.valid) {
    errors.push(dateCheck.error ?? "Invalid event date.");
  }

  // Check 7: Checklist meaningful descriptions & minimum coverage
  const invalidChecklistItems = workhorse.checklist.filter(
    (item) => item.title.trim().length < 3 || item.description.trim().length < 10
  );
  if (invalidChecklistItems.length > 0) {
    errors.push(
      `${invalidChecklistItems.length} checklist item(s) lack a meaningful title or description.`
    );
  }
  if (workhorse.checklist.length < 4) {
    errors.push(
      `Checklist must contain at least 4 actionable items (currently ${workhorse.checklist.length}).`
    );
  }

  // Check 9: Assumptions & estimated cost per guest communication
  const hasAssumptionsAndCosts =
    mastermind.initialAssumptions.length >= 2 &&
    workhorse.costPerGuestCents >= 0 &&
    workhorse.budgetBreakdown.length >= 3;
  if (!hasAssumptionsAndCosts) {
    errors.push("Plan must clearly document planning assumptions and estimated per-guest costs.");
  }

  // Prep time warning
  if (dateCheck.valid && dateCheck.daysUntilEvent < 7 && input.guestCount >= 100) {
    warnings.push(
      `Tight preparation window: only ${dateCheck.daysUntilEvent} day(s) until event for ${input.guestCount} guests.`
    );
  }

  const checks = [
    {
      id: "budget-limit",
      label: "Allocated budget within available budget",
      passed: allocatedBudgetCompliant,
      details: allocatedBudgetCompliant
        ? `Allocated ${allocatedCents} cents <= available ${availableCents} cents (Remaining: ${remainingCents} cents).`
        : `Allocated ${allocatedCents} cents exceeds available ${availableCents} cents by ${allocatedCents - availableCents} cents.`,
    },
    {
      id: "estimated-budget-limit",
      label: "Estimated expenses within available budget",
      passed: estimatedBudgetCompliant,
      details: estimatedBudgetCompliant
        ? `Estimated ${estimatedCents} cents <= available ${availableCents} cents (Est. remaining: ${estimatedRemainingCents} cents).`
        : `Estimated expenses (${estimatedCents} cents) exceed available budget (${availableCents} cents) by ${estimatedCents - availableCents} cents.`,
    },
    {
      id: "schedule-durations",
      label: "All schedule activities have valid durations",
      passed: invalidDurations.length === 0,
      details:
        invalidDurations.length === 0
          ? `${workhorse.schedule.length} scheduled activities verified.`
          : invalidDurations[0],
    },
    {
      id: "schedule-conflicts",
      label: "Zero overlapping schedule conflicts",
      passed: conflicts.length === 0,
      details:
        conflicts.length === 0
          ? "Chronological schedule is conflict-free."
          : `${conflicts.length} overlap(s) detected.`,
    },
    {
      id: "task-dependencies",
      label: "Task dependencies acyclic and chronologically valid",
      passed: dependencyErrors.length === 0,
      details:
        dependencyErrors.length === 0
          ? `${mastermind.tasks.length} tasks and ${workhorse.checklist.length} checklist items verified.`
          : dependencyErrors[0],
    },
    {
      id: "input-invariants",
      label: "Event date, guest count, and budget invariants valid",
      passed: inputValid,
      details: inputValid
        ? `Event in ${dateCheck.daysUntilEvent} day(s) for ${input.guestCount} guests.`
        : "Input invariant check failed.",
    },
    {
      id: "checklist-quality",
      label: "Checklist items have meaningful descriptions",
      passed: invalidChecklistItems.length === 0 && workhorse.checklist.length >= 4,
      details:
        invalidChecklistItems.length > 0
          ? "Checklist contains incomplete descriptions."
          : workhorse.checklist.length < 4
          ? `Checklist has only ${workhorse.checklist.length} item(s); minimum 4 required.`
          : `${workhorse.checklist.length} actionable checklist items verified.`,
    },
    {
      id: "assumptions-and-cost-visibility",
      label: "Assumptions and per-guest costs documented",
      passed: hasAssumptionsAndCosts,
      details: `${mastermind.initialAssumptions.length} assumptions documented; cost per guest = ${workhorse.costPerGuestCents} cents.`,
    },
  ];

  return {
    passed: errors.length === 0,
    checks,
    errors,
    warnings,
    budgetSummary: {
      availableCents,
      allocatedCents,
      remainingCents,
      estimatedCents,
      estimatedRemainingCents,
      costPerGuestCents: workhorse.costPerGuestCents,
    },
    scheduleConflicts: conflicts,
    dependencyErrors,
  };
}
