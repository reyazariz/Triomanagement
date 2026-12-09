import {
  CorrectionRequest,
  EventInput,
  MastermindOutput,
  MastermindOutputSchema,
} from "@/lib/schemas";
import { EVENT_BLUEPRINTS } from "./eventTemplates";
import { callGeminiStructured, isGeminiConfigured } from "./geminiClient";
import { buildMastermindUserPrompt, MASTERMIND_SYSTEM_PROMPT } from "./prompts";

export interface MastermindRunResult {
  output: MastermindOutput;
  source: "gemini" | "deterministic-fallback";
  fallbackReason?: string;
}

/**
 * Deterministic fallback planner for Agent 01 — Mastermind.
 * Scales lead-times to available daysUntilEvent and adjusts categories if revisions request fixes.
 */
function runMastermindDeterministic(
  input: EventInput,
  daysUntilEvent: number,
  corrections: CorrectionRequest[] = []
): MastermindOutput {
  const blueprint = EVENT_BLUEPRINTS[input.eventType];
  const eventLabel =
    input.eventType === "custom"
      ? input.customEventName?.trim() || blueprint.label
      : blueprint.label;

  // Compress dueOffsetDays proportionally so every task falls strictly between today and eventDate
  const safeWindow = Math.max(0, daysUntilEvent);
  const maxTemplateOffset = Math.max(...blueprint.tasks.map((t) => t.dueOffsetDays), 1);

  const tasks = blueprint.tasks.map((t) => {
    const scaledOffset =
      safeWindow === 0
        ? 0
        : Math.min(
            safeWindow,
            Math.max(0, Math.round((t.dueOffsetDays / maxTemplateOffset) * safeWindow))
          );
    return {
      ...t,
      dueOffsetDays: scaledOffset,
    };
  });

  // Enforce topological dueOffsetDays monotonicity: prerequisite must be due >= dependent offset
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  for (let pass = 0; pass < tasks.length; pass += 1) {
    for (const task of tasks) {
      for (const depId of task.dependencies) {
        const prereq = taskById.get(depId);
        if (prereq && prereq.dueOffsetDays < task.dueOffsetDays) {
          prereq.dueOffsetDays = Math.min(safeWindow, task.dueOffsetDays);
        }
      }
    }
  }

  const taskDependencies = tasks
    .filter((t) => t.dependencies.length > 0)
    .map((t) => ({
      taskId: t.id,
      dependsOn: t.dependencies,
      rationale: `${t.title} requires completion of ${t.dependencies.join(", ")} before execution.`,
    }));

  const timeline = [
    {
      phase: "Phase 1 — Foundation & Venue Lock",
      startOffsetDays: safeWindow,
      endOffsetDays: Math.round(safeWindow * 0.6),
      milestone: `Confirm ${blueprint.defaultVenueStyle.toLowerCase()} and core permits.`,
    },
    {
      phase: "Phase 2 — Vendor & Program Alignment",
      startOffsetDays: Math.round(safeWindow * 0.6),
      endOffsetDays: Math.round(safeWindow * 0.2),
      milestone: `Finalize catering, AV specs, and attendee registration for ${input.guestCount} guests.`,
    },
    {
      phase: "Phase 3 — Final Readiness & Execution",
      startOffsetDays: Math.round(safeWindow * 0.2),
      endOffsetDays: 0,
      milestone: "Complete final soundcheck, vendor confirmation, and event-day delivery.",
    },
  ];

  // Clone proposed categories; if a correction mentions contingency or budget, ensure contingency >= 8%
  const proposedBudgetCategories = blueprint.budgetWeights.map((c) => ({ ...c }));
  const needsContingencyBoost = corrections.some(
    (c) =>
      c.instruction.toLowerCase().includes("contingency") ||
      c.instruction.toLowerCase().includes("reserve")
  );
  if (needsContingencyBoost) {
    const reserve = proposedBudgetCategories.find((c) =>
      c.category.toLowerCase().includes("contingency")
    );
    if (reserve && reserve.percentage < 10) {
      const delta = 10 - reserve.percentage;
      reserve.percentage = 10;
      proposedBudgetCategories[0].percentage = Math.max(
        5,
        proposedBudgetCategories[0].percentage - delta
      );
    }
  }

  const perGuestApprox = Math.round(input.totalBudget / input.guestCount);
  const initialAssumptions = [
    `Venue baseline assumes ${blueprint.defaultVenueStyle} scaled for ${input.guestCount} guests.`,
    `Budget allocation assumes an average ceiling of ${perGuestApprox} ${input.currency} per guest inclusive of contingency.`,
    safeWindow < 14
      ? `Compressed ${safeWindow}-day preparation window requires parallel vendor contracting.`
      : `Standard ${safeWindow}-day lead time supports sequential vendor confirmation and rehearsals.`,
  ];

  if (input.notes && input.notes.trim().length > 0) {
    initialAssumptions.push(`Incorporate organizer guidance: "${input.notes.trim()}".`);
  }

  return MastermindOutputSchema.parse({
    planningSummary: `Strategic blueprint for ${eventLabel} on ${input.eventDate} accommodating ${input.guestCount} guests within ${input.totalBudget} ${input.currency}. Structured across ${tasks.length} dependency-linked tasks and ${proposedBudgetCategories.length} budget categories.`,
    tasks,
    taskDependencies,
    timeline,
    proposedBudgetCategories,
    initialAssumptions,
  });
}

/**
 * Executes Agent 01 — Mastermind.
 * Attempts Gemini structured generation when configured; cleanly falls back on error or absence.
 */
export async function runMastermindAgent(options: {
  input: EventInput;
  daysUntilEvent: number;
  corrections?: CorrectionRequest[];
  forceDeterministic?: boolean;
  signal?: AbortSignal;
}): Promise<MastermindRunResult> {
  const {
    input,
    daysUntilEvent,
    corrections = [],
    forceDeterministic = false,
    signal,
  } = options;

  if (!forceDeterministic && isGeminiConfigured()) {
    const userPrompt = buildMastermindUserPrompt(input, daysUntilEvent, corrections);
    const geminiResult = await callGeminiStructured({
      systemPrompt: MASTERMIND_SYSTEM_PROMPT,
      userPrompt,
      schema: MastermindOutputSchema,
      temperature: 0.25,
      signal,
    });

    if (geminiResult.ok) {
      return {
        output: geminiResult.data,
        source: "gemini",
      };
    }

    if (geminiResult.aborted) {
      const abortErr = new Error(geminiResult.reason);
      abortErr.name = "AbortError";
      throw abortErr;
    }

    return {
      output: runMastermindDeterministic(input, daysUntilEvent, corrections),
      source: "deterministic-fallback",
      fallbackReason: geminiResult.reason,
    };
  }

  return {
    output: runMastermindDeterministic(input, daysUntilEvent, corrections),
    source: "deterministic-fallback",
    fallbackReason: forceDeterministic
      ? "Deterministic mode selected."
      : "GEMINI_API_KEY not configured on server.",
  };
}
