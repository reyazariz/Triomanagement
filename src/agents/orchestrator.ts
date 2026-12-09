import {
  AgentActivityEntry,
  CorrectionRequest,
  EventInput,
  MastermindOutput,
  RevisionCycleRecord,
  StreamEvent,
  VerifiedEventPlan,
  WorkhorseOutput,
} from "@/lib/schemas";
import { runDeterministicValidation, validateEventInput } from "@/lib/validation";
import { runDevilsAdvocateAgent } from "./devilsAdvocate";
import { runMastermindAgent } from "./mastermind";
import { runWorkhorseAgent } from "./workhorse";

export const MAX_REVISION_CYCLES = 3;

export interface AgentRunners {
  mastermind: typeof runMastermindAgent;
  workhorse: typeof runWorkhorseAgent;
  devilsAdvocate: typeof runDevilsAdvocateAgent;
}

const DEFAULT_RUNNERS: AgentRunners = {
  mastermind: runMastermindAgent,
  workhorse: runWorkhorseAgent,
  devilsAdvocate: runDevilsAdvocateAgent,
};

export interface OrchestratorOptions {
  rawInput: unknown;
  referenceDate?: Date;
  forceDeterministic?: boolean;
  signal?: AbortSignal;
  onEvent?: (event: StreamEvent) => void;
  runners?: Partial<AgentRunners>;
}

/**
 * Executes the full TRIAD three-agent planning pipeline with controlled
 * Devil's Advocate rejection/revision loops (maximum 3 cycles).
 */
export async function orchestrateEventPlan(
  options: OrchestratorOptions
): Promise<VerifiedEventPlan> {
  const referenceDate = options.referenceDate ?? new Date();
  const todayIso = referenceDate.toISOString().slice(0, 10);
  const runners: AgentRunners = {
    ...DEFAULT_RUNNERS,
    ...options.runners,
  };

  const inputValidation = validateEventInput(options.rawInput, referenceDate);
  if (!inputValidation.valid) {
    const firstMsg = Object.values(inputValidation.errors)[0] ?? "Invalid event input.";
    throw new Error(firstMsg);
  }

  const input: EventInput = inputValidation.data;
  const daysUntilEvent = inputValidation.daysUntilEvent;
  const activityLog: AgentActivityEntry[] = [];
  const cycles: RevisionCycleRecord[] = [];
  const fallbackReasons = new Set<string>();
  const usedSources = new Set<"gemini" | "deterministic-fallback">();

  const agentStates: Record<
    "mastermind" | "workhorse" | "devils-advocate",
    {
      status: "idle" | "working" | "completed" | "rejected" | "approved";
      currentTask: string;
      progress: number;
    }
  > = {
    mastermind: { status: "idle", currentTask: "Awaiting brief", progress: 0 },
    workhorse: { status: "idle", currentTask: "Awaiting strategy", progress: 0 },
    "devils-advocate": { status: "idle", currentTask: "Awaiting blueprint", progress: 0 },
  };

  const emitUpdate = (
    cycle: number,
    agent: AgentActivityEntry["agent"],
    status: AgentActivityEntry["status"],
    message: string,
    source: AgentActivityEntry["source"],
    progressPercent: number,
    currentTask: string
  ) => {
    const entry: AgentActivityEntry = {
      id: `LOG-${activityLog.length + 1}`,
      timestamp: new Date().toISOString(),
      cycle,
      agent,
      status,
      message,
      source,
    };
    activityLog.push(entry);
    options.onEvent?.({
      type: "agent_update",
      entry,
      progressPercent,
      currentTask,
      agentStates: {
        mastermind: { ...agentStates.mastermind },
        workhorse: { ...agentStates.workhorse },
        "devils-advocate": { ...agentStates["devils-advocate"] },
      },
    });
  };

  let pendingCorrections: CorrectionRequest[] = [];
  let latestMastermind: MastermindOutput | null = null;
  let latestWorkhorse: WorkhorseOutput | null = null;

  for (let cycle = 1; cycle <= MAX_REVISION_CYCLES; cycle += 1) {
    if (options.signal?.aborted) {
      const abortErr = new Error("Planning request was cancelled by the client.");
      abortErr.name = "AbortError";
      throw abortErr;
    }

    const mastermindCorrections = pendingCorrections.filter(
      (c) => c.targetAgent === "mastermind"
    );
    const workhorseCorrections = pendingCorrections.filter(
      (c) => c.targetAgent === "workhorse"
    );

    const shouldRunMastermind = cycle === 1 || mastermindCorrections.length > 0 || !latestMastermind;

    let mastermindResultSource: "gemini" | "deterministic-fallback" = "deterministic-fallback";

    if (shouldRunMastermind) {
      agentStates.mastermind = {
        status: "working",
        currentTask:
          cycle === 1
            ? "Analyzing event scope, tasks & dependencies"
            : `Revising strategy (${mastermindCorrections.length} correction request(s))`,
        progress: 40,
      };
      emitUpdate(
        cycle,
        "mastermind",
        "started",
        cycle === 1
          ? `Mastermind initiated strategic planning for ${input.guestCount} guests.`
          : `Mastermind revising plan from ${mastermindCorrections.length} Devil's Advocate correction(s).`,
        "system",
        Math.min(90, (cycle - 1) * 30 + 8),
        agentStates.mastermind.currentTask
      );

      const mRes = await runners.mastermind({
        input,
        daysUntilEvent,
        corrections: mastermindCorrections,
        forceDeterministic: options.forceDeterministic,
        signal: options.signal,
      });

      latestMastermind = mRes.output;
      mastermindResultSource = mRes.source;
      usedSources.add(mRes.source);
      if (mRes.fallbackReason) {
        fallbackReasons.add(`Mastermind (Cycle ${cycle}): ${mRes.fallbackReason}`);
      }

      agentStates.mastermind = {
        status: "completed",
        currentTask: `Produced ${latestMastermind.tasks.length} tasks & ${latestMastermind.proposedBudgetCategories.length} budget buckets`,
        progress: 100,
      };
      emitUpdate(
        cycle,
        "mastermind",
        "completed",
        `Mastermind delivered ${latestMastermind.tasks.length} dependency-linked tasks across ${latestMastermind.timeline.length} timeline phases (${mRes.source}).`,
        mRes.source,
        Math.min(90, (cycle - 1) * 30 + 14),
        agentStates.mastermind.currentTask
      );
    }

    // AGENT 02 — WORKHORSE
    const shouldRunWorkhorse =
      cycle === 1 || workhorseCorrections.length > 0 || shouldRunMastermind || !latestWorkhorse;

    let workhorseResultSource: "gemini" | "deterministic-fallback" = "deterministic-fallback";

    if (shouldRunWorkhorse && latestMastermind) {
      agentStates.workhorse = {
        status: "working",
        currentTask:
          cycle === 1
            ? "Building schedule, cent-exact budget & checklist"
            : `Applying ${workhorseCorrections.length} operational correction(s)`,
        progress: 45,
      };
      emitUpdate(
        cycle,
        "workhorse",
        "started",
        cycle === 1
          ? "Workhorse translating strategy into chronological schedule and cent-exact budget."
          : `Workhorse re-computing operational blueprint from ${workhorseCorrections.length} correction(s).`,
        "system",
        Math.min(90, (cycle - 1) * 30 + 18),
        agentStates.workhorse.currentTask
      );

      const wRes = await runners.workhorse({
        input,
        mastermind: latestMastermind,
        todayIso,
        corrections: workhorseCorrections,
        forceDeterministic: options.forceDeterministic,
        signal: options.signal,
      });

      latestWorkhorse = wRes.output;
      workhorseResultSource = wRes.source;
      usedSources.add(wRes.source);
      if (wRes.fallbackReason) {
        fallbackReasons.add(`Workhorse (Cycle ${cycle}): ${wRes.fallbackReason}`);
      }

      agentStates.workhorse = {
        status: "completed",
        currentTask: `Scheduled ${latestWorkhorse.schedule.length} blocks; ${latestWorkhorse.checklist.length} checklist items`,
        progress: 100,
      };
      emitUpdate(
        cycle,
        "workhorse",
        "completed",
        `Workhorse finalized ${latestWorkhorse.schedule.length} schedule blocks and ${latestWorkhorse.checklist.length} checklist tasks (${wRes.source}).`,
        wRes.source,
        Math.min(92, (cycle - 1) * 30 + 23),
        agentStates.workhorse.currentTask
      );
    }

    if (!latestMastermind || !latestWorkhorse) {
      throw new Error("Agent pipeline failed to generate Mastermind or Workhorse outputs.");
    }

    // DETERMINISTIC VALIDATION GATE
    const deterministicChecks = runDeterministicValidation(
      input,
      latestMastermind,
      latestWorkhorse,
      referenceDate
    );

    emitUpdate(
      cycle,
      "validator",
      deterministicChecks.passed ? "approved" : "warning",
      deterministicChecks.passed
        ? `Deterministic validator passed all ${deterministicChecks.checks.length} mandatory checks.`
        : `Deterministic validator flagged ${deterministicChecks.errors.length} violation(s).`,
      "system",
      Math.min(94, (cycle - 1) * 30 + 26),
      "Running independent deterministic checks"
    );

    // AGENT 03 — DEVIL'S ADVOCATE
    agentStates["devils-advocate"] = {
      status: "working",
      currentTask: `Auditing Cycle ${cycle} for conflicts, overruns & risks`,
      progress: 50,
    };
    emitUpdate(
      cycle,
      "devils-advocate",
      "started",
      `Devil's Advocate auditing Cycle ${cycle} plan and deterministic check results.`,
      "system",
      Math.min(96, (cycle - 1) * 30 + 28),
      agentStates["devils-advocate"].currentTask
    );

    const daRes = await runners.devilsAdvocate({
      input,
      daysUntilEvent,
      mastermind: latestMastermind,
      workhorse: latestWorkhorse,
      deterministicChecks,
      cycleNumber: cycle,
      forceDeterministic: options.forceDeterministic,
      signal: options.signal,
    });

    usedSources.add(daRes.source);
    if (daRes.fallbackReason) {
      fallbackReasons.add(`Devil's Advocate (Cycle ${cycle}): ${daRes.fallbackReason}`);
    }

    let audit = daRes.output;
    // Hard invariant 8: An unverified plan must never be labelled approved
    if (!deterministicChecks.passed && audit.verdict === "APPROVED") {
      const deterministicIssues = deterministicChecks.errors.map((err, idx) => ({
        id: `GATE-${cycle}-${idx + 1}`,
        severity: "critical" as const,
        category: err.toLowerCase().includes("budget")
          ? ("budget" as const)
          : err.toLowerCase().includes("depend")
          ? ("dependency" as const)
          : ("schedule" as const),
        description: err,
        affectedAgent: err.toLowerCase().includes("depend")
          ? ("mastermind" as const)
          : ("workhorse" as const),
        recommendation: `Resolve deterministic validation failure: ${err}`,
      }));

      const deterministicCorrections = deterministicIssues.map((iss) => ({
        targetAgent: iss.affectedAgent,
        issueId: iss.id,
        instruction: iss.recommendation,
      }));

      audit = {
        ...audit,
        verdict: "REJECTED",
        overallRiskScore: Math.max(audit.overallRiskScore, 70),
        issues: [...deterministicIssues, ...audit.issues],
        correctionRequests: [
          ...deterministicCorrections,
          ...audit.correctionRequests,
        ],
        verificationReport: {
          ...audit.verificationReport,
          budgetCompliant:
            (deterministicChecks.checks.find((c) => c.id === "budget-limit")?.passed ?? false) &&
            (deterministicChecks.checks.find((c) => c.id === "estimated-budget-limit")?.passed ?? false),
          scheduleConflictFree:
            deterministicChecks.checks.find((c) => c.id === "schedule-conflicts")?.passed ?? false,
          dependenciesValid:
            deterministicChecks.checks.find((c) => c.id === "task-dependencies")?.passed ?? false,
          checklistComplete:
            deterministicChecks.checks.find((c) => c.id === "checklist-quality")?.passed ?? false,
          summary: `Cycle ${cycle} OVERRIDDEN to REJECTED by deterministic validation gate (${deterministicChecks.errors.length} violation(s)).`,
        },
      };
    }

    const cycleRecord: RevisionCycleRecord = {
      cycleNumber: cycle,
      mastermind: latestMastermind,
      workhorse: latestWorkhorse,
      deterministicChecks,
      audit,
      sourceByAgent: {
        mastermind: mastermindResultSource,
        workhorse: workhorseResultSource,
        devilsAdvocate: daRes.source,
      },
    };
    cycles.push(cycleRecord);
    options.onEvent?.({ type: "cycle_complete", cycle: cycleRecord });

    if (audit.verdict === "APPROVED" && deterministicChecks.passed) {
      agentStates["devils-advocate"] = {
        status: "approved",
        currentTask: `Approved on Cycle ${cycle} (Risk Score ${audit.overallRiskScore}/100)`,
        progress: 100,
      };
      emitUpdate(
        cycle,
        "devils-advocate",
        "approved",
        `Devil's Advocate APPROVED the plan on Cycle ${cycle}. ${audit.verificationReport.summary}`,
        daRes.source,
        100,
        agentStates["devils-advocate"].currentTask
      );
      break;
    }

    // REJECTED
    agentStates["devils-advocate"] = {
      status: "rejected",
      currentTask: `Rejected Cycle ${cycle}: ${audit.issues.length} issue(s) flagged`,
      progress: 100,
    };
    emitUpdate(
      cycle,
      "devils-advocate",
      "rejected",
      `Devil's Advocate REJECTED Cycle ${cycle} (${audit.issues.length} issue(s)): ${audit.correctionRequests.map((c) => `[${c.targetAgent}] ${c.instruction}`).join("; ")}`,
      daRes.source,
      Math.min(95, cycle * 30),
      agentStates["devils-advocate"].currentTask
    );

    pendingCorrections = audit.correctionRequests;
    if (pendingCorrections.length === 0 && cycle < MAX_REVISION_CYCLES) {
      pendingCorrections = [
        {
          targetAgent: "workhorse",
          issueId: `CYCLE-${cycle}-FALLBACK`,
          instruction: "Re-verify budget limits, schedule turnaround buffers, and task deadlines.",
        },
      ];
    }

    if (cycle === MAX_REVISION_CYCLES) {
      emitUpdate(
        cycle,
        "orchestrator",
        "warning",
        `Maximum revision limit (${MAX_REVISION_CYCLES} cycles) reached. Publishing plan with explicit audit warnings.`,
        "system",
        100,
        "Cycle limit reached"
      );
    }
  }

  const finalCycle = cycles[cycles.length - 1];
  const allApproved =
    finalCycle.audit.verdict === "APPROVED" && finalCycle.deterministicChecks.passed;

  const verificationStatus: VerifiedEventPlan["verificationStatus"] = allApproved
    ? "verified"
    : finalCycle.deterministicChecks.passed
    ? "conditional-warning"
    : "unverified";

  const executionMode: VerifiedEventPlan["executionMode"] =
    usedSources.size === 1 && usedSources.has("gemini")
      ? "gemini"
      : usedSources.has("gemini")
      ? "hybrid"
      : "deterministic-fallback";

  const plan: VerifiedEventPlan = {
    id: `TRIAD-${Date.now().toString(36).toUpperCase()}`,
    input,
    generatedAt: new Date().toISOString(),
    executionMode,
    fallbackReason:
      fallbackReasons.size > 0 ? Array.from(fallbackReasons).join(" | ") : undefined,
    verificationStatus,
    cyclesRun: cycles.length,
    maxCycles: MAX_REVISION_CYCLES,
    mastermind: finalCycle.mastermind,
    workhorse: finalCycle.workhorse,
    audit: finalCycle.audit,
    deterministicChecks: finalCycle.deterministicChecks,
    cycles,
    activityLog,
  };

  options.onEvent?.({ type: "plan_complete", plan });
  return plan;
}
