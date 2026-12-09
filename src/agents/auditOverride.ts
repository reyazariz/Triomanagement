import {
  AuditIssue,
  CorrectionRequest,
  DeterministicCheckResult,
  DevilsAdvocateOutput,
} from "@/lib/schemas";

/**
 * Indexes deterministic check pass/fail flags into an O(1) lookup map.
 */
export function indexDeterministicChecks(
  deterministicChecks: DeterministicCheckResult
): Map<string, boolean> {
  const map = new Map<string, boolean>();
  for (const check of deterministicChecks.checks) {
    map.set(check.id, check.passed);
  }
  return map;
}

/**
 * Converts deterministic validation error strings into structured AuditIssue
 * and CorrectionRequest records routed to the responsible agent.
 */
export function buildDeterministicFailureRecords(
  errors: string[],
  cycleNumber: number,
  idPrefix = "DET"
): { issues: AuditIssue[]; correctionRequests: CorrectionRequest[] } {
  const issues: AuditIssue[] = [];
  const correctionRequests: CorrectionRequest[] = [];

  for (let idx = 0; idx < errors.length; idx += 1) {
    const err = errors[idx];
    const lower = err.toLowerCase();
    const id = `${idPrefix}-${cycleNumber}-${idx + 1}`;
    const isDependency = lower.includes("depend");
    const isBudget = lower.includes("budget");
    const isSchedule = lower.includes("schedule") || lower.includes("conflict");
    const affectedAgent: "mastermind" | "workhorse" = isDependency
      ? "mastermind"
      : "workhorse";

    issues.push({
      id,
      severity: "critical",
      category: isBudget
        ? "budget"
        : isDependency
        ? "dependency"
        : isSchedule
        ? "schedule"
        : "logistics",
      description: err,
      affectedAgent,
      recommendation: `Resolve deterministic validation failure: ${err}`,
    });

    correctionRequests.push({
      targetAgent: affectedAgent,
      issueId: id,
      instruction: `Fix mandatory invariant violation: ${err}`,
    });
  }

  return { issues, correctionRequests };
}

/**
 * Enforces Invariant 8: an unverified plan that failed deterministic checks
 * can never remain APPROVED. Returns a cloned, rejected audit with indexed
 * verificationReport flags and structured correction requests.
 */
export function overrideApprovedAuditWithDeterministicFailures(
  audit: DevilsAdvocateOutput,
  deterministicChecks: DeterministicCheckResult,
  cycleNumber: number
): DevilsAdvocateOutput {
  if (deterministicChecks.passed || audit.verdict !== "APPROVED") {
    return audit;
  }

  const checkPassed = indexDeterministicChecks(deterministicChecks);
  const { issues, correctionRequests } = buildDeterministicFailureRecords(
    deterministicChecks.errors,
    cycleNumber,
    "GATE"
  );

  return {
    ...audit,
    verdict: "REJECTED",
    overallRiskScore: Math.max(audit.overallRiskScore, 70),
    issues: [...issues, ...audit.issues],
    correctionRequests: [...correctionRequests, ...audit.correctionRequests],
    verificationReport: {
      ...audit.verificationReport,
      budgetCompliant:
        (checkPassed.get("budget-limit") ?? false) &&
        (checkPassed.get("estimated-budget-limit") ?? false),
      scheduleConflictFree: checkPassed.get("schedule-conflicts") ?? false,
      dependenciesValid: checkPassed.get("task-dependencies") ?? false,
      checklistComplete: checkPassed.get("checklist-quality") ?? false,
      summary: `Cycle ${cycleNumber} OVERRIDDEN to REJECTED by deterministic validation gate (${deterministicChecks.errors.length} violation(s)).`,
    },
  };
}
