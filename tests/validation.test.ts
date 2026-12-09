import { describe, expect, it } from "vitest";
import {
  detectScheduleConflicts,
  runDeterministicValidation,
  validateEventDate,
  validateEventInput,
  validateTaskDependencies,
} from "@/lib/validation";
import {
  MastermindOutput,
  MastermindOutputSchema,
  ScheduleActivity,
  WorkhorseOutput,
} from "@/lib/schemas";

const REF_DATE = new Date("2026-06-01T10:00:00Z");

describe("Date & Event Input Validation", () => {
  it("accepts valid future dates and calculates runway days", () => {
    const res = validateEventDate("2026-06-21", REF_DATE);
    expect(res.valid).toBe(true);
    expect(res.daysUntilEvent).toBe(20);
  });

  it("rejects past dates, invalid calendar dates, and far-future dates", () => {
    expect(validateEventDate("2026-05-31", REF_DATE).valid).toBe(false);
    expect(validateEventDate("2026-02-30", REF_DATE).valid).toBe(false);
    expect(validateEventDate("2040-01-01", REF_DATE).valid).toBe(false);
  });

  it("rejects non-positive budgets, zero guests, and missing custom event names", () => {
    const invalidBudget = validateEventInput(
      {
        eventType: "conference",
        eventDate: "2026-07-15",
        totalBudget: 0,
        guestCount: 50,
        currency: "USD",
      },
      REF_DATE
    );
    expect(invalidBudget.valid).toBe(false);

    const invalidGuests = validateEventInput(
      {
        eventType: "workshop",
        eventDate: "2026-07-15",
        totalBudget: 2000,
        guestCount: -2,
        currency: "USD",
      },
      REF_DATE
    );
    expect(invalidGuests.valid).toBe(false);

    const missingCustomName = validateEventInput(
      {
        eventType: "custom",
        customEventName: "",
        eventDate: "2026-07-15",
        totalBudget: 2000,
        guestCount: 25,
        currency: "USD",
      },
      REF_DATE
    );
    expect(missingCustomName.valid).toBe(false);
  });
});

describe("Schedule Conflict & Duration Detection", () => {
  it("flags overlapping activities and invalid durations", () => {
    const schedule: ScheduleActivity[] = [
      {
        id: "S1",
        title: "Opening Keynote",
        startTime: "09:00",
        endTime: "10:30",
        durationMinutes: 90,
        location: "Main Hall",
        owner: "Chair",
        category: "Program",
        description: "Opening remarks and keynote.",
      },
      {
        id: "S2",
        title: "Breakout Panel",
        startTime: "10:00",
        endTime: "11:00",
        durationMinutes: 60,
        location: "Room B",
        owner: "Host",
        category: "Program",
        description: "Interactive panel session.",
      },
    ];

    const res = detectScheduleConflicts(schedule);
    expect(res.conflicts).toHaveLength(1);
    expect(res.conflicts[0].overlapWindow).toBe("10:00–10:30");
    expect(res.invalidDurations).toHaveLength(0);
  });

  it("flags mismatched durationMinutes or endTime <= startTime", () => {
    const schedule: ScheduleActivity[] = [
      {
        id: "S1",
        title: "Broken Slot",
        startTime: "14:00",
        endTime: "13:00",
        durationMinutes: 60,
        location: "Main Hall",
        owner: "Lead",
        category: "Program",
        description: "Invalid end time before start.",
      },
    ];
    const res = detectScheduleConflicts(schedule);
    expect(res.invalidDurations.length).toBeGreaterThan(0);
  });
});

describe("Task Dependencies & Full Deterministic Validation", () => {
  const baseMastermind: MastermindOutput = {
    planningSummary: "Strategic architecture for testing dependency and budget rules.",
    tasks: [
      {
        id: "T1",
        title: "Lock Venue",
        description: "Confirm venue booking and permits with facility manager.",
        owner: "Producer",
        priority: "critical",
        dependencies: [],
        phase: "Foundation",
        dueOffsetDays: 20,
      },
      {
        id: "T2",
        title: "Confirm Catering",
        description: "Finalize catering headcount and allergen menu items.",
        owner: "Hospitality",
        priority: "high",
        dependencies: ["T1"],
        phase: "Logistics",
        dueOffsetDays: 10,
      },
      {
        id: "T3",
        title: "Setup AV",
        description: "Coordinate sound check and projection rig setup.",
        owner: "Tech",
        priority: "high",
        dependencies: ["T1"],
        phase: "Production",
        dueOffsetDays: 5,
      },
      {
        id: "T4",
        title: "Final Dress Rehearsal",
        description: "Conduct full team walkthrough and safety check.",
        owner: "Producer",
        priority: "critical",
        dependencies: ["T2", "T3"],
        phase: "Readiness",
        dueOffsetDays: 1,
      },
    ],
    taskDependencies: [
      { taskId: "T2", dependsOn: ["T1"], rationale: "Requires venue confirmation." },
    ],
    timeline: [
      { phase: "Foundation", startOffsetDays: 20, endOffsetDays: 10, milestone: "Venue signed" },
      { phase: "Execution", startOffsetDays: 10, endOffsetDays: 0, milestone: "Event live" },
    ],
    proposedBudgetCategories: [
      { category: "Venue", percentage: 40, rationale: "Main space rental." },
      { category: "Catering", percentage: 50, rationale: "Meals and beverages." },
      { category: "Contingency Reserve", percentage: 10, rationale: "Reserve buffer." },
    ],
    initialAssumptions: [
      "Indoor venue with power included.",
      "Single-day schedule for 50 guests.",
    ],
  };

  const baseWorkhorse: WorkhorseOutput = {
    schedule: [
      {
        id: "S1",
        title: "Load-in",
        startTime: "08:00",
        endTime: "09:00",
        durationMinutes: 60,
        location: "Hall",
        owner: "Tech",
        category: "Setup",
        description: "Stage and sound load-in.",
      },
      {
        id: "S2",
        title: "Session",
        startTime: "09:15",
        endTime: "11:15",
        durationMinutes: 120,
        location: "Hall",
        owner: "Producer",
        category: "Program",
        description: "Main session.",
      },
      {
        id: "S3",
        title: "Closing",
        startTime: "11:30",
        endTime: "12:00",
        durationMinutes: 30,
        location: "Hall",
        owner: "Producer",
        category: "Wrap",
        description: "Closing remarks.",
      },
    ],
    budgetBreakdown: [
      { id: "B1", category: "Venue", allocatedCents: 200000, estimatedCents: 190000, actualCents: 0, percentage: 40, notes: "Hall rental" },
      { id: "B2", category: "Catering", allocatedCents: 250000, estimatedCents: 240000, actualCents: 0, percentage: 50, notes: "Lunch service" },
      { id: "B3", category: "Contingency Reserve", allocatedCents: 50000, estimatedCents: 0, actualCents: 0, percentage: 10, notes: "Buffer" },
    ],
    costPerGuestCents: 10000,
    checklist: [
      { id: "C1", taskId: "T1", title: "Lock Venue", description: "Sign venue contract and verify fire code.", priority: "critical", owner: "Producer", dueDate: "2026-06-10", completed: false, dependencies: [], category: "Foundation" },
      { id: "C2", taskId: "T2", title: "Confirm Catering", description: "Lock dietary menus with catering team.", priority: "high", owner: "Hospitality", dueDate: "2026-06-15", completed: false, dependencies: ["T1"], category: "Logistics" },
      { id: "C3", taskId: "T3", title: "Setup AV", description: "Confirm audio rig and confidence monitor.", priority: "high", owner: "Tech", dueDate: "2026-06-20", completed: false, dependencies: ["T1"], category: "Production" },
      { id: "C4", taskId: "T4", title: "Final Walkthrough", description: "Run complete cue-to-cue rehearsal.", priority: "critical", owner: "Producer", dueDate: "2026-06-29", completed: false, dependencies: ["T2", "T3"], category: "Readiness" },
    ],
    taskPriorities: [{ taskId: "T1", priority: "critical", justification: "Blocks everything." }],
    resourceRequirements: [
      { item: "Badges", quantity: "55 units", category: "Ops", estimatedCostCents: 5000 },
      { item: "Lunch packs", quantity: "50 units", category: "Catering", estimatedCostCents: 120000 },
    ],
    recommendations: ["Protect 10% contingency until event morning.", "Assign dedicated check-in lead."],
    budgetAlternatives: [],
  };

  it("detects circular dependencies and dueDate order inversions", () => {
    const cyclicMastermind: MastermindOutput = {
      ...baseMastermind,
      tasks: [
        { ...baseMastermind.tasks[0], dependencies: ["T2"] },
        ...baseMastermind.tasks.slice(1),
      ],
    };
    const errors = validateTaskDependencies(cyclicMastermind, baseWorkhorse);
    expect(errors.some((e) => e.includes("Circular"))).toBe(true);

    const invertedWorkhorse: WorkhorseOutput = {
      ...baseWorkhorse,
      checklist: baseWorkhorse.checklist.map((c) =>
        c.taskId === "T2" ? { ...c, dueDate: "2026-06-05" } : c
      ),
    };
    const dateErrors = validateTaskDependencies(baseMastermind, invertedWorkhorse);
    expect(dateErrors.some((e) => e.includes("due before prerequisite"))).toBe(true);
  });

  it("rejects budget overruns and incomplete checklist descriptions in deterministic check", () => {
    const overBudgetWorkhorse: WorkhorseOutput = {
      ...baseWorkhorse,
      budgetBreakdown: baseWorkhorse.budgetBreakdown.map((b, i) =>
        i === 0 ? { ...b, allocatedCents: 400000 } : b
      ),
      checklist: baseWorkhorse.checklist.map((c, i) =>
        i === 0 ? { ...c, description: "short" } : c
      ),
    };

    const result = runDeterministicValidation(
      {
        eventType: "conference",
        eventDate: "2026-06-30",
        totalBudget: 5000,
        guestCount: 50,
        currency: "USD",
      },
      baseMastermind,
      overBudgetWorkhorse,
      REF_DATE
    );

    expect(result.passed).toBe(false);
    expect(result.errors.some((e) => e.includes("exceeds available budget"))).toBe(true);
    expect(result.errors.some((e) => e.includes("lack a meaningful"))).toBe(true);
  });

  it("surfaces estimated budget overruns as failed deterministic checks even when allocated is within budget", () => {
    const estimatedOverrunWorkhorse: WorkhorseOutput = {
      ...baseWorkhorse,
      budgetBreakdown: [
        { id: "B1", category: "Venue", allocatedCents: 200000, estimatedCents: 350000, actualCents: 0, percentage: 40, notes: "Hall rental" },
        { id: "B2", category: "Catering", allocatedCents: 250000, estimatedCents: 260000, actualCents: 0, percentage: 50, notes: "Lunch service" },
        { id: "B3", category: "Contingency Reserve", allocatedCents: 50000, estimatedCents: 0, actualCents: 0, percentage: 10, notes: "Buffer" },
      ],
    };

    const result = runDeterministicValidation(
      {
        eventType: "conference",
        eventDate: "2026-06-30",
        totalBudget: 5000,
        guestCount: 50,
        currency: "USD",
      },
      baseMastermind,
      estimatedOverrunWorkhorse,
      REF_DATE
    );

    expect(result.passed).toBe(false);
    expect(result.budgetSummary.allocatedCents).toBe(500000);
    expect(result.budgetSummary.remainingCents).toBe(0);
    expect(result.budgetSummary.estimatedCents).toBe(610000);
    expect(result.budgetSummary.estimatedRemainingCents).toBe(-110000);
    const estCheck = result.checks.find((c) => c.id === "estimated-budget-limit");
    expect(estCheck?.passed).toBe(false);
    expect(result.errors.some((e) => e.includes("Estimated expenses"))).toBe(true);
  });

  it("rejects checklist due dates scheduled after the event date", () => {
    const lateChecklistWorkhorse: WorkhorseOutput = {
      ...baseWorkhorse,
      checklist: baseWorkhorse.checklist.map((c, idx) =>
        idx === 3 ? { ...c, dueDate: "2026-07-05" } : c
      ),
    };

    const result = runDeterministicValidation(
      {
        eventType: "conference",
        eventDate: "2026-06-30",
        totalBudget: 5000,
        guestCount: 50,
        currency: "USD",
      },
      baseMastermind,
      lateChecklistWorkhorse,
      REF_DATE
    );

    expect(result.passed).toBe(false);
    expect(result.errors.some((e) => e.includes("after event date"))).toBe(true);
  });

  it("validates deep 5,000-node acyclic dependency chains iteratively without stack overflow", () => {
    const deepTasks = Array.from({ length: 5000 }, (_, i) => ({
      id: `T${i + 1}`,
      title: `Task ${i + 1}`,
      description: `Detailed operational step number ${i + 1}.`,
      owner: "Producer",
      priority: "medium" as const,
      dependencies: i === 0 ? [] : [`T${i}`],
      phase: "Execution",
      dueOffsetDays: Math.max(0, 30 - Math.floor(i / 200)),
    }));

    const deepMastermind: MastermindOutput = {
      ...baseMastermind,
      tasks: deepTasks,
    };

    const errors = validateTaskDependencies(deepMastermind, baseWorkhorse);
    expect(errors).toEqual([]);
  });

  it("validates agent schemas strictly", () => {
    expect(MastermindOutputSchema.safeParse({ planningSummary: "too short" }).success).toBe(false);
    expect(MastermindOutputSchema.safeParse(baseMastermind).success).toBe(true);
  });
});
