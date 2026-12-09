"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronDown,
  Cpu,
  LayoutDashboard,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  XCircle,
} from "lucide-react";
import { AgentKey, usePlanData, usePlanExecution } from "@/lib/planContext";
import {
  AmbientTriadOrbits,
  AnimatedNumber,
  RevealSection,
  SpotlightSurface,
} from "@/components/MotionPrimitives";

const AGENT_META: Record<
  AgentKey,
  {
    code: string;
    name: string;
    role: string;
    icon: typeof Brain;
  }
> = {
  mastermind: {
    code: "AGENT 01",
    name: "Mastermind",
    role: "Strategic Planner",
    icon: Brain,
  },
  workhorse: {
    code: "AGENT 02",
    name: "Workhorse",
    role: "Execution Specialist",
    icon: Cpu,
  },
  "devils-advocate": {
    code: "AGENT 03",
    name: "Devil's Advocate",
    role: "Independent Auditor",
    icon: ShieldAlert,
  },
};

export default function CommandCentrePage() {
  const { plan } = usePlanData();
  const {
    isExecuting,
    executionError,
    progressPercent,
    currentStepLabel,
    liveLogs,
    liveCycles,
    agentStates,
  } = usePlanExecution();

  const [expandedAgent, setExpandedAgent] = useState<AgentKey | null>("devils-advocate");

  const hasExecutionData = isExecuting || liveLogs.length > 0 || plan !== null;

  if (!hasExecutionData) {
    return (
      <div className="mx-auto max-w-4xl py-10 animate-fade-up">
        <SpotlightSurface className="liquid-glass relative overflow-hidden rounded-3xl p-8 sm:p-12">
          <AmbientTriadOrbits />
          <div className="relative mx-auto max-w-2xl text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)] shadow-[var(--shadow-panel)]">
              <Cpu className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--accent-champagne)]">
              Real-Time Agent Telemetry
            </p>
            <h1
              className="mt-2 text-3xl font-semibold text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: "var(--font-display), Georgia, serif" }}
            >
              Agent Command Centre Idle
            </h1>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
              No planning run has been dispatched in this session. Configure your event parameters
              to stream live collaboration between Mastermind, Workhorse, and Devil&apos;s Advocate.
            </p>

            <div className="mt-8 grid gap-3 text-left sm:grid-cols-3">
              {(Object.keys(AGENT_META) as AgentKey[]).map((key, idx) => {
                const meta = AGENT_META[key];
                const Icon = meta.icon;
                return (
                  <div
                    key={key}
                    className="card-lift rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] text-[var(--accent-champagne)]">
                        0{idx + 1} · {meta.code}
                      </span>
                      <Icon className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                    </div>
                    <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                      {meta.name}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">{meta.role}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-8 flex justify-center gap-3">
              <Link
                href="/configure"
                className="btn-primary group inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span>Configure Event</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </div>
        </SpotlightSurface>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-up">
      {/* Header & Global Execution Progress */}
      <SpotlightSurface className="liquid-glass rounded-2xl p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs uppercase tracking-[0.18em] text-[var(--accent-champagne)]">
                Agent Command Centre
              </span>
              {plan && (
                <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                  Mode:{" "}
                  {plan.executionMode === "gemini"
                    ? "Gemini Live"
                    : plan.executionMode === "hybrid"
                    ? "Hybrid (Gemini + Deterministic)"
                    : "Deterministic Fallback"}
                </span>
              )}
            </div>
            <h1
              className="mt-1 text-2xl font-semibold text-[var(--text-primary)] sm:text-3xl"
              style={{ fontFamily: "var(--font-display), Georgia, serif" }}
            >
              {isExecuting
                ? "Live Multi-Agent Orchestration"
                : plan?.verificationStatus === "verified"
                ? "Verified Event Blueprint Ready"
                : "Execution Finished with Notices"}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{currentStepLabel}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/configure"
              className="btn-secondary group inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium"
            >
              <RefreshCw
                className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-90"
                aria-hidden="true"
              />
              <span>New Brief</span>
            </Link>

            {plan && !isExecuting && (
              <Link
                href="/dashboard"
                className="btn-primary group inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open Event Plan</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>
            )}
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Orchestration Progress</span>
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              <AnimatedNumber value={progressPercent} formatter={(v) => `${Math.round(v)}%`} />
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]"
          >
            <div
              className="h-full rounded-full bg-[var(--accent-champagne)] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {plan?.fallbackReason && (
          <p className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-3.5 py-2 text-xs text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">Execution disclosure:</strong>{" "}
            {plan.fallbackReason} Deterministic calculation and adversarial verification executed
            natively on the server.
          </p>
        )}

        {executionError && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-xl border border-[var(--accent-red)]/40 bg-[var(--accent-red-soft)] px-3.5 py-2.5 text-xs text-[var(--accent-red)]"
          >
            <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{executionError}</span>
          </div>
        )}
      </SpotlightSurface>

      {/* Three Agent Status Cards */}
      <section aria-label="Agent Trio Live Status" className="grid gap-4 lg:grid-cols-3">
        {(Object.keys(AGENT_META) as AgentKey[]).map((key, idx) => {
          const meta = AGENT_META[key];
          const Icon = meta.icon;
          const live = agentStates[key];
          const isOpen = expandedAgent === key;

          const statusStyles =
            live.status === "approved" || live.status === "completed"
              ? "border-[var(--accent-sage)]/40 bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]"
              : live.status === "rejected"
              ? "border-[var(--accent-red)]/40 bg-[var(--accent-red-soft)] text-[var(--accent-red)]"
              : live.status === "working"
              ? "border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]";

          return (
            <RevealSection key={key} staggerIndex={idx} className="h-full">
              <SpotlightSurface
                tilt
                className="solid-panel group flex h-full flex-col justify-between rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-champagne)] transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105 ${
                          live.status === "working"
                            ? "shadow-[0_0_16px_var(--accent-champagne-glow)] animate-pulse"
                            : ""
                        }`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="font-mono text-[10px] tracking-wider text-[var(--text-muted)]">
                          {meta.code}
                        </p>
                        <h2 className="text-base font-semibold text-[var(--text-primary)]">
                          {meta.name}
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)]">{meta.role}</p>
                      </div>
                    </div>

                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${statusStyles}`}
                    >
                      {live.status}
                    </span>
                  </div>

                  <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {live.currentTask}
                  </p>

                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                    <div
                      className={`h-full transition-all duration-300 ${
                        live.status === "rejected"
                          ? "bg-[var(--accent-red)]"
                          : live.status === "approved" || live.status === "completed"
                          ? "bg-[var(--accent-sage)]"
                          : "bg-[var(--accent-champagne)]"
                      }`}
                      style={{ width: `${live.progress}%` }}
                    />
                  </div>
                </div>

                {plan && (
                  <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setExpandedAgent(isOpen ? null : key)}
                      className="flex w-full items-center justify-between rounded-lg py-0.5 text-xs font-medium text-[var(--accent-champagne)]"
                    >
                      <span>Inspect Agent Output</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="mt-3 space-y-1.5 text-xs text-[var(--text-secondary)] animate-fade-up">
                        {key === "mastermind" && (
                          <>
                            <p className="text-[var(--text-primary)]">
                              {plan.mastermind.planningSummary}
                            </p>
                            <p className="font-mono text-[11px]">
                              Tasks: {plan.mastermind.tasks.length} · Phases:{" "}
                              {plan.mastermind.timeline.length}
                            </p>
                          </>
                        )}
                        {key === "workhorse" && (
                          <>
                            <p className="text-[var(--text-primary)]">
                              Scheduled {plan.workhorse.schedule.length} chronological blocks across{" "}
                              {plan.workhorse.budgetBreakdown.length} budget categories.
                            </p>
                            <p className="font-mono text-[11px]">
                              Checklist: {plan.workhorse.checklist.length} items · Resources:{" "}
                              {plan.workhorse.resourceRequirements.length}
                            </p>
                          </>
                        )}
                        {key === "devils-advocate" && (
                          <>
                            <p className="text-[var(--text-primary)]">
                              {plan.audit.verificationReport.summary}
                            </p>
                            <p className="font-mono text-[11px]">
                              Verdict: {plan.audit.verdict} · Risk Score:{" "}
                              {plan.audit.overallRiskScore}/100
                            </p>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </SpotlightSurface>
            </RevealSection>
          );
        })}
      </section>

      {/* Collaboration & Revision Cycle Timeline + Live Activity Log */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Revision Cycle Handoffs */}
        <section className="solid-panel rounded-2xl p-6">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Collaboration & Revision Cycles
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Shows every pass between Mastermind, Workhorse, and Devil&apos;s Advocate (max 3
            cycles).
          </p>

          <div className="mt-5 space-y-4">
            {liveCycles.length === 0 ? (
              <div className="space-y-2">
                <div className="h-16 animate-pulse rounded-xl bg-[var(--bg-surface)]" />
                <div className="h-16 animate-pulse rounded-xl bg-[var(--bg-surface)]" />
              </div>
            ) : (
              liveCycles.map((cycle) => {
                const approved = cycle.audit.verdict === "APPROVED";
                return (
                  <div
                    key={cycle.cycleNumber}
                    className={`rounded-xl border p-4 ${
                      approved
                        ? "border-[var(--accent-sage)]/35 bg-[var(--accent-sage-soft)]/40"
                        : "border-[var(--accent-red)]/35 bg-[var(--accent-red-soft)]/35"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                        CYCLE {cycle.cycleNumber} OF 3
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          approved
                            ? "bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]"
                            : "bg-[var(--accent-red-soft)] text-[var(--accent-red)]"
                        }`}
                      >
                        {approved ? (
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        )}
                        {cycle.audit.verdict}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-[var(--text-secondary)]">
                      {cycle.audit.verificationReport.summary}
                    </p>

                    {cycle.audit.correctionRequests.length > 0 && (
                      <div className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-red)]">
                          Correction Requests Dispatched
                        </p>
                        {cycle.audit.correctionRequests.map((req) => (
                          <p key={req.issueId} className="text-xs text-[var(--text-primary)]">
                            <span className="font-mono text-[var(--accent-champagne)]">
                              → {req.targetAgent}:
                            </span>{" "}
                            {req.instruction}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Streaming Activity Log */}
        <section className="solid-panel rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Agent Activity Log
            </h2>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {liveLogs.length} events
            </span>
          </div>

          <ol
            aria-live="polite"
            className="mt-4 max-h-[400px] space-y-2.5 overflow-y-auto pr-1"
          >
            {liveLogs.map((entry) => (
              <li
                key={entry.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold uppercase text-[var(--accent-champagne)]">
                    [{entry.agent}] · C{entry.cycle}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {entry.source}
                  </span>
                </div>
                <p className="mt-1 text-[var(--text-primary)]">{entry.message}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
