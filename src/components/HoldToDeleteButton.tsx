"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";

interface HoldToDeleteButtonProps {
  itemLabel: string;
  onDelete: () => void;
  holdDurationMs?: number;
}

/**
 * Deliberate press-and-hold destructive control updating progress width and
 * percentage text directly via DOM refs inside requestAnimationFrame (zero
 * React re-renders during the hold), plus an accessible keyboard confirm toggle.
 */
export function HoldToDeleteButton({
  itemLabel,
  onDelete,
  holdDurationMs = 1100,
}: HoldToDeleteButtonProps) {
  const [holding, setHolding] = useState(false);
  const [keyboardConfirmOpen, setKeyboardConfirmOpen] = useState(false);

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const barRef = useRef<HTMLSpanElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);

  const resetProgressVisuals = useCallback(() => {
    if (barRef.current) barRef.current.style.width = "0%";
    if (labelRef.current) labelRef.current.textContent = "Hold to delete";
  }, []);

  const cancelHold = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    resetProgressVisuals();
  }, [resetProgressVisuals]);

  const startHold = useCallback(() => {
    if (rafRef.current !== null) return;
    setHolding(true);
    setKeyboardConfirmOpen(false);
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const pct = Math.min(100, (elapsed / holdDurationMs) * 100);
      if (barRef.current) barRef.current.style.width = `${pct.toFixed(1)}%`;
      if (labelRef.current) labelRef.current.textContent = `Hold… ${Math.round(pct)}%`;

      if (pct >= 100) {
        cancelHold();
        onDelete();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [cancelHold, holdDurationMs, onDelete]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div className="relative inline-flex items-center gap-2">
      <button
        type="button"
        onPointerDown={startHold}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            setKeyboardConfirmOpen((v) => !v);
          }
        }}
        aria-label={`Hold to delete ${itemLabel}, or press Enter for keyboard confirmation`}
        className={`group relative inline-flex select-none items-center gap-1.5 overflow-hidden rounded-lg border px-2.5 py-1.5 text-xs font-medium text-[var(--accent-red)] transition-all duration-200 ${
          holding
            ? "scale-[0.97] border-[var(--accent-red)]/60 bg-[var(--bg-elevated)]"
            : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:-translate-y-0.5 hover:border-[var(--accent-red)]/50 hover:shadow-[0_6px_16px_rgba(201,104,96,0.16)]"
        }`}
      >
        <span
          ref={barRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 bg-[var(--accent-red-soft)] transition-none"
          style={{ width: "0%" }}
        />
        <Trash2
          className={`relative z-10 h-3.5 w-3.5 transition-transform duration-200 ${
            holding ? "scale-110" : "group-hover:scale-105"
          }`}
          aria-hidden="true"
        />
        <span ref={labelRef} className="relative z-10">
          Hold to delete
        </span>
      </button>

      {keyboardConfirmOpen && (
        <div
          role="group"
          aria-label={`Confirm deletion of ${itemLabel}`}
          className="flex items-center gap-1.5 rounded-lg border border-[var(--accent-red)]/40 bg-[var(--bg-elevated)] px-2 py-1 text-xs animate-fade-up"
        >
          <span className="text-[var(--text-secondary)]">Remove?</span>
          <button
            type="button"
            onClick={() => {
              setKeyboardConfirmOpen(false);
              onDelete();
            }}
            className="rounded bg-[var(--accent-red)] px-2 py-0.5 font-medium text-[#FAF7F2]"
          >
            Confirm
          </button>
          <button
            type="button"
            onClick={() => setKeyboardConfirmOpen(false)}
            className="rounded px-1.5 py-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
