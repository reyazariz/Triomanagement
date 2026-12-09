import {
  allocateCentsByPercentages,
  calculateCostPerGuestCents,
  toCents,
} from "@/lib/currency";
import {
  CorrectionRequest,
  EventInput,
  MastermindOutput,
  WorkhorseOutput,
  WorkhorseOutputSchema,
} from "@/lib/schemas";
import { minutesToTime, timeToMinutes } from "@/lib/validation";
import { EVENT_BLUEPRINTS } from "./eventTemplates";
import { callGeminiStructured, isGeminiConfigured } from "./geminiClient";
import { buildWorkhorseUserPrompt, WORKHORSE_SYSTEM_PROMPT } from "./prompts";

export interface WorkhorseRunResult {
  output: WorkhorseOutput;
  source: "gemini" | "deterministic-fallback";
  fallbackReason?: string;
}

/** Shifts an ISO YYYY-MM-DD date backward by `offsetDays`, clamped to >= todayIso. */
function computeDueDate(eventDateStr: string, offsetDays: number, todayIso: string): string {
  const [y, m, d] = eventDateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - Math.max(0, offsetDays));
  const iso = dt.toISOString().slice(0, 10);
  return iso < todayIso ? todayIso : iso;
}

/**
 * Deterministic normalization pass on budget & schedule so even LLM responses
 * adhere strictly to integer-cent limits and chronological schedule invariants.
 */
function sanitizeWorkhorseBudget(
  input: EventInput,
  output: WorkhorseOutput
): WorkhorseOutput {
  const availableCents = toCents(input.totalBudget);
  const costPerGuestCents = calculateCostPerGuestCents(availableCents, input.guestCount);

  let totalAllocated = output.budgetBreakdown.reduce(
    (s, item) => s + Math.round(item.allocatedCents),
    0
  );

  let budgetBreakdown = output.budgetBreakdown.map((item) => ({
    ...item,
    allocatedCents: Math.max(0, Math.round(item.allocatedCents)),
    estimatedCents: Math.max(0, Math.round(item.estimatedCents)),
    actualCents: Math.max(0, Math.round(item.actualCents ?? 0)),
  }));

  // If an LLM output slightly overshot availableCents due to rounding, proportionally normalize
  if (totalAllocated > availableCents && totalAllocated > 0) {
    const weights = budgetBreakdown.map((b) => (b.allocatedCents / totalAllocated) * 100);
    const normalized = allocateCentsByPercentages(availableCents, weights);
    budgetBreakdown = budgetBreakdown.map((item, idx) => ({
      ...item,
      allocatedCents: normalized[idx],
      estimatedCents: Math.min(item.estimatedCents, normalized[idx]),
      percentage: Math.round((normalized[idx] / availableCents) * 1000) / 10,
    }));
    totalAllocated = normalized.reduce((s, v) => s + v, 0);
  }

  return {
    ...output,
    budgetBreakdown,
    costPerGuestCents,
  };
}

function runWorkhorseDeterministic(
  input: EventInput,
  mastermind: MastermindOutput,
  todayIso: string,
  corrections: CorrectionRequest[] = []
): WorkhorseOutput {
  const blueprint = EVENT_BLUEPRINTS[input.eventType];
  const availableCents = toCents(input.totalBudget);
  const costPerGuestCents = calculateCostPerGuestCents(availableCents, input.guestCount);

  // Use Mastermind's proposed categories; inject Contingency if missing and requested
  const categories = [...mastermind.proposedBudgetCategories];
  const needsReserveFix = corrections.some(
    (c) =>
      c.instruction.toLowerCase().includes("contingency") ||
      c.instruction.toLowerCase().includes("budget") ||
      c.instruction.toLowerCase().includes("reserve")
  );
  if (
    needsReserveFix &&
    !categories.some((c) => c.category.toLowerCase().includes("contingency"))
  ) {
    categories.push({
      category: "Contingency Reserve",
      percentage: 8,
      rationale: "Protected buffer added after Devil's Advocate audit.",
    });
  }

  const weights = categories.map((c) => c.percentage);
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const normalizedWeights =
    totalWeight > 100 ? weights.map((w) => (w / totalWeight) * 100) : weights;

  const allocatedPerCategory = allocateCentsByPercentages(
    availableCents,
    normalizedWeights
  );

  const budgetBreakdown = categories.map((cat, idx) => {
    const allocatedCents = allocatedPerCategory[idx] ?? 0;
    // Estimate ~92% of allocated so there is realistic headroom
    const estimatedCents = Math.round(allocatedCents * 0.92);
    const pct =
      availableCents > 0
        ? Math.round((allocatedCents / availableCents) * 1000) / 10
        : 0;
    return {
      id: `B${idx + 1}`,
      category: cat.category,
      allocatedCents,
      estimatedCents,
      actualCents: 0,
      percentage: pct,
      notes: cat.rationale,
    };
  });

  // Build conflict-free chronological schedule from domain blueprint
  // If correction mentions transition/buffer, ensure >= 10 min gap between sessions
  const needsGapBuffer = corrections.some(
    (c) =>
      c.instruction.toLowerCase().includes("gap") ||
      c.instruction.toLowerCase().includes("buffer") ||
      c.instruction.toLowerCase().includes("overlap") ||
      c.instruction.toLowerCase().includes("transition")
  );

  let cursorMinutes = blueprint.daySchedule[0]?.startMinutes ?? 9 * 60;
  const schedule = blueprint.daySchedule.map((item, idx) => {
    const start = idx === 0 ? item.startMinutes : Math.max(item.startMinutes, cursorMinutes);
    const end = start + item.durationMinutes;
    cursorMinutes = end + (needsGapBuffer ? 15 : 0);
    return {
      id: item.id,
      title: item.title,
      startTime: minutesToTime(start),
      endTime: minutesToTime(end),
      durationMinutes: item.durationMinutes,
      location: item.location,
      owner: item.owner,
      category: item.category,
      description: item.description,
    };
  });

  // Sort schedule and verify zero overlap
  for (let i = 1; i < schedule.length; i += 1) {
    const prevEnd = timeToMinutes(schedule[i - 1].endTime);
    const currStart = timeToMinutes(schedule[i].startTime);
    if (currStart < prevEnd) {
      const shiftedStart = prevEnd + 10;
      const shiftedEnd = shiftedStart + schedule[i].durationMinutes;
      schedule[i] = {
        ...schedule[i],
        startTime: minutesToTime(shiftedStart),
        endTime: minutesToTime(shiftedEnd),
      };
    }
  }

  // Convert Mastermind tasks into checklist items with strictly valid dependency dueDates
  const rawChecklist = mastermind.tasks.map((task, idx) => ({
    id: `C${idx + 1}`,
    taskId: task.id,
    title: task.title,
    description: task.description,
    priority: task.priority,
    owner: task.owner,
    dueDate: computeDueDate(input.eventDate, task.dueOffsetDays, todayIso),
    completed: false,
    dependencies: task.dependencies,
    category: task.phase,
  }));

  const byTaskId = new Map(rawChecklist.map((c) => [c.taskId, c]));
  for (let pass = 0; pass < rawChecklist.length; pass += 1) {
    for (const item of rawChecklist) {
      for (const depId of item.dependencies) {
        const prereq = byTaskId.get(depId);
        if (prereq && prereq.dueDate > item.dueDate) {
          item.dueDate = prereq.dueDate;
        }
      }
    }
  }

  const taskPriorities = mastermind.tasks.map((task) => ({
    taskId: task.id,
    priority: task.priority,
    justification:
      task.priority === "critical"
        ? `Blocks downstream dependencies and defines event feasibility in ${task.phase}.`
        : `Supports operational readiness for ${input.guestCount} guests during ${task.phase}.`,
  }));

  const resourceRequirements = blueprint.resources.map((res) => {
    const qty = Math.max(1, Math.ceil(res.baseQty + res.perGuestFactor * input.guestCount));
    // Scale unit cost gently if total budget per guest is lean
    const maxAffordableTotal = Math.round(availableCents * 0.35);
    const rawEstimate = qty * res.unitCostCents;
    const cappedCost = Math.min(rawEstimate, maxAffordableTotal);
    return {
      item: res.item,
      quantity: `${qty} units`,
      category: res.category,
      estimatedCostCents: cappedCost,
    };
  });

  const isTightBudget = costPerGuestCents < 2500; // < $25/guest
  const recommendations = [
    `Maintain a protected ${budgetBreakdown.find((b) => b.category.toLowerCase().includes("contingency"))?.percentage ?? 8}% contingency reserve until 48 hours prior to ${input.eventDate}.`,
    `Assign 1 dedicated check-in coordinator per ${Math.max(50, Math.round(input.guestCount / 4))} guests to avoid arrival bottlenecks.`,
    isTightBudget
      ? "Per-guest allocation is lean: lock fixed-price buffet catering and utilize digital QR passes instead of printed collateral."
      : "Per-guest allocation supports full-service hospitality; confirm vendor SLAs and rain/AV backup clauses in writing.",
  ];

  const budgetAlternatives = [
    {
      area: "Catering & Refreshments",
      suggestion:
        "Switch from plated multi-course service to curated grazing stations or fixed-menu combo packs to cut staffing overhead by 18%.",
      potentialSavingsCents: Math.round(availableCents * 0.08),
    },
    {
      area: "Print & Signage",
      suggestion:
        "Replace single-use printed booklets and badges with QR-linked mobile agendas and reusable lanyards.",
      potentialSavingsCents: Math.round(availableCents * 0.03),
    },
  ];

  return WorkhorseOutputSchema.parse({
    schedule,
    budgetBreakdown,
    costPerGuestCents,
    checklist: rawChecklist,
    taskPriorities,
    resourceRequirements,
    recommendations,
    budgetAlternatives,
  });
}

/**
 * Executes Agent 02 — Workhorse.
 * Translates Mastermind's strategy into concrete schedule, cent-accurate budget, and checklist.
 */
export async function runWorkhorseAgent(options: {
  input: EventInput;
  mastermind: MastermindOutput;
  todayIso: string;
  corrections?: CorrectionRequest[];
  forceDeterministic?: boolean;
  signal?: AbortSignal;
}): Promise<WorkhorseRunResult> {
  const {
    input,
    mastermind,
    todayIso,
    corrections = [],
    forceDeterministic = false,
    signal,
  } = options;

  if (!forceDeterministic && isGeminiConfigured()) {
    const userPrompt = buildWorkhorseUserPrompt(
      input,
      mastermind,
      todayIso,
      corrections
    );
    const geminiResult = await callGeminiStructured({
      systemPrompt: WORKHORSE_SYSTEM_PROMPT,
      userPrompt,
      schema: WorkhorseOutputSchema,
      temperature: 0.25,
      signal,
    });

    if (geminiResult.ok) {
      return {
        output: sanitizeWorkhorseBudget(input, geminiResult.data),
        source: "gemini",
      };
    }

    if (geminiResult.aborted) {
      const abortErr = new Error(geminiResult.reason);
      abortErr.name = "AbortError";
      throw abortErr;
    }

    return {
      output: runWorkhorseDeterministic(input, mastermind, todayIso, corrections),
      source: "deterministic-fallback",
      fallbackReason: geminiResult.reason,
    };
  }

  return {
    output: runWorkhorseDeterministic(input, mastermind, todayIso, corrections),
    source: "deterministic-fallback",
    fallbackReason: forceDeterministic
      ? "Deterministic mode selected."
      : "GEMINI_API_KEY not configured on server.",
  };
}
