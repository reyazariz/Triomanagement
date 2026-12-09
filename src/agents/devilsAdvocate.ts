import {
  AuditIssue,
  CorrectionRequest,
  DeterministicCheckResult,
  DevilsAdvocateOutput,
  DevilsAdvocateOutputSchema,
  EventInput,
  MastermindOutput,
  RiskItem,
  WorkhorseOutput,
} from "@/lib/schemas";
import { timeToMinutes } from "@/lib/validation";
import { EVENT_BLUEPRINTS } from "./eventTemplates";
import { callGeminiStructured, isGeminiConfigured } from "./geminiClient";
import {
  buildDevilsAdvocateUserPrompt,
  DEVILS_ADVOCATE_SYSTEM_PROMPT,
} from "./prompts";

export interface DevilsAdvocateRunResult {
  output: DevilsAdvocateOutput;
  source: "gemini" | "deterministic-fallback";
  fallbackReason?: string;
}

/**
 * Deterministic adversarial auditor for Agent 03 — Devil's Advocate.
 * Checks deterministic invariants plus operational heuristics (contingency reserve,
 * turnaround gaps between schedule blocks, lead-time adequacy).
 */
function runDevilsAdvocateDeterministic(
  input: EventInput,
  daysUntilEvent: number,
  mastermind: MastermindOutput,
  workhorse: WorkhorseOutput,
  deterministicChecks: DeterministicCheckResult,
  cycleNumber: number
): DevilsAdvocateOutput {
  const issues: AuditIssue[] = [];
  const correctionRequests: CorrectionRequest[] = [];
  const blueprint = EVENT_BLUEPRINTS[input.eventType];

  // 1. Convert any deterministic validation failure into a hard rejection issue
  if (!deterministicChecks.passed) {
    deterministicChecks.errors.forEach((err, idx) => {
      const id = `DET-${cycleNumber}-${idx + 1}`;
      const isDependency = err.toLowerCase().includes("depend");
      const isBudget = err.toLowerCase().includes("budget");
      const affectedAgent = isDependency ? "mastermind" : "workhorse";
      issues.push({
        id,
        severity: "critical",
        category: isBudget
          ? "budget"
          : isDependency
          ? "dependency"
          : err.toLowerCase().includes("schedule") || err.toLowerCase().includes("conflict")
          ? "schedule"
          : "logistics",
        description: err,
        affectedAgent,
        recommendation: `Resolve invariant failure: ${err}`,
      });
      correctionRequests.push({
        targetAgent: affectedAgent,
        issueId: id,
        instruction: `Fix mandatory invariant violation: ${err}`,
      });
    });
  }

  // 2. Check for contingency reserve presence (must exist for events >= 20 guests)
  const contingencyItem = workhorse.budgetBreakdown.find((b) =>
    b.category.toLowerCase().includes("contingency")
  );
  if (!contingencyItem && input.guestCount >= 20) {
    const id = `AUD-${cycleNumber}-CONTINGENCY`;
    issues.push({
      id,
      severity: "high",
      category: "budget",
      description:
        "Budget breakdown lacks a dedicated Contingency Reserve category for unforeseen on-site costs.",
      affectedAgent: "workhorse",
      recommendation:
        "Carve out an 8%–10% Contingency Reserve category while remaining within total budget.",
    });
    correctionRequests.push({
      targetAgent: "workhorse",
      issueId: id,
      instruction:
        "Add a Contingency Reserve budget category (8-10%) without exceeding available budget.",
    });
  }

  // 3. Check schedule transition buffers on Cycle 1 for events with >= 50 guests
  // Sort chronologically by startTime before checking adjacent transition gaps
  const chronologicalSchedule = [...workhorse.schedule].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
  );
  let zeroGapPairs = 0;
  for (let i = 1; i < chronologicalSchedule.length; i += 1) {
    const prevEnd = timeToMinutes(chronologicalSchedule[i - 1].endTime);
    const currStart = timeToMinutes(chronologicalSchedule[i].startTime);
    if (prevEnd >= 0 && currStart >= 0 && currStart - prevEnd === 0) {
      zeroGapPairs += 1;
    }
  }
  if (cycleNumber === 1 && input.guestCount >= 50 && zeroGapPairs >= 2) {
    const id = `AUD-${cycleNumber}-TURNOVER`;
    issues.push({
      id,
      severity: "medium",
      category: "schedule",
      description: `${zeroGapPairs} consecutive event-day schedule transitions have 0-minute turnaround buffers for ${input.guestCount} guests.`,
      affectedAgent: "workhorse",
      recommendation:
        "Insert 15-minute transition gaps between consecutive schedule blocks to absorb stage/catering reset delays.",
    });
    correctionRequests.push({
      targetAgent: "workhorse",
      issueId: id,
      instruction:
        "Add 15-minute turnaround buffer gaps between consecutive event-day schedule activities.",
    });
  }

  // 4. Tight preparation lead time warning/risk
  const tightPrep = daysUntilEvent < 7;
  const prepSufficient = daysUntilEvent >= 3 || mastermind.tasks.every((t) => t.dueOffsetDays <= daysUntilEvent);

  const risks: RiskItem[] = [
    ...blueprint.baseRisks.map((r, idx) => ({
      id: `R-${idx + 1}`,
      ...r,
    })),
  ];

  if (tightPrep) {
    risks.push({
      id: `R-${risks.length + 1}`,
      description: `Compressed ${daysUntilEvent}-day runway increases vendor availability and rush-fee risk.`,
      severity: daysUntilEvent <= 2 ? "critical" : "high",
      probability: "high",
      mitigation:
        "Pre-select turnkey venue packages and execute vendor agreements concurrently within 24 hours.",
      owner: mastermind.tasks[0]?.owner ?? "Event Producer",
    });
  }

  if (workhorse.costPerGuestCents < 1500) {
    risks.push({
      id: `R-${risks.length + 1}`,
      description:
        "Low per-guest budget margin leaves minimal tolerance for catering price spikes or extra guests.",
      severity: "high",
      probability: "medium",
      mitigation:
        "Enforce strict RSVP cutoff and adopt the buffet/digital-collateral cost alternatives.",
      owner: "Hospitality Lead",
    });
  }

  const hasCriticalOrActionableRejections =
    !deterministicChecks.passed || correctionRequests.length > 0;
  const verdict = hasCriticalOrActionableRejections ? "REJECTED" : "APPROVED";

  const riskScore = Math.min(
    95,
    Math.max(
      12,
      (deterministicChecks.passed ? 18 : 68) +
        issues.length * 11 +
        (tightPrep ? 15 : 0)
    )
  );

  return DevilsAdvocateOutputSchema.parse({
    verdict,
    overallRiskScore: riskScore,
    issues,
    correctionRequests,
    risks,
    verificationReport: {
      budgetCompliant:
        (deterministicChecks.checks.find((c) => c.id === "budget-limit")?.passed ?? false) &&
        (deterministicChecks.checks.find((c) => c.id === "estimated-budget-limit")?.passed ?? true),
      scheduleConflictFree:
        deterministicChecks.checks.find((c) => c.id === "schedule-conflicts")?.passed ?? false,
      dependenciesValid:
        deterministicChecks.checks.find((c) => c.id === "task-dependencies")?.passed ?? false,
      preparationSufficient: prepSufficient,
      checklistComplete:
        deterministicChecks.checks.find((c) => c.id === "checklist-quality")?.passed ?? false,
      summary:
        verdict === "APPROVED"
          ? `Audit Cycle ${cycleNumber} PASSED: Budget, conflict-free schedule, dependency order, and operational risk mitigations verified.`
          : `Audit Cycle ${cycleNumber} REJECTED: ${issues.length} issue(s) identified requiring targeted revisions before publication.`,
    },
  });
}

/**
 * Executes Agent 03 — Devil's Advocate.
 * Note: Even if Gemini says APPROVED, deterministic validation failures override to REJECTED
 * so an invalid plan can NEVER be falsely approved (Invariant 8).
 */
export async function runDevilsAdvocateAgent(options: {
  input: EventInput;
  daysUntilEvent: number;
  mastermind: MastermindOutput;
  workhorse: WorkhorseOutput;
  deterministicChecks: DeterministicCheckResult;
  cycleNumber: number;
  forceDeterministic?: boolean;
  signal?: AbortSignal;
}): Promise<DevilsAdvocateRunResult> {
  const {
    input,
    daysUntilEvent,
    mastermind,
    workhorse,
    deterministicChecks,
    cycleNumber,
    forceDeterministic = false,
    signal,
  } = options;

  if (!forceDeterministic && isGeminiConfigured()) {
    const userPrompt = buildDevilsAdvocateUserPrompt(
      input,
      daysUntilEvent,
      mastermind,
      workhorse,
      deterministicChecks,
      cycleNumber
    );
    const geminiResult = await callGeminiStructured({
      systemPrompt: DEVILS_ADVOCATE_SYSTEM_PROMPT,
      userPrompt,
      schema: DevilsAdvocateOutputSchema,
      temperature: 0.2,
      signal,
    });

    if (geminiResult.ok) {
      let output = geminiResult.data;
      // Enforce safety gate: AI cannot approve a plan that failed deterministic checks
      if (!deterministicChecks.passed && output.verdict === "APPROVED") {
        const deterministicAudit = runDevilsAdvocateDeterministic(
          input,
          daysUntilEvent,
          mastermind,
          workhorse,
          deterministicChecks,
          cycleNumber
        );
        output = {
          ...output,
          verdict: "REJECTED",
          issues: [...deterministicAudit.issues, ...output.issues],
          correctionRequests: [
            ...deterministicAudit.correctionRequests,
            ...output.correctionRequests,
          ],
          verificationReport: deterministicAudit.verificationReport,
        };
      }
      return {
        output,
        source: "gemini",
      };
    }

    if (geminiResult.aborted) {
      const abortErr = new Error(geminiResult.reason);
      abortErr.name = "AbortError";
      throw abortErr;
    }

    return {
      output: runDevilsAdvocateDeterministic(
        input,
        daysUntilEvent,
        mastermind,
        workhorse,
        deterministicChecks,
        cycleNumber
      ),
      source: "deterministic-fallback",
      fallbackReason: geminiResult.reason,
    };
  }

  return {
    output: runDevilsAdvocateDeterministic(
      input,
      daysUntilEvent,
      mastermind,
      workhorse,
      deterministicChecks,
      cycleNumber
    ),
    source: "deterministic-fallback",
    fallbackReason: forceDeterministic
      ? "Deterministic mode selected."
      : "GEMINI_API_KEY not configured on server.",
  };
}
