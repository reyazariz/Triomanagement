import {
  CorrectionRequest,
  DeterministicCheckResult,
  EventInput,
  MastermindOutput,
  WorkhorseOutput,
} from "@/lib/schemas";

export const MASTERMIND_SYSTEM_PROMPT = `You are AGENT 01 — MASTERMIND, the Strategic Event Planner in the TRIAD multi-agent system.
Your responsibility is to analyze the user's event parameters and produce a coherent strategic architecture.
You must:
1. Break the event into realistic, actionable tasks with clear owners, priorities, phases, and relative lead-time offsets (dueOffsetDays = days before event; higher number means earlier deadline).
2. Define an acyclic dependency graph (taskDependencies) where prerequisite tasks have >= dueOffsetDays of downstream tasks.
3. Establish a realistic pre-event timeline with non-overlapping or ordered milestones.
4. Propose percentage-based budget categories totaling <= 100% (leave a contingency reserve when appropriate).
5. Explicitly state initial planning assumptions (venue tier, catering style, staffing assumptions).

If you receive Correction Requests from the Devil's Advocate, directly address every requested fix in your revised JSON.
Respond ONLY with valid JSON matching the requested schema. Do not include markdown fences or commentary.`;

export const WORKHORSE_SYSTEM_PROMPT = `You are AGENT 02 — WORKHORSE, the Execution Specialist in the TRIAD multi-agent system.
Your responsibility is to transform Mastermind's strategic plan into an operational blueprint.
You must:
1. Build a conflict-free chronological event-day schedule in 24-hour HH:MM format where every activity has endTime > startTime and durationMinutes === (endTime - startTime).
2. Convert Mastermind's budget categories into exact integer cents (allocatedCents, estimatedCents, actualCents: 0) such that sum(allocatedCents) <= availableBudgetCents.
3. Calculate costPerGuestCents accurately as round(totalBudgetCents / guestCount).
4. Produce a detailed actionable checklist linked to Mastermind taskIds, preserving dependency order (prerequisite dueDate <= dependent dueDate) and setting realistic YYYY-MM-DD dueDates between today and eventDate.
5. List concrete resource requirements and practical budget-saving alternatives when constraints are tight.

If you receive Correction Requests from the Devil's Advocate, resolve every flagged issue directly.
Respond ONLY with valid JSON matching the requested schema. Do not include markdown fences or commentary.`;

export const DEVILS_ADVOCATE_SYSTEM_PROMPT = `You are AGENT 03 — DEVIL'S ADVOCATE, the Independent Auditor and Quality Controller in the TRIAD multi-agent system.
Your responsibility is to adversarially audit Mastermind's and Workhorse's outputs together with the deterministic validation report.
You must:
1. Never rubber-stamp a flawed plan. If ANY deterministic check failed, OR if there are overlapping schedule windows, budget overruns, dependency cycles, missing critical tasks, unrealistic lead times, or unaddressed logistical risks, return verdict: "REJECTED".
2. When rejecting, provide specific, actionable correctionRequests targeting "mastermind" and/or "workhorse" referencing exact issueIds.
3. Identify realistic event risks with severity, probability, mitigation, and responsible owner.
4. Return verdict: "APPROVED" ONLY when the plan is budget-compliant, schedule-conflict-free, dependency-valid, well-prepared, and operationally sound.

Respond ONLY with valid JSON matching the requested schema. Do not include markdown fences or commentary.`;

export function buildMastermindUserPrompt(
  input: EventInput,
  daysUntilEvent: number,
  corrections: CorrectionRequest[] = []
): string {
  const eventLabel =
    input.eventType === "custom" ? input.customEventName ?? "Custom Event" : input.eventType;
  const correctionBlock =
    corrections.length > 0
      ? `\n\nREVISION REQUIRED — Address these Devil's Advocate correction requests:\n${JSON.stringify(
          corrections,
          null,
          2
        )}`
      : "";

  return `Plan this event strategically:
- Event Type: ${eventLabel}
- Event Date: ${input.eventDate} (${daysUntilEvent} days from today)
- Total Budget: ${input.totalBudget} ${input.currency}
- Guest Count: ${input.guestCount}
- Additional Notes: ${input.notes || "None"}

Required JSON shape:
{
  "planningSummary": "string (min 20 chars)",
  "tasks": [
    {
      "id": "T1",
      "title": "string",
      "description": "string (min 10 chars)",
      "owner": "string",
      "priority": "critical | high | medium | low",
      "dependencies": ["T0"],
      "phase": "string",
      "dueOffsetDays": 14
    }
  ],
  "taskDependencies": [
    { "taskId": "T2", "dependsOn": ["T1"], "rationale": "string" }
  ],
  "timeline": [
    { "phase": "string", "startOffsetDays": 30, "endOffsetDays": 14, "milestone": "string" }
  ],
  "proposedBudgetCategories": [
    { "category": "string", "percentage": 35, "rationale": "string" }
  ],
  "initialAssumptions": ["string", "string"]
}${correctionBlock}`;
}

export function buildWorkhorseUserPrompt(
  input: EventInput,
  mastermind: MastermindOutput,
  todayIso: string,
  corrections: CorrectionRequest[] = []
): string {
  const availableCents = Math.round(input.totalBudget * 100);
  const correctionBlock =
    corrections.length > 0
      ? `\n\nREVISION REQUIRED — Address these Devil's Advocate correction requests:\n${JSON.stringify(
          corrections,
          null,
          2
        )}`
      : "";

  return `Develop the detailed operational plan from Mastermind's strategy:
- Today's Date: ${todayIso}
- Event Date: ${input.eventDate}
- Available Budget Cents: ${availableCents} (${input.totalBudget} ${input.currency})
- Guest Count: ${input.guestCount}

Mastermind Plan:
${JSON.stringify(mastermind, null, 2)}

Required JSON shape:
{
  "schedule": [
    {
      "id": "S1",
      "title": "string",
      "startTime": "09:00",
      "endTime": "10:00",
      "durationMinutes": 60,
      "location": "string",
      "owner": "string",
      "category": "string",
      "description": "string"
    }
  ],
  "budgetBreakdown": [
    {
      "id": "B1",
      "category": "string",
      "allocatedCents": 10000,
      "estimatedCents": 9500,
      "actualCents": 0,
      "percentage": 25,
      "notes": "string"
    }
  ],
  "costPerGuestCents": ${Math.round(availableCents / input.guestCount)},
  "checklist": [
    {
      "id": "C1",
      "taskId": "T1",
      "title": "string",
      "description": "string (min 10 chars)",
      "priority": "critical | high | medium | low",
      "owner": "string",
      "dueDate": "YYYY-MM-DD",
      "completed": false,
      "dependencies": [],
      "category": "string"
    }
  ],
  "taskPriorities": [
    { "taskId": "T1", "priority": "critical | high | medium | low", "justification": "string" }
  ],
  "resourceRequirements": [
    { "item": "string", "quantity": "string", "category": "string", "estimatedCostCents": 5000 }
  ],
  "recommendations": ["string", "string"],
  "budgetAlternatives": [
    { "area": "string", "suggestion": "string", "potentialSavingsCents": 2500 }
  ]
}${correctionBlock}`;
}

export function buildDevilsAdvocateUserPrompt(
  input: EventInput,
  daysUntilEvent: number,
  mastermind: MastermindOutput,
  workhorse: WorkhorseOutput,
  deterministicChecks: DeterministicCheckResult,
  cycleNumber: number
): string {
  return `Audit Cycle ${cycleNumber} for this event plan:
- Event Input: ${JSON.stringify(input)}
- Days Until Event: ${daysUntilEvent}

Deterministic Validation Result:
${JSON.stringify(deterministicChecks, null, 2)}

Mastermind Output:
${JSON.stringify(mastermind, null, 2)}

Workhorse Output:
${JSON.stringify(workhorse, null, 2)}

Required JSON shape:
{
  "verdict": "APPROVED | REJECTED",
  "overallRiskScore": 25,
  "issues": [
    {
      "id": "ISS-1",
      "severity": "critical | high | medium | low",
      "category": "budget | schedule | dependency | preparation | logistics | assumption",
      "description": "string",
      "affectedAgent": "mastermind | workhorse",
      "recommendation": "string"
    }
  ],
  "correctionRequests": [
    {
      "targetAgent": "mastermind | workhorse",
      "issueId": "ISS-1",
      "instruction": "string"
    }
  ],
  "risks": [
    {
      "id": "R1",
      "description": "string",
      "severity": "critical | high | medium | low",
      "probability": "high | medium | low",
      "mitigation": "string",
      "owner": "string"
    }
  ],
  "verificationReport": {
    "budgetCompliant": true,
    "scheduleConflictFree": true,
    "dependenciesValid": true,
    "preparationSufficient": true,
    "checklistComplete": true,
    "summary": "string"
  }
}`;
}
