"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AgentActivityEntry,
  ChecklistItem,
  EventInput,
  RevisionCycleRecord,
  ScheduleActivity,
  VerifiedEventPlan,
} from "./schemas";
import { toCents, calculateCostPerGuestCents } from "./currency";
import { readNdjsonPlanStream } from "./ndjsonStream";
import {
  runDeterministicValidation,
  timeToMinutes,
} from "./validation";

export type AgentKey = "mastermind" | "workhorse" | "devils-advocate";

export type AgentLiveState = {
  status: "idle" | "working" | "completed" | "rejected" | "approved";
  currentTask: string;
  progress: number;
};

export interface ToastMessage {
  id: string;
  type: "success" | "warning" | "error" | "info";
  title: string;
  description?: string;
}

interface PlanContextValue {
  draftInput: EventInput;
  setDraftInput: React.Dispatch<React.SetStateAction<EventInput>>;
  plan: VerifiedEventPlan | null;
  isExecuting: boolean;
  executionError: string | null;
  progressPercent: number;
  currentStepLabel: string;
  liveLogs: AgentActivityEntry[];
  liveCycles: RevisionCycleRecord[];
  agentStates: Record<AgentKey, AgentLiveState>;
  startPlanning: (input: EventInput, forceDeterministic?: boolean) => Promise<VerifiedEventPlan | null>;
  updateBudgetItem: (id: string, allocatedCents: number, estimatedCents?: number) => void;
  toggleChecklistItem: (id: string) => void;
  updateChecklistItem: (id: string, patch: Partial<ChecklistItem>) => void;
  addChecklistItem: (item: Omit<ChecklistItem, "id">) => void;
  deleteChecklistItem: (id: string) => void;
  updateScheduleActivity: (id: string, patch: Partial<ScheduleActivity>) => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
  theme: "dark" | "light";
  toggleTheme: () => void;
}

const STORAGE_PLAN_KEY = "triad_verified_plan_v1";
const STORAGE_INPUT_KEY = "triad_draft_input_v1";
const STORAGE_THEME_KEY = "triad_theme_v1";

function getDefaultFutureDate(daysAhead = 30): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

const INITIAL_INPUT: EventInput = {
  eventType: "conference",
  customEventName: "",
  eventDate: getDefaultFutureDate(30),
  totalBudget: 12000,
  guestCount: 150,
  currency: "USD",
  notes: "",
};

const INITIAL_AGENT_STATES: Record<AgentKey, AgentLiveState> = {
  mastermind: { status: "idle", currentTask: "Awaiting event brief", progress: 0 },
  workhorse: { status: "idle", currentTask: "Awaiting strategy", progress: 0 },
  "devils-advocate": { status: "idle", currentTask: "Awaiting operational blueprint", progress: 0 },
};

const PlanContext = createContext<PlanContextValue | null>(null);

export function PlanProvider({ children }: { children: React.ReactNode }) {
  const [draftInput, setDraftInput] = useState<EventInput>(INITIAL_INPUT);
  const [plan, setPlan] = useState<VerifiedEventPlan | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [executionError, setExecutionError] = useState<string | null>(null);
  const [progressPercent, setProgressPercent] = useState(0);
  const [currentStepLabel, setCurrentStepLabel] = useState("Ready to initiate planning");
  const [liveLogs, setLiveLogs] = useState<AgentActivityEntry[]>([]);
  const [liveCycles, setLiveCycles] = useState<RevisionCycleRecord[]>([]);
  const [agentStates, setAgentStates] = useState<Record<AgentKey, AgentLiveState>>(
    INITIAL_AGENT_STATES
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  const activeAbortRef = useRef<AbortController | null>(null);

  // Hydrate persisted state cleanly on client mount
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(STORAGE_THEME_KEY);
      if (savedTheme === "light" || savedTheme === "dark") {
        setTheme(savedTheme);
        document.documentElement.setAttribute("data-theme", savedTheme);
      } else {
        document.documentElement.setAttribute("data-theme", "dark");
      }

      const savedInput = localStorage.getItem(STORAGE_INPUT_KEY);
      if (savedInput) {
        const parsed = JSON.parse(savedInput) as EventInput;
        if (parsed && parsed.eventType) setDraftInput(parsed);
      }

      const savedPlan = localStorage.getItem(STORAGE_PLAN_KEY);
      if (savedPlan) {
        const parsedPlan = JSON.parse(savedPlan) as VerifiedEventPlan;
        if (parsedPlan && parsedPlan.workhorse && parsedPlan.audit) {
          setPlan(parsedPlan);
          setLiveLogs(parsedPlan.activityLog ?? []);
          setLiveCycles(parsedPlan.cycles ?? []);
          setProgressPercent(100);
          setAgentStates({
            mastermind: { status: "completed", currentTask: "Strategy finalized", progress: 100 },
            workhorse: { status: "completed", currentTask: "Execution blueprint finalized", progress: 100 },
            "devils-advocate": {
              status: parsedPlan.audit.verdict === "APPROVED" ? "approved" : "rejected",
              currentTask:
                parsedPlan.audit.verdict === "APPROVED"
                  ? "Plan verified & approved"
                  : "Published with audit warnings",
              progress: 100,
            },
          });
        }
      }
    } catch {
      // Ignore corrupt local storage
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_INPUT_KEY, JSON.stringify(draftInput));
    } catch {
      // Ignore storage quota errors
    }
  }, [draftInput]);

  useEffect(() => {
    if (!plan) return;
    try {
      localStorage.setItem(STORAGE_PLAN_KEY, JSON.stringify(plan));
    } catch {
      // Ignore storage quota errors
    }
  }, [plan]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      setTimeout(() => {
        dismissToast(id);
      }, 4500);
    },
    [dismissToast]
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try {
        localStorage.setItem(STORAGE_THEME_KEY, next);
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const startPlanning = useCallback(
    async (input: EventInput, forceDeterministic = false): Promise<VerifiedEventPlan | null> => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
      }
      const controller = new AbortController();
      activeAbortRef.current = controller;

      setDraftInput(input);
      setIsExecuting(true);
      setExecutionError(null);
      setProgressPercent(4);
      setCurrentStepLabel("Dispatching event brief to TRIAD agents");
      setLiveLogs([]);
      setLiveCycles([]);
      setAgentStates({
        mastermind: { status: "working", currentTask: "Preparing strategic brief", progress: 15 },
        workhorse: { status: "idle", currentTask: "Waiting for Mastermind", progress: 0 },
        "devils-advocate": { status: "idle", currentTask: "Waiting for Workhorse", progress: 0 },
      });

      try {
        const response = await fetch("/api/plan", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/x-ndjson",
          },
          body: JSON.stringify({ ...input, forceDeterministic }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          const errJson = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `Request failed with status ${response.status}.`);
        }

        const completedPlan = await readNdjsonPlanStream(response.body, {
          signal: controller.signal,
          onEvent: (event) => {
            if (event.type === "agent_update") {
              setLiveLogs((prev) => [...prev, event.entry]);
              setProgressPercent(event.progressPercent);
              setCurrentStepLabel(event.currentTask);
              setAgentStates(event.agentStates);
            } else if (event.type === "cycle_complete") {
              setLiveCycles((prev) => [...prev, event.cycle]);
            } else if (event.type === "plan_complete") {
              setPlan(event.plan);
              setProgressPercent(100);
              setCurrentStepLabel(
                event.plan.verificationStatus === "verified"
                  ? "Verified & approved by Devil's Advocate"
                  : "Completed with verification notices"
              );
            }
          },
        });

        pushToast({
          type: completedPlan.verificationStatus === "verified" ? "success" : "warning",
          title:
            completedPlan.verificationStatus === "verified"
              ? "Event plan verified"
              : "Plan completed with audit warnings",
          description: `Completed in ${completedPlan.cyclesRun} cycle(s) via ${completedPlan.executionMode}.`,
        });
        return completedPlan;
      } catch (err) {
        if ((err as Error)?.name === "AbortError") {
          setCurrentStepLabel("Planning request cancelled");
          setAgentStates(INITIAL_AGENT_STATES);
          return null;
        }
        const msg = err instanceof Error ? err.message : "Failed to generate event plan.";
        setExecutionError(msg);
        setCurrentStepLabel("Execution interrupted or failed");
        setAgentStates((prev) => ({
          mastermind:
            prev.mastermind.status === "working"
              ? { status: "idle", currentTask: "Execution interrupted", progress: 0 }
              : prev.mastermind,
          workhorse:
            prev.workhorse.status === "working"
              ? { status: "idle", currentTask: "Execution interrupted", progress: 0 }
              : prev.workhorse,
          "devils-advocate":
            prev["devils-advocate"].status === "working"
              ? { status: "rejected", currentTask: "Verification aborted", progress: 0 }
              : prev["devils-advocate"],
        }));
        pushToast({ type: "error", title: "Planning failed", description: msg });
        return null;
      } finally {
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
        }
        setIsExecuting(false);
      }
    },
    [pushToast]
  );

  const updateBudgetItem = useCallback(
    (id: string, allocatedCents: number, estimatedCents?: number) => {
      setPlan((prev) => {
        if (!prev) return prev;
        const safeAllocated = Math.max(0, Math.round(allocatedCents));
        const availableCents = toCents(prev.input.totalBudget);
        const updatedBreakdown = prev.workhorse.budgetBreakdown.map((item) => {
          if (item.id !== id) return item;
          const nextEstimated =
            estimatedCents !== undefined ? Math.max(0, Math.round(estimatedCents)) : item.estimatedCents;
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
        const totalEstimated = updatedBreakdown.reduce((s, b) => s + b.estimatedCents, 0);
        const allocatedOver = totalAllocated > availableCents;
        const estimatedOver = totalEstimated > availableCents;

        if (allocatedOver || estimatedOver) {
          pushToast({
            type: "warning",
            title: "Budget ceiling exceeded",
            description: allocatedOver
              ? "Allocated total exceeds your configured event budget."
              : "Estimated expenses exceed your configured event budget.",
          });
        }

        const nextCostPerGuest = calculateCostPerGuestCents(
          totalAllocated,
          prev.input.guestCount
        );
        const nextWorkhorse = {
          ...prev.workhorse,
          budgetBreakdown: updatedBreakdown,
          costPerGuestCents: nextCostPerGuest,
        };
        const nextChecks = runDeterministicValidation(
          prev.input,
          prev.mastermind,
          nextWorkhorse
        );
        const nextStatus: VerifiedEventPlan["verificationStatus"] = !nextChecks.passed
          ? "unverified"
          : prev.audit.verdict === "APPROVED"
          ? "verified"
          : "conditional-warning";

        return {
          ...prev,
          verificationStatus: nextStatus,
          workhorse: nextWorkhorse,
          deterministicChecks: nextChecks,
        };
      });
    },
    [pushToast]
  );

  const toggleChecklistItem = useCallback((id: string) => {
    setPlan((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        workhorse: {
          ...prev.workhorse,
          checklist: prev.workhorse.checklist.map((item) =>
            item.id === id ? { ...item, completed: !item.completed } : item
          ),
        },
      };
    });
  }, []);

  const updateChecklistItem = useCallback((id: string, patch: Partial<ChecklistItem>) => {
    setPlan((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        workhorse: {
          ...prev.workhorse,
          checklist: prev.workhorse.checklist.map((item) =>
            item.id === id ? { ...item, ...patch } : item
          ),
        },
      };
    });
  }, []);

  const addChecklistItem = useCallback((item: Omit<ChecklistItem, "id">) => {
    setPlan((prev) => {
      if (!prev) return prev;
      const newItem: ChecklistItem = {
        ...item,
        id: `C-${Date.now().toString(36)}`,
      };
      return {
        ...prev,
        workhorse: {
          ...prev.workhorse,
          checklist: [...prev.workhorse.checklist, newItem],
        },
      };
    });
  }, []);

  const deleteChecklistItem = useCallback(
    (id: string) => {
      setPlan((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          workhorse: {
            ...prev.workhorse,
            checklist: prev.workhorse.checklist.filter((item) => item.id !== id),
          },
        };
      });
      pushToast({
        type: "info",
        title: "Task removed",
        description: "Checklist updated after hold-to-delete confirmation.",
      });
    },
    [pushToast]
  );

  const updateScheduleActivity = useCallback(
    (id: string, patch: Partial<ScheduleActivity>) => {
      setPlan((prev) => {
        if (!prev) return prev;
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

        const nextWorkhorse = {
          ...prev.workhorse,
          schedule: nextSchedule,
        };
        const nextChecks = runDeterministicValidation(
          prev.input,
          prev.mastermind,
          nextWorkhorse
        );

        if (nextChecks.scheduleConflicts.length > 0) {
          pushToast({
            type: "warning",
            title: "Schedule conflict detected",
            description: `${nextChecks.scheduleConflicts[0].activityA} overlaps ${nextChecks.scheduleConflicts[0].activityB} (${nextChecks.scheduleConflicts[0].overlapWindow}).`,
          });
        }

        const nextStatus: VerifiedEventPlan["verificationStatus"] = !nextChecks.passed
          ? "unverified"
          : prev.audit.verdict === "APPROVED"
          ? "verified"
          : "conditional-warning";

        return {
          ...prev,
          verificationStatus: nextStatus,
          workhorse: nextWorkhorse,
          deterministicChecks: nextChecks,
        };
      });
    },
    [pushToast]
  );

  return (
    <PlanContext.Provider
      value={{
        draftInput,
        setDraftInput,
        plan,
        isExecuting,
        executionError,
        progressPercent,
        currentStepLabel,
        liveLogs,
        liveCycles,
        agentStates,
        startPlanning,
        updateBudgetItem,
        toggleChecklistItem,
        updateChecklistItem,
        addChecklistItem,
        deleteChecklistItem,
        updateScheduleActivity,
        toasts,
        pushToast,
        dismissToast,
        theme,
        toggleTheme,
      }}
    >
      {children}
    </PlanContext.Provider>
  );
}

export function usePlan() {
  const ctx = useContext(PlanContext);
  if (!ctx) {
    throw new Error("usePlan must be used within a PlanProvider.");
  }
  return ctx;
}
