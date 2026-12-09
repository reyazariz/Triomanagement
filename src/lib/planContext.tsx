"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
import { toCents } from "./currency";
import { readNdjsonPlanStream } from "./ndjsonStream";
import {
  applyBudgetEdit,
  applyChecklistAdd,
  applyChecklistDelete,
  applyChecklistToggle,
  applyChecklistUpdate,
  applyScheduleEdit,
} from "./planMutations";
import { loadStoredEventInput, loadStoredVerifiedPlan } from "./storage";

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

interface ThemeContextValue {
  theme: "dark" | "light";
  toggleTheme: () => void;
}

interface ToastContextValue {
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
}

interface ExecutionContextValue {
  isExecuting: boolean;
  executionError: string | null;
  progressPercent: number;
  currentStepLabel: string;
  liveLogs: AgentActivityEntry[];
  liveCycles: RevisionCycleRecord[];
  agentStates: Record<AgentKey, AgentLiveState>;
  startPlanning: (
    input: EventInput,
    forceDeterministic?: boolean
  ) => Promise<VerifiedEventPlan | null>;
}

interface PlanDataContextValue {
  draftInput: EventInput;
  setDraftInput: React.Dispatch<React.SetStateAction<EventInput>>;
  plan: VerifiedEventPlan | null;
  updateBudgetItem: (id: string, allocatedCents: number, estimatedCents?: number) => void;
  toggleChecklistItem: (id: string) => void;
  updateChecklistItem: (id: string, patch: Partial<ChecklistItem>) => void;
  addChecklistItem: (item: Omit<ChecklistItem, "id">) => void;
  deleteChecklistItem: (id: string) => void;
  updateScheduleActivity: (id: string, patch: Partial<ScheduleActivity>) => void;
}

export type PlanContextValue = ThemeContextValue &
  ToastContextValue &
  ExecutionContextValue &
  PlanDataContextValue;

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

const ThemeContext = createContext<ThemeContextValue | null>(null);
const ToastContext = createContext<ToastContextValue | null>(null);
const ExecutionContext = createContext<ExecutionContextValue | null>(null);
const PlanDataContext = createContext<PlanDataContextValue | null>(null);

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
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const toastSeqRef = useRef(0);
  const planRef = useRef<VerifiedEventPlan | null>(null);

  const commitPlan = useCallback((nextPlan: VerifiedEventPlan | null) => {
    planRef.current = nextPlan;
    setPlan(nextPlan);
  }, []);

  // Hydrate persisted state with strict Zod validation on mount
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(STORAGE_THEME_KEY);
      if (savedTheme === "light" || savedTheme === "dark") {
        setTheme(savedTheme);
        document.documentElement.setAttribute("data-theme", savedTheme);
      } else {
        document.documentElement.setAttribute("data-theme", "dark");
      }

      const validatedInput = loadStoredEventInput(localStorage.getItem(STORAGE_INPUT_KEY));
      if (validatedInput) {
        setDraftInput(validatedInput);
      }

      const validatedPlan = loadStoredVerifiedPlan(localStorage.getItem(STORAGE_PLAN_KEY));
      if (validatedPlan) {
        commitPlan(validatedPlan);
        setLiveLogs(validatedPlan.activityLog);
        setLiveCycles(validatedPlan.cycles);
        setProgressPercent(100);
        setAgentStates({
          mastermind: { status: "completed", currentTask: "Strategy finalized", progress: 100 },
          workhorse: {
            status: "completed",
            currentTask: "Execution blueprint finalized",
            progress: 100,
          },
          "devils-advocate": {
            status: validatedPlan.audit.verdict === "APPROVED" ? "approved" : "rejected",
            currentTask:
              validatedPlan.audit.verdict === "APPROVED"
                ? "Plan verified & approved"
                : "Published with audit warnings",
            progress: 100,
          },
        });
      }
    } catch {
      // Ignore storage access errors
    }

    const timers = toastTimersRef.current;
    return () => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
        activeAbortRef.current = null;
      }
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, [commitPlan]);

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
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      toastSeqRef.current += 1;
      const id = `toast-${Date.now()}-${toastSeqRef.current}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      const timer = setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
      toastTimersRef.current.set(id, timer);
    },
    []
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
          const rawErr: unknown = await response.json().catch(() => null);
          const apiErrMsg =
            rawErr &&
            typeof rawErr === "object" &&
            "error" in rawErr &&
            typeof rawErr.error === "string"
              ? rawErr.error
              : undefined;
          throw new Error(apiErrMsg || `Request failed with status ${response.status}.`);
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
              commitPlan(event.plan);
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
        if (err instanceof Error && err.name === "AbortError") {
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
    [commitPlan, pushToast]
  );

  const updateBudgetItem = useCallback(
    (id: string, allocatedCents: number, estimatedCents?: number) => {
      const prev = planRef.current;
      if (!prev) return;
      const next = applyBudgetEdit(prev, id, allocatedCents, estimatedCents);
      commitPlan(next);

      const availableCents = toCents(prev.input.totalBudget);
      const { allocatedCents: alloc, estimatedCents: est } =
        next.deterministicChecks.budgetSummary;
      if (alloc > availableCents || est > availableCents) {
        pushToast({
          type: "warning",
          title: "Budget ceiling exceeded",
          description:
            alloc > availableCents
              ? "Allocated total exceeds your configured event budget."
              : "Estimated expenses exceed your configured event budget.",
        });
      } else if (prev.verificationStatus === "verified") {
        pushToast({
          type: "info",
          title: "Plan edited — needs re-audit",
          description: "Budget changes invalidated the prior Devil's Advocate approval.",
        });
      }
    },
    [commitPlan, pushToast]
  );

  const toggleChecklistItem = useCallback(
    (id: string) => {
      const prev = planRef.current;
      if (!prev) return;
      commitPlan(applyChecklistToggle(prev, id));
    },
    [commitPlan]
  );

  const updateChecklistItem = useCallback(
    (id: string, patch: Partial<ChecklistItem>) => {
      const prev = planRef.current;
      if (!prev) return;
      const next = applyChecklistUpdate(prev, id, patch);
      commitPlan(next);

      if (!next.deterministicChecks.passed) {
        pushToast({
          type: "warning",
          title: "Checklist validation issue",
          description:
            next.deterministicChecks.errors[0] ??
            "Checklist edit violated deterministic checks.",
        });
      } else if (prev.verificationStatus === "verified") {
        pushToast({
          type: "info",
          title: "Plan edited — needs re-audit",
          description: "Checklist changes invalidated the prior Devil's Advocate approval.",
        });
      }
    },
    [commitPlan, pushToast]
  );

  const addChecklistItem = useCallback(
    (item: Omit<ChecklistItem, "id">) => {
      const prev = planRef.current;
      if (!prev) return;
      const next = applyChecklistAdd(prev, item);
      commitPlan(next);

      if (prev.verificationStatus === "verified") {
        pushToast({
          type: "info",
          title: "Plan edited — needs re-audit",
          description: "Adding a task invalidated the prior Devil's Advocate approval.",
        });
      }
    },
    [commitPlan, pushToast]
  );

  const deleteChecklistItem = useCallback(
    (id: string) => {
      const prev = planRef.current;
      if (!prev) return;
      const next = applyChecklistDelete(prev, id);
      commitPlan(next);

      if (!next.deterministicChecks.passed) {
        pushToast({
          type: "warning",
          title: "Checklist below minimum requirements",
          description:
            next.deterministicChecks.errors[0] ?? "Verification checks failed after deletion.",
        });
      } else {
        pushToast({
          type: "info",
          title: "Task removed — needs re-audit",
          description: "Checklist updated after hold-to-delete confirmation.",
        });
      }
    },
    [commitPlan, pushToast]
  );

  const updateScheduleActivity = useCallback(
    (id: string, patch: Partial<ScheduleActivity>) => {
      const prev = planRef.current;
      if (!prev) return;
      const next = applyScheduleEdit(prev, id, patch);
      commitPlan(next);

      if (next.deterministicChecks.scheduleConflicts.length > 0) {
        pushToast({
          type: "warning",
          title: "Schedule conflict detected",
          description: `${next.deterministicChecks.scheduleConflicts[0].activityA} overlaps ${next.deterministicChecks.scheduleConflicts[0].activityB} (${next.deterministicChecks.scheduleConflicts[0].overlapWindow}).`,
        });
      } else if (prev.verificationStatus === "verified") {
        pushToast({
          type: "info",
          title: "Plan edited — needs re-audit",
          description: "Schedule changes invalidated the prior Devil's Advocate approval.",
        });
      }
    },
    [commitPlan, pushToast]
  );

  const themeValue = useMemo(
    () => ({ theme, toggleTheme }),
    [theme, toggleTheme]
  );

  const toastValue = useMemo(
    () => ({ toasts, pushToast, dismissToast }),
    [toasts, pushToast, dismissToast]
  );

  const executionValue = useMemo(
    () => ({
      isExecuting,
      executionError,
      progressPercent,
      currentStepLabel,
      liveLogs,
      liveCycles,
      agentStates,
      startPlanning,
    }),
    [
      isExecuting,
      executionError,
      progressPercent,
      currentStepLabel,
      liveLogs,
      liveCycles,
      agentStates,
      startPlanning,
    ]
  );

  const planDataValue = useMemo(
    () => ({
      draftInput,
      setDraftInput,
      plan,
      updateBudgetItem,
      toggleChecklistItem,
      updateChecklistItem,
      addChecklistItem,
      deleteChecklistItem,
      updateScheduleActivity,
    }),
    [
      draftInput,
      plan,
      updateBudgetItem,
      toggleChecklistItem,
      updateChecklistItem,
      addChecklistItem,
      deleteChecklistItem,
      updateScheduleActivity,
    ]
  );

  return (
    <ThemeContext.Provider value={themeValue}>
      <ToastContext.Provider value={toastValue}>
        <ExecutionContext.Provider value={executionValue}>
          <PlanDataContext.Provider value={planDataValue}>
            {children}
          </PlanDataContext.Provider>
        </ExecutionContext.Provider>
      </ToastContext.Provider>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within a PlanProvider.");
  return ctx;
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within a PlanProvider.");
  return ctx;
}

export function usePlanExecution(): ExecutionContextValue {
  const ctx = useContext(ExecutionContext);
  if (!ctx) throw new Error("usePlanExecution must be used within a PlanProvider.");
  return ctx;
}

export function usePlanData(): PlanDataContextValue {
  const ctx = useContext(PlanDataContext);
  if (!ctx) throw new Error("usePlanData must be used within a PlanProvider.");
  return ctx;
}

export function usePlan(): PlanContextValue {
  const theme = useTheme();
  const toast = useToast();
  const execution = usePlanExecution();
  const data = usePlanData();
  return useMemo(
    () => ({ ...theme, ...toast, ...execution, ...data }),
    [theme, toast, execution, data]
  );
}
