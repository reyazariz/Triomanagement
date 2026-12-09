"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Layers,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wallet,
} from "lucide-react";
import { usePlan } from "@/lib/planContext";

const AGENTS = [
  {
    id: "mastermind",
    code: "AGENT 01",
    name: "Mastermind",
    role: "Strategic Planner",
    icon: Brain,
    accent: "text-[var(--accent-champagne)]",
    badgeBg: "bg-[var(--accent-champagne-soft)]",
    summary:
      "Deconstructs your event brief into dependency-ordered workstreams, lead-time milestones, and proportional budget categories.",
    outputs: [
      "Planning summary & explicit venue/staffing assumptions",
      "Acyclic task graph with owners, priorities & lead-time offsets",
      "Proportional budget weights & multi-phase timeline",
    ],
  },
  {
    id: "workhorse",
    code: "AGENT 02",
    name: "Workhorse",
    role: "Execution Specialist",
    icon: Cpu,
    accent: "text-[var(--accent-sage)]",
    badgeBg: "bg-[var(--accent-sage-soft)]",
    summary:
      "Converts strategy into an hour-by-hour event schedule, cent-accurate budget ledger, per-guest cost math, and actionable checklist.",
    outputs: [
      "Chronological event-day schedule with exact durations",
      "Integer-cent budget breakdown & cost-per-guest calculation",
      "Resource requirements & budget-saving alternatives",
    ],
  },
  {
    id: "devils-advocate",
    code: "AGENT 03",
    name: "Devil's Advocate",
    role: "Independent Auditor",
    icon: ShieldAlert,
    accent: "text-[var(--accent-red)]",
    badgeBg: "bg-[var(--accent-red-soft)]",
    summary:
      "Adversarially audits every schedule window, budget ceiling, dependency order, and logistical risk — rejecting flawed plans for revision.",
    outputs: [
      "Independent verification against 7 deterministic invariants",
      "Structured rejection & correction loop (up to 3 cycles)",
      "Risk register with severity, probability & owner mitigation",
    ],
  },
];

const HIGHLIGHTS = [
  {
    icon: RefreshCw,
    title: "Controlled Revision Loop",
    body: "Devil's Advocate can reject flawed drafts and dispatch targeted correction requests back to Mastermind or Workhorse for up to 3 verification cycles.",
  },
  {
    icon: Wallet,
    title: "Integer-Cent Precision",
    body: "All budgets, cost-per-guest calculations, and largest-remainder allocations operate in exact integer cents so totals never drift or silently overrun.",
  },
  {
    icon: Layers,
    title: "Deterministic Guardrails",
    body: "Independent code-level checks verify date validity, zero schedule overlap, acyclic dependencies, and budget compliance before any plan is marked verified.",
  },
];

export default function LandingPage() {
  const { plan } = usePlan();
  const [expandedAgent, setExpandedAgent] = useState<string>("mastermind");

  return (
    <div className="space-y-16 pb-10">
      {/* Hero Section */}
      <section className="liquid-glass relative overflow-hidden rounded-3xl px-6 py-12 sm:px-12 sm:py-16 animate-fade-up">
        <div className="mx-auto max-w-4xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] px-3.5 py-1 text-xs font-medium tracking-wide text-[var(--accent-champagne)]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Multi-Agent Event Architecture · Verified Before Publish</span>
          </div>

          <h1
            className="mt-6 text-4xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-6xl"
            style={{ fontFamily: "var(--font-display), Georgia, serif" }}
          >
            Three specialized minds.{" "}
            <span className="text-[var(--accent-champagne)]">One verified event plan.</span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            TRIAD orchestrates <strong className="text-[var(--text-primary)]">Mastermind</strong>,{" "}
            <strong className="text-[var(--text-primary)]">Workhorse</strong>, and{" "}
            <strong className="text-[var(--text-primary)]">Devil&apos;s Advocate</strong> through a
            structured critique-and-revision loop — turning your event date, guest count, and
            budget into a conflict-free, cent-accurate operational blueprint.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/configure"
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-champagne)] px-6 py-3 text-sm font-semibold text-[#151413] transition hover:opacity-90"
            >
              <span>Start Planning</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Link
              href="/command-centre"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3 text-sm font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              <span>Inspect Command Centre</span>
            </Link>

            {plan && (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-sage)]/40 bg-[var(--accent-sage-soft)] px-4 py-3 text-sm font-medium text-[var(--accent-sage)] transition hover:opacity-90"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Resume Current Plan</span>
              </Link>
            )}
          </div>

          {/* Pipeline Mini-Map */}
          <div className="mt-10 grid gap-3 border-t border-[var(--border-subtle)] pt-8 sm:grid-cols-4">
            {[
              { step: "01", label: "Mastermind", desc: "Strategy & task graph" },
              { step: "02", label: "Workhorse", desc: "Schedule & cent ledger" },
              { step: "03", label: "Devil's Advocate", desc: "Adversarial audit & veto" },
              { step: "04", label: "Verified Plan", desc: "Interactive dashboard" },
            ].map((node) => (
              <div
                key={node.step}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 px-4 py-3"
              >
                <span className="font-mono text-[11px] text-[var(--accent-champagne)]">
                  STEP {node.step}
                </span>
                <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                  {node.label}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">{node.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Three-Agent Expandable Cards */}
      <section aria-labelledby="agents-heading" className="space-y-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-[var(--accent-champagne)]">
              The Agent Trio
            </p>
            <h2
              id="agents-heading"
              className="mt-1 text-2xl font-semibold text-[var(--text-primary)] sm:text-3xl"
            >
              Distinct roles. Independent validation.
            </h2>
          </div>
          <p className="max-w-md text-sm text-[var(--text-secondary)]">
            Every agent operates as an isolated module with dedicated prompts, strict JSON schemas,
            and deterministic verification boundaries.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {AGENTS.map((agent) => {
            const Icon = agent.icon;
            const isOpen = expandedAgent === agent.id;
            return (
              <article
                key={agent.id}
                className="solid-panel flex flex-col justify-between rounded-2xl p-6 transition hover:border-[var(--border-strong)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-xl ${agent.badgeBg} ${agent.accent}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="font-mono text-[11px] tracking-wider text-[var(--text-muted)]">
                          {agent.code}
                        </p>
                        <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                          {agent.name}
                        </h3>
                      </div>
                    </div>
                    <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                      {agent.role}
                    </span>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {agent.summary}
                  </p>
                </div>

                <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedAgent(isOpen ? "" : agent.id)}
                    className="flex w-full items-center justify-between text-xs font-semibold text-[var(--accent-champagne)]"
                  >
                    <span>Structured Deliverables</span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <ul className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
                      {agent.outputs.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-sage)]"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Architecture Highlights */}
      <section aria-labelledby="pillars-heading" className="grid gap-4 md:grid-cols-3">
        <h2 id="pillars-heading" className="sr-only">
          Platform Capabilities
        </h2>
        {HIGHLIGHTS.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="surface-card rounded-2xl p-6">
              <Icon className="h-5 w-5 text-[var(--accent-champagne)]" aria-hidden="true" />
              <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                {item.body}
              </p>
            </div>
          );
        })}
      </section>
    </div>
  );
}
