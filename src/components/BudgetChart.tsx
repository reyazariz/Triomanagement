"use client";

import React, { useMemo, useState } from "react";
import { BudgetItem } from "@/lib/schemas";
import { formatCurrency, SupportedCurrency } from "@/lib/currency";

interface BudgetChartProps {
  items: BudgetItem[];
  totalBudgetCents: number;
  currency: SupportedCurrency;
}

const SEGMENT_COLORS = [
  "#D4AF6A", // champagne
  "#7E9A84", // sage
  "#B58D54", // muted amber
  "#9B8F7E", // warm stone
  "#667F6C", // deep sage
  "#C99B6B", // sand bronze
];

const RADIUS = 64;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Accessible interactive SVG donut & bar distribution chart using strictly
 * warm charcoal/champagne/sage tones.
 */
export function BudgetChart({
  items,
  totalBudgetCents,
  currency,
}: BudgetChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const { allocatedTotal, segments } = useMemo(() => {
    const total = items.reduce((sum, i) => sum + i.allocatedCents, 0);
    const denominator = Math.max(total, totalBudgetCents, 1);

    let cumulativeOffset = 0;
    const computedSegments = items.map((item, index) => {
      const fraction = item.allocatedCents / denominator;
      const dashLength = fraction * CIRCUMFERENCE;
      const offset = -cumulativeOffset;
      cumulativeOffset += dashLength;
      return {
        item,
        color: SEGMENT_COLORS[index % SEGMENT_COLORS.length],
        dashLength,
        offset,
        pct: Math.round((item.allocatedCents / denominator) * 1000) / 10,
      };
    });

    return { allocatedTotal: total, segments: computedSegments };
  }, [items, totalBudgetCents]);

  const activeSegment =
    segments.find((s) => s.item.id === hoveredId) ?? segments[0] ?? null;

  return (
    <div className="grid gap-6 md:grid-cols-[220px_1fr] md:items-center">
      <div className="relative mx-auto flex h-48 w-48 items-center justify-center">
        <svg
          viewBox="0 0 180 180"
          className="h-full w-full -rotate-90"
          role="img"
          aria-label="Budget allocation breakdown chart"
        >
          <circle
            cx="90"
            cy="90"
            r={RADIUS}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth="22"
          />
          {segments.map((seg) => {
            const isActive = hoveredId === seg.item.id;
            return (
              <circle
                key={seg.item.id}
                cx="90"
                cy="90"
                r={RADIUS}
                fill="none"
                stroke={seg.color}
                strokeWidth={isActive ? 26 : 22}
                strokeDasharray={`${seg.dashLength} ${CIRCUMFERENCE}`}
                strokeDashoffset={seg.offset}
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => setHoveredId(seg.item.id)}
                onMouseLeave={() => setHoveredId(null)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <span className="text-[10px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
            {activeSegment ? activeSegment.pct + "%" : "Allocated"}
          </span>
          <span className="mt-0.5 text-sm font-semibold text-[var(--text-primary)] line-clamp-1">
            {activeSegment
              ? formatCurrency(activeSegment.item.allocatedCents, currency)
              : formatCurrency(allocatedTotal, currency)}
          </span>
          <span className="mt-0.5 max-w-[100px] truncate text-[11px] text-[var(--text-muted)]">
            {activeSegment ? activeSegment.item.category : "Total"}
          </span>
        </div>
      </div>

      <ul className="space-y-2.5" aria-label="Budget legend">
        {segments.map((seg) => (
          <li
            key={seg.item.id}
            tabIndex={0}
            onMouseEnter={() => setHoveredId(seg.item.id)}
            onMouseLeave={() => setHoveredId(null)}
            onFocus={() => setHoveredId(seg.item.id)}
            onBlur={() => setHoveredId(null)}
            className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs transition-all duration-200 ${
              hoveredId === seg.item.id
                ? "translate-x-0.5 border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[var(--shadow-panel)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/45 hover:border-[var(--border-hover)]"
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`h-3 w-3 shrink-0 rounded-full transition-transform duration-200 ${
                  hoveredId === seg.item.id ? "scale-125" : ""
                }`}
                style={{ backgroundColor: seg.color }}
                aria-hidden="true"
              />
              <span className="truncate font-medium text-[var(--text-primary)]">
                {seg.item.category}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-3 font-mono">
              <span className="text-[var(--text-secondary)]">{seg.pct}%</span>
              <span className="font-semibold text-[var(--text-primary)]">
                {formatCurrency(seg.item.allocatedCents, currency)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
