"use client";

import React, { useState } from "react";
import { AlertTriangle, Check, Edit3, Lightbulb } from "lucide-react";
import { BudgetItem } from "@/lib/schemas";
import {
  formatCurrency,
  fromCents,
  SupportedCurrency,
  toCents,
} from "@/lib/currency";
import { BudgetChart } from "@/components/BudgetChart";
import { AnimatedNumber, SpotlightSurface } from "@/components/MotionPrimitives";

interface BudgetSectionProps {
  items: BudgetItem[];
  totalBudgetCents: number;
  costPerGuestCents: number;
  currency: SupportedCurrency;
  alternatives: { area: string; suggestion: string; potentialSavingsCents: number }[];
  onUpdateBudgetItem: (id: string, allocatedCents: number, estimatedCents?: number) => void;
}

export function BudgetSection({
  items,
  totalBudgetCents,
  costPerGuestCents,
  currency,
  alternatives,
  onUpdateBudgetItem,
}: BudgetSectionProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [allocInput, setAllocInput] = useState("");
  const [estInput, setEstInput] = useState("");

  const allocatedSum = items.reduce((s, i) => s + i.allocatedCents, 0);
  const estimatedSum = items.reduce((s, i) => s + i.estimatedCents, 0);
  const remainingCents = totalBudgetCents - allocatedSum;
  const overBudget = remainingCents < 0;
  const estimatedOverBudget = estimatedSum > totalBudgetCents;

  const beginEdit = (item: BudgetItem) => {
    setEditingId(item.id);
    setAllocInput(String(fromCents(item.allocatedCents)));
    setEstInput(String(fromCents(item.estimatedCents)));
  };

  const commitEdit = (id: string) => {
    const parsedAlloc = Number(allocInput);
    const parsedEst = Number(estInput);
    if (!Number.isFinite(parsedAlloc) || parsedAlloc < 0) return;
    if (!Number.isFinite(parsedEst) || parsedEst < 0) return;
    onUpdateBudgetItem(id, toCents(parsedAlloc), toCents(parsedEst));
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      {(overBudget || estimatedOverBudget) && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-[var(--accent-red)]/50 bg-[var(--accent-red-soft)] p-4 text-xs text-[var(--accent-red)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">Budget Ceiling Exceeded</p>
            {overBudget && (
              <p>
                Total allocated funds exceed your available budget by{" "}
                {formatCurrency(Math.abs(remainingCents), currency)}.
              </p>
            )}
            {estimatedOverBudget && (
              <p>
                Total estimated expenses exceed your available budget by{" "}
                {formatCurrency(estimatedSum - totalBudgetCents, currency)}.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Top Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SpotlightSurface className="solid-panel rounded-2xl p-4">
          <p className="text-xs text-[var(--text-secondary)]">Available Ceiling</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)]">
            <AnimatedNumber
              value={totalBudgetCents}
              formatter={(v) => formatCurrency(Math.round(v), currency)}
            />
          </p>
        </SpotlightSurface>
        <SpotlightSurface className="solid-panel rounded-2xl p-4">
          <p className="text-xs text-[var(--text-secondary)]">Total Allocated</p>
          <p
            className={`mt-1 font-mono text-xl font-semibold ${
              overBudget ? "text-[var(--accent-red)]" : "text-[var(--accent-champagne)]"
            }`}
          >
            <AnimatedNumber
              value={allocatedSum}
              formatter={(v) => formatCurrency(Math.round(v), currency)}
            />
          </p>
        </SpotlightSurface>
        <SpotlightSurface className="solid-panel rounded-2xl p-4">
          <p className="text-xs text-[var(--text-secondary)]">Unallocated / Remaining</p>
          <p
            className={`mt-1 font-mono text-xl font-semibold ${
              overBudget ? "text-[var(--accent-red)]" : "text-[var(--accent-sage)]"
            }`}
          >
            <AnimatedNumber
              value={remainingCents}
              formatter={(v) => formatCurrency(Math.round(v), currency)}
            />
          </p>
        </SpotlightSurface>
        <SpotlightSurface className="solid-panel rounded-2xl p-4">
          <p className="text-xs text-[var(--text-secondary)]">Cost Per Guest</p>
          <p className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)]">
            <AnimatedNumber
              value={costPerGuestCents}
              formatter={(v) => formatCurrency(Math.round(v), currency)}
            />
          </p>
        </SpotlightSurface>
      </div>

      {/* Visualization + Editable Category Table */}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.35fr]">
        <section className="solid-panel rounded-2xl p-6">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Allocation Distribution
          </h3>
          <p className="mt-1 mb-5 text-xs text-[var(--text-secondary)]">
            Hover any segment or legend row to inspect cent-accurate share.
          </p>
          <BudgetChart
            items={items}
            totalBudgetCents={totalBudgetCents}
            currency={currency}
          />
        </section>

        <section className="solid-panel rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Editable Category Ledger
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Estimated total: {formatCurrency(estimatedSum, currency)}
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {items.map((item) => {
              const isEditing = editingId === item.id;
              return (
                <div
                  key={item.id}
                  className="card-lift rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {item.category}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{item.notes}</p>
                    </div>

                    {!isEditing ? (
                      <div className="flex items-center gap-3">
                        <div className="text-right font-mono text-xs">
                          <p className="font-semibold text-[var(--text-primary)]">
                            {formatCurrency(item.allocatedCents, currency)}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            Est: {formatCurrency(item.estimatedCents, currency)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => beginEdit(item)}
                          aria-label={`Edit budget for ${item.category}`}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--accent-champagne)] hover:border-[var(--border-strong)]"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-[11px] text-[var(--text-secondary)]">
                          Alloc:
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={allocInput}
                            onChange={(e) => setAllocInput(e.target.value)}
                            className="ml-1 w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                          />
                        </label>
                        <label className="text-[11px] text-[var(--text-secondary)]">
                          Est:
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={estInput}
                            onChange={(e) => setEstInput(e.target.value)}
                            className="ml-1 w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => commitEdit(item.id)}
                          aria-label={`Save budget for ${item.category}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-sage)] px-2.5 py-1 text-xs font-semibold text-[#151413]"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Save
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Workhorse Practical Cost Alternatives */}
      {alternatives.length > 0 && (
        <section className="surface-card rounded-2xl p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-champagne)]">
            <Lightbulb className="h-4 w-4" aria-hidden="true" />
            <span>Workhorse Cost-Saving Alternatives</span>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {alternatives.map((alt, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">{alt.area}</span>
                  <span className="font-mono text-[var(--accent-sage)]">
                    Save ~{formatCurrency(alt.potentialSavingsCents, currency)}
                  </span>
                </div>
                <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
                  {alt.suggestion}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
