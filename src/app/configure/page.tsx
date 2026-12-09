"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Cpu,
  Info,
  Loader2,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { EventInput, EventType, HealthResponseSchema } from "@/lib/schemas";
import { usePlanData, usePlanExecution } from "@/lib/planContext";
import {
  calculateCostPerGuestCents,
  formatCurrency,
  SupportedCurrency,
  toCents,
} from "@/lib/currency";
import { validateEventDate, validateEventInput } from "@/lib/validation";
import { AnimatedNumber, SpotlightSurface } from "@/components/MotionPrimitives";

const EVENT_TYPE_OPTIONS: {
  value: EventType;
  label: string;
  hint: string;
  suggestion: string;
  sampleBudget: number;
  sampleGuests: number;
}[] = [
  {
    value: "conference",
    label: "Conference",
    hint: "Keynotes, breakout tracks & catering",
    suggestion: "Reserve 30–35% for venue & AV and lock speaker slide decks at least 72h prior.",
    sampleBudget: 18000,
    sampleGuests: 200,
  },
  {
    value: "college-fest",
    label: "College Fest",
    hint: "Main quad stage, stalls & talent",
    suggestion: "Secure campus fire/admin permits first and pair outdoor stages with an indoor rain plan.",
    sampleBudget: 9500,
    sampleGuests: 350,
  },
  {
    value: "workshop",
    label: "Workshop",
    hint: "Hands-on labs, kits & facilitator",
    suggestion: "Verify outlet density and Wi-Fi saturation; send setup steps 4 days early.",
    sampleBudget: 3500,
    sampleGuests: 45,
  },
  {
    value: "wedding",
    label: "Wedding",
    hint: "Ceremony pavilion, dining & florals",
    suggestion: "Hold a 10% contingency reserve and buffer 75 minutes between ceremony and dinner.",
    sampleBudget: 28000,
    sampleGuests: 140,
  },
  {
    value: "birthday",
    label: "Birthday",
    hint: "Private dining, cake & entertainment",
    suggestion: "Set an RSVP cutoff 5 days ahead and arrange cold storage for the cake 90m early.",
    sampleBudget: 2400,
    sampleGuests: 40,
  },
  {
    value: "custom",
    label: "Custom Event",
    hint: "Tailored format of your choice",
    suggestion: "Include concise organizer notes so Mastermind calibrates venue and staffing assumptions.",
    sampleBudget: 6000,
    sampleGuests: 80,
  },
];

export default function ConfigurePage() {
  const router = useRouter();
  const { draftInput, setDraftInput } = usePlanData();
  const { startPlanning, isExecuting } = usePlanExecution();

  const [form, setForm] = useState<EventInput>(draftInput);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [forceDeterministic, setForceDeterministic] = useState(false);
  const lastHydratedInputRef = useRef<EventInput>(draftInput);

  useEffect(() => {
    if (lastHydratedInputRef.current !== draftInput) {
      lastHydratedInputRef.current = draftInput;
      setForm(draftInput);
    }
  }, [draftInput]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health", { signal: controller.signal })
      .then((r) => r.json())
      .then((raw: unknown) => {
        const parsed = HealthResponseSchema.safeParse(raw);
        if (!controller.signal.aborted) {
          setGeminiConfigured(parsed.success ? parsed.data.geminiConfigured : false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setGeminiConfigured(false);
      });
    return () => {
      controller.abort();
    };
  }, []);

  const selectedMeta = useMemo(
    () =>
      EVENT_TYPE_OPTIONS.find((o) => o.value === form.eventType) ??
      EVENT_TYPE_OPTIONS[0],
    [form.eventType]
  );

  const dateAnalysis = useMemo(
    () => validateEventDate(form.eventDate),
    [form.eventDate]
  );

  const budgetSummary = useMemo(() => {
    if (!Number.isFinite(form.totalBudget) || form.totalBudget <= 0 || !Number.isInteger(form.guestCount) || form.guestCount <= 0) {
      return null;
    }
    try {
      const totalCents = toCents(form.totalBudget);
      const perGuestCents = calculateCostPerGuestCents(totalCents, form.guestCount);
      const reserveCents = Math.round(totalCents * 0.08);
      return {
        totalCents,
        perGuestCents,
        reserveCents,
        totalFormatted: formatCurrency(totalCents, form.currency),
        perGuestFormatted: formatCurrency(perGuestCents, form.currency),
        reserveFormatted: formatCurrency(reserveCents, form.currency),
      };
    } catch {
      return null;
    }
  }, [form.totalBudget, form.guestCount, form.currency]);

  const updateField = <K extends keyof EventInput>(key: K, value: EventInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const applyPresetNumbers = (option: (typeof EVENT_TYPE_OPTIONS)[number]) => {
    setForm((prev) => ({
      ...prev,
      eventType: option.value,
      totalBudget: option.sampleBudget,
      guestCount: option.sampleGuests,
    }));
    setErrors({});
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateEventInput(form);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    lastHydratedInputRef.current = validation.data;
    setDraftInput(validation.data);
    // Launch streaming orchestration in PlanProvider before navigating to Command Centre
    void startPlanning(validation.data, forceDeterministic);
    router.push("/command-centre");
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 animate-fade-up">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-[var(--accent-champagne)]">
            Event Configuration
          </p>
          <h1
            className="mt-1 text-3xl font-semibold text-[var(--text-primary)] sm:text-4xl"
            style={{ fontFamily: "var(--font-display), Georgia, serif" }}
          >
            Brief the Agent Trio
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Specify your event parameters. Invalid dates, non-positive budgets, or incomplete
            configurations are blocked before planning begins.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs">
          <Cpu className="h-3.5 w-3.5 text-[var(--accent-champagne)]" aria-hidden="true" />
          <span className="text-[var(--text-secondary)]">
            Engine:{" "}
            <strong className="text-[var(--text-primary)]">
              {geminiConfigured === null
                ? "Checking..."
                : geminiConfigured && !forceDeterministic
                ? "Gemini Live + Deterministic Gate"
                : "Deterministic Fallback Engine"}
            </strong>
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
        {/* Configuration Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="solid-panel space-y-6 rounded-2xl p-6 sm:p-8"
        >
          {/* Event Type Selector */}
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold text-[var(--text-primary)]">
              1. Event Type
            </legend>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {EVENT_TYPE_OPTIONS.map((opt) => {
                const selected = form.eventType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateField("eventType", opt.value)}
                    aria-pressed={selected}
                    className={`rounded-xl border p-3 text-left transition-all duration-200 active:scale-[0.985] ${
                      selected
                        ? "border-[var(--border-strong)] bg-[var(--accent-champagne-soft)] shadow-[var(--shadow-panel)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/65 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)] hover:shadow-[var(--shadow-panel)]"
                    }`}
                  >
                    <p
                      className={`text-sm font-semibold ${
                        selected
                          ? "text-[var(--accent-champagne)]"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {opt.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      {opt.hint}
                    </p>
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => applyPresetNumbers(selectedMeta)}
                className="text-xs font-medium text-[var(--accent-champagne)] underline-offset-4 hover:underline"
              >
                Load recommended {selectedMeta.label.toLowerCase()} scale ({selectedMeta.sampleGuests}{" "}
                guests)
              </button>
            </div>
          </fieldset>

          {form.eventType === "custom" && (
            <div>
              <label
                htmlFor="customEventName"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Custom Event Name <span className="text-[var(--accent-red)]">*</span>
              </label>
              <input
                id="customEventName"
                type="text"
                value={form.customEventName ?? ""}
                onChange={(e) => updateField("customEventName", e.target.value)}
                placeholder="e.g., Product Launch Gala or Community Hackathon"
                aria-invalid={Boolean(errors.customEventName)}
                aria-describedby={errors.customEventName ? "err-customEventName" : undefined}
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              {errors.customEventName && (
                <p
                  id="err-customEventName"
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--accent-red)]"
                >
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {errors.customEventName}
                </p>
              )}
            </div>
          )}

          {/* Date, Budget, Currency, Guests */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="eventDate"
                className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]"
              >
                <Calendar className="h-4 w-4 text-[var(--accent-champagne)]" aria-hidden="true" />
                <span>Event Date</span>
              </label>
              <input
                id="eventDate"
                type="date"
                value={form.eventDate}
                onChange={(e) => updateField("eventDate", e.target.value)}
                aria-invalid={Boolean(errors.eventDate)}
                aria-describedby={errors.eventDate ? "err-eventDate" : "hint-eventDate"}
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
              />
              {errors.eventDate ? (
                <p
                  id="err-eventDate"
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--accent-red)]"
                >
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {errors.eventDate}
                </p>
              ) : (
                <p id="hint-eventDate" className="mt-1.5 text-xs text-[var(--text-secondary)]">
                  {dateAnalysis.valid
                    ? `${dateAnalysis.daysUntilEvent} day(s) of preparation runway`
                    : dateAnalysis.error}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="guestCount"
                className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]"
              >
                <Users className="h-4 w-4 text-[var(--accent-champagne)]" aria-hidden="true" />
                <span>Number of Guests</span>
              </label>
              <input
                id="guestCount"
                type="number"
                min={1}
                max={100000}
                step={1}
                value={Number.isNaN(form.guestCount) ? "" : form.guestCount}
                onChange={(e) =>
                  updateField(
                    "guestCount",
                    e.target.value === "" ? 0 : Math.floor(Number(e.target.value))
                  )
                }
                aria-invalid={Boolean(errors.guestCount)}
                aria-describedby={errors.guestCount ? "err-guestCount" : undefined}
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 font-mono text-sm text-[var(--text-primary)]"
              />
              {errors.guestCount && (
                <p
                  id="err-guestCount"
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--accent-red)]"
                >
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {errors.guestCount}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="totalBudget"
                className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]"
              >
                <Wallet className="h-4 w-4 text-[var(--accent-champagne)]" aria-hidden="true" />
                <span>Total Available Budget</span>
              </label>
              <input
                id="totalBudget"
                type="number"
                min={50}
                step="0.01"
                value={Number.isNaN(form.totalBudget) ? "" : form.totalBudget}
                onChange={(e) =>
                  updateField(
                    "totalBudget",
                    e.target.value === "" ? 0 : Number(e.target.value)
                  )
                }
                aria-invalid={Boolean(errors.totalBudget)}
                aria-describedby={errors.totalBudget ? "err-totalBudget" : undefined}
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 font-mono text-sm text-[var(--text-primary)]"
              />
              {errors.totalBudget && (
                <p
                  id="err-totalBudget"
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--accent-red)]"
                >
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {errors.totalBudget}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="currency"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Currency
              </label>
              <select
                id="currency"
                value={form.currency}
                onChange={(e) =>
                  updateField("currency", e.target.value as SupportedCurrency)
                }
                className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
              >
                <option value="USD">USD ($) — US Dollar</option>
                <option value="INR">INR (₹) — Indian Rupee</option>
                <option value="EUR">EUR (€) — Euro</option>
                <option value="GBP">GBP (£) — British Pound</option>
              </select>
            </div>
          </div>

          {/* Optional Private Notes */}
          <div>
            <label
              htmlFor="notes"
              className="flex items-center justify-between text-sm font-medium text-[var(--text-primary)]"
            >
              <span>Organizer Constraints & Notes (Optional)</span>
              <span className="text-[11px] font-normal text-[var(--text-muted)]">
                Private · excluded from Share Bloom
              </span>
            </label>
            <textarea
              id="notes"
              rows={3}
              maxLength={500}
              value={form.notes ?? ""}
              onChange={(e) => updateField("notes", e.target.value)}
              placeholder="Dietary requirements, indoor/outdoor constraints, VIP speakers, or accessibility needs..."
              className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          {/* Execution Mode Control */}
          {geminiConfigured && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={forceDeterministic}
                onChange={(e) => setForceDeterministic(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-champagne)]"
              />
              <span>
                Run in Deterministic Fallback mode (skip external Gemini API call for instant offline
                verification)
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={isExecuting}
            className="btn-primary group flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold disabled:opacity-50"
          >
            {isExecuting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles
                className="h-4 w-4 transition-transform duration-200 group-hover:scale-110"
                aria-hidden="true"
              />
            )}
            <span>{isExecuting ? "Agents Executing..." : "Launch Three-Agent Planning"}</span>
            {!isExecuting && (
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            )}
          </button>
        </form>

        {/* Live Summary & Contextual Guidance Sidebar */}
        <aside className="space-y-4">
          <SpotlightSurface className="liquid-glass rounded-2xl p-6">
            <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--accent-champagne)]">
              Live Brief Summary
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                <dt className="text-[var(--text-secondary)]">Format</dt>
                <dd className="font-semibold text-[var(--text-primary)]">
                  {form.eventType === "custom"
                    ? form.customEventName || "Custom Event"
                    : selectedMeta.label}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                <dt className="text-[var(--text-secondary)]">Total Budget</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {budgetSummary ? (
                    <AnimatedNumber
                      value={budgetSummary.totalCents}
                      formatter={(v) => formatCurrency(Math.round(v), form.currency)}
                    />
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                <dt className="text-[var(--text-secondary)]">Guest Count</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  {form.guestCount > 0 ? <AnimatedNumber value={form.guestCount} /> : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                <dt className="text-[var(--text-secondary)]">Est. Cost / Guest</dt>
                <dd className="font-mono font-semibold text-[var(--accent-champagne)]">
                  {budgetSummary ? (
                    <AnimatedNumber
                      value={budgetSummary.perGuestCents}
                      formatter={(v) => formatCurrency(Math.round(v), form.currency)}
                    />
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[var(--text-secondary)]">Suggested 8% Reserve</dt>
                <dd className="font-mono font-medium text-[var(--accent-sage)]">
                  {budgetSummary ? (
                    <AnimatedNumber
                      value={budgetSummary.reserveCents}
                      formatter={(v) => formatCurrency(Math.round(v), form.currency)}
                    />
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
            </dl>
          </SpotlightSurface>

          <SpotlightSurface className="surface-card rounded-2xl p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-sage)]">
              <Info className="h-4 w-4" aria-hidden="true" />
              <span>Contextual Guidance</span>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {selectedMeta.suggestion}
            </p>
            {dateAnalysis.valid && dateAnalysis.daysUntilEvent < 14 && (
              <p className="mt-3 rounded-xl border border-[var(--accent-champagne)]/30 bg-[var(--accent-champagne-soft)] p-3 text-xs text-[var(--accent-champagne)]">
                Tight runway detected ({dateAnalysis.daysUntilEvent} days). Devil&apos;s Advocate will
                audit task lead times and vendor compression closely.
              </p>
            )}
          </SpotlightSurface>
        </aside>
      </div>
    </div>
  );
}
