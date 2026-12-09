"use client";

import React, { Suspense, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  LayoutDashboard,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Wallet,
} from "lucide-react";
import { usePlanData } from "@/lib/planContext";
import { formatCurrency, toCents } from "@/lib/currency";
import { decodeShareToken } from "@/lib/sharePlan";
import { ShareBloom } from "@/components/ShareBloom";
import {
  AmbientTriadOrbits,
  AnimatedNumber,
  RevealSection,
  SpotlightSurface,
} from "@/components/MotionPrimitives";

function TabSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-28 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
      <div className="h-56 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
    </div>
  );
}

const ScheduleSection = dynamic(
  () => import("@/components/dashboard/ScheduleSection").then((m) => m.ScheduleSection),
  { loading: TabSkeleton }
);
const BudgetSection = dynamic(
  () => import("@/components/dashboard/BudgetSection").then((m) => m.BudgetSection),
  { loading: TabSkeleton }
);
const ChecklistSection = dynamic(
  () => import("@/components/dashboard/ChecklistSection").then((m) => m.ChecklistSection),
  { loading: TabSkeleton }
);
const RiskAssessmentSection = dynamic(
  () =>
    import("@/components/dashboard/RiskAndAuditSection").then(
      (m) => m.RiskAssessmentSection
    ),
  { loading: TabSkeleton }
);
const AgentAuditSection = dynamic(
  () =>
    import("@/components/dashboard/RiskAndAuditSection").then(
      (m) => m.AgentAuditSection
    ),
  { loading: TabSkeleton }
);

type DashboardTab =
  | "overview"
  | "schedule"
  | "budget"
  | "checklist"
  | "risks"
  | "audit";

const TABS: { id: DashboardTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "schedule", label: "Schedule", icon: Clock },
  { id: "budget", label: "Budget", icon: Wallet },
  { id: "checklist", label: "Checklist", icon: ClipboardList },
  { id: "risks", label: "Risk Assessment", icon: AlertTriangle },
  { id: "audit", label: "Agent Audit", icon: ShieldAlert },
];

function DashboardInner() {
  const searchParams = useSearchParams();
  const sharedToken = searchParams.get("shared");
  const {
    plan,
    updateBudgetItem,
    toggleChecklistItem,
    updateChecklistItem,
    addChecklistItem,
    deleteChecklistItem,
    updateScheduleActivity,
  } = usePlanData();

  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");

  const sharedSnapshot = useMemo(
    () => (sharedToken ? decodeShareToken(sharedToken) : null),
    [sharedToken]
  );

  const completedChecklistCount = useMemo(
    () =>
      plan
        ? plan.workhorse.checklist.filter((c) => c.completed).length
        : 0,
    [plan]
  );

  // Public Shared Read-Only View
  if (sharedToken) {
    if (!sharedSnapshot) {
      return (
        <div className="mx-auto max-w-xl py-14 text-center">
          <div className="liquid-glass rounded-3xl p-8">
            <h1 className="text-2xl font-semibold text-[var(--text-primary)]">
              Invalid Share Link
            </h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              This shared plan link could not be decoded.
            </p>
            <Link
              href="/configure"
              className="mt-6 inline-flex rounded-xl bg-[var(--accent-champagne)] px-5 py-2.5 text-sm font-semibold text-[#151413]"
            >
              Create Your Own Plan
            </Link>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-6 animate-fade-up">
        <div className="liquid-glass rounded-2xl p-6">
          <span className="font-mono text-xs uppercase tracking-[0.16em] text-[var(--accent-champagne)]">
            Shared Public Plan Snapshot (Private Notes Redacted)
          </span>
          <h1
            className="mt-1 text-3xl font-semibold text-[var(--text-primary)]"
            style={{ fontFamily: "var(--font-display), Georgia, serif" }}
          >
            {sharedSnapshot.customEventName || sharedSnapshot.eventType.toUpperCase()} —{" "}
            {sharedSnapshot.eventDate}
          </h1>
          <div className="mt-4 flex flex-wrap gap-4 text-sm text-[var(--text-secondary)]">
            <span>Guests: {sharedSnapshot.guestCount}</span>
            <span>
              Budget: {formatCurrency(toCents(sharedSnapshot.totalBudget), sharedSnapshot.currency)}
            </span>
            <span>
              Cost/Guest: {formatCurrency(sharedSnapshot.costPerGuestCents, sharedSnapshot.currency)}
            </span>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <section className="solid-panel rounded-2xl p-6">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Schedule</h2>
            <ul className="mt-4 space-y-3 text-xs">
              {sharedSnapshot.schedule.map((s) => (
                <li
                  key={`${s.startTime}-${s.endTime}-${s.title}`}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                >
                  <p className="font-mono text-[var(--accent-champagne)]">
                    {s.startTime} – {s.endTime} · {s.location}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">{s.title}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="solid-panel rounded-2xl p-6">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Budget</h2>
            <ul className="mt-4 space-y-3 text-xs">
              {sharedSnapshot.budget.map((b) => (
                <li
                  key={b.category}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                >
                  <span className="font-medium text-[var(--text-primary)]">{b.category}</span>
                  <span className="font-mono text-[var(--accent-champagne)]">
                    {formatCurrency(b.allocatedCents, sharedSnapshot.currency)} ({b.percentage}%)
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="mx-auto max-w-4xl py-10 animate-fade-up">
        <SpotlightSurface className="liquid-glass relative overflow-hidden rounded-3xl p-8 sm:p-12">
          <AmbientTriadOrbits />
          <div className="relative mx-auto max-w-2xl text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)] shadow-[var(--shadow-panel)]">
              <LayoutDashboard className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--accent-champagne)]">
              Interactive Event Workspace
            </p>
            <h1
              className="mt-2 text-3xl font-semibold text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: "var(--font-display), Georgia, serif" }}
            >
              No Event Plan Generated Yet
            </h1>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
              Configure your event brief to launch Mastermind, Workhorse, and Devil&apos;s Advocate
              and unlock your verified schedule, cent ledger, checklist, and audit register.
            </p>

            <div className="mt-8 grid gap-3 text-left sm:grid-cols-2">
              {[
                { icon: Clock, title: "Conflict-Free Schedule", desc: "Editable timeline with overlap detection" },
                { icon: Wallet, title: "Cent-Exact Budget", desc: "Interactive allocation & savings tips" },
                { icon: ClipboardList, title: "Actionable Checklist", desc: "Dependencies, priorities & hold-to-delete" },
                { icon: ShieldAlert, title: "Risk & Agent Audit", desc: "Deterministic invariants & revision log" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="card-lift flex items-start gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-4"
                  >
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-champagne)]" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">{item.title}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <Link
              href="/configure"
              className="btn-primary group mt-8 inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>Configure Event</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>
        </SpotlightSurface>
      </div>
    );
  }

  const availableCents = toCents(plan.input.totalBudget);
  const eventTitle =
    plan.input.eventType === "custom"
      ? plan.input.customEventName || "Custom Event"
      : plan.input.eventType.replace("-", " ");

  const verificationBadge =
    plan.verificationStatus === "verified"
      ? {
          label: "Verified & Approved",
          cls: "border-[var(--accent-sage)]/40 bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]",
        }
      : plan.verificationStatus === "needs-re-audit"
      ? {
          label: "Needs Re-Audit (Edited)",
          cls: "border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]",
        }
      : plan.verificationStatus === "conditional-warning"
      ? {
          label: "Conditional Warning",
          cls: "border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] text-[var(--accent-champagne)]",
        }
      : {
          label: "Unverified — Fix Required",
          cls: "border-[var(--accent-red)]/40 bg-[var(--accent-red-soft)] text-[var(--accent-red)]",
        };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header Banner */}
      <SpotlightSurface className="liquid-glass rounded-2xl p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold ${verificationBadge.cls}`}
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {verificationBadge.label}
              </span>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                {plan.id} · {plan.executionMode}
              </span>
            </div>

            <h1
              className="mt-2 text-3xl font-semibold capitalize text-[var(--text-primary)] sm:text-4xl"
              style={{ fontFamily: "var(--font-display), Georgia, serif" }}
            >
              {eventTitle} Blueprint
            </h1>

            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[var(--accent-champagne)]" aria-hidden="true" />
                {plan.input.eventDate}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[var(--accent-champagne)]" aria-hidden="true" />
                {plan.input.guestCount.toLocaleString()} guests
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono">
                <Wallet className="h-3.5 w-3.5 text-[var(--accent-champagne)]" aria-hidden="true" />
                {formatCurrency(availableCents, plan.input.currency)} total ·{" "}
                {formatCurrency(plan.workhorse.costPerGuestCents, plan.input.currency)}/guest
              </span>
            </div>
          </div>

          <ShareBloom plan={plan} />
        </div>

        {/* Animated Tabs */}
        <div
          role="tablist"
          aria-label="Event plan sections"
          className="mt-6 flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)] pt-4"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`group inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-200 active:scale-[0.98] ${
                  active
                    ? "bg-[var(--accent-champagne)] text-[#151413] shadow-[var(--shadow-btn-primary)]"
                    : "border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-[var(--text-secondary)] hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    active ? "" : "group-hover:scale-110"
                  }`}
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </SpotlightSurface>

      {/* Tab Content Panels */}
      <div key={activeTab} role="tabpanel" className="animate-fade-up">
        {activeTab === "overview" && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <RevealSection staggerIndex={0}>
                <SpotlightSurface className="solid-panel rounded-2xl p-5">
                  <p className="text-xs text-[var(--text-secondary)]">Total Budget</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)]">
                    <AnimatedNumber
                      value={availableCents}
                      formatter={(v) => formatCurrency(Math.round(v), plan.input.currency)}
                    />
                  </p>
                </SpotlightSurface>
              </RevealSection>
              <RevealSection staggerIndex={1}>
                <SpotlightSurface className="solid-panel rounded-2xl p-5">
                  <p className="text-xs text-[var(--text-secondary)]">Cost Per Guest</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-[var(--accent-champagne)]">
                    <AnimatedNumber
                      value={plan.workhorse.costPerGuestCents}
                      formatter={(v) => formatCurrency(Math.round(v), plan.input.currency)}
                    />
                  </p>
                </SpotlightSurface>
              </RevealSection>
              <RevealSection staggerIndex={2}>
                <SpotlightSurface className="solid-panel rounded-2xl p-5">
                  <p className="text-xs text-[var(--text-secondary)]">Checklist Progress</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-[var(--accent-sage)]">
                    <AnimatedNumber value={completedChecklistCount} /> /{" "}
                    {plan.workhorse.checklist.length}
                  </p>
                </SpotlightSurface>
              </RevealSection>
              <RevealSection staggerIndex={3}>
                <SpotlightSurface className="solid-panel rounded-2xl p-5">
                  <p className="text-xs text-[var(--text-secondary)]">Audit Cycles</p>
                  <p className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)]">
                    <AnimatedNumber value={plan.cyclesRun} /> / {plan.maxCycles}
                  </p>
                </SpotlightSurface>
              </RevealSection>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="solid-panel rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Mastermind Planning Summary & Assumptions
                </h2>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  {plan.mastermind.planningSummary}
                </p>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-champagne)]">
                    Explicit Assumptions
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)]">
                    {plan.mastermind.initialAssumptions.map((a) => (
                      <li key={a} className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-sage)]"
                          aria-hidden="true"
                        />
                        <span>{a}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              <section className="solid-panel rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Workhorse Recommendations & Resources
                </h2>
                <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                  {plan.workhorse.recommendations.map((rec) => (
                    <li
                      key={rec}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-3"
                    >
                      {rec}
                    </li>
                  ))}
                </ul>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-champagne)]">
                    Core Resource Requirements
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {plan.workhorse.resourceRequirements.map((res) => (
                      <li
                        key={`${res.category}-${res.item}`}
                        className="flex items-center justify-between text-[var(--text-secondary)]"
                      >
                        <span>
                          {res.item} ({res.quantity})
                        </span>
                        <span className="font-mono text-[var(--text-primary)]">
                          {formatCurrency(res.estimatedCostCents, plan.input.currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            </div>
          </div>
        )}

        {activeTab === "schedule" && (
          <ScheduleSection
            schedule={plan.workhorse.schedule}
            conflicts={plan.deterministicChecks.scheduleConflicts}
            onUpdateActivity={updateScheduleActivity}
          />
        )}

        {activeTab === "budget" && (
          <BudgetSection
            items={plan.workhorse.budgetBreakdown}
            totalBudgetCents={availableCents}
            costPerGuestCents={plan.workhorse.costPerGuestCents}
            currency={plan.input.currency}
            alternatives={plan.workhorse.budgetAlternatives}
            onUpdateBudgetItem={updateBudgetItem}
          />
        )}

        {activeTab === "checklist" && (
          <ChecklistSection
            items={plan.workhorse.checklist}
            defaultDueDate={plan.input.eventDate}
            onToggle={toggleChecklistItem}
            onUpdate={updateChecklistItem}
            onAdd={addChecklistItem}
            onDelete={deleteChecklistItem}
          />
        )}

        {activeTab === "risks" && <RiskAssessmentSection plan={plan} />}

        {activeTab === "audit" && <AgentAuditSection plan={plan} />}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-32 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
          <div className="h-64 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
        </div>
      }
    >
      <DashboardInner />
    </Suspense>
  );
}
