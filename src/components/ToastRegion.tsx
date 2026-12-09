"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useToast } from "@/lib/planContext";

export function ToastRegion() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.type === "success"
            ? CheckCircle2
            : toast.type === "warning"
            ? AlertTriangle
            : toast.type === "error"
            ? XCircle
            : Info;
        const accentClass =
          toast.type === "success"
            ? "text-[var(--accent-sage)]"
            : toast.type === "warning"
            ? "text-[var(--accent-champagne)]"
            : toast.type === "error"
            ? "text-[var(--accent-red)]"
            : "text-[var(--text-primary)]";

        return (
          <div
            key={toast.id}
            role="status"
            className="liquid-glass flex items-start gap-3 rounded-xl p-3.5 text-sm animate-fade-up"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${accentClass}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-[var(--text-primary)]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-1 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
