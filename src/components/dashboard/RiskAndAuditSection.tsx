"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert, XCircle } from "lucide-react";
import { VerifiedEventPlan } from "@/lib/schemas";

export function RiskAssessmentSection({ plan }: { plan: VerifiedEventPlan }) {
  return (
    <div className="space-y-4">
      <div className="solid-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Devil&apos;s Advocate Risk Register
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Independent probability, severity, and operational mitigation per identified risk.
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-right">
          <p className="text-[11px] text-[var(--text-secondary)]">Overall Risk Score</p>
          <p className="font-mono text-lg font-semibold text-[var(--accent-champagne)]">
            {plan.audit.overallRiskScore} / 100
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {plan.audit.risks.map((risk) => {
          const sevBadge =
            risk.severity === "critical" || risk.severity === "high"
              ? "border-[var(--accent-red)]/40 bg-[var(--accent-red-soft)] text-[var(--accent-red)]"
              : "border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]";

          return (
            <article key={risk.id} className="solid-panel card-lift rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[var(--text-muted)]">{risk.id}</span>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${sevBadge}`}
                  >
                    {risk.severity} severity
                  </span>
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[10px] uppercase text-[var(--text-secondary)]">
                    {risk.probability} prob.
                  </span>
                </div>
              </div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {risk.description}
              </p>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-3 text-xs">
                <p className="font-semibold text-[var(--accent-sage)]">Mitigation Plan</p>
                <p className="mt-1 text-[var(--text-secondary)]">{risk.mitigation}</p>
                <p className="mt-2 font-mono text-[11px] text-[var(--text-muted)]">
                  Owner: {risk.owner}
                </p>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function AgentAuditSection({ plan }: { plan: VerifiedEventPlan }) {
  return (
    <div className="space-y-6">
      {plan.verificationStatus === "needs-re-audit" && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] p-4 text-xs text-[var(--accent-champagne)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Plan Edited — Re-Audit Required
              {plan.editedAreas && plan.editedAreas.length > 0
                ? ` (${plan.editedAreas.join(", ")})`
                : ""}
            </p>
            <p className="mt-0.5 text-[var(--text-primary)]">
              Deterministic checks were recalculated after your edits, but the prior Devil&apos;s
              Advocate approval below is invalidated until you re-run orchestration from Configure.
            </p>
          </div>
        </div>
      )}

      {/* Deterministic Invariants Matrix */}
      <section className="solid-panel rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Deterministic Verification Matrix
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Executed independently of AI agents before publication.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              plan.deterministicChecks.passed
                ? "bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]"
                : "bg-[var(--accent-red-soft)] text-[var(--accent-red)]"
            }`}
          >
            {plan.deterministicChecks.passed ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {plan.deterministicChecks.passed ? "All Checks Passed" : "Checks Failed"}
          </span>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {plan.deterministicChecks.checks.map((chk) => (
            <div
              key={chk.id}
              className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/65 p-3 text-xs"
            >
              {chk.passed ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-sage)]"
                  aria-hidden="true"
                />
              ) : (
                <XCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-red)]"
                  aria-hidden="true"
                />
              )}
              <div>
                <p className="font-semibold text-[var(--text-primary)]">{chk.label}</p>
                <p className="mt-0.5 text-[var(--text-secondary)]">{chk.details}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Cycle-by-Cycle Revision History */}
      <section className="solid-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-[var(--accent-champagne)]" aria-hidden="true" />
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Revision History ({plan.cyclesRun} / {plan.maxCycles} cycles)
          </h3>
        </div>

        <div className="space-y-4">
          {plan.cycles.map((cycle) => {
            const approved = cycle.audit.verdict === "APPROVED";
            return (
              <div
                key={cycle.cycleNumber}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                    Cycle {cycle.cycleNumber}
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

                <p className="text-xs text-[var(--text-secondary)]">
                  {cycle.audit.verificationReport.summary}
                </p>

                {cycle.audit.issues.length > 0 && (
                  <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-red)]">
                      Issues & Correction Requests
                    </p>
                    {cycle.audit.issues.map((iss) => (
                      <div
                        key={iss.id}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs"
                      >
                        <p className="font-medium text-[var(--text-primary)]">
                          [{iss.severity.toUpperCase()} · {iss.category}] {iss.description}
                        </p>
                        <p className="mt-1 text-[var(--accent-champagne)]">
                          Correction → {iss.affectedAgent}: {iss.recommendation}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
