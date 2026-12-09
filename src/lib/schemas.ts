import { z } from "zod";

export const EventTypeSchema = z.enum([
  "college-fest",
  "workshop",
  "birthday",
  "conference",
  "wedding",
  "custom",
]);

export type EventType = z.infer<typeof EventTypeSchema>;

export const CurrencySchema = z.enum(["USD", "INR", "EUR", "GBP"]).default("USD");

export const PrioritySchema = z.enum(["critical", "high", "medium", "low"]);
export type Priority = z.infer<typeof PrioritySchema>;

export const SeveritySchema = z.enum(["critical", "high", "medium", "low"]);
export type Severity = z.infer<typeof SeveritySchema>;

export const EventInputSchema = z
  .object({
    eventType: EventTypeSchema,
    customEventName: z.string().trim().max(80).optional(),
    eventDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Event date must use YYYY-MM-DD format."),
    totalBudget: z
      .number({ invalid_type_error: "Total budget must be a valid number." })
      .finite("Total budget must be finite.")
      .min(50, "Total budget must be at least 50.")
      .max(100_000_000, "Total budget exceeds supported limit."),
    guestCount: z
      .number({ invalid_type_error: "Guest count must be a valid number." })
      .int("Guest count must be a whole number.")
      .min(1, "At least 1 guest is required.")
      .max(100_000, "Guest count exceeds supported limit."),
    currency: CurrencySchema,
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.eventType === "custom" && (!data.customEventName || data.customEventName.trim().length < 2)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["customEventName"],
        message: "Please specify a name for your custom event (at least 2 characters).",
      });
    }
  });

export type EventInput = z.infer<typeof EventInputSchema>;

// ---------------- AGENT 01: MASTERMIND ----------------

export const MastermindTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(3),
  description: z.string().min(10),
  owner: z.string().min(2),
  priority: PrioritySchema,
  dependencies: z.array(z.string()),
  phase: z.string().min(2),
  dueOffsetDays: z.number().int().min(0),
});

export const MastermindOutputSchema = z.object({
  planningSummary: z.string().min(20),
  tasks: z.array(MastermindTaskSchema).min(4),
  taskDependencies: z.array(
    z.object({
      taskId: z.string().min(1),
      dependsOn: z.array(z.string()),
      rationale: z.string().min(5),
    })
  ),
  timeline: z
    .array(
      z.object({
        phase: z.string().min(2),
        startOffsetDays: z.number().int().min(0),
        endOffsetDays: z.number().int().min(0),
        milestone: z.string().min(5),
      })
    )
    .min(2),
  proposedBudgetCategories: z
    .array(
      z.object({
        category: z.string().min(2),
        percentage: z.number().min(1).max(100),
        rationale: z.string().min(5),
      })
    )
    .min(3),
  initialAssumptions: z.array(z.string().min(5)).min(2),
});

export type MastermindTask = z.infer<typeof MastermindTaskSchema>;
export type MastermindOutput = z.infer<typeof MastermindOutputSchema>;

// ---------------- AGENT 02: WORKHORSE ----------------

export const ScheduleActivitySchema = z.object({
  id: z.string().min(1),
  title: z.string().min(2),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24h HH:MM format."),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24h HH:MM format."),
  durationMinutes: z.number().int().positive(),
  location: z.string().min(2),
  owner: z.string().min(2),
  category: z.string().min(2),
  description: z.string().min(5),
});

export const BudgetItemSchema = z.object({
  id: z.string().min(1),
  category: z.string().min(2),
  allocatedCents: z.number().int().nonnegative(),
  estimatedCents: z.number().int().nonnegative(),
  actualCents: z.number().int().nonnegative().default(0),
  percentage: z.number().min(0).max(100),
  notes: z.string().min(3),
});

export const ChecklistItemSchema = z.object({
  id: z.string().min(1),
  taskId: z.string().min(1),
  title: z.string().min(3),
  description: z.string().min(10),
  priority: PrioritySchema,
  owner: z.string().min(2),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  completed: z.boolean().default(false),
  dependencies: z.array(z.string()),
  category: z.string().min(2),
});

export const WorkhorseOutputSchema = z.object({
  schedule: z.array(ScheduleActivitySchema).min(3),
  budgetBreakdown: z.array(BudgetItemSchema).min(3),
  costPerGuestCents: z.number().int().nonnegative(),
  checklist: z.array(ChecklistItemSchema).min(4),
  taskPriorities: z.array(
    z.object({
      taskId: z.string().min(1),
      priority: PrioritySchema,
      justification: z.string().min(5),
    })
  ),
  resourceRequirements: z
    .array(
      z.object({
        item: z.string().min(2),
        quantity: z.string().min(1),
        category: z.string().min(2),
        estimatedCostCents: z.number().int().nonnegative(),
      })
    )
    .min(2),
  recommendations: z.array(z.string().min(5)).min(2),
  budgetAlternatives: z.array(
    z.object({
      area: z.string().min(2),
      suggestion: z.string().min(8),
      potentialSavingsCents: z.number().int().nonnegative(),
    })
  ),
});

export type ScheduleActivity = z.infer<typeof ScheduleActivitySchema>;
export type BudgetItem = z.infer<typeof BudgetItemSchema>;
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;
export type WorkhorseOutput = z.infer<typeof WorkhorseOutputSchema>;

// ---------------- AGENT 03: DEVIL'S ADVOCATE ----------------

export const AuditIssueSchema = z.object({
  id: z.string().min(1),
  severity: SeveritySchema,
  category: z.enum([
    "budget",
    "schedule",
    "dependency",
    "preparation",
    "logistics",
    "assumption",
  ]),
  description: z.string().min(10),
  affectedAgent: z.enum(["mastermind", "workhorse"]),
  recommendation: z.string().min(8),
});

export const CorrectionRequestSchema = z.object({
  targetAgent: z.enum(["mastermind", "workhorse"]),
  issueId: z.string().min(1),
  instruction: z.string().min(10),
});

export const RiskItemSchema = z.object({
  id: z.string().min(1),
  description: z.string().min(10),
  severity: SeveritySchema,
  probability: z.enum(["high", "medium", "low"]),
  mitigation: z.string().min(8),
  owner: z.string().min(2),
});

export const DevilsAdvocateOutputSchema = z.object({
  verdict: z.enum(["APPROVED", "REJECTED"]),
  overallRiskScore: z.number().min(0).max(100),
  issues: z.array(AuditIssueSchema),
  correctionRequests: z.array(CorrectionRequestSchema),
  risks: z.array(RiskItemSchema).min(2),
  verificationReport: z.object({
    budgetCompliant: z.boolean(),
    scheduleConflictFree: z.boolean(),
    dependenciesValid: z.boolean(),
    preparationSufficient: z.boolean(),
    checklistComplete: z.boolean(),
    summary: z.string().min(15),
  }),
});

export type AuditIssue = z.infer<typeof AuditIssueSchema>;
export type CorrectionRequest = z.infer<typeof CorrectionRequestSchema>;
export type RiskItem = z.infer<typeof RiskItemSchema>;
export type DevilsAdvocateOutput = z.infer<typeof DevilsAdvocateOutputSchema>;

// ---------------- DETERMINISTIC VALIDATION & PIPELINE ----------------

export interface DeterministicCheckResult {
  passed: boolean;
  checks: {
    id: string;
    label: string;
    passed: boolean;
    details: string;
  }[];
  errors: string[];
  warnings: string[];
  budgetSummary: {
    availableCents: number;
    allocatedCents: number;
    remainingCents: number;
    estimatedCents: number;
    estimatedRemainingCents: number;
    costPerGuestCents: number;
  };
  scheduleConflicts: {
    activityA: string;
    activityB: string;
    overlapWindow: string;
  }[];
  dependencyErrors: string[];
}

export interface AgentActivityEntry {
  id: string;
  timestamp: string;
  cycle: number;
  agent: "mastermind" | "workhorse" | "devils-advocate" | "validator" | "orchestrator";
  status: "started" | "in-progress" | "completed" | "rejected" | "approved" | "warning";
  message: string;
  source: "gemini" | "deterministic-fallback" | "system";
}

export interface RevisionCycleRecord {
  cycleNumber: number;
  mastermind: MastermindOutput;
  workhorse: WorkhorseOutput;
  deterministicChecks: DeterministicCheckResult;
  audit: DevilsAdvocateOutput;
  sourceByAgent: {
    mastermind: "gemini" | "deterministic-fallback";
    workhorse: "gemini" | "deterministic-fallback";
    devilsAdvocate: "gemini" | "deterministic-fallback";
  };
}

export const VerificationStatusSchema = z.enum([
  "verified",
  "needs-re-audit",
  "conditional-warning",
  "unverified",
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export interface VerifiedEventPlan {
  id: string;
  input: EventInput;
  generatedAt: string;
  executionMode: "gemini" | "hybrid" | "deterministic-fallback";
  fallbackReason?: string;
  verificationStatus: VerificationStatus;
  editedAt?: string;
  editedAreas?: ("budget" | "schedule" | "checklist")[];
  cyclesRun: number;
  maxCycles: number;
  mastermind: MastermindOutput;
  workhorse: WorkhorseOutput;
  audit: DevilsAdvocateOutput;
  deterministicChecks: DeterministicCheckResult;
  cycles: RevisionCycleRecord[];
  activityLog: AgentActivityEntry[];
}

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.string(),
  geminiConfigured: z.boolean(),
  timestamp: z.string(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const DeterministicCheckResultSchema = z.object({
  passed: z.boolean(),
  checks: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      passed: z.boolean(),
      details: z.string(),
    })
  ),
  errors: z.array(z.string()),
  warnings: z.array(z.string()),
  budgetSummary: z.object({
    availableCents: z.number(),
    allocatedCents: z.number(),
    remainingCents: z.number(),
    estimatedCents: z.number(),
    estimatedRemainingCents: z.number(),
    costPerGuestCents: z.number(),
  }),
  scheduleConflicts: z.array(
    z.object({
      activityA: z.string(),
      activityB: z.string(),
      overlapWindow: z.string(),
    })
  ),
  dependencyErrors: z.array(z.string()),
});

export const AgentActivityEntrySchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  cycle: z.number().int().positive(),
  agent: z.enum([
    "mastermind",
    "workhorse",
    "devils-advocate",
    "validator",
    "orchestrator",
  ]),
  status: z.enum([
    "started",
    "in-progress",
    "completed",
    "rejected",
    "approved",
    "warning",
  ]),
  message: z.string(),
  source: z.enum(["gemini", "deterministic-fallback", "system"]),
});

export const RevisionCycleRecordSchema = z.object({
  cycleNumber: z.number().int().positive(),
  mastermind: MastermindOutputSchema,
  workhorse: WorkhorseOutputSchema,
  deterministicChecks: DeterministicCheckResultSchema,
  audit: DevilsAdvocateOutputSchema,
  sourceByAgent: z.object({
    mastermind: z.enum(["gemini", "deterministic-fallback"]),
    workhorse: z.enum(["gemini", "deterministic-fallback"]),
    devilsAdvocate: z.enum(["gemini", "deterministic-fallback"]),
  }),
});

export const VerifiedEventPlanSchema = z.object({
  id: z.string().min(1),
  input: EventInputSchema,
  generatedAt: z.string(),
  executionMode: z.enum(["gemini", "hybrid", "deterministic-fallback"]),
  fallbackReason: z.string().optional(),
  verificationStatus: VerificationStatusSchema,
  editedAt: z.string().optional(),
  editedAreas: z.array(z.enum(["budget", "schedule", "checklist"])).optional(),
  cyclesRun: z.number().int().positive(),
  maxCycles: z.number().int().positive(),
  mastermind: MastermindOutputSchema,
  workhorse: WorkhorseOutputSchema,
  audit: DevilsAdvocateOutputSchema,
  deterministicChecks: DeterministicCheckResultSchema,
  cycles: z.array(RevisionCycleRecordSchema),
  activityLog: z.array(AgentActivityEntrySchema),
});

export const AgentLiveStateSchema = z.object({
  status: z.enum(["idle", "working", "completed", "rejected", "approved"]),
  currentTask: z.string(),
  progress: z.number().min(0).max(100),
});

export const StreamEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("agent_update"),
    entry: AgentActivityEntrySchema,
    progressPercent: z.number().min(0).max(100),
    currentTask: z.string(),
    agentStates: z.object({
      mastermind: AgentLiveStateSchema,
      workhorse: AgentLiveStateSchema,
      "devils-advocate": AgentLiveStateSchema,
    }),
  }),
  z.object({
    type: z.literal("cycle_complete"),
    cycle: RevisionCycleRecordSchema,
  }),
  z.object({
    type: z.literal("plan_complete"),
    plan: VerifiedEventPlanSchema,
  }),
  z.object({
    type: z.literal("error"),
    message: z.string(),
  }),
]);

export type StreamEvent = z.infer<typeof StreamEventSchema>;
